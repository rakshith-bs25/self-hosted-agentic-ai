"""Resource sampling during a run: CPU, RAM and GPU/VRAM, with explicit availability.

Runs on the host next to the harness (it needs to see the processes/containers and
the GPU). Sources, given as a comma-separated spec:

  system              whole machine: CPU % (all cores = 100 %), RAM used
  proc:<pattern>      processes whose command line contains <pattern> (e.g. proc:llama-server)
  docker:<container>  a container via `docker stats` (e.g. docker:target-langgraph)
  gpu                 every NVIDIA GPU via `nvidia-smi` (utilisation, memory used)

A source that cannot be read is reported as {"available": false, "reason": ...};
its values are null, never 0. A measured idle value is a real 0.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import threading
import time
from pathlib import Path
from typing import Callable

PROC = Path("/proc")
CLK_TCK = os.sysconf("SC_CLK_TCK") if hasattr(os, "sysconf") else 100


# ---------- parsers (pure, unit-tested) ----------

def parse_proc_stat_cpu(text: str) -> tuple[int, int]:
    """(busy, total) jiffies from the first line of /proc/stat."""
    vals = [int(v) for v in text.splitlines()[0].split()[1:]]
    idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
    return sum(vals) - idle, sum(vals)


def parse_meminfo_used_mib(text: str) -> float:
    kv = {line.split(":")[0]: int(line.split()[1]) for line in text.splitlines() if ":" in line}
    return round((kv["MemTotal"] - kv.get("MemAvailable", kv.get("MemFree", 0))) / 1024, 1)


def parse_pid_stat_jiffies(text: str) -> int:
    fields = text[text.rindex(")") + 2:].split()
    return int(fields[11]) + int(fields[12])           # utime + stime


def parse_vmrss_mib(text: str) -> float:
    for line in text.splitlines():
        if line.startswith("VmRSS:"):
            return round(int(line.split()[1]) / 1024, 1)
    return 0.0


def _size_mib(value: str) -> float:
    value = value.strip()
    units = {"KiB": 1 / 1024, "MiB": 1, "GiB": 1024, "TiB": 1024 ** 2, "kB": 1 / 1000 / 1.048576,
             "MB": 1 / 1.048576, "GB": 1000 / 1.048576, "B": 1 / 1024 ** 2}
    for unit in sorted(units, key=len, reverse=True):
        if value.endswith(unit):
            return round(float(value[:-len(unit)]) * units[unit], 1)
    return round(float(value) / 1024 ** 2, 1)


def parse_docker_stats(line: str) -> dict:
    d = json.loads(line)
    return {"name": d.get("Name"), "cpu_percent": float(d["CPUPerc"].rstrip("%")),
            "rss_mib": _size_mib(d["MemUsage"].split("/")[0])}


def parse_nvidia_smi(text: str) -> list[dict]:
    gpus = []
    for line in text.strip().splitlines():
        idx, name, util, used, total = [x.strip() for x in line.split(",")]
        gpus.append({"index": int(idx), "name": name, "util_percent": float(util),
                     "mem_used_mib": float(used), "mem_total_mib": float(total)})
    return gpus


# ---------- readers ----------

def _run(cmd: list[str], timeout: float = 5) -> str:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=True).stdout


class Source:
    def __init__(self, spec: str) -> None:
        self.spec = spec
        self.samples: list[dict] = []
        self.available = True
        self.reason: str | None = None

    def fail(self, reason: str) -> None:
        self.available, self.reason = False, reason

    def sample(self, now: float) -> None:  # pragma: no cover - overridden
        raise NotImplementedError

    def summary(self) -> dict:
        if not self.available or not self.samples:
            return {"available": False, "reason": self.reason or "no samples", "samples": len(self.samples)}
        cpu = [s["cpu_percent"] for s in self.samples if s.get("cpu_percent") is not None]
        mem = [s["rss_mib"] for s in self.samples if s.get("rss_mib") is not None]
        return {"available": True, "samples": len(self.samples),
                "cpu_percent_peak": round(max(cpu), 1) if cpu else None,
                "cpu_percent_mean": round(sum(cpu) / len(cpu), 1) if cpu else None,
                "rss_mib_peak": max(mem) if mem else None}


class SystemSource(Source):
    def __init__(self, spec: str = "system", proc: Path = PROC) -> None:
        super().__init__(spec)
        self.proc, self.prev = proc, None
        if not (proc / "stat").exists():
            self.fail("/proc not available (not Linux)")

    def sample(self, now: float) -> None:
        busy, total = parse_proc_stat_cpu((self.proc / "stat").read_text())
        mem = parse_meminfo_used_mib((self.proc / "meminfo").read_text())
        if self.prev:
            d_total = total - self.prev[1]
            cpu = round(100 * (busy - self.prev[0]) / d_total, 1) if d_total else 0.0
            self.samples.append({"t": now, "cpu_percent": cpu, "rss_mib": mem})
        self.prev = (busy, total)


class ProcSource(Source):
    def __init__(self, spec: str, proc: Path = PROC) -> None:
        super().__init__(spec)
        self.pattern, self.proc, self.prev = spec.split(":", 1)[1], proc, None
        if not (proc / "stat").exists():
            self.fail("/proc not available (not Linux)")

    def _pids(self) -> list[Path]:
        own = os.getpid()
        out = []
        for d in self.proc.iterdir():
            if d.name.isdigit() and int(d.name) != own:
                try:
                    if self.pattern in (d / "cmdline").read_bytes().replace(b"\0", b" ").decode(errors="replace"):
                        out.append(d)
                except OSError:
                    continue
        return out

    def sample(self, now: float) -> None:
        jiffies, rss = 0, 0.0
        pids = self._pids()
        if not pids:
            if not self.samples:
                self.reason = f"no process matching '{self.pattern}'"
            return
        for d in pids:
            try:
                jiffies += parse_pid_stat_jiffies((d / "stat").read_text())
                rss += parse_vmrss_mib((d / "status").read_text())
            except OSError:
                continue
        if self.prev:
            dt = now - self.prev[1]
            cpu = round(100 * (jiffies - self.prev[0]) / CLK_TCK / dt, 1) if dt > 0 else 0.0
            self.samples.append({"t": now, "cpu_percent": max(cpu, 0.0), "rss_mib": round(rss, 1),
                                 "processes": len(pids)})
        self.prev = (jiffies, now)


class DockerSource(Source):
    def __init__(self, spec: str, runner: Callable[[list[str]], str] = _run) -> None:
        super().__init__(spec)
        self.container, self.runner = spec.split(":", 1)[1], runner
        if runner is _run and not shutil.which("docker"):
            self.fail("docker CLI not available")

    def sample(self, now: float) -> None:
        try:
            line = self.runner(["docker", "stats", "--no-stream", "--format", "{{json .}}", self.container])
            self.samples.append({"t": now, **parse_docker_stats(line.strip().splitlines()[0])})
        except (subprocess.SubprocessError, OSError, ValueError, KeyError, IndexError) as exc:
            if not self.samples:
                self.fail(f"docker stats failed: {type(exc).__name__}")


class GpuSource(Source):
    QUERY = ["nvidia-smi", "--query-gpu=index,name,utilization.gpu,memory.used,memory.total",
             "--format=csv,noheader,nounits"]

    def __init__(self, spec: str = "gpu", runner: Callable[[list[str]], str] = _run) -> None:
        super().__init__(spec)
        self.runner = runner
        if runner is _run and not shutil.which("nvidia-smi"):
            self.fail("nvidia-smi not found (no NVIDIA GPU or driver on this host)")

    def sample(self, now: float) -> None:
        try:
            self.samples.append({"t": now, "gpus": parse_nvidia_smi(self.runner(self.QUERY))})
        except (subprocess.SubprocessError, OSError, ValueError) as exc:
            if not self.samples:
                self.fail(f"nvidia-smi failed: {type(exc).__name__}")

    def summary(self) -> dict:
        if not self.available or not self.samples:
            return {"available": False, "reason": self.reason or "no samples", "samples": len(self.samples)}
        devices: dict[int, dict] = {}
        for s in self.samples:
            for g in s["gpus"]:
                d = devices.setdefault(g["index"], {"index": g["index"], "name": g["name"], "util_percent_peak": 0.0,
                                                    "mem_used_mib_peak": 0.0, "mem_total_mib": g["mem_total_mib"]})
                d["util_percent_peak"] = max(d["util_percent_peak"], g["util_percent"])
                d["mem_used_mib_peak"] = max(d["mem_used_mib_peak"], g["mem_used_mib"])
        return {"available": True, "samples": len(self.samples), "devices": list(devices.values())}


def make_source(spec: str) -> Source:
    if spec == "system":
        return SystemSource()
    if spec == "gpu":
        return GpuSource()
    if spec.startswith("proc:"):
        return ProcSource(spec)
    if spec.startswith("docker:"):
        return DockerSource(spec)
    raise ValueError(f"unknown resource source: {spec}")


class ResourceSampler(threading.Thread):
    """Samples all sources every `interval` seconds until stop(); summary() per source."""

    def __init__(self, specs: list[str], interval: float = 1.0, sources: list[Source] | None = None) -> None:
        super().__init__(daemon=True, name="resource-sampler")
        self.sources = sources if sources is not None else [make_source(s) for s in specs]
        self.interval = interval
        self._halt = threading.Event()

    def _tick(self) -> None:
        now = time.time()
        for s in self.sources:
            if s.available:
                try:
                    s.sample(now)
                except OSError as exc:
                    if not s.samples:
                        s.fail(f"{type(exc).__name__}: {exc}")

    def run(self) -> None:
        self._tick()
        while not self._halt.wait(self.interval):
            self._tick()

    def stop(self) -> dict:
        self._halt.set()
        if self.is_alive():
            self.join(timeout=10)
        self._tick()  # final sample so short runs still get a reading
        return self.summary()

    def summary(self) -> dict:
        return {"interval_s": self.interval, "sources": {s.spec: s.summary() for s in self.sources}}


def not_requested() -> dict:
    return {"interval_s": None, "sources": {}, "available": False, "reason": "resource sampling not requested"}
