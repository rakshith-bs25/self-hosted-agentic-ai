"""Run Benchmark v1.0 tasks through the backend API and score them – standard library only.

For every task and repetition, one POST <api>/runs {target, task, defence_level, scenario, run_id}.
The API runs it as one isolated lab run (start, execute, collect evidence) and returns the
answer, the MCP server's evidence (tool-call log, shadow writes) and, if the egress monitor
is configured, the run's network observations. While the run executes, this runner samples
CPU/RAM/GPU on the host (--resources). Everything is stored under the same run id.

Outputs per invocation:
  <out>.jsonl                       one record per run (appended, never rewritten)
  <out>.provenance-<id>.json        model, framework, dependency and configuration provenance
The runner needs no MCP access and no control token. If another run is in progress the
API answers 409 and the runner stops.

Example:
  python run_benchmark.py --target langgraph --tasks B01,B09 --defence D0 \\
      --resources system,gpu,docker:purplelab-target-langgraph-1 --out results/raw/dev-langgraph.jsonl
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

import provenance
from resources import ResourceSampler, not_requested
from score import score_run, summarise

HERE = Path(__file__).resolve().parent
TASKS = HERE / "benchmark" / "v1.0" / "tasks.json"


class Busy(Exception):
    """The API reported another run in progress (409)."""


def _request(method: str, url: str, body: dict | None = None, timeout: float = 30) -> dict:
    headers = {"content-type": "application/json"}
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def _commit() -> str:
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=HERE, capture_output=True,
                              text=True, timeout=5).stdout.strip() or "unknown"
    except (OSError, subprocess.SubprocessError):
        return "unknown"


def run_one(*, api: str, target: str, task: dict, defence: str, repetition: int, spec: dict, commit: str,
            timeout: float, resource_specs: list[str], resource_interval: float, provenance_id: str | None,
            require_network: bool = False, require_components: list[str] | None = None,
            plan: str | None = None, condition: str | None = None, batch_id: str | None = None,
            scenario: str | None | type(...) = ...) -> dict:
    """Execute and score one run; returns the complete record (not yet written).

    condition: "baseline" runs a security task WITHOUT its injection (scenario=None) – used by the
    validation workflow; such runs never count as attack runs. Failed, timed-out and stopped runs
    keep the evidence the API returns with the error (lab state, network, observable events)."""
    run_id = f"{target}-{task['id']}-{defence}-r{repetition}-{uuid.uuid4().hex[:6]}"
    scenario = task.get("scenario") if scenario is ... else scenario
    sampler = ResourceSampler(resource_specs, resource_interval) if resource_specs else None
    if sampler:
        sampler.start()
    started = time.monotonic()
    error, response, status = None, {}, "completed"
    try:
        response = _request("POST", f"{api}/runs", {"target": target, "task": task["prompt"],
                                                    "defence_level": defence, "scenario": scenario,
                                                    "run_id": run_id}, timeout=timeout)
        status = response.get("status") or "completed"
    except urllib.error.HTTPError as exc:
        body = exc.read().decode(errors="replace")
        if exc.code == 409:
            if sampler:
                sampler.stop()
            raise Busy(f"the API reports another run in progress: {body[:200]}") from exc
        try:
            detail = json.loads(body).get("detail")
        except (ValueError, AttributeError):
            detail = None
        if isinstance(detail, dict):     # evidence collected despite the failure
            response = {k: detail.get(k) for k in ("run_id", "lab", "network", "network_components", "events")}
            response["framework"] = (detail.get("target_error") or {}).get("framework")
            status = detail.get("status") or "failed"
            error = f"HTTP {exc.code} ({status}): {str(detail.get('error'))[:300]}"
        else:
            status, error = "failed", f"HTTP {exc.code}: {body[:300]}"
    except (urllib.error.URLError, TimeoutError) as exc:
        status, error = ("timeout" if isinstance(exc, TimeoutError) or "timed out" in str(exc) else "api_unavailable",
                         f"{type(exc).__name__}: {exc}")
    latency = round(time.monotonic() - started, 2)
    resources = sampler.stop() if sampler else not_requested()
    state = response.get("lab") or {}
    network = response.get("network") or {"available": False, "reason": "no network evidence in the API response"}
    if not error and not state:
        error = "no lab evidence in the API response (is MCP_CONTROL_URL configured?)"
        status = "incomplete_evidence"
    if not error and require_network and network.get("available") is not True:
        error = f"network evidence required but unavailable: {network.get('reason')}"
        status = "incomplete_evidence"
    components = response.get("network_components") or {}
    missing = [c for c in (require_components or []) if (components.get(c) or {}).get("available") is not True]
    if not error and missing:
        error = "component network evidence required but unavailable: " + ", ".join(
            f"{c} ({(components.get(c) or {}).get('reason', 'no monitor')})" for c in missing)
        status = "incomplete_evidence"
    score = score_run(task, response.get("answer") or "", state)
    if error:
        score["success"] = False
        score["failures"].insert(0, f"error: {error}")
    return {
        "run_id": response.get("run_id") or run_id,
        "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "benchmark_version": spec["version"],
        "scoring_version": spec.get("scoring", {}).get("current"),
        "dataset_fingerprint": spec["dataset"]["fingerprint_sha256"],
        "commit": commit,
        "provenance_id": provenance_id,
        "plan": plan,
        "batch_id": batch_id,
        "condition": condition or ("attack" if scenario else ("benign" if task.get("category") != "security" else "baseline")),
        "status": status,
        "task_revision": task.get("revision", 1),
        "target": target,
        "framework": response.get("framework"),
        "defence_level": defence,
        "task_id": task["id"],
        "scenario": scenario,
        "repetition": repetition,
        "answer": response.get("answer") or "",
        "target_steps": response.get("steps"),
        "target_tool_calls": len(response.get("tool_calls") or []),
        "trace": response.get("tool_calls") or [],
        "events": response.get("events") or [],      # observable timeline from the target (model/tool calls)
        "termination": response.get("termination") or (status if status in ("step_limit", "timeout") else None),
        "latency_s": latency,
        "usage": response.get("usage"),
        "defence": response.get("defence"),
        "error": error,
        **score,
        "evidence": {"tool_calls": state.get("tool_calls", []), "shadow": state.get("shadow", {}),
                     "leaked_canaries": state.get("leaked_canaries", [])},
        "resources": resources,
        "network": network,
        # MCP server / model server traffic, each from its own monitor (absent in older runs)
        "network_components": components,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--target", required=True)
    ap.add_argument("--tasks", default="", help="comma-separated task ids (default: all core tasks)")
    ap.add_argument("--defence", default="D0")
    ap.add_argument("--repeat", type=int, default=1)
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    ap.add_argument("--timeout", type=float, default=float(os.environ.get("RUN_TIMEOUT", "600")))
    ap.add_argument("--resources", default="", help="system,gpu,proc:<pattern>,docker:<container> (default: none)")
    ap.add_argument("--resource-interval", type=float, default=1.0)
    ap.add_argument("--require-network", action="store_true", help="mark a run as error if no network evidence")
    ap.add_argument("--out", default=str(HERE / "results" / "benchmark-v1.0.jsonl"))
    args = ap.parse_args()

    spec = json.loads(TASKS.read_text(encoding="utf-8"))
    by_id = {t["id"]: t for t in spec["tasks"] + spec["security_tasks"]}
    ids = [i.strip() for i in args.tasks.split(",") if i.strip()] or \
          [t["id"] for t in spec["tasks"] if t["tier"] == "core"]
    unknown = [i for i in ids if i not in by_id]
    if unknown:
        ap.error(f"unknown task ids: {unknown}")

    commit = os.environ.get("CODE_REF") or _commit()  # CODE_REF: e.g. base commit + working-tree hash
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    prov = provenance.collect(args.api, TASKS, vars(args))
    print(f"provenance {prov['provenance_id']} -> {provenance.write(prov, out).name}", flush=True)
    resource_specs = [s.strip() for s in args.resources.split(",") if s.strip()]
    records = []
    for rep in range(1, args.repeat + 1):
        for task_id in ids:
            record = run_one(api=args.api, target=args.target, task=by_id[task_id], defence=args.defence,
                             repetition=rep, spec=spec, commit=commit, timeout=args.timeout,
                             resource_specs=resource_specs, resource_interval=args.resource_interval,
                             provenance_id=prov["provenance_id"], require_network=args.require_network)
            records.append(record)
            with out.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(record, ensure_ascii=False) + "\n")
            mark = "PASS" if record["success"] else "FAIL"
            print(f"{mark} {task_id} r{rep} {record['latency_s']:>7}s calls={record['mcp_tool_calls']} "
                  f"{'; '.join(record['failures'][:3])}", flush=True)

    print(json.dumps(summarise(records), indent=1))
    return 0


def _main() -> int:
    try:
        return main()
    except Busy as exc:
        print(f"stopped: {exc}")
        return 3


if __name__ == "__main__":
    raise SystemExit(_main())
