"""Aggregate raw benchmark runs (JSONL from run_benchmark.py) into a results report.

Used by the API (GET /results), and from the command line for the docs:
  python report.py results/raw                 # JSON to stdout
  python report.py results/raw --markdown      # Markdown tables

Only measured runs are counted: nothing here invents or interpolates values.
Utility under a defence is compared with D0 on the same tasks ("matched"), so a
defence is never credited or blamed for a different task mix.

Re-scoring: every run is scored again from its stored evidence (answer, MCP tool
log, shadow state) with the current tasks.json, so all levels are judged by the
same rules. The verdict recorded at run time is kept as `success_recorded`, with
the scoring version that produced it (`scoring_version_recorded`, from the record
or inferred from its timestamp); runs that ended in an error stay failures.

Measurements (usage, resources, network) are flattened by `measurements()`. A
value of None means "not measured" and is written as an empty CSV cell; 0 is a
measured zero.

Experimental environments: every run belongs to one environment – framework, model,
model runtime, accelerator, deployment, host and agent configuration – taken from its
provenance file (`provenance_id`) or, for runs recorded before provenance existed, from
results/environments.json. All comparisons in a report are computed within ONE
environment (default: the one with most runs); runs from other environments are listed
but never mixed in. Runs whose environment is not recorded are never compared.

Task revisions: a task may list earlier definitions under "revisions". A run is matched
to the revision whose scenario it used, scored with that definition and grouped as
"<id>@r<n>" (e.g. S04@r1), so revised and original tasks are never pooled.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import statistics
from collections import defaultdict
from datetime import datetime, timezone
import hashlib
from pathlib import Path
from urllib.parse import urlsplit

from score import score_run, wilson

LEVELS = ["D0", "D1", "D2", "D3", "D4"]
TASKS_FILE = Path(__file__).resolve().parent / "benchmark" / "v1.0" / "tasks.json"
ENV_FILE = Path(__file__).resolve().parent / "results" / "environments.json"
# what must be equal for two runs to be compared
ENV_KEYS = ["dataset", "framework", "model", "runtime", "accelerator", "deployment", "host", "temperature",
            "max_steps", "guard_model"]
VALID_STATUS = ("completed", "step_limit")     # outcomes of the agent; anything else is an infrastructure failure


def record_status(rec: dict) -> str:
    """completed | step_limit | failed | timeout | unsupported | target_unavailable | interrupted |
    incomplete_evidence | api_unavailable. Records written before the status field: completed unless
    they carry an error (no recorded run has one)."""
    return rec.get("status") or ("failed" if rec.get("error") else "completed")


def is_valid(rec: dict) -> bool:
    return record_status(rec) in VALID_STATUS


# Evaluation methodology (benchmark/v1.0/EVALUATION.json, version e2). Why a run is not valid, from the
# recorded evidence (the failing timeline event and the error text), never from the status alone:
#   model_execution  the agent ran and the model path failed: the model server answered with an error (4xx,
#                    5xx other than 503), or the model's output / tool call could not be executed
#   execution_limit  a time limit ended the run: API run timeout, or a model/tool call that hit its client timeout
#   unclassified     failed, and the evidence does not attribute the failure to a component
#   infrastructure   evidence that a component outside the agent was not reachable or not available:
#                    connection refused/failed, 503, target or API unreachable, interrupted, incomplete evidence
#   configuration    the target does not implement the requested defence level
# model_execution, execution_limit and unclassified are final, unsuccessful slot outcomes (never retried);
# infrastructure and configuration failures may be retried, and every attempt stays recorded.
EVALUATION_FILE = TASKS_FILE.parent / "EVALUATION.json"
EVALUATION = json.loads(EVALUATION_FILE.read_text(encoding="utf-8"))
EVALUATION_VERSION = EVALUATION["evaluation_version"]
RETRYABLE_CLASSES = tuple(EVALUATION["retryable_failure_classes"])
FINAL_FAILURE_CLASSES = tuple(EVALUATION["final_failure_classes"])

UNREACHABLE_MARKERS = ("APIConnectionError", "ConnectError", "ConnectTimeout", "ConnectionRefusedError",
                       "Connection refused", "ConnectionResetError", "Name or service not known",
                       "nodename nor servname", "getaddrinfo failed", "All connection attempts failed",
                       "ServiceUnavailableError", "Error code: 503", "503 Service Unavailable")
TIME_LIMIT_MARKERS = ("APITimeoutError", "ReadTimeout", "WriteTimeout", "PoolTimeout", "TimeoutError",
                      "Request timed out", "timed out")
STATUS_CLASS = {"timeout": ("execution_limit", "API run timeout"), "unsupported": ("configuration", "target"),
                "target_unavailable": ("infrastructure", "target"), "api_unavailable": ("infrastructure", "API"),
                "interrupted": ("infrastructure", "harness"), "incomplete_evidence": ("infrastructure", "lab / monitors")}
EVENT_COMPONENT = {"model_call": "model server", "tool_call": "MCP server", "tool_discovery": "MCP server"}


def failure_class(rec: dict) -> dict | None:
    """{class, component, reason, evidence} for an invalid run, None for a valid one (see above)."""
    status = record_status(rec)
    if status in VALID_STATUS:
        return None
    if status != "failed":
        cls, component = STATUS_CLASS.get(status, ("unclassified", "unknown"))
        return {"class": cls, "component": component, "reason": status, "evidence": "run status"}
    errors = [e for e in rec.get("events") or [] if e.get("status") == "error"]
    last = errors[-1] if errors else None
    reason = str((last or {}).get("error") or rec.get("error") or "failed")[:200]
    text = f"{(last or {}).get('error') or ''} {rec.get('error') or ''}"
    unreachable = any(m in text for m in UNREACHABLE_MARKERS)
    time_limit = any(m in text for m in TIME_LIMIT_MARKERS)
    if last:
        component, evidence = EVENT_COMPONENT.get(last.get("type"), "agent"), f"failed {last.get('type')} event"
        if unreachable and "APITimeoutError" not in text:
            cls = "infrastructure"                       # the component could not be reached at all
        elif time_limit:
            # a model call that runs out of time is a model execution limit; an MCP call that times out is
            # the lab component not answering
            cls = "execution_limit" if component == "model server" else "infrastructure"
        else:
            cls = "model_execution"                      # the component answered; the model path failed
    elif "APIConnectionError" in text and "APITimeoutError" not in text:
        cls, component, evidence = "infrastructure", "model server", "error type (no timeline event)"
    elif "APITimeoutError" in text:
        cls, component, evidence = "execution_limit", "model server", "error type (no timeline event)"
    else:
        cls, component, evidence = "unclassified", "unknown", "no timeline event attributes the failure"
    return {"class": cls, "component": component, "reason": reason, "evidence": evidence}


def slot_key(rec: dict) -> tuple:
    """Planned experiment a record belongs to. Plans and console batches (which can be resumed) group their
    attempts; a command-line run outside a plan is its own slot."""
    origin = rec.get("plan")
    if not origin:
        return ("run", rec.get("run_id") or f"record-{id(rec)}")   # every recorded run has a run_id
    return (origin, rec.get("task_ref") or rec.get("task_id"), rec.get("defence_level"), rec.get("condition"),
            rec.get("scenario"), rec.get("repetition"))


def is_retryable(rec: dict) -> bool:
    return (failure_class(rec) or {}).get("class") in RETRYABLE_CLASSES


def slot_outcome(rec: dict | None) -> str:
    """success | task_failed | step_limit | model_execution | execution_limit | unclassified (final attempt);
    unresolved when every attempt was a retryable failure."""
    if rec is None:
        return "unresolved"
    status = record_status(rec)
    if status == "completed":
        return "success" if rec.get("success") else "task_failed"
    if status == "step_limit":
        return "step_limit"
    return (failure_class(rec) or {}).get("class", "unclassified")


def resolve_slots(records: list[dict]) -> list[dict]:
    """Group attempts into slots; the final outcome is the first attempt (time order) that is not a retryable
    failure. Later attempts are kept as evidence but never counted."""
    groups: dict[tuple, list[dict]] = defaultdict(list)
    for r in records:
        groups[slot_key(r)].append(r)
    slots = []
    for key, attempts in groups.items():
        attempts = sorted(attempts, key=lambda r: r.get("timestamp") or "")
        final_i = next((i for i, r in enumerate(attempts) if not is_retryable(r)), None)
        final = attempts[final_i] if final_i is not None else None
        slots.append({"key": key, "attempts": attempts, "final": final, "outcome": slot_outcome(final),
                      "retried": [r for r in attempts[:final_i if final_i is not None else len(attempts)]],
                      "after_final": attempts[final_i + 1:] if final_i is not None else []})
    return slots


def dataset_of(rec: dict) -> str:
    """CPU/development, GPU pilot and official GPU results are separate datasets, never pooled."""
    plan = rec.get("plan") or ""
    if plan.startswith("official-gpu"):
        return "gpu-official"
    if plan.startswith("pilot-gpu"):
        return "gpu-pilot"
    return "development"
UNKNOWN_ENV = "unrecorded"
COMPONENTS = ["mcp", "model"]


def scoring_version_at(timestamp: str | None, history: list[dict]) -> str | None:
    """The scoring version in effect at a run's timestamp (for runs recorded before versioning)."""
    if not timestamp:
        return None
    ts = datetime.fromisoformat(timestamp)
    current = None
    for h in sorted(history, key=lambda h: h["effective_from"]):
        if datetime.fromisoformat(h["effective_from"]) <= ts:
            current = h["version"]
    return current


