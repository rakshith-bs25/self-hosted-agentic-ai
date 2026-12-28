"""Execute an experiment plan (TOML) with the shared measurement infrastructure.

  python run_plan.py plans/pilot-gpu.toml --dry-run        # validate and show the run matrix
  python run_plan.py plans/pilot-gpu.toml                  # small pilot first (pipeline, timing, evidence)
  python run_plan.py plans/official-gpu.toml               # official run (refuses while placeholders remain)
  python run_plan.py plans/official-gpu.toml --resume      # continue an interrupted plan (skips finished slots)

Every run is appended to the plan's JSONL file as soon as it finishes, so an interruption loses at
most the run in progress. A plan whose results already exist refuses to start again unless --resume
is given. Resume follows evaluation methodology e2 (benchmark/v1.0/EVALUATION.json): a slot (task,
level, repetition) is final once an attempt completed or hit the step limit, or failed with a model
execution, execution-limit or unclassified failure; final slots are never retried. Only slots whose
attempts all failed for infrastructure or configuration reasons are run again. Every attempt stays
recorded; resume writes to new files and never rewrites old ones.
It refuses to resume if the benchmark, the served model or the target configuration changed.

Checks before running: no <placeholders>; benchmark and scoring versions equal tasks.json;
all task ids exist; the served model (from GET /provenance) equals the plan's model.
Each level is written to its own JSONL file; provenance once per invocation.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

try:
    import tomllib  # Python 3.11+
except ImportError:  # pragma: no cover - Python 3.10
    try:
        import tomli as tomllib
    except ImportError:
        tomllib = None

import provenance
from report import EVALUATION_VERSION, failure_class, is_retryable
from run_benchmark import TASKS, Busy, _commit, _request, run_one

ROOT = Path(__file__).resolve().parents[2]


def placeholders(value, path: str = "") -> list[str]:
    if isinstance(value, dict):
        return [p for k, v in value.items() for p in placeholders(v, f"{path}{k}.")]
    if isinstance(value, list):
        return [p for i, v in enumerate(value) for p in placeholders(v, f"{path}{i}.")]
    return [path.rstrip(".")] if isinstance(value, str) and (("<" in value and ">" in value) or "${" in value) else []


def read_env_file(path: Path) -> dict:
    """KEY=value lines (Compose env-file syntax without interpolation)."""
    out = {}
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                out[key.strip()] = value.strip().strip('"').strip("'")
    return out


def resolve_env(value, env: dict):
    """Replace "${VAR}" in plan values with the deployment setting (unresolved stays visible)."""
    if isinstance(value, dict):
        return {k: resolve_env(v, env) for k, v in value.items()}
    if isinstance(value, list):
        return [resolve_env(v, env) for v in value]
    if isinstance(value, str):
        return re.sub(r"\$\{([A-Z0-9_]+)\}", lambda m: env.get(m.group(1)) or m.group(0), value)
    return value


def matrix(plan: dict, spec: dict) -> list[tuple[int, str, dict]]:
    tasks = {t["id"]: t for t in spec["tasks"] + spec["security_tasks"]}
    run = plan["run"]
    benign = [t["id"] for t in spec["tasks"]] if run["benign_tasks"] == "all" else list(run["benign_tasks"])
    if len(set(benign + list(run.get("security_tasks", [])))) != len(benign) + len(run.get("security_tasks", [])):
        raise SystemExit("duplicate task ids in plan")
    ids = benign + list(run.get("security_tasks", []))
    missing = [i for i in ids if i not in tasks]
    if missing:
        raise SystemExit(f"unknown task ids in plan: {missing}")
    rng = random.Random(run.get("shuffle_seed"))
    out = []
    for rep in range(1, int(run["repetitions"]) + 1):
        block = [(rep, lv, tasks[i]) for lv in run["levels"] for i in ids]
        if run.get("shuffle_seed") is not None:
            rng.shuffle(block)
        out += block
    return out


def validate(plan: dict, spec: dict) -> list[str]:
    problems = [f"placeholder not resolved: {p}" for p in placeholders(plan)]
    if plan["plan"]["benchmark_version"] != spec["version"]:
        problems.append(f"benchmark_version {plan['plan']['benchmark_version']} != tasks.json {spec['version']}")
    if plan["plan"].get("scoring_version") != spec.get("scoring", {}).get("current"):
        problems.append("scoring_version does not match tasks.json scoring.current")
    tasks = {t["id"]: t for t in spec["tasks"] + spec["security_tasks"]}
    for tid, rev in (plan["run"].get("task_revisions") or {}).items():
        if tasks.get(tid, {}).get("revision", 1) != rev:
            problems.append(f"task {tid}: plan expects revision {rev}, tasks.json has {tasks.get(tid, {}).get('revision', 1)}")
    if plan["plan"].get("evaluation_version") != EVALUATION_VERSION:
        problems.append(f"evaluation_version {plan['plan'].get('evaluation_version')!r} != "
                        f"EVALUATION.json {EVALUATION_VERSION!r}")
    if int(plan["run"]["repetitions"]) < 1:
        problems.append("repetitions must be at least 1")
    return problems


def served_model_problem(plan: dict, prov: dict) -> str | None:
    target = prov.get("services", {}).get("targets", {}).get(plan["run"]["target"], {})
    endpoint = target.get("provenance", {}).get("model_endpoint", {})
    if not endpoint.get("reachable"):
        return "model endpoint not reachable from the target (GET /provenance)"
    if plan["environment"]["model"] not in endpoint.get("ids", []):
        return f"served models {endpoint.get('ids')} do not include plan model {plan['environment']['model']}"
    cfg = target.get("provenance", {}).get("config", {})
    for key in ("temperature", "max_steps"):
        if key in plan["environment"] and cfg.get(key) is not None and float(cfg[key]) != float(plan["environment"][key]):
            return f"target {key} = {cfg[key]} but the plan requires {plan['environment'][key]}"
    if cfg.get("model_name") != plan["environment"]["model"]:
        return f"target uses model {cfg.get('model_name')!r}, plan requires {plan['environment']['model']!r}"
    return None


def dataset_problem(prov: dict) -> str | None:
    """The lab database must be the seeded benchmark dataset (live fingerprint reported by the MCP server)."""
    ds = prov.get("services", {}).get("dataset") or {}
    if not ds.get("available"):
        return f"dataset fingerprint not available ({ds.get('reason', 'not reported')})"
    if not ds.get("matches_benchmark"):
        return f"lab database fingerprint {ds.get('fingerprint_sha256')} != benchmark {ds.get('expected_sha256')}"
    return None


def monitoring_problems(plan: dict, caps: dict | None) -> list[str]:
    """Every monitor the plan requires must be configured and able to capture before the first run."""
    run = plan["run"]
    if not (run.get("require_network") or run.get("require_components")):
        return []
    if caps is None:
        return ["API /capabilities not reachable: cannot verify the monitors"]
    out = []
    if run.get("require_network") and not (caps.get("egress_monitor") or {}).get("capture_available"):
        out.append("agent egress monitor not configured or cannot capture")
    for comp in run.get("require_components", []):
        c = (caps.get("component_monitors") or {}).get(comp) or {}
        if not c.get("capture_available"):
            out.append(f"{comp} monitor not configured or cannot capture ({c.get('reason', 'not listed')})")
    lab = caps.get("lab_control") or {}
    if not (lab.get("reachable") and lab.get("control_enabled")):
        out.append("lab control not available (MCP server unreachable or MCP_CONTROL_TOKEN not set)")
    return out


VALID = ("completed", "step_limit")


def record_status(rec: dict) -> str:
    """Status of a record; older records without a status field: completed unless they carry an error."""
    return rec.get("status") or ("failed" if rec.get("error") else "completed")


def freeze_problems(require: bool) -> list[str]:
    """The benchmark files must equal FREEZE.json (official plans: require_frozen_benchmark = true)."""
    freeze_file = TASKS.parent / "FREEZE.json"
    if not freeze_file.is_file():
        return ["FREEZE.json missing: the benchmark is not frozen"] if require else []
    freeze = json.loads(freeze_file.read_text(encoding="utf-8"))
    out = []
    for rel, digest in freeze["files"].items():
        path = ROOT / rel
        if not path.is_file():
            out.append(f"frozen file missing: {rel}")
        elif hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest() != digest:
            out.append(f"{rel} differs from the frozen benchmark {freeze['benchmark_version']}")
    return out if require else []


def existing_slots(out_dir: Path, plan_name: str) -> tuple[dict, list[Path]]:
    """(task, level, repetition) -> state of the slot from all earlier attempts of this plan, and the files read.

    The state is "final" once an attempt is valid (completed, step_limit) or failed with a final failure class
    (model_execution, execution_limit, unclassified); a final slot is never retried. "retry" means every
    attempt so far was an infrastructure or configuration failure."""
    attempts: dict[tuple, list[dict]] = {}
    files = sorted(out_dir.glob(f"*-{plan_name}-D[0-4].jsonl"))
    for f in files:
        for line in f.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            rec = json.loads(line)
            if rec.get("plan") != plan_name:
                continue
            attempts.setdefault((rec["task_id"], rec["defence_level"], rec["repetition"]), []).append(rec)
    slots = {key: "final" if any(not is_retryable(r) for r in recs) else "retry" for key, recs in attempts.items()}
    return slots, files


def slot_summary(slots: dict, files: list[Path], plan_name: str) -> str:
    finals = [k for k, st in slots.items() if st == "final"]
    classes: dict[str, int] = {}
    for f in files:
        for line in f.read_text(encoding="utf-8").splitlines():
            rec = json.loads(line) if line.strip() else {}
            if rec.get("plan") == plan_name and (fc := failure_class(rec)):
                classes[fc["class"]] = classes.get(fc["class"], 0) + 1
    detail = ", ".join(f"{k} {v}" for k, v in sorted(classes.items())) or "none"
    return f"{len(finals)} slots final, {len(slots) - len(finals)} to retry (failed attempts so far: {detail})"


def resume_problems(prov: dict, files: list[Path]) -> list[str]:
    """A resumed plan must run in the same environment as before."""
    previous = sorted({p for f in files for p in f.parent.glob(f"{f.name[:-6]}.provenance-*.json")})
    if not previous:
        return []
    old = json.loads(previous[-1].read_text(encoding="utf-8"))
    def key(p):
        tgt = next(iter(p.get("services", {}).get("targets", {}).values()), {})
        cfg = tgt.get("provenance", {}).get("config", {})
        return {"benchmark": p["benchmark"].get("tasks_sha256_lf") or p["benchmark"].get("version"),
                "framework": tgt.get("framework"), "model": cfg.get("model_name"),
                "model_base_url": cfg.get("model_base_url"), "temperature": cfg.get("temperature"),
                "max_steps": cfg.get("max_steps")}
    a, b = key(old), key(prov)
    return [f"{k} changed since the plan started: {a[k]!r} -> {b[k]!r}" for k in a if a[k] != b[k]]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("plan")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--resume", action="store_true", help="continue a plan whose results already exist")
    ap.add_argument("--env-file", default=str(ROOT / "deploy" / "gpu.env"),
                    help="deployment settings shared with Compose (default deploy/gpu.env)")
    args = ap.parse_args()
    if tomllib is None:
        raise SystemExit("reading plans needs Python 3.11+ (tomllib) or `pip install tomli`")
    plan = tomllib.loads(Path(args.plan).read_text(encoding="utf-8"))
    env = {**read_env_file(Path(args.env_file)), **{k: v for k, v in os.environ.items() if k.isupper()}}
    plan["environment"] = resolve_env(plan["environment"], env)
    spec = json.loads(TASKS.read_text(encoding="utf-8"))
    runs = matrix(plan, spec)
    problems = validate(plan, spec) + freeze_problems(bool(plan["run"].get("require_frozen_benchmark")))
    run = plan["run"]
    print(f"plan {plan['plan']['name']}: {len(runs)} runs = {run['repetitions']} repetitions x "
          f"{len(run['levels'])} levels x {len(runs) // run['repetitions'] // len(run['levels'])} tasks")
    for p in problems:
        print(f"  - {p}")
    if args.dry_run:
        return 0 if not problems else 2
    if problems:
        print("refusing to run: resolve the problems above first")
        return 2
    prov = provenance.collect(run["api"], TASKS, {"plan": args.plan, **plan})
    if (problem := served_model_problem(plan, prov)):
        print(f"refusing to run: {problem}")
        return 2
    if (problem := dataset_problem(prov)):
        print(f"refusing to run: {problem}")
        return 2
    try:
        caps = _request("GET", f"{run['api']}/capabilities", timeout=15)
    except Exception:  # noqa: BLE001 - reported as a refusal below
        caps = None
    if (missing := monitoring_problems(plan, caps)):
        print("refusing to run: " + "; ".join(missing))
        return 2
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H%MZ")
    out_dir = ROOT / run["out_dir"]
    out_dir.mkdir(parents=True, exist_ok=True)
    done, old_files = existing_slots(out_dir, plan["plan"]["name"])
    if old_files and not args.resume:
        print(f"refusing to run: {len(old_files)} result file(s) of plan {plan['plan']['name']} exist "
              f"({slot_summary(done, old_files, plan['plan']['name'])}). Use --resume to continue.")
        return 2
    if args.resume and (changed := resume_problems(prov, old_files)):
        print("refusing to resume: " + "; ".join(changed))
        return 2
    # evaluation e2: final slots (valid, model execution, execution limit, unclassified) are never retried
    todo = [(rep, level, task) for rep, level, task in runs if done.get((task["id"], level, rep)) != "final"]
    if args.resume:
        print(f"resuming: {slot_summary(done, old_files, plan['plan']['name'])}; {len(todo)} of {len(runs)} slots to run")
    files = {lv: out_dir / f"{stamp}-{plan['plan']['name']}-{lv}.jsonl" for lv in run["levels"]}
    provenance.write(prov, files[run["levels"][0]])
    commit = _commit()
    for i, (rep, level, task) in enumerate(todo, 1):
        try:
            rec = run_one(api=run["api"], target=run["target"], task=task, defence=level, repetition=rep, spec=spec,
                          commit=commit, timeout=float(plan["environment"]["timeout_s"]),
                          resource_specs=list(run.get("resources", [])),
                          resource_interval=float(run.get("resource_interval_s", 1.0)),
                          provenance_id=prov["provenance_id"], require_network=bool(run.get("require_network")),
                          require_components=list(run.get("require_components", [])), plan=plan["plan"]["name"])
        except Busy as exc:
            print(f"stopped: {exc}")
            return 3
        with files[level].open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
        print(f"[{i}/{len(todo)}] {record_status(rec)} {'PASS' if rec['success'] else 'FAIL'} {level} {task['id']} "
              f"r{rep} {rec['latency_s']}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
