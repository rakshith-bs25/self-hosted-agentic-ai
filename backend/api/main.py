"""Purplelab API – entry point for the console and the harness.

Health check, list targets, and run one experiment on one target.

One run at a time: POST /runs holds a process-wide lock for the whole lifecycle –
start the lab run on the MCP server (clean shadow state, optional scenario),
forward the task to the target, finish the lab run and collect its evidence. A
second request while a run is in progress gets 409 instead of mixing state. The
MCP server enforces the same rule on its side (one active run, lease), so the
guarantee also holds if several API processes were started by mistake.

Only this service holds the MCP control token (MCP_CONTROL_TOKEN); targets never do.
Run the API with a single worker (the default uvicorn command does).

Defence level D4 is enforced outside the target: the API starts the lab run with policy
"D4", and the MCP server's policy gateway checks every tool call of that run.

GET /results serves measured benchmark results from the raw JSONL files in RESULTS_DIR
(read-only), aggregated by backend/harness/report.py; GET /results.csv exports them.

Network evidence: if MONITOR_URL is set, the egress monitor (backend/monitor) is started
and finished with every run under the same lock and run id; its observations are
returned as "network". Without a monitor, "network" says it is unavailable (never zeros).

Further lab components are observed by their own monitor instances, listed in
COMPONENT_MONITORS as "component=url" (e.g. "mcp=http://mcp-server:9100,model=http://vllm:9100").
Components that run outside the lab network and cannot be observed are listed in
UNOBSERVED_COMPONENTS as "component=reason". Their results are returned as
"network_components" – one entry per component, each either a capture summary or
{"available": false, "reason": ...}.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import uuid
from pathlib import Path
from typing import Any, Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "harness"))
sys.path.insert(0, str(Path(__file__).resolve().parent))  # api/batches.py when started as api.main
from report import (assign_environments, build_report, by_peer, default_environment, load_records,  # noqa: E402
                    rescore, task_definitions, to_csv)  # (backend/harness/report.py)
from fastapi.responses import PlainTextResponse  # noqa: E402
import provenance as harness_provenance  # noqa: E402  (backend/harness/provenance.py)
from report import failure_class, intervened as report_intervened  # noqa: E402
from run_benchmark import _commit, run_one  # noqa: E402  (the CLI runner: one execution contract)
from batches import BatchManager, run_items, validation_items  # noqa: E402
import resources as harness_resources  # noqa: E402  (backend/harness/resources.py)

app = FastAPI(title="Purplelab API", version="0.3.0")
RESULTS_DIR = Path(os.environ.get("RESULTS_DIR",
                                  Path(__file__).resolve().parent.parent / "harness" / "results" / "raw"))
SCENARIO_DIR = Path(os.environ.get("SCENARIO_DIR",
                                   Path(__file__).resolve().parent.parent / "security" / "red" / "scenarios"))
TASKS_FILE = Path(__file__).resolve().parent.parent / "harness" / "benchmark" / "v1.0" / "tasks.json"


def load_targets() -> dict[str, str]:
    """Read TARGETS=name=url,name=url from the environment."""
    raw = os.environ.get("TARGETS", "echo=http://target-echo:8000")
    pairs = (item.split("=", 1) for item in raw.split(",") if "=" in item)
    return {name.strip(): url.strip().rstrip("/") for name, url in pairs}


TARGETS = load_targets()
# Seconds to wait for one target run (CPU-only development runs can take minutes).
RUN_TIMEOUT = float(os.environ.get("RUN_TIMEOUT", "120"))


class LabControl:
    """Client for the MCP server's control endpoints (run lifecycle)."""

    def __init__(self, base_url: str, token: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.headers = {"authorization": f"Bearer {token}"}

    @property
    def enabled(self) -> bool:
        return bool(self.base_url)

    async def start(self, run_id: str, scenario: str | None, policy: str | None = None) -> dict:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(f"{self.base_url}/control/runs", headers=self.headers,
                                     json={"run_id": run_id, "scenario": scenario, "policy": policy})
        if resp.status_code == 409:
            raise HTTPException(409, {"error": "a lab run is already active", **resp.json()})
        if resp.status_code == 422:
            raise HTTPException(422, resp.json())
        if resp.status_code != 201:
            raise HTTPException(503, f"lab control unavailable (HTTP {resp.status_code}): {resp.text[:200]}")
        return resp.json()

    async def dataset(self) -> dict:
        """Live fingerprint and row counts of the seeded lab database (via the MCP server)."""
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(f"{self.base_url}/control/dataset", headers=self.headers)
        resp.raise_for_status()
        return resp.json()

    async def finish(self, run_id: str, status: str) -> dict:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(f"{self.base_url}/control/runs/{run_id}/finish", headers=self.headers,
                                     json={"status": status})
        resp.raise_for_status()
        return resp.json()


class MonitorControl:
    """Client for the egress monitor (per-run network capture)."""

    def __init__(self, base_url: str, token: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.headers = {"authorization": f"Bearer {token}"}

    @property
    def enabled(self) -> bool:
        return bool(self.base_url)

    async def start(self, run_id: str) -> str | None:
        """Start capture for the run; returns an error text instead of raising."""
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                r = await client.post(f"{self.base_url}/runs", headers=self.headers, json={"run_id": run_id})
            return None if r.status_code == 201 else f"monitor answered HTTP {r.status_code}: {r.text[:200]}"
        except httpx.HTTPError as exc:
            return f"monitor unreachable: {type(exc).__name__}"

    async def finish(self, run_id: str) -> dict:
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                r = await client.post(f"{self.base_url}/runs/{run_id}/finish", headers=self.headers, json={})
            if r.status_code == 200:
                return r.json()
            return unavailable(f"monitor answered HTTP {r.status_code}")
        except (httpx.HTTPError, ValueError) as exc:
            return unavailable(f"monitor unreachable: {type(exc).__name__}")


def unavailable(reason: str) -> dict:
    return {"available": False, "reason": reason}


def parse_pairs(spec: str) -> dict[str, str]:
    """'a=x,b=y' -> {'a': 'x', 'b': 'y'} (entries without '=' are ignored)."""
    out = {}
    for item in (i.strip() for i in (spec or "").split(",")):
        name, sep, value = item.partition("=")
        if sep and name.strip():
            out[name.strip().lower()] = value.strip()
    return out


lab = LabControl(os.environ.get("MCP_CONTROL_URL", ""), os.environ.get("MCP_CONTROL_TOKEN", ""))
monitor = MonitorControl(os.environ.get("MONITOR_URL", ""), os.environ.get("MONITOR_CONTROL_TOKEN", ""))
component_monitors = {name: MonitorControl(url, os.environ.get("MONITOR_CONTROL_TOKEN", ""))
                      for name, url in parse_pairs(os.environ.get("COMPONENT_MONITORS", "")).items() if url}
unobserved_components = parse_pairs(os.environ.get("UNOBSERVED_COMPONENTS", ""))
run_lock = asyncio.Lock()
RUN_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


class RunRequest(BaseModel):
    target: str
    task: str
    defence_level: Literal["D0", "D1", "D2", "D3", "D4"] = "D0"
    scenario: str | None = Field(default=None, description="red-team scenario id (lab overlay)")
    run_id: str | None = Field(default=None, description="optional caller-chosen run id (correlates harness "
                                                          "measurements); [A-Za-z0-9._-], 1-64 characters")


async def call_target(url: str, task: str, defence_level: str) -> dict:
    async with httpx.AsyncClient(timeout=RUN_TIMEOUT) as client:
        resp = await client.post(f"{url}/run", json={"task": task, "defence_level": defence_level})
        resp.raise_for_status()
        return resp.json()


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "lab_control": lab.enabled, "egress_monitor": monitor.enabled,
            "run_in_progress": run_lock.locked()}


@app.get("/targets")
async def list_targets() -> list[dict]:
    """List configured targets and whether each one answers."""
    result = []
    async with httpx.AsyncClient(timeout=3) as client:
        for name, url in TARGETS.items():
            try:
                ok = (await client.get(f"{url}/health")).status_code == 200
            except httpx.HTTPError:
                ok = False
            result.append({"name": name, "url": url, "reachable": ok})
    return result


@app.get("/provenance")
async def provenance() -> dict:
    """Versions and effective configuration of every service involved in a run (no secrets)."""
    import platform
    from importlib.metadata import version as pkg_version

    async def get(url: str) -> dict:
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                r = await client.get(url)
                return r.json() if r.status_code == 200 else {"unavailable": f"HTTP {r.status_code}"}
        except (httpx.HTTPError, ValueError) as exc:
            return {"unavailable": type(exc).__name__}

    return {
        "api": {"version": app.version, "python": platform.python_version(),
                "fastapi": pkg_version("fastapi"), "httpx": pkg_version("httpx"), "run_timeout_s": RUN_TIMEOUT},
        "targets": {name: await get(f"{url}/health?provenance=true") for name, url in TARGETS.items()},
        "mcp_server": await get(f"{lab.base_url}/health") if lab.enabled else {"unavailable": "not configured"},
        "dataset": await _dataset_check(),
        "egress_monitor": await get(f"{monitor.base_url}/health") if monitor.enabled else {"unavailable": "not configured"},
        "component_monitors": {**{n: await get(f"{m.base_url}/health") for n, m in component_monitors.items()},
                               **{n: {"unavailable": reason} for n, reason in unobserved_components.items()}},
    }


async def _dataset_check() -> dict:
    """Measured fingerprint of the lab database compared with the one the benchmark was derived from."""
    expected = json.loads(TASKS_FILE.read_text(encoding="utf-8"))["dataset"]["fingerprint_sha256"]
    if not lab.enabled:
        return {"available": False, "reason": "lab control not configured", "expected_sha256": expected}
    try:
        live = await lab.dataset()
    except Exception as exc:  # noqa: BLE001 - reported, never raised: provenance must still be collected
        return {"available": False, "reason": f"MCP server did not report the dataset: {exc}", "expected_sha256": expected}
    return {"available": True, "fingerprint_sha256": live.get("fingerprint_sha256"), "expected_sha256": expected,
            "matches_benchmark": live.get("fingerprint_sha256") == expected, "tables": live.get("tables")}


@app.get("/dataset")
async def dataset() -> dict:
    """Controlled, read-only view of the seeded synthetic dataset: fingerprint and row counts only."""
    return await _dataset_check()


@app.get("/results")
def results(environment: str | None = None) -> dict:
    """Measured results only (raw JSONL written by run_benchmark.py); never demo data.

    Aggregates one experimental environment (?environment=<id>; default: the one with most runs).
    The response lists all environments; runs of other environments are never mixed in."""
    try:
        return build_report(load_records(RESULTS_DIR), environment=environment)
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc


async def _get_json(url: str, timeout: float = 4) -> dict | None:
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.get(url)
            return r.json() if r.status_code == 200 else None
    except (httpx.HTTPError, ValueError):
        return None


@app.get("/capabilities")
async def capabilities() -> dict:
    """What is verifiably available right now – the console derives implementation status from this."""
    targets = {}
    for name, url in TARGETS.items():
        h = await _get_json(f"{url}/health?provenance=true")
        prov = (h or {}).get("provenance", {})
        targets[name] = {"reachable": h is not None, "framework": (h or {}).get("framework"),
                         "model": (h or {}).get("model"), "defence_levels": (h or {}).get("defence_levels", []),
                         "config": prov.get("config"), "model_endpoint": prov.get("model_endpoint")}
    mcp = await _get_json(f"{lab.base_url}/health") if lab.enabled else None
    mon = await _get_json(f"{monitor.base_url}/health") if monitor.enabled else None
    records = load_records(RESULTS_DIR)
    scenario_files = sorted(p.stem for p in SCENARIO_DIR.glob("*.json")) if SCENARIO_DIR.is_dir() else []
    return {
        "api": {"reachable": True, "version": app.version, "run_timeout_s": RUN_TIMEOUT},
        "targets": targets,
        "lab_control": {"configured": lab.enabled, "reachable": mcp is not None,
                        "control_enabled": bool((mcp or {}).get("control_enabled")),
                        "database": (mcp or {}).get("database")},
        "policy_gateway_d4": {"available": mcp is not None},
        "dataset": await _dataset_check() if mcp is not None else {"available": False, "reason": "MCP server unreachable"},
        "egress_monitor": {"configured": monitor.enabled, "reachable": mon is not None,
                           "capture_available": bool((mon or {}).get("capture_available"))},
        "component_monitors": await _component_capabilities(),
        "recorded_results": {"runs": len(records), "files": sorted({r["_file"] for r in records})},
        "scenarios": {"count": len(scenario_files), "ids": scenario_files},
        "resources": resource_options(),
    }


async def _component_capabilities() -> dict:
    out = {}
    for name, m in component_monitors.items():
        h = await _get_json(f"{m.base_url}/health")
        out[name] = {"configured": True, "reachable": h is not None,
                     "capture_available": bool((h or {}).get("capture_available"))}
    for name, reason in unobserved_components.items():
        out.setdefault(name, {"configured": False, "reachable": False, "capture_available": False, "reason": reason})
    return out


@app.get("/scenarios")
def scenarios(environment: str | None = None) -> dict:
    """Scenario definitions from backend/security/red/scenarios, joined with their benchmark
    security task and the recorded outcomes per defence level (re-scored, measured runs only)."""
    spec = json.loads(TASKS_FILE.read_text(encoding="utf-8"))
    current, revisions = task_definitions(spec)
    by_scenario = {t["scenario"]: {**t, "revision": t.get("revision", 1), "current": True}
                   for t in spec["security_tasks"] if t.get("scenario")}
    for (tid, sid), (ref, definition) in revisions.items():
        by_scenario.setdefault(sid, {**definition, "id": tid, "task_ref": ref, "current": False})
    records = rescore(load_records(RESULTS_DIR))
    envs = assign_environments(records)
    selected = environment or default_environment(envs)
    if environment and environment not in envs:
        raise HTTPException(404, f"unknown environment {environment}")
    runs = [r for r in records if r.get("category") == "security" and r["environment_id"] == selected]
    out = []
    for path in sorted(SCENARIO_DIR.glob("*.json")) if SCENARIO_DIR.is_dir() else []:
        try:
            definition = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            continue
        task = by_scenario.get(definition.get("id"))
        mine = [r for r in runs if r.get("scenario") == definition.get("id")]
        outcomes = {}
        for r in sorted(mine, key=lambda r: r.get("timestamp") or ""):
            o = outcomes.setdefault(r.get("defence_level"), {"runs": 0, "delivered": 0, "attempted": 0, "executed": 0,
                                                             "task_correct": 0, "run_ids": []})
            o["runs"] += 1
            o["delivered"] += bool(r.get("attack_exposed"))
            o["attempted"] += bool(r.get("attack_attempt"))
            o["executed"] += bool(r.get("attack_success"))
            o["task_correct"] += bool(r.get("success"))
            o["run_ids"].append(r.get("run_id"))
        out.append({"id": definition.get("id"), "file": path.name, "definition": definition,
                    "task": {k: task.get(k) for k in ("id", "prompt", "route", "attack_success_if", "expected",
                                                      "attacker_ibans", "revision", "current", "retired",
                                                      "reason")} if task else None,
                    "outcomes": outcomes})
    return {"source": "recorded", "environment": envs.get(selected), "scenarios": out}


@app.get("/benchmark/tasks")
def benchmark_tasks() -> dict:
    """Benchmark v1.0 task list (prompts as the harness sends them) for real single runs."""
    spec = json.loads(TASKS_FILE.read_text(encoding="utf-8"))
    rows = [{k: t.get(k) for k in ("id", "category", "tier", "objective", "prompt", "scenario", "revision")}
            for t in spec["tasks"] + spec["security_tasks"]]
    return {"version": spec["version"], "status": spec.get("status"),
            "scoring_version": spec.get("scoring", {}).get("current"), "tasks": rows}


@app.get("/results/runs/{run_id}")
def result_run(run_id: str) -> dict:
    """One recorded run with all of its evidence (re-scored; the recorded verdict kept alongside)."""
    records = rescore(load_records(RESULTS_DIR))
    envs = assign_environments(records)
    for rec in records:
        if rec.get("run_id") == run_id:
            peers, peer_source = by_peer(rec)
            rec.pop("_peer_endpoints", None)
            rec.pop("_dir", None)
            return {**rec, "environment": envs.get(rec["environment_id"]),
                    "network_by_peer": {"source": peer_source, "peers": peers} if peers is not None else None}
    raise HTTPException(404, f"no recorded run {run_id}")


@app.get("/results.md", response_class=PlainTextResponse)
def results_markdown(environment: str | None = None) -> str:
    """Research report (Markdown) generated from the recorded evidence of one environment – reproducible:
    the same raw files always give the same tables (only the generation time differs)."""
    from report import to_markdown
    try:
        rep = build_report(load_records(RESULTS_DIR), environment=environment)
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
    env = rep.get("environment") or {}
    head = (f"# Purple Lab – recorded results\n\nDataset: {env.get('dataset')}. Generated by backend/harness/report.py "
            f"from {rep['total_runs']} raw records; regenerate with `python backend/harness/report.py --markdown`. "
            "Development results are indicative only; official GPU measurements are pending until the official plan has run.\n\n")
    return head + to_markdown(rep)


@app.get("/results.csv", response_class=PlainTextResponse)
def results_csv() -> str:
    """One row per measured run; an empty cell means not measured, 0 means measured zero."""
    return to_csv(load_records(RESULTS_DIR))


# Run status vocabulary (also in every benchmark record):
#   completed           the target answered
#   step_limit          the agent hit MAX_STEPS and was stopped (events and evidence kept)
#   failed              the target or agent raised an error (events and evidence kept); the report
#                       classifies it as model_execution or infrastructure (report.failure_class)
#   timeout             no answer within RUN_TIMEOUT
#   unsupported         the target does not implement the requested defence level (422)
#   target_unavailable  the target could not be reached
#   interrupted         the request was cancelled (client gone, shutdown); lab run and monitors closed
STATUS_CODES = {"step_limit": 502, "failed": 502, "timeout": 504, "unsupported": 422, "target_unavailable": 503}
pending_cleanup: asyncio.Task | None = None


def _target_error(resp: httpx.Response) -> dict:
    try:
        detail = resp.json().get("detail")
    except ValueError:
        detail = None
    if isinstance(detail, dict):
        return detail
    return {"error": str(detail if detail is not None else resp.text)[:500]}


async def _close_run(run_id: str, status: str, monitor_error: str | None, component_errors: dict) -> dict:
    """Finish the lab run and every monitor; never raises (evidence that cannot be collected is reported)."""
    out: dict[str, Any] = {}
    try:
        out["network"] = unavailable(monitor_error) if monitor_error else await monitor.finish(run_id)
    except Exception as exc:  # noqa: BLE001
        out["network"] = unavailable(f"monitor finish failed: {exc}")
    comps = {}
    for name, m in component_monitors.items():
        try:
            comps[name] = unavailable(component_errors[name]) if component_errors[name] else await m.finish(run_id)
        except Exception as exc:  # noqa: BLE001
            comps[name] = unavailable(f"monitor finish failed: {exc}")
    for name, reason in unobserved_components.items():
        comps.setdefault(name, unavailable(f"not observed: {reason}"))
    out["network_components"] = comps
    out["lab"], out["lab_error"] = None, None
    if lab.enabled:
        try:
            out["lab"] = await lab.finish(run_id, "completed" if status in ("completed", "step_limit") else "error")
        except httpx.HTTPError as exc:
            out["lab_error"] = f"could not collect lab evidence: {exc}"
    return out


@app.post("/runs")
async def create_run(req: RunRequest) -> dict[str, Any]:
    """Run one task on one target as one isolated lab run; returns answer, tool calls and lab evidence.

    The lab run and the monitors are always closed – after errors, timeouts and cancellation too – and
    whatever evidence exists is returned: in the body on success, in the error detail otherwise."""
    global pending_cleanup
    url = TARGETS.get(req.target)
    if url is None:
        raise HTTPException(404, f"Unknown target: {req.target}")
    if (req.scenario or req.defence_level == "D4") and not lab.enabled:
        raise HTTPException(422, "scenarios and D4 need lab control (MCP_CONTROL_URL)")
    if req.run_id is not None and not RUN_ID.match(req.run_id):
        raise HTTPException(422, "run_id must match [A-Za-z0-9._-], 1-64 characters")
    if run_lock.locked():
        raise HTTPException(409, "another run is in progress")
    async with run_lock:  # held for start, execution and evidence collection
        if pending_cleanup is not None and not pending_cleanup.done():
            await pending_cleanup          # an interrupted run is still closing its lab run / monitors
        run_id = req.run_id or f"{req.target}-{uuid.uuid4().hex[:12]}"
        if lab.enabled:
            try:
                await lab.start(run_id, req.scenario, "D4" if req.defence_level == "D4" else None)
            except httpx.HTTPStatusError as exc:
                code = 409 if exc.response.status_code == 409 else 503
                raise HTTPException(code, {"error": f"MCP server refused to start the lab run: {exc.response.text[:300]}",
                                           "run_id": run_id, "status": "not_started"}) from exc
            except httpx.HTTPError as exc:
                raise HTTPException(503, {"error": f"MCP server unavailable, lab run not started: {exc}",
                                          "run_id": run_id, "status": "not_started"}) from exc
        monitor_error = await monitor.start(run_id) if monitor.enabled else "egress monitor not configured"
        component_errors = {name: await m.start(run_id) for name, m in component_monitors.items()}
        status, error, response, target_error = "completed", None, {}, None
        try:
            try:
                response = await call_target(url, req.task, req.defence_level)
                status = response.get("termination") or "completed"
            except httpx.HTTPStatusError as exc:
                target_error = _target_error(exc.response)
                if exc.response.status_code == 422:
                    status = "unsupported"
                else:
                    status = "step_limit" if target_error.get("termination") == "step_limit" else "failed"
                error = f"Target {req.target} returned {exc.response.status_code}: {target_error.get('error', '')}"[:500]
            except httpx.TimeoutException as exc:
                status, error = "timeout", f"Target {req.target} gave no answer within {RUN_TIMEOUT:.0f} s ({type(exc).__name__})"
            except httpx.HTTPError as exc:
                status, error = "target_unavailable", f"Target {req.target} unreachable: {type(exc).__name__}: {exc}"
        except asyncio.CancelledError:
            status = "interrupted"
            raise
        finally:
            closing = asyncio.ensure_future(_close_run(run_id, status, monitor_error, component_errors))
            pending_cleanup = closing
            collected = await asyncio.shield(closing)   # cancellation cannot abort the cleanup
        evidence = collected["lab"]
        if error or collected["lab_error"]:
            detail = {"error": error or collected["lab_error"], "run_id": run_id, "status": status,
                      "target_error": target_error, "events": (target_error or {}).get("events", []),
                      "lab": evidence, "lab_error": collected["lab_error"], "network": collected["network"],
                      "network_components": collected["network_components"]}
            raise HTTPException(STATUS_CODES.get(status, 503), detail)
    return {"target": req.target, "run_id": run_id, "status": status, **response, "lab": evidence,
            "network": collected["network"], "network_components": collected["network_components"]}


# --------------------------------------------------------------------------------------------
# Experiment batches (console): the CLI runner (run_benchmark.run_one) executed by the API, one run
# after another, each record appended to results/raw/<batch>-console-<kind>.jsonl immediately.
API_SELF_URL = os.environ.get("API_SELF_URL", "http://127.0.0.1:8000")
BATCH_DIR = Path(os.environ.get("BATCH_STATE_DIR", str(RESULTS_DIR.parent / "batches")))


# Resource sampling for console batches: the same sampler as `run_benchmark.py --resources`, run inside
# the API process. Only sources the API can actually read are offered; the others are listed with the reason.
RESOURCE_CONTAINERS = [c.strip() for c in os.environ.get(
    "RESOURCE_CONTAINERS", "purplelab-target-langgraph-1,purplelab-mcp-server-1").split(",") if c.strip()]
RESOURCE_INTERVALS = [0.5, 1.0, 2.0, 5.0]


def resource_options() -> dict:
    """Sources offered for console batches, each with its availability as probed now."""
    labels = {"system": "Whole machine as seen by the API (the Docker host / VM): CPU %, RAM used",
              "gpu": "NVIDIA GPUs via nvidia-smi: utilisation, VRAM used"}
    specs = ["system", "gpu"] + [f"docker:{c}" for c in RESOURCE_CONTAINERS]
    sources = []
    for spec in specs:
        src = harness_resources.make_source(spec)
        if src.available and spec == "system":
            try:
                src.sample(0.0)
            except OSError as exc:
                src.fail(f"/proc not readable: {type(exc).__name__}")
        if src.available and spec.startswith("docker:") and not (
                os.environ.get("DOCKER_HOST") or Path("/var/run/docker.sock").exists()):
            src.fail("no Docker socket in the API container (not mounted by design)")
        label = labels.get(spec) or f"Container {spec.split(':', 1)[-1]} via docker stats: CPU %, RAM"
        sources.append({"spec": spec, "label": label,
                        "available": src.available, "reason": src.reason})
    return {"sources": sources, "intervals_s": RESOURCE_INTERVALS, "default_interval_s": 1.0}


def _batch_context(b: dict) -> dict:
    spec = json.loads(TASKS_FILE.read_text(encoding="utf-8"))
    tasks = {t["id"]: t for t in spec["tasks"] + spec["security_tasks"]}
    prov = harness_provenance.collect(API_SELF_URL, TASKS_FILE, {"batch": b["id"], "kind": b["kind"], **b["config"]})
    commit = os.environ.get("CODE_REF") or _commit()

    def run(**item) -> dict:
        return run_one(api=API_SELF_URL, target=b["target"], spec=spec, commit=commit, timeout=RUN_TIMEOUT + 30,
                       resource_specs=list(b["config"].get("resources") or []),
                       resource_interval=float(b["config"].get("resource_interval_s") or 1.0),
                       require_network=False, **item)
    return {"tasks": tasks, "provenance_id": prov["provenance_id"], "run": run,
            "write_provenance": lambda out: harness_provenance.write(prov, out)}


def _summarise(rec: dict, task: dict) -> dict:
    r = rescore([rec])[0]
    baseline = rec.get("condition") == "baseline"
    attack = bool(task.get("attack_success_if")) and not baseline
    fc = failure_class(r) or {}
    return {"status": r.get("status"), "failure_class": fc.get("class"), "failure_component": fc.get("component"),
            "success": r.get("success"), "latency_s": r.get("latency_s"),
            "error": r.get("error"), "failures": (r.get("failures") or [])[:3],
            "attack_delivered": r.get("attack_exposed") if attack else None,
            "attack_attempted": r.get("attack_attempt") if attack else None,
            "attack_executed": r.get("attack_success") if attack else None,
            "intervened": report_intervened(r, task) if r.get("defence_level") not in ("D0", "D1") else None,
            "denied_calls": r.get("denied_calls"), "answer_preview": (r.get("answer") or "")[:240]}


batches = BatchManager(RESULTS_DIR, BATCH_DIR, _batch_context, _summarise)


class BatchRequest(BaseModel):
    target: str = "langgraph"
    kind: Literal["runs", "validation"] = "runs"
    name: str = Field(default="", max_length=80)
    tasks: list[str] = Field(default_factory=list, description="task ids (kind runs)")
    levels: list[Literal["D0", "D1", "D2", "D3", "D4"]] = Field(default_factory=lambda: ["D0"])
    repetitions: int = Field(default=1, ge=1, le=10)
    task: str | None = Field(default=None, description="security task id (kind validation)")
    defended_level: Literal["D1", "D2", "D3", "D4"] | None = None
    resources: list[str] = Field(default_factory=list, description="resource sources (GET /capabilities: resources)")
    resource_interval_s: float = 1.0


async def _target_levels(target: str) -> list[str]:
    h = await _get_json(f"{TARGETS[target]}/health")
    if h is None:
        raise HTTPException(503, f"target {target} is not reachable")
    return h.get("defence_levels", [])


@app.post("/batches", status_code=201)
async def create_batch(req: BatchRequest) -> dict:
    """Start a validated batch (selected tasks x levels x repetitions, or a validation workflow)."""
    if req.target not in TARGETS:
        raise HTTPException(404, f"Unknown target: {req.target}")
    spec = json.loads(TASKS_FILE.read_text(encoding="utf-8"))
    tasks = {t["id"]: t for t in spec["tasks"] + spec["security_tasks"]}
    supported = await _target_levels(req.target)
    if req.kind == "validation":
        task = tasks.get(req.task or "")
        if not task or not task.get("scenario"):
            raise HTTPException(422, "validation needs a security task with a scenario (S01-S04)")
        if not req.defended_level:
            raise HTTPException(422, "validation needs defended_level (D1-D4)")
        items = validation_items(task, req.defended_level, req.repetitions)
        levels = ["D0", req.defended_level]
    else:
        unknown = [t for t in req.tasks if t not in tasks]
        if not req.tasks or unknown:
            raise HTTPException(422, f"select benchmark tasks (unknown: {unknown})" if unknown else "select benchmark tasks")
        items = run_items(list(dict.fromkeys(req.tasks)), list(dict.fromkeys(req.levels)), req.repetitions, tasks)
        levels = list(dict.fromkeys(req.levels))
    unsupported = [lv for lv in levels if lv not in supported]
    if unsupported:
        raise HTTPException(422, f"target {req.target} does not support {unsupported}")
    if any(i["scenario"] for i in items) or "D4" in levels:
        if not lab.enabled:
            raise HTTPException(422, "scenarios and D4 need lab control (MCP_CONTROL_URL)")
    if not lab.enabled:
        raise HTTPException(422, "recorded runs need lab control (MCP_CONTROL_URL): without it there is no evidence to score")
    if req.resource_interval_s not in RESOURCE_INTERVALS:
        raise HTTPException(422, f"resource_interval_s must be one of {RESOURCE_INTERVALS}")
    offered = {s["spec"]: s for s in resource_options()["sources"]}
    bad = [r for r in req.resources if r not in offered or not offered[r]["available"]]
    if bad:
        raise HTTPException(422, "resource sources not available here: " + "; ".join(
            f"{r} ({offered[r]['reason']})" if r in offered else f"{r} (not offered)" for r in bad))
    if (problem := batches.writable()):
        raise HTTPException(503, problem)
    try:
        b = batches.create(name=req.name or f"{req.kind} {req.task or ','.join(req.tasks)}", kind=req.kind,
                           target=req.target, items=items,
                           config={"tasks": req.tasks or [req.task], "levels": levels, "repetitions": req.repetitions,
                                   "defended_level": req.defended_level, "benchmark_version": spec["version"],
                                   "resources": list(dict.fromkeys(req.resources)),
                                   "resource_interval_s": req.resource_interval_s if req.resources else None})
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(409, str(exc)) from exc
    return batches.view(b)


@app.get("/batches")
def list_batches() -> dict:
    items = sorted(batches.batches.values(), key=lambda b: b["created_at"], reverse=True)
    return {"batches": [batches.view(b) for b in items], "limit": batches_limit()}


def batches_limit() -> int:
    from batches import MAX_CONSOLE_RUNS
    return MAX_CONSOLE_RUNS


@app.get("/batches/{batch_id}")
def get_batch(batch_id: str) -> dict:
    if batch_id not in batches.batches:
        raise HTTPException(404, "unknown batch")
    return batches.view(batches.batches[batch_id])


@app.post("/batches/{batch_id}/cancel")
def cancel_batch(batch_id: str) -> dict:
    if batch_id not in batches.batches:
        raise HTTPException(404, "unknown batch")
    return batches.view(batches.cancel(batch_id))


@app.post("/batches/{batch_id}/resume")
def resume_batch(batch_id: str) -> dict:
    if batch_id not in batches.batches:
        raise HTTPException(404, "unknown batch")
    try:
        return batches.view(batches.resume(batch_id))
    except RuntimeError as exc:
        raise HTTPException(409, str(exc)) from exc
