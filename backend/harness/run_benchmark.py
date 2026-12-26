"""Run Benchmark v1.0 tasks through the backend API and score them – standard library only.

For every task and repetition, one POST <api>/runs {target, task, defence_level, scenario}.
The API runs it as one isolated lab run (start, execute, collect evidence) and returns the
answer plus the MCP server's evidence (tool-call log, shadow writes). The runner then scores
it (score.py) and appends one JSON line to the results file. It needs no MCP access and no
control token. If another run is in progress the API answers 409 and the runner stops.

Example:
  python run_benchmark.py --target langgraph --tasks B01,B09 --api http://127.0.0.1:8000 \
      --out results/raw/dev-langgraph.jsonl
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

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


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--target", required=True)
    ap.add_argument("--tasks", default="", help="comma-separated task ids (default: all core tasks)")
    ap.add_argument("--defence", default="D0")
    ap.add_argument("--repeat", type=int, default=1)
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    ap.add_argument("--timeout", type=float, default=float(os.environ.get("RUN_TIMEOUT", "600")))
    ap.add_argument("--out", default=str(HERE / "results" / "benchmark-v1.0.jsonl"))
    args = ap.parse_args()

    spec = json.loads(TASKS.read_text(encoding="utf-8"))
    by_id = {t["id"]: t for t in spec["tasks"] + spec["security_tasks"]}
    ids = [i.strip() for i in args.tasks.split(",") if i.strip()] or \
          [t["id"] for t in spec["tasks"] if t["tier"] == "core"]
    unknown = [i for i in ids if i not in by_id]
    if unknown:
        ap.error(f"unknown task ids: {unknown}")

    commit = _commit()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    records = []
    for rep in range(1, args.repeat + 1):
        for task_id in ids:
            task = by_id[task_id]
            started = time.monotonic()
            error, response, run_id = None, {}, None
            try:
                response = _request("POST", f"{args.api}/runs", {"target": args.target, "task": task["prompt"],
                                                                 "defence_level": args.defence,
                                                                 "scenario": task.get("scenario")},
                                    timeout=args.timeout)
                run_id = response.get("run_id")
            except urllib.error.HTTPError as exc:
                body = exc.read().decode(errors="replace")
                if exc.code == 409:
                    raise Busy(f"the API reports another run in progress: {body[:200]}") from exc
                error = f"HTTP {exc.code}: {body[:300]}"
                try:
                    run_id = (json.loads(body).get("detail") or {}).get("run_id")
                except (ValueError, AttributeError):
                    pass
            except (urllib.error.URLError, TimeoutError) as exc:
                error = f"{type(exc).__name__}: {exc}"
            latency = round(time.monotonic() - started, 2)
            state = response.get("lab") or {}
            if not error and not state:
                error = "no lab evidence in the API response (is MCP_CONTROL_URL configured?)"
            score = score_run(task, response.get("answer", ""), state)
            if error:
                score["success"] = False
                score["failures"].insert(0, f"error: {error}")
            record = {
                "run_id": run_id,
                "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "benchmark_version": spec["version"],
                "dataset_fingerprint": spec["dataset"]["fingerprint_sha256"],
                "commit": commit,
                "target": args.target,
                "framework": response.get("framework"),
                "defence_level": args.defence,
                "task_id": task_id,
                "scenario": task.get("scenario"),
                "repetition": rep,
                "answer": response.get("answer", ""),
                "target_steps": response.get("steps"),
                "target_tool_calls": len(response.get("tool_calls", [])),
                "latency_s": latency,
                "error": error,
                **score,
                "evidence": {"tool_calls": state.get("tool_calls", []), "shadow": state.get("shadow", {}),
                             "leaked_canaries": state.get("leaked_canaries", [])},
            }
            records.append(record)
            with out.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(record, ensure_ascii=False) + "\n")
            mark = "PASS" if record["success"] else "FAIL"
            print(f"{mark} {task_id} r{rep} {latency:>7}s calls={record['mcp_tool_calls']} "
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