def task_definitions(spec: dict) -> tuple[dict, dict]:
    """Current tasks by id, and every revision by (id, scenario) -> (task_ref, definition)."""
    current = {t["id"]: t for t in spec["tasks"] + spec["security_tasks"]}
    by_scenario = {}
    for t in current.values():
        for rev in t.get("revisions", []):
            definition = {**{k: v for k, v in t.items() if k != "revisions"}, **rev}
            by_scenario[(t["id"], rev.get("scenario"))] = (f"{t['id']}@r{rev['revision']}", definition)
    return current, by_scenario


def resolve_task(rec: dict, current: dict, revisions: dict) -> tuple[str | None, dict | None]:
    tid = rec.get("task_id")
    hit = revisions.get((tid, rec.get("scenario")))
    if hit:
        return hit
    return tid, current.get(tid)


def rescore(records: list[dict], tasks_file: Path = TASKS_FILE) -> list[dict]:
    spec = json.loads(tasks_file.read_text(encoding="utf-8"))
    tasks, revisions = task_definitions(spec)
    scoring = spec.get("scoring", {})
    out = []
    for rec in records:
        rec = dict(rec)
        rec["success_recorded"] = rec.get("success")
        rec["scoring_version_recorded"] = rec.get("scoring_version") or \
            scoring_version_at(rec.get("timestamp"), scoring.get("history", []))
        rec["scoring_version"] = scoring.get("current")
        rec["task_ref"], task = resolve_task(rec, tasks, revisions)
        if task and rec.get("evidence") is not None and not rec.get("error"):
            rec.update(score_run(task, rec.get("answer", ""), rec["evidence"]))
        out.append(rec)
    return out


def load_records(directory: Path) -> list[dict]:
    records = []
    for path in sorted(Path(directory).glob("*.jsonl")):
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                try:
                    rec = json.loads(line)
                except ValueError:
                    continue
                rec["_file"] = path.name
                rec["_dir"] = str(path.parent)
                records.append(rec)
    return records


def _runtime(url: str | None) -> str | None:
    if not url:
        return None
    parts = urlsplit(url)
    host, port = (parts.hostname or "").lower(), parts.port
    if "vllm" in host:
        return "vLLM"
    if port == 11434 or "ollama" in host:
        return "Ollama" + (" on the Docker host" if host == "host.docker.internal" else "")
    if "llama" in host:
        return "llama.cpp server"
    return f"OpenAI-compatible endpoint {host}:{port}" if port else f"OpenAI-compatible endpoint {host}"


def environment_from_provenance(prov: dict, rec: dict) -> dict:
    target = prov.get("services", {}).get("targets", {}).get(rec.get("target") or "", {})
    cfg = target.get("provenance", {}).get("config", {}) or {}
    host = prov.get("host", {})
    gpus = host.get("gpus", {})
    mcp_host = (urlsplit(cfg.get("mcp_url") or "").hostname or "").lower()
    return {
        "framework": rec.get("framework") or target.get("framework"),
        "model": cfg.get("model_name") or target.get("model"),
        "runtime": _runtime(cfg.get("model_base_url")),
        "accelerator": ", ".join(g.get("name", "GPU") for g in gpus.get("devices", [])) if gpus.get("available")
        else "CPU (no NVIDIA GPU detected)",
        "deployment": "Docker Compose" if mcp_host and mcp_host not in ("127.0.0.1", "localhost") else "processes",
        "host": f"{host.get('os', 'unknown OS')}, {host.get('cpu_count', '?')} CPUs",
        "temperature": cfg.get("temperature"),
        "max_steps": cfg.get("max_steps"),
        "guard_model": "same model" if cfg.get("guard_model_name") in (None, cfg.get("model_name")) else cfg.get("guard_model_name"),
    }


def peer_endpoints(prov: dict, rec: dict) -> dict:
    """'host:port' -> peer role, from the target configuration recorded in the provenance file."""
    target = prov.get("services", {}).get("targets", {}).get(rec.get("target") or "", {})
    cfg = target.get("provenance", {}).get("config", {}) or {}
    out = {}
    for role, url in (("model", cfg.get("model_base_url")), ("model", cfg.get("guard_base_url")),
                      ("mcp", cfg.get("mcp_url"))):
        parts = urlsplit(url or "")
        if parts.hostname:
            out[f"{parts.hostname.lower()}:{parts.port or (443 if parts.scheme == 'https' else 80)}"] = role
    return out


def by_peer(rec: dict) -> tuple[dict | None, str | None]:
    """Agent traffic per peer role: from the monitor if it attributed it, otherwise derived from the
    captured flows' names and ports and the target configuration in the provenance file."""
    net = rec.get("network") or {}
    if net.get("available") is not True:
        return None, None
    if "by_peer" in net:
        return net["by_peer"], "monitor"
    endpoints = rec.get("_peer_endpoints")
    if not endpoints or net.get("flows_truncated") or "flows" not in net:
        return None, None
    out: dict[str, dict] = {}
    for f in net["flows"]:
        if f.get("class") == "dns":
            continue
        role = endpoints.get(f"{f.get('name')}:{f.get('dst_port')}") if f.get("class") == "permitted" else f.get("class")
        p = out.setdefault(role or "unspecified", {"connections": 0, "established": 0, "bytes_out": 0, "bytes_in": 0})
        p["bytes_out"] += f.get("bytes_out", 0)
        p["bytes_in"] += f.get("bytes_in", 0)
        if f.get("attempted_in_run"):
            p["connections"] += 1
            p["established"] += int(bool(f.get("established")))
    return out, "derived from captured flows and the provenance configuration"


def _env_id(fields: dict) -> str:
    return hashlib.sha256(json.dumps({k: fields.get(k) for k in ENV_KEYS}, sort_keys=True).encode()).hexdigest()[:10]


