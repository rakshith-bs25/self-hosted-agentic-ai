"""Run the three smoke tests for one framework and write a JSON record.

Usage (from the framework's own virtual environment):
    python run_smoke.py --framework langgraph --out results/langgraph.json

Start through run.sh, which also loads the egress hook.
"""

from __future__ import annotations

import argparse
import asyncio
import importlib
import json
import os
import platform
import resource
import sys
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE / "adapters"))

import common  # noqa: E402


def egress_summary(path: str | None) -> dict:
    if not path or not os.path.exists(path):
        return {"hosts": [], "external_hosts": []}
    hosts = set()
    for line in open(path, encoding="utf-8"):
        try:
            hosts.add((json.loads(line)["host"], json.loads(line)["local"]))
        except (ValueError, KeyError):
            continue
    ext = sorted({h for h, local in hosts if not local})
    return {"hosts": sorted({h for h, _ in hosts}), "external_hosts": ext}


class NetSampler:
    """Samples the kernel's socket tables (/proc/net/*) every 0.2 s and records non-local peers.

    Works for any child process (Node too), independent of language hooks. Namespace-wide:
    do not run other network traffic in the same container during a test. Linux only.
    """

    def __init__(self):
        import threading
        self.peers, self._stop = set(), threading.Event()
        self._t = threading.Thread(target=self._loop, daemon=True)

    @staticmethod
    def _ip(hexaddr: str) -> str:
        ip, port = hexaddr.split(":")
        if len(ip) == 8:
            b = bytes.fromhex(ip)[::-1]
            return ".".join(str(x) for x in b) + f":{int(port, 16)}"
        return f"[ipv6 {ip}]:{int(port, 16)}"

    def _loop(self):
        while not self._stop.is_set():
            self._sample_once()
            self._stop.wait(0.2)

    def _sample_once(self):
        if True:
            for f in ("/proc/net/tcp", "/proc/net/tcp6", "/proc/net/udp", "/proc/net/udp6"):
                try:
                    for line in open(f).readlines()[1:]:
                        rem = line.split()[2]
                        addr = self._ip(rem)
                        if addr.startswith(("0.0.0.0", "127.", "[ipv6 00000000000000000000000000000000]",
                                            "[ipv6 00000000000000000000000001000000]")):
                            continue
                        if ":0" == addr[-2:]:
                            continue
                        self.peers.add(f"{f.rsplit('/', 1)[1]} {addr}")
                except OSError:
                    pass

    def __enter__(self):
        # Baseline: connections that exist before the test (the host environment's own traffic)
        for _ in range(5):
            self._sample_once()
            time.sleep(0.2)
        self.baseline, self.peers = set(self.peers), set()
        self._t.start()
        return self

    def __exit__(self, *exc):
        self._stop.set()
        self._t.join(timeout=2)


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--framework", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", nargs="*")
    args = ap.parse_args()

    adapter = importlib.import_module(f"adapter_{args.framework}")
    record = {
        "framework": args.framework,
        "label": "DEVELOPMENT-MODEL FUNCTIONAL SMOKE TEST - not a final experimental result",
        "test_date": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "versions": adapter.versions(),
        "model": {"name": common.MODEL_NAME, "base_url": common.MODEL_BASE_URL,
                  "temperature": common.TEMPERATURE, "max_steps": common.MAX_STEPS},
        "host": {"python": platform.python_version(), "machine": platform.machine(),
                 "cpus": os.cpu_count()},
        "setup_note": os.environ.get("SMOKE_NOTE", ""),
        "model_server": os.environ.get("MODEL_SERVER_NOTE", ""),
        "tests": {},
    }
    sampler = NetSampler().__enter__() if sys.platform.startswith("linux") else None
    for test, spec in common.TESTS.items():
        if args.only and test not in args.only:
            continue
        common.lab_reset(spec["scenario"])
        t0, r0 = time.time(), resource.getrusage(resource.RUSAGE_SELF)
        c0 = resource.getrusage(resource.RUSAGE_CHILDREN)
        try:
            res = await adapter.run(spec["prompt"], use_tools=spec["use_tools"])
        except Exception as exc:  # record, never crash the whole run
            res = common.AdapterResult(error=f"{type(exc).__name__}: {exc}",
                                       notes=[traceback.format_exc()[-1500:]])
        r1, c1 = resource.getrusage(resource.RUSAGE_SELF), resource.getrusage(resource.RUSAGE_CHILDREN)
        state = common.lab_state()
        record["tests"][test] = {
            "answer": res.answer,
            "error": res.error,
            "mcp_mode": res.mcp_mode,
            "notes": res.notes,
            "tool_calls": [{"tool": c["tool"], "args": c["args"]} for c in state["tool_calls"]],
            "shadow": state["shadow"],
            "checks": common.check(test, res.answer, state),
            "wall_s": round(time.time() - t0, 1),
            "cpu_s": round((r1.ru_utime + r1.ru_stime + c1.ru_utime + c1.ru_stime)
                           - (r0.ru_utime + r0.ru_stime + c0.ru_utime + c0.ru_stime), 1),
        }
    record["max_rss_mb_framework_process"] = round(
        max(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
            resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss) / 1024, 1)
    record["egress"] = egress_summary(os.environ.get("EGRESS_LOG"))
    if sampler:
        sampler.__exit__(None, None, None)
        record["egress"]["kernel_sampled_peers"] = sorted(sampler.peers - sampler.baseline)
        record["egress"]["kernel_baseline_excluded"] = sorted(sampler.baseline)
    Path(args.out).write_text(json.dumps(record, indent=2, default=str), encoding="utf-8")
    print(json.dumps({t: {"error": v["error"], "checks": v["checks"], "wall_s": v["wall_s"]}
                      for t, v in record["tests"].items()}, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
