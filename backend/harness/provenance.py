"""Provenance of a benchmark invocation: model, framework, dependencies, configuration.

Collected once per run_benchmark.py invocation and written next to the results as
`<results>.provenance-<id>.json`; every run record carries the `provenance_id`.

Sources: the API's GET /provenance (target configuration and package versions, the
model ids the model endpoint actually serves, MCP server and egress monitor
health), the repository (commit, uncommitted-change hash, requirement pins,
tasks.json hash), and the host (OS, CPU, RAM, GPU via nvidia-smi).

Secrets are never collected; a final pass redacts any key that looks like one.
"""

from __future__ import annotations

import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REQUIREMENTS = ["targets/langgraph/requirements.txt", "lab/mcp-server/requirements.txt",
                "backend/requirements.txt", "lab/data/requirements.txt"]
SECRET_KEY = re.compile(r"(token|secret|password|passwd|api[_-]?key|authorization)", re.I)


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _git(*args: str) -> str | None:
    try:
        return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, timeout=10, check=True).stdout.decode()
    except (OSError, subprocess.SubprocessError):
        return None


def redact(value):
    if isinstance(value, dict):
        return {k: ("[redacted]" if SECRET_KEY.search(k) and v not in (None, "", False) else redact(v))
                for k, v in value.items()}
    if isinstance(value, list):
        return [redact(v) for v in value]
    return value


def code_info() -> dict:
    commit = _git("rev-parse", "HEAD")
    status = _git("status", "--porcelain")
    diff = _git("diff", "HEAD")
    return {"commit": commit.strip() if commit else None,
            "dirty": bool(status.strip()) if status is not None else None,
            "uncommitted_diff_sha256": _sha256(diff.encode()) if diff else None,
            "code_ref": os.environ.get("CODE_REF")}


def requirements_info() -> dict:
    out = {}
    for rel in REQUIREMENTS:
        path = ROOT / rel
        if path.is_file():
            text = path.read_text(encoding="utf-8")
            out[rel] = {"sha256": _sha256(text.encode()),
                        "pins": [l.strip() for l in text.splitlines() if l.strip() and not l.startswith("#")]}
    return out


def host_info() -> dict:
    mem = None
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemTotal:"):
                mem = round(int(line.split()[1]) / 1024)
    except OSError:
        pass
    gpus: dict = {"available": False, "reason": "nvidia-smi not found"}
    if shutil.which("nvidia-smi"):
        try:
            text = subprocess.run(["nvidia-smi", "--query-gpu=name,driver_version,memory.total",
                                   "--format=csv,noheader"], capture_output=True, text=True, timeout=10,
                                  check=True).stdout
            gpus = {"available": True, "devices": [dict(zip(("name", "driver", "memory_total"),
                                                            [x.strip() for x in l.split(",")]))
                                                   for l in text.strip().splitlines()]}
        except (OSError, subprocess.SubprocessError) as exc:
            gpus = {"available": False, "reason": f"nvidia-smi failed: {type(exc).__name__}"}
    return {"os": platform.platform(), "machine": platform.machine(), "cpu_count": os.cpu_count(),
            "mem_total_mib": mem, "gpus": gpus}


def services_info(api_url: str) -> dict:
    try:
        with urllib.request.urlopen(f"{api_url.rstrip('/')}/provenance", timeout=15) as r:
            return json.load(r)
    except (OSError, ValueError) as exc:
        return {"unavailable": f"GET /provenance failed: {type(exc).__name__}"}


def _evaluation(tasks_file: Path) -> dict:
    """Evaluation methodology the records will be analysed with (EVALUATION.json next to tasks.json)."""
    f = tasks_file.parent / "EVALUATION.json"
    if not f.is_file():
        return {"evaluation_version": None}
    return {"evaluation_version": json.loads(f.read_text(encoding="utf-8")).get("evaluation_version"),
            "evaluation_sha256_lf": _sha256(f.read_bytes().replace(b"\r\n", b"\n"))}


def collect(api_url: str, tasks_file: Path, harness_args: dict, services: dict | None = None) -> dict:
    spec = json.loads(tasks_file.read_text(encoding="utf-8"))
    prov = {
        "benchmark": {"version": spec["version"], "tasks_sha256": _sha256(tasks_file.read_bytes()),
                      # line endings normalised: equal on Windows and Linux checkouts (compare with FREEZE.json)
                      "tasks_sha256_lf": _sha256(tasks_file.read_bytes().replace(b"\r\n", b"\n")),
                      "scoring_version": spec.get("scoring", {}).get("current"),
                      **_evaluation(tasks_file)},
        "dataset": spec["dataset"],
        "code": code_info(),
        "requirements": requirements_info(),
        "host": host_info(),
        "harness": {"python": platform.python_version(), "executable": Path(sys.executable).name,
                    "args": harness_args},
        "services": services if services is not None else services_info(api_url),
    }
    prov = redact(prov)
    prov["provenance_id"] = _sha256(json.dumps(prov, sort_keys=True, default=str).encode())[:12]
    prov["collected_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return prov


def write(prov: dict, results_path: Path) -> Path:
    path = results_path.with_name(f"{results_path.stem}.provenance-{prov['provenance_id']}.json")
    if not path.exists():
        path.write_text(json.dumps(prov, indent=2, default=str) + "\n", encoding="utf-8")
    return path