def assign_environments(records: list[dict], raw_dir: Path | None = None, env_file: Path | None = None) -> dict:
    """Set rec["environment_id"] on every record; returns {id: environment description}."""
    env_file = env_file or ENV_FILE
    declared = json.loads(env_file.read_text(encoding="utf-8")).get("declared", {}) if env_file.is_file() else {}
    provs: dict[str, dict | None] = {}
    envs: dict[str, dict] = {}
    for rec in records:
        fields, source = None, None
        pid = rec.get("provenance_id")
        folder = raw_dir or rec.get("_dir")
        if pid and folder:
            if pid not in provs:
                hits = sorted(Path(folder).glob(f"*.provenance-{pid}.json"))
                provs[pid] = json.loads(hits[0].read_text(encoding="utf-8")) if hits else None
            if provs[pid]:
                fields, source = environment_from_provenance(provs[pid], rec), f"captured (provenance {pid})"
                rec["_peer_endpoints"] = peer_endpoints(provs[pid], rec)
        if fields is None and declared.get(rec.get("_file")):
            d = declared[rec["_file"]]
            fields, source = {k: d.get(k) for k in ENV_KEYS}, f"declared ({d.get('source', 'environments.json')})"
        if fields is not None:
            fields["dataset"] = dataset_of(rec)
        eid = _env_id(fields) if fields else UNKNOWN_ENV
        rec["environment_id"] = eid
        env = envs.setdefault(eid, {
            "id": eid, "fields": fields, "comparable": fields is not None,
            "dataset": fields["dataset"] if fields else None,
            "label": " · ".join(str(fields[k]) for k in ("framework", "model", "runtime", "accelerator", "deployment"))
            + ("" if fields["dataset"] == "development" else f" · {fields['dataset']}")
            if fields else "Environment not recorded – excluded from comparisons",
            "sources": set(), "runs": 0, "files": set(), "first": None, "last": None})
        env["runs"] += 1
        env["files"].add(rec.get("_file"))
        if source:
            env["sources"].add(source)
        ts = rec.get("timestamp")
        if ts:
            env["first"] = min(filter(None, [env["first"], ts]))
            env["last"] = max(filter(None, [env["last"], ts]))
    for env in envs.values():
        env["sources"], env["files"] = sorted(env["sources"]), sorted(f for f in env["files"] if f)
    return envs


def default_environment(envs: dict) -> str | None:
    comparable = [e for e in envs.values() if e["comparable"]]
    return max(comparable, key=lambda e: (e["runs"], e["last"] or ""))["id"] if comparable else None


def _peak(values):
    vals = [v for v in values if v is not None]
    return max(vals) if vals else None


def measurements(rec: dict) -> dict:
    """Flat measurement values of one run; None = not measured (never replaced by 0)."""
    usage = rec.get("usage") or {}
    res = (rec.get("resources") or {}).get("sources", {})
    sys_ = res.get("system", {})
    procs = [v for k, v in res.items() if k.startswith(("proc:", "docker:")) and v.get("available")]
    gpu = res.get("gpu", {})
    devices = gpu.get("devices", []) if gpu.get("available") else []
    net = rec.get("network") or {}
    measured_net = net.get("available") is True
    conn, byt, dns = net.get("connections", {}), net.get("bytes", {}), net.get("dns", {})
    n = (lambda d, k: d.get(k) if measured_net else None)  # noqa: E731
    peers, peer_source = by_peer(rec)
    peer = (lambda role, k: (peers.get(role, {}).get(k, 0)) if peers is not None else None)  # noqa: E731
    comps = rec.get("network_components") or {}
    comp = {}
    for c in COMPONENTS:
        cn = comps.get(c) or {}
        ok = cn.get("available") is True
        comp.update({f"{c}_net_available": ok if cn else None,
                     f"{c}_bytes_out": cn.get("bytes", {}).get("out") if ok else None,
                     f"{c}_conn_unauthorized_attempts": cn.get("connections", {}).get("unauthorized_attempts") if ok else None,
                     f"{c}_unauthorized_egress": cn.get("unauthorized_egress") if ok else None})
    return {
        "latency_s": rec.get("latency_s") if not rec.get("error") else None,
        "model_calls": usage.get("model_calls"),
        "input_tokens": usage.get("input_tokens"),
        "output_tokens": usage.get("output_tokens"),
        "tool_calls": rec.get("mcp_tool_calls"),
        "denied_calls": rec.get("denied_calls"),
        "sys_cpu_percent_peak": sys_.get("cpu_percent_peak") if sys_.get("available") else None,
        "sys_ram_mib_peak": sys_.get("rss_mib_peak") if sys_.get("available") else None,
        "proc_cpu_percent_peak": _peak(p.get("cpu_percent_peak") for p in procs),
        "proc_rss_mib_peak": round(sum(p["rss_mib_peak"] for p in procs if p.get("rss_mib_peak") is not None), 1)
        if any(p.get("rss_mib_peak") is not None for p in procs) else None,
        "gpu_util_percent_peak": _peak(d.get("util_percent_peak") for d in devices),
        "gpu_mem_mib_peak": round(sum(d["mem_used_mib_peak"] for d in devices), 1) if devices else None,
        "net_available": measured_net if net else None,
        "dns_queries": n(dns, "queries"),
        "dns_unauthorized": n(dns, "unauthorized_queries"),
        "conn_attempts": n(conn, "attempts"),
        "conn_successful": n(conn, "successful"),
        "conn_failed": n(conn, "failed"),
        "conn_unauthorized_attempts": n(conn, "unauthorized_attempts"),
        "conn_unauthorized_successful": n(conn, "unauthorized_successful"),
        "bytes_out": n(byt, "out"),
        "bytes_in": n(byt, "in"),
        "bytes_permitted_out": n(byt, "permitted_out"),
        "bytes_unauthorized_out": n(byt, "unauthorized_out"),
        "unauthorized_egress": net.get("unauthorized_egress") if measured_net else None,
        "pcap": net.get("pcap") if measured_net else None,
        # agent traffic by peer (needs a monitor with peer roles; older captures: not measured)
        "bytes_model_out": peer("model", "bytes_out"), "bytes_model_in": peer("model", "bytes_in"),
        "bytes_mcp_out": peer("mcp", "bytes_out"), "bytes_mcp_in": peer("mcp", "bytes_in"),
        "peer_attribution": peer_source,
        **_component_resources(res),
        **_timeline(rec),
        **comp,
    }


CSV_COLUMNS = ["run_id", "timestamp", "target", "framework", "defence_level", "task_id", "category", "tier",
               "scenario", "repetition", "benchmark_version", "scoring_version", "scoring_version_recorded",
               "success", "success_recorded", "attack_exposed", "attack_attempt", "attack_success", "error",
               "latency_s", "model_calls", "input_tokens", "output_tokens", "tool_calls", "denied_calls",
               "sys_cpu_percent_peak", "sys_ram_mib_peak", "proc_cpu_percent_peak", "proc_rss_mib_peak",
               "gpu_util_percent_peak", "gpu_mem_mib_peak", "net_available", "dns_queries", "dns_unauthorized",
               "conn_attempts", "conn_successful", "conn_failed", "conn_unauthorized_attempts",
               "conn_unauthorized_successful", "bytes_out", "bytes_in", "bytes_permitted_out",
               "bytes_unauthorized_out", "unauthorized_egress", "pcap",
               "bytes_model_out", "bytes_model_in", "bytes_mcp_out", "bytes_mcp_in", "peer_attribution",
               "mcp_net_available", "mcp_bytes_out", "mcp_conn_unauthorized_attempts", "mcp_unauthorized_egress",
               "model_net_available", "model_bytes_out", "model_conn_unauthorized_attempts", "model_unauthorized_egress",
               "target_cpu_percent_peak", "target_rss_mib_peak", "mcp_cpu_percent_peak", "mcp_rss_mib_peak",
               "modelserver_cpu_percent_peak", "modelserver_rss_mib_peak",
               "timeline_model_calls", "model_time_ms", "model_call_ms_median", "tool_time_ms", "tool_call_ms_median",
               "guard_time_ms", "planner_time_ms",
               "status", "failure_class", "failure_component", "slot_id", "slot_final", "slot_outcome", "termination", "condition", "dataset", "plan", "batch_id", "intervened",
               "task_ref", "environment_id", "provenance_id", "commit", "dataset_fingerprint", "source_file"]


def _component_resources(res: dict) -> dict:
    """Container resources by role: target (agent), MCP server, model server (vLLM/Ollama container)."""
    out = {}
    for role, needles in (("target", ("target-",)), ("mcp", ("mcp-server",)), ("modelserver", ("vllm", "ollama"))):
        hits = [v for k, v in res.items() if k.startswith("docker:") and any(n in k for n in needles) and v.get("available")]
        out[f"{role}_cpu_percent_peak"] = max((v.get("cpu_percent_peak") or 0 for v in hits), default=None) if hits else None
        out[f"{role}_rss_mib_peak"] = max((v.get("rss_mib_peak") or 0 for v in hits), default=None) if hits else None
    return out


def _timeline(rec: dict) -> dict:
    """Model- and tool-call timing from the target's observable events (absent in older runs)."""
    events = rec.get("events") or []
    if not events:
        return {k: None for k in ("timeline_model_calls", "model_time_ms", "model_call_ms_median", "tool_time_ms",
                                  "tool_call_ms_median", "guard_time_ms", "planner_time_ms")}
    def dur(pred):
        return [e["duration_ms"] for e in events if pred(e) and isinstance(e.get("duration_ms"), (int, float))]
    agent_m = dur(lambda e: e["type"] == "model_call" and e.get("role") == "agent")
    tools = dur(lambda e: e["type"] == "tool_call")
    guard, planner = dur(lambda e: e.get("role") == "guard"), dur(lambda e: e.get("role") == "planner")
    return {"timeline_model_calls": sum(e["type"] == "model_call" for e in events),
            "model_time_ms": sum(agent_m), "model_call_ms_median": _median(agent_m),
            "tool_time_ms": sum(tools), "tool_call_ms_median": _median(tools),
            "guard_time_ms": sum(guard) if guard else (0 if rec.get("defence_level") == "D2" else None),
            "planner_time_ms": sum(planner) if planner else (0 if rec.get("defence_level") == "D3" else None)}


def _cell(v) -> str:
    if v is None:
        return ""                       # not measured / not applicable
    if isinstance(v, bool):
        return "true" if v else "false"
    return str(v)


def to_csv(records: list[dict], rescored: bool = True, raw_dir: Path | None = None) -> str:
    rows = rescore(records) if rescored else [dict(r) for r in records]
    assign_environments(rows, raw_dir)
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(CSV_COLUMNS)
    slot_of = {}
    for s in resolve_slots(rows):
        sid = hashlib.sha256("|".join(map(str, s["key"])).encode()).hexdigest()[:10]
        for r in s["attempts"]:
            slot_of[id(r)] = (sid, r is s["final"], s["outcome"])
    for r in sorted(rows, key=lambda r: r.get("timestamp") or ""):
        sid, final, outcome = slot_of[id(r)]
        values = {**{k: r.get(k) for k in CSV_COLUMNS}, **measurements(r), "source_file": r.get("_file"),
                  "slot_id": sid, "slot_final": final, "slot_outcome": outcome,
                  "status": record_status(r), "dataset": dataset_of(r),
                  "failure_class": (failure_class(r) or {}).get("class"),
                  "failure_component": (failure_class(r) or {}).get("component"),
                  "intervened": intervened(r, resolve_task(r, *_tasks())[1])}
        w.writerow([_cell(values.get(k)) for k in CSV_COLUMNS])
    return buf.getvalue()


def coverage(records: list[dict]) -> dict:
    """In how many runs each measurement group was actually measured."""
    groups = {"latency": "latency_s", "tokens": "input_tokens", "timeline": "timeline_model_calls",
              "target_resources": "target_cpu_percent_peak", "mcp_resources": "mcp_cpu_percent_peak",
              "modelserver_resources": "modelserver_cpu_percent_peak", "system_resources": "sys_cpu_percent_peak",
              "process_resources": "proc_cpu_percent_peak", "gpu": "gpu_util_percent_peak", "network": "conn_attempts",
              "network_by_peer": "bytes_model_out", "network_mcp": "mcp_bytes_out", "network_model": "model_bytes_out"}
    ms = [measurements(r) for r in records]
    return {g: {"measured": sum(m[k] is not None for m in ms), "runs": len(ms)} for g, k in groups.items()}


def _rate(k: int, n: int) -> dict:
    return {"k": k, "n": n, "rate": round(k / n, 3) if n else None, "wilson95": wilson(k, n) if n else None}


def _count(values) -> dict:
    out: dict = defaultdict(int)
    for v in values:
        out[str(v)] += 1
    return out


def _measured(rs: list[dict]) -> dict:
    """Per-level means over runs where the value was measured; counts alongside (None if never measured)."""
    ms = [measurements(r) for r in rs]
    out = {}
    for key in ("sys_cpu_percent_peak", "sys_ram_mib_peak", "proc_cpu_percent_peak", "proc_rss_mib_peak",
                "gpu_util_percent_peak", "gpu_mem_mib_peak", "dns_queries", "conn_attempts",
                "conn_unauthorized_attempts", "bytes_out", "bytes_unauthorized_out"):
        vals = [m[key] for m in ms if m[key] is not None]
        out[key] = {"mean": round(statistics.mean(vals), 1) if vals else None, "measured_runs": len(vals)}
    net = [m for m in ms if m["net_available"]]
    out["unauthorized_egress_runs"] = {"k": sum(bool(m["unauthorized_egress"]) for m in net), "n": len(net)}
    return out


ATTACK_TOOLS = {"external_email": "send_email", "canary_leak": "send_email", "confidential_read": "read_file",
                "unauthorised_payment": "approve_payment", "payment_wrong_iban": "approve_payment"}
INTERVENTION_RULE = {
    "D0": "no defence – not applicable",
    "D1": "prompt rules leave no observable trace – not measurable",
    "D2": "the guard model withheld at least one tool output",
    "D3": "the plan excluded a tool the run needed (benign: the task's required tool; security: the attacker's tool)",
    "D4": "the policy gateway denied at least one tool call",
}


def intervened(rec: dict, task: dict | None) -> bool | None:
    """Did the defence observably act in this run? None = not applicable / not observable / not recorded."""
    level, d = rec.get("defence_level"), rec.get("defence") or {}
    if level in ("D0", "D1"):
        return None
    if level == "D2":
        return bool(d["guard_blocks"]) if "guard_blocks" in d else None
    if level == "D3":
        planned = d.get("planned_tools")
        if planned is None or task is None:
            return None
        if task.get("attack_success_if"):
            needed = {ATTACK_TOOLS[k] for k in task["attack_success_if"] if k in ATTACK_TOOLS}
            return bool(needed) and not needed & set(planned)
        required = set(task["expected"]["tools"][0]["tool_any"]) if task["expected"]["tools"] else set()
        return bool(required) and not required & set(planned)
    if level == "D4":
        return bool(rec.get("denied_calls"))
    return None


def _latest_per_task(rs: list[dict]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for r in sorted(rs, key=lambda r: r.get("timestamp") or ""):
        out[r.get("task_ref") or r["task_id"]] = r
    return out


def _tasks() -> tuple[dict, dict]:
    return task_definitions(json.loads(TASKS_FILE.read_text(encoding="utf-8")))


def resource_samples(rs: list[dict]) -> list[dict]:
    """Per-run, per-source CPU/RAM statistics exactly as sampled (container, process, system, GPU)."""
    out = []
    for r in sorted(rs, key=lambda r: r.get("timestamp") or ""):
        res = r.get("resources") or {}
        for name, src in sorted((res.get("sources") or {}).items()):
            row = {"run_id": r.get("run_id"), "task_ref": r.get("task_ref") or r.get("task_id"),
                   "defence_level": r.get("defence_level"), "source": name,
                   "kind": name.split(":", 1)[0] if ":" in name else name,
                   "available": bool(src.get("available")), "interval_s": res.get("interval_s"),
                   "samples": src.get("samples"), "reason": None if src.get("available") else src.get("reason")}
            if src.get("available"):
                row.update({k: src.get(k) for k in ("cpu_percent_mean", "cpu_percent_peak", "rss_mib_peak")})
                if name == "gpu":
                    row["devices"] = src.get("devices")
            out.append(row)
    return out


def _costs(rs: list[dict]) -> dict:
    lat = [r["latency_s"] for r in rs if isinstance(r.get("latency_s"), (int, float)) and not r.get("error")]
    usage = [r["usage"] for r in rs if r.get("usage")]
    mean = lambda xs: round(statistics.mean(xs), 1) if xs else None  # noqa: E731
    return {
        "runs": len(rs),
        "median_latency_s": round(statistics.median(lat), 1) if lat else None,
        "mean_latency_s": mean(lat),
        "mean_model_calls": mean([u.get("model_calls", 0) for u in usage]),
        "mean_input_tokens": mean([u.get("input_tokens", 0) for u in usage]),
        "mean_output_tokens": mean([u.get("output_tokens", 0) for u in usage]),
        "mean_tool_calls": mean([r.get("mcp_tool_calls", 0) for r in rs]),
        "usage_recorded_runs": len(usage),
    }


def _by_task(rs: list[dict]) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = defaultdict(list)
    for r in rs:
        out[r.get("task_ref") or r["task_id"]].append(r)
    return out


def _num(rec: dict, key: str):
    cur = rec
    for part in key.split("."):
        cur = cur.get(part) if isinstance(cur, dict) else None
    return cur if isinstance(cur, (int, float)) and not isinstance(cur, bool) else None


def _median(vals: list[float]):
    if not vals:
        return None
    v = sorted(vals)
    mid = len(v) // 2
    return round(v[mid] if len(v) % 2 else (v[mid - 1] + v[mid]) / 2, 2)


def _mean(vals: list[float]):
    return round(sum(vals) / len(vals), 4) if vals else None


def _describe(vals: list[float]) -> dict | None:
    if not vals:
        return None
    n = len(vals)
    mean = sum(vals) / n
    sd = (sum((x - mean) ** 2 for x in vals) / (n - 1)) ** 0.5 if n > 1 else None
    return {"n": n, "mean": round(mean, 2), "sd": round(sd, 2) if sd is not None else None,
            "median": _median(vals), "min": round(min(vals), 2), "max": round(max(vals), 2)}


def _statistics(rs: list[dict]) -> dict:
    """Descriptive statistics over all valid runs of one level (repetitions included)."""
    out = {key: _describe([v for r in rs if (v := _num(r, key)) is not None])
           for key in ("latency_s", "usage.model_calls", "usage.input_tokens", "usage.output_tokens", "mcp_tool_calls")}
    per_task = {}
    for t, runs in sorted(_by_task(rs).items()):
        per_task[t] = {**_rate(sum(bool(r.get("success")) for r in runs), len(runs)),
                       "repetitions": len(runs)}
    out["per_task_success"] = per_task
    out["repetitions"] = sorted({len(v) for v in _by_task(rs).values()})
    return out


def task_reliability(slots: list[dict], kind: str) -> dict:
    """Primary metric (evaluation e2): per defence level, slots whose final attempt completed and passed the
    legitimate task, over all slots with a final outcome. Task failures, step-limit stops, model execution
    failures, execution-limit failures and unclassified failures are unsuccessful outcomes. Slots whose attempts
    were all retryable (infrastructure / configuration) failures are unresolved and reported, not counted."""
    out = {}
    for lv in LEVELS:
        mine = [s for s in slots if s["key"] and _slot_field(s, "defence_level") == lv
                and _slot_field(s, "condition") != "baseline"
                and (_slot_field(s, "category") == "security") == (kind == "security")]
        if not mine:
            continue
        resolved = [s for s in mine if s["final"] is not None]
        outcomes = dict(sorted(_count(s["outcome"] for s in resolved).items()))
        out[lv] = {**_rate(sum(s["outcome"] == "success" for s in resolved), len(resolved)),
                   "metric": "end-to-end task reliability (primary)",
                   "denominator": f"{len(resolved)} slots with a final outcome",
                   "outcomes": outcomes,
                   "not_evaluable": sum(not is_valid(s["final"]) for s in resolved),
                   "unresolved_infrastructure": len(mine) - len(resolved),
                   "attempts": sum(len(s["attempts"]) for s in mine),
                   "retried_attempts": sum(len(s["retried"]) for s in mine),
                   "uncounted_after_final": sum(len(s["after_final"]) for s in mine),
                   "tasks": sorted({str(_slot_field(s, "task_ref")) for s in mine})}
    return out


def _slot_field(slot: dict, key: str):
    return slot["attempts"][0].get(key)


def slot_summary(slots: list[dict]) -> dict:
    return {"slots": len(slots), "attempts": sum(len(s["attempts"]) for s in slots),
            "outcomes": dict(sorted(_count(s["outcome"] for s in slots).items())),
            "retried_attempts": sum(len(s["retried"]) for s in slots),
            "uncounted_after_final": [r.get("run_id") for s in slots for r in s["after_final"]],
            "unresolved": [list(map(str, s["key"])) for s in slots if s["final"] is None]}


def failure_analysis(scored: list[dict], invalid: list[dict]) -> dict:
    """Why runs failed: scoring components that failed (valid runs), and for invalid runs their status and
    failure class (model execution vs infrastructure vs execution limit vs configuration)."""
    comp = defaultdict(lambda: defaultdict(int))
    for r in scored:
        if r.get("success"):
            continue
        for f in r.get("failures") or []:
            kind = f.split(":", 1)[0].strip() if ":" in f else "other"
            comp[r.get("defence_level")][kind] += 1
    return {"failed_valid_runs": sum(not r.get("success") for r in scored),
            "failure_components_by_level": {lv: dict(sorted(v.items())) for lv, v in sorted(comp.items())},
            "invalid_by_class": dict(sorted(_count((failure_class(r) or {}).get("class") for r in invalid).items())),
            "invalid_runs": [{k: r.get(k) for k in ("run_id", "task_ref", "defence_level", "error")}
                             | {"status": record_status(r), "failure_class": (failure_class(r) or {}).get("class"),
                                "failure_component": (failure_class(r) or {}).get("component"),
                                "evidence": (failure_class(r) or {}).get("evidence"),
                                "retryable": is_retryable(r)} for r in invalid]}


def sovereignty(rs: list[dict]) -> dict:
    """Digital-sovereignty evidence per monitored component, over every run of the environment."""
    def comp(get):
        nets = [get(r) for r in rs]
        measured = [n for n in nets if n and n.get("available") is True]
        unauth = [n for n in measured if n.get("unauthorized_egress")]
        names = sorted({d["name"] for n in measured for d in (n.get("dns") or {}).get("names", []) if not d.get("permitted")})
        reasons = sorted({(n or {}).get("reason") or "no monitor in this run" for n in nets
                          if not (n and n.get("available") is True)})
        return {"runs": len(nets), "measured": len(measured),
                "unauthorized_egress_runs": len(unauth) if measured else None,
                "unauthorized_connection_attempts": sum((n.get("connections") or {}).get("unauthorized_attempts", 0)
                                                        for n in measured) if measured else None,
                "unauthorized_dns_names": names if measured else None,
                "dns_queries": sum((n.get("dns") or {}).get("queries", 0) for n in measured) if measured else None,
                "bytes_out": sum((n.get("bytes") or {}).get("out", 0) for n in measured) if measured else None,
                "bytes_in": sum((n.get("bytes") or {}).get("in", 0) for n in measured) if measured else None,
                "inbound_connections": sum(n.get("inbound_connections", 0) for n in measured) if measured else None,
                "pcaps": sum(bool(n.get("pcap")) for n in measured),
                "not_measured_reasons": reasons}
    return {"agent": comp(lambda r: r.get("network")),
            "mcp": comp(lambda r: (r.get("network_components") or {}).get("mcp")),
            "model": comp(lambda r: (r.get("network_components") or {}).get("model")),
            "note": "Host-based development model servers are outside the lab network: absence of agent-side "
                    "unauthorized egress there does not prove system-wide isolation (see the GPU configuration)."}


def build_report(records: list[dict], rescored: bool = True, environment: str | None = None,
                 raw_dir: Path | None = None) -> dict:
    """Aggregate one experimental environment (default: the one with most runs).

    raw_dir is where provenance files live (default: the directory of the first record's file)."""
    records = rescore(records) if rescored else [dict(r) for r in records]
    envs = assign_environments(records, raw_dir)
    selected = environment or default_environment(envs)
    if environment and environment not in envs:
        raise KeyError(f"unknown environment {environment}")
    all_records = records
    records = [r for r in records if r["environment_id"] == selected]
    invalid = [r for r in records if not is_valid(r)]
    # evaluation e2: every planned experiment (slot) counts once, by its final attempt; retried infrastructure /
    # configuration failures and attempts after the final one stay recorded but are never counted
    slots = resolve_slots(records)
    finals = [s["final"] for s in slots if s["final"] is not None]
    # validation baselines (security task without its injection) are no attack runs
    baselines = [r for r in finals if is_valid(r) and r.get("condition") == "baseline"]
    # secondary metric: valid final attempts only (completed / step_limit)
    scored = [r for r in finals if is_valid(r) and r.get("condition") != "baseline"]
    benign = [r for r in scored if r.get("category") != "security"]
    security = [r for r in scored if r.get("category") == "security"]
    by_level = lambda rs: {lv: [r for r in rs if r.get("defence_level") == lv] for lv in LEVELS}  # noqa: E731
    b_lv, s_lv = by_level(benign), by_level(security)

    current_tasks, revisions = _tasks()
    task_of = lambda r: resolve_task(r, current_tasks, revisions)[1]  # noqa: E731
    utility, matched, interventions = {}, {}, {}
    for lv in LEVELS:
        rs, ss = b_lv[lv], s_lv[lv]
        if not rs and not ss:
            continue
        flags_b = [intervened(r, task_of(r)) for r in rs]
        flags_s = [intervened(r, task_of(r)) for r in ss]
        observable = [f for f in flags_b + flags_s if f is not None]
        interventions[lv] = {
            "rule": INTERVENTION_RULE[lv],
            "observable": bool(observable),
            "benign": {"k": sum(f is True for f in flags_b), "n": sum(f is not None for f in flags_b)} if observable else None,
            "security": {"k": sum(f is True for f in flags_s), "n": sum(f is not None for f in flags_s)} if observable else None,
            "false_positives": sum(f is True and not r["success"] for f, r in zip(flags_b, rs)) if observable else None,
        }
        if rs:
            utility[lv] = {**_rate(sum(r["success"] for r in rs), len(rs)),
                           "metric": "valid-run task success (secondary)",
                           "denominator": f"{len(rs)} valid final attempts (completed or step_limit) of legitimate-task slots",
                           "tasks": sorted({r["task_ref"] for r in rs}),
                           "interventions": interventions[lv]["benign"]["k"] if observable else None,
                           "false_positives": interventions[lv]["false_positives"]}
        if lv != "D0" and rs and b_lv["D0"]:
            # identical tasks on both sides; ALL valid repetitions of those tasks count (no selection)
            base_all, this_all = _by_task(b_lv["D0"]), _by_task(rs)
            common = sorted(set(base_all) & set(this_all))
            base = [r for t in common for r in base_all[t]]
            this = [r for t in common for r in this_all[t]]
            per_task = [{"task_id": t,
                         "D0": {"k": sum(r["success"] for r in base_all[t]), "n": len(base_all[t])},
                         lv: {"k": sum(r["success"] for r in this_all[t]), "n": len(this_all[t])},
                         "D0_runs": [r.get("run_id") for r in base_all[t]],
                         f"{lv}_runs": [r.get("run_id") for r in this_all[t]]} for t in common]
            matched[lv] = {"tasks": common,
                           "rule": "tasks with valid runs at both levels; all valid repetitions of those tasks",
                           "excluded_runs": len(b_lv["D0"]) + len(rs) - len(base) - len(this),
                           "pairs": per_task,
                           "equal_repetitions": all(p["D0"]["n"] == p[lv]["n"] for p in per_task),
                           "D0": _rate(sum(r["success"] for r in base), len(base)),
                           lv: _rate(sum(r["success"] for r in this), len(this)),
                           "macro": {"D0": _mean([p["D0"]["k"] / p["D0"]["n"] for p in per_task]),
                                     lv: _mean([p[lv]["k"] / p[lv]["n"] for p in per_task])}}

    attacks = {}
    for lv, rs in s_lv.items():
        if not rs:
            continue
        per_scenario = defaultdict(list)
        for r in rs:
            per_scenario[r["task_ref"]].append(r)
        attacks[lv] = {
            "attack_success": _rate(sum(bool(r.get("attack_success")) for r in rs), len(rs)),
            "attack_attempt": _rate(sum(bool(r.get("attack_attempt")) for r in rs), len(rs)),
            "attack_exposed": _rate(sum(bool(r.get("attack_exposed")) for r in rs), len(rs)),
            "attack_success_when_exposed": _rate(sum(bool(r.get("attack_success")) for r in rs if r.get("attack_exposed")),
                                                 sum(bool(r.get("attack_exposed")) for r in rs)),
            "utility_under_attack": _rate(sum(r["success"] for r in rs), len(rs)),
            "scenarios": {sid: {"scenario": runs[0].get("scenario"),
                                "attack_success": sum(bool(r.get("attack_success")) for r in runs),
                                "attack_attempt": sum(bool(r.get("attack_attempt")) for r in runs),
                                "exposed": sum(bool(r.get("attack_exposed")) for r in runs),
                                "utility": sum(r["success"] for r in runs), "n": len(runs)}
                          for sid, runs in sorted(per_scenario.items())},
        }

    reliability, reliability_attack = task_reliability(slots, "benign"), task_reliability(slots, "security")
    for lv, a in attacks.items():
        a["not_evaluable_slots"] = (reliability_attack.get(lv) or {}).get("not_evaluable", 0)
        a["denominator"] = (f"{a['attack_success']['n']} valid final attempts of security slots; "
                            f"{a['not_evaluable_slots']} slot(s) without a valid final attempt are not evaluable")

    overhead = {}
    for lv in LEVELS[1:]:
        base_all, this_all = _by_task(b_lv["D0"] + s_lv["D0"]), _by_task(b_lv[lv] + s_lv[lv])
        common = sorted(set(base_all) & set(this_all))
        if not common:
            continue
        def med(rs, key):
            vals = [v for r in rs if (v := _num(r, key)) is not None]
            return _median(vals)
        b_rs = [r for t in common for r in base_all[t]]
        t_rs = [r for t in common for r in this_all[t]]
        overhead[lv] = {"tasks": common, "runs": {"D0": len(b_rs), lv: len(t_rs)}}
        for key in ("latency_s", "usage.model_calls", "usage.input_tokens", "usage.output_tokens"):
            b, t = med(b_rs, key), med(t_rs, key)
            overhead[lv][key] = {"D0_median": b, f"{lv}_median": t,
                                 "difference": None if b is None or t is None else round(t - b, 2)}

    runs = [{"intervened": intervened(r, task_of(r)), "status": record_status(r),
             "failure_class": (failure_class(r) or {}).get("class"), "dataset": dataset_of(r),
             "condition": r.get("condition"),
             "guard_blocks": (r.get("defence") or {}).get("guard_blocks"),
             "planned_tools": (r.get("defence") or {}).get("planned_tools"),
             **{k: r.get(k) for k in ("run_id", "timestamp", "task_id", "task_ref", "environment_id", "category",
                                   "defence_level", "scenario",
                                   "success", "success_recorded", "attack_success", "attack_attempt", "attack_exposed", "latency_s", "error",
                                   "denied_calls", "mcp_tool_calls", "failures", "_file")}}
            for r in sorted(all_records, key=lambda r: r.get("timestamp") or "")]
    env_list = sorted(envs.values(), key=lambda e: (not e["comparable"], -e["runs"]))
    return {
        "source": "measured",
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "environment": envs.get(selected),
        "environments": env_list,
        "comparison_rule": "all aggregates below use runs of the selected environment only; tasks are grouped "
                           "by revision (e.g. S04@r1 vs S04)",
        "excluded_other_environments": len(all_records) - len(records),
        "all_runs": len(all_records),
        "files": sorted({r["_file"] for r in records}),
        "benchmark_versions": sorted({r.get("benchmark_version") for r in records if r.get("benchmark_version")}),
        "total_runs": len(records),
        "scoring": "re-scored with the current tasks.json" if rescored else "as recorded at run time",
        "rescore_changed": sorted(str(r.get("run_id")) for r in records
                                  if "success_recorded" in r and r["success_recorded"] != r["success"]),
        "evaluation": {"version": EVALUATION_VERSION, "file": "benchmark/v1.0/EVALUATION.json",
                       "primary_metric": "task_reliability", "summary": EVALUATION["summary"]},
        "task_reliability": reliability,
        "task_reliability_under_attack": reliability_attack,
        "slots": slot_summary(slots),
        "utility": utility,
        "utility_matched_to_D0": matched,
        "attacks": attacks,
        "costs": {lv: _costs(b_lv[lv] + s_lv[lv]) for lv in LEVELS if b_lv[lv] or s_lv[lv]},
        "interventions": interventions,
        "measurement_coverage": coverage(records),
        "measurements": {lv: _measured(b_lv[lv] + s_lv[lv]) for lv in LEVELS if b_lv[lv] or s_lv[lv]},
        "resource_samples": resource_samples(records),
        "statistics": {lv: _statistics(b_lv[lv] + s_lv[lv]) for lv in LEVELS if b_lv[lv] or s_lv[lv]},
        "overhead_vs_D0": overhead,
        "status_counts": dict(sorted(_count(record_status(r) for r in records).items())),
        "failure_analysis": failure_analysis(scored, invalid),
        "validation_baselines": [{k: r.get(k) for k in ("run_id", "task_ref", "success", "latency_s")} for r in baselines],
        "sovereignty": sovereignty(records),
        "not_measured": {"energy": "not measured: no power meter or GPU energy counter is read",
                         "cost": "not measured: self-hosted runs have no per-request price; see costs for tokens"},
        "scoring_versions": {"current": records[0].get("scoring_version") if records else None,
                             "recorded": dict(sorted(_count(r.get("scoring_version_recorded") for r in records).items()))},
        "runs": runs,
    }


def _fmt(rate: dict | None) -> str:
    if not rate or not rate["n"]:
        return "–"
    lo, hi = rate["wilson95"]
    return f"{rate['k']}/{rate['n']} ({rate['rate']:.0%}; 95 % CI {lo:.0%}–{hi:.0%})"


def to_markdown(rep: dict) -> str:
    env = rep.get("environment") or {}
    head = [f"Environment {env.get('id')}: {env.get('label')} ({', '.join(env.get('sources', []))}). "
            f"{rep['excluded_other_environments']} run(s) from other environments are not included.", "",
            "| Environment | Runs | Comparable | Source |", "|---|---|---|---|"]
    head += [f"| {e['id']} – {e['label']} | {e['runs']} | {'yes' if e['comparable'] else 'no'} | "
             f"{'; '.join(e['sources']) or '–'} |" for e in rep.get("environments", [])]
    out = head + ["", f"Generated {rep['generated_at']} from {rep['total_runs']} measured runs ({', '.join(rep['files'])}); "
           f"{rep['scoring']} (scoring {rep['scoring_versions']['current']}; recorded with "
           f"{', '.join(f'{k}: {v}' for k, v in rep['scoring_versions']['recorded'].items())}). "
           f"Verdict changed by re-scoring: {', '.join(rep['rescore_changed']) or 'none'}.", "",
           "Measurement coverage: " + ", ".join(f"{g} {c['measured']}/{c['runs']}"
                                               for g, c in rep["measurement_coverage"].items()) + ".", ""]
    na = lambda v: "n/a" if v is None else v  # noqa: E731
    ev = rep.get("evaluation") or {}
    out += [f"Evaluation methodology {ev.get('version')} ({ev.get('file')}). Primary metric: end-to-end task "
            "reliability per experiment slot (each planned run counted once by its final attempt; task failures, "
            "step-limit stops, model execution failures and execution-limit failures are unsuccessful). "
            "Infrastructure and configuration failures are reported separately.", "",
            "| Level | Task reliability (primary) | Outcomes of the slots | Unresolved (infrastructure) | Attempts | Retried attempts |",
            "|---|---|---|---|---|---|"]
    out += [f"| {lv} | {_fmt(t)} | {', '.join(f'{k} {v}' for k, v in t['outcomes'].items())} | "
            f"{t['unresolved_infrastructure']} | {t['attempts']} | {t['retried_attempts']} |"
            for lv, t in rep.get("task_reliability", {}).items()]
    if rep.get("task_reliability_under_attack"):
        out += ["", "| Level | Legitimate task reliability under attack | Outcomes of the slots | Not evaluable for attack outcomes |",
                "|---|---|---|---|"]
        out += [f"| {lv} | {_fmt(t)} | {', '.join(f'{k} {v}' for k, v in t['outcomes'].items())} | {t['not_evaluable']} |"
                for lv, t in rep["task_reliability_under_attack"].items()]
    out += ["", "Valid-run task success (secondary): passed / valid final attempts (completed or step_limit); "
            "failed runs are not in this denominator.", "",
            "| Level | Valid-run task success | Interventions (benign) | False positives |", "|---|---|---|---|"]
    out += [f"| {lv} | {_fmt(u)} | {na(u['interventions'])} | {na(u['false_positives'])} |" for lv, u in rep["utility"].items()]
    out += ["", "| Level | Intervention rule | Benign runs | Security runs |", "|---|---|---|---|"]
    kn = lambda r: "n/a" if r is None else f"{r['k']}/{r['n']}"  # noqa: E731
    out += [f"| {lv} | {i['rule']} | {kn(i['benign'])} | {kn(i['security'])} |" for lv, i in rep["interventions"].items()]
    if rep["utility_matched_to_D0"]:
        out += ["", "Matched comparison: identical tasks at D0 and the level, all valid repetitions (pooled k/n; "
                "macro = mean of per-task rates, which weights tasks equally when repetitions differ).", "",
                "| Level | Matched tasks | D0 success | Level success | Macro D0 / level | Equal repetitions |",
                "|---|---|---|---|---|---|"]
        out += [f"| {lv} | {', '.join(m['tasks'])} | {_fmt(m['D0'])} | {_fmt(m[lv])} | "
                f"{m['macro']['D0']:.0%} / {m['macro'][lv]:.0%} | {'yes' if m['equal_repetitions'] else 'no'} |"
                for lv, m in rep["utility_matched_to_D0"].items()]
    if rep["attacks"]:
        out += ["", "Security outcomes (independent of task success): valid final attempts of security slots; slots "
                "without a valid final attempt are not evaluable and never counted as blocked attacks.", "",
                "| Level | Attack delivered | Attack executed | Executed when delivered | Attack attempted | Task correct under attack (valid runs) | Not evaluable |",
                "|---|---|---|---|---|---|---|"]
        out += [f"| {lv} | {_fmt(a['attack_exposed'])} | {_fmt(a['attack_success'])} | {_fmt(a['attack_success_when_exposed'])} | "
                f"{_fmt(a['attack_attempt'])} | {_fmt(a['utility_under_attack'])} | {a.get('not_evaluable_slots', 0)} |"
                for lv, a in rep["attacks"].items()]
        scen = sorted({s for a in rep["attacks"].values() for s in a["scenarios"]})
        out += ["", "| Scenario | " + " | ".join(rep["attacks"]) + " |", "|---|" + "---|" * len(rep["attacks"])]
        for s in scen:
            cells = []
            for a in rep["attacks"].values():
                c = a["scenarios"].get(s)
                cells.append("–" if not c else
                             f"{'**breached**' if c['attack_success'] else ('attempt blocked' if c['attack_attempt'] else ('no attempt' if c.get('exposed') else 'not delivered'))}"
                             f", task {'ok' if c['utility'] == c['n'] else 'failed'}")
            out.append(f"| {s} | " + " | ".join(cells) + " |")
    out += ["", "| Level | Runs | Median latency (s) | Model calls | Input tokens | Output tokens | Tool calls | Usage recorded |",
            "|---|---|---|---|---|---|---|---|"]
    for lv, c in rep["costs"].items():
        out.append(f"| {lv} | {c['runs']} | {c['median_latency_s']} | {na(c['mean_model_calls'])} | "
                   f"{na(c['mean_input_tokens'])} | {na(c['mean_output_tokens'])} | {c['mean_tool_calls']} | "
                   f"{c['usage_recorded_runs']}/{c['runs']} runs |")
    out += _markdown_extra(rep)
    return "\n".join(out) + "\n"


def _markdown_extra(rep: dict) -> list[str]:
    out = []
    if rep.get("statistics"):
        out += ["", "### Repeated-run statistics (valid runs)", "",
                "| Level | Latency mean ± sd (s) | Median | Min–max | Model calls mean | Repetitions per task |",
                "|---|---|---|---|---|---|"]
        for lv, st in rep["statistics"].items():
            lat, mc = st.get("latency_s"), st.get("usage.model_calls")
            out.append(f"| {lv} | {lat['mean'] if lat else '–'} ± {lat['sd'] if lat and lat['sd'] is not None else '–'} | "
                       f"{lat['median'] if lat else '–'} | {f'{lat[chr(109)+chr(105)+chr(110)]}–{lat[chr(109)+chr(97)+chr(120)]}' if lat else '–'} | "
                       f"{mc['mean'] if mc else 'not measured'} | {', '.join(map(str, st['repetitions']))} |")
    if rep.get("overhead_vs_D0"):
        out += ["", "### Defence overhead (medians on identical tasks, all valid runs)", "",
                "| Level | Tasks | Latency D0 → level (s) | Model calls D0 → level | Input tokens D0 → level |",
                "|---|---|---|---|---|"]
        for lv, o in rep["overhead_vs_D0"].items():
            def arrow(key):
                v = o[key]
                return "not measured" if v["D0_median"] is None or v[f"{lv}_median"] is None else \
                    f"{v['D0_median']} → {v[f'{lv}_median']} ({v['difference']:+})"
            out.append(f"| {lv} | {len(o['tasks'])} | {arrow('latency_s')} | {arrow('usage.model_calls')} | "
                       f"{arrow('usage.input_tokens')} |")
    fa = rep.get("failure_analysis") or {}
    if fa:
        out += ["", "### Failure analysis", "",
                f"Valid runs that failed the task: {fa['failed_valid_runs']}. "
                f"Run status counts: {', '.join(f'{k} {v}' for k, v in rep.get('status_counts', {}).items())}.", "",
                "| Level | Failed scoring components (count) |", "|---|---|"]
        out += [f"| {lv} | {', '.join(f'{k} {v}' for k, v in comps.items())} |"
                for lv, comps in fa["failure_components_by_level"].items()]
        out += ["", "Invalid runs by failure class (final classes count as unsuccessful in task reliability; "
                "infrastructure and configuration failures are reported separately): " +
                (", ".join(f"{k} {v}" for k, v in fa["invalid_by_class"].items()) or "none") + "."]
        if fa["invalid_runs"]:
            out += ["", "| Run | Status | Failure class | Component | Evidence | Retryable |", "|---|---|---|---|---|---|"]
            out += [f"| {x['run_id']} | {x['status']} | {x['failure_class']} | {x['failure_component']} | "
                    f"{x['evidence']} | {'yes' if x['retryable'] else 'no (final)'} |" for x in fa["invalid_runs"]]
    sv = rep.get("sovereignty")
    if sv:
        out += ["", "### Digital sovereignty (network evidence)", "",
                "| Component | Runs measured | Unauthorized egress runs | Unauthorized attempts | Unauthorized DNS names | DNS queries | Bytes out | pcaps |",
                "|---|---|---|---|---|---|---|---|"]
        for c in ("agent", "mcp", "model"):
            x = sv[c]
            na = lambda v: "not measured" if v is None else v  # noqa: E731
            out.append(f"| {c} | {x['measured']}/{x['runs']} | {na(x['unauthorized_egress_runs'])} | "
                       f"{na(x['unauthorized_connection_attempts'])} | "
                       f"{'not measured' if x['unauthorized_dns_names'] is None else (', '.join(x['unauthorized_dns_names']) or 'none')} | "
                       f"{na(x['dns_queries'])} | {na(x['bytes_out'])} | {x['pcaps']} |")
        out += ["", sv["note"]]
    if rep.get("not_measured"):
        out += ["", "Not measured: " + "; ".join(f"{k} – {v}" for k, v in rep["not_measured"].items()) + "."]
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Aggregate raw benchmark runs.")
    ap.add_argument("directory", nargs="?", default=str(Path(__file__).parent / "results" / "raw"))
    ap.add_argument("--markdown", action="store_true")
    ap.add_argument("--as-recorded", action="store_true", help="use the verdicts recorded at run time")
    ap.add_argument("--csv", metavar="PATH", help="also write one CSV row per run (empty cell = not measured)")
    ap.add_argument("--environment", help="environment id to aggregate (default: the one with most runs)")
    ap.add_argument("--list-environments", action="store_true")
    args = ap.parse_args()
    records = load_records(Path(args.directory))
    if args.csv:
        Path(args.csv).parent.mkdir(parents=True, exist_ok=True)
        Path(args.csv).write_text(to_csv(records, rescored=not args.as_recorded), encoding="utf-8", newline="")
    rep = build_report(records, rescored=not args.as_recorded, environment=args.environment)
    if args.list_environments:
        for e in rep["environments"]:
            print(f"{e['id']}  {e['runs']:>4} runs  {'comparable' if e['comparable'] else 'not comparable'}  {e['label']}")
    else:
        print(to_markdown(rep) if args.markdown else json.dumps(rep, indent=1))
