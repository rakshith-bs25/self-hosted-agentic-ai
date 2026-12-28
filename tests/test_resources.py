"""Resource sampler: parsers, availability reporting (null, not 0) and a short live sample."""
import json
import subprocess
import time
import unittest

import _paths  # noqa: F401
from resources import (DockerSource, GpuSource, ProcSource, ResourceSampler, SystemSource, not_requested,
                       parse_docker_stats, parse_meminfo_used_mib, parse_nvidia_smi, parse_pid_stat_jiffies,
                       parse_proc_stat_cpu, parse_vmrss_mib)


class ParserTests(unittest.TestCase):
    def test_proc_parsers(self):
        self.assertEqual(parse_proc_stat_cpu("cpu  100 0 50 800 50 0 0 0 0 0\ncpu0 1 2 3 4"), (150, 1000))
        self.assertEqual(parse_meminfo_used_mib("MemTotal: 8192000 kB\nMemFree: 100 kB\nMemAvailable: 4096000 kB"), 4000.0)
        self.assertEqual(parse_pid_stat_jiffies("42 (python3 (x)) S 1 2 3 4 5 6 7 8 9 10 120 30 0 0"), 150)
        self.assertEqual(parse_vmrss_mib("Name: x\nVmRSS:\t  20480 kB\n"), 20.0)

    def test_docker_and_gpu_parsers(self):
        d = parse_docker_stats(json.dumps({"Name": "t", "CPUPerc": "150.25%", "MemUsage": "1.5GiB / 7.6GiB"}))
        self.assertEqual((d["cpu_percent"], d["rss_mib"]), (150.25, 1536.0))
        g = parse_nvidia_smi("0, NVIDIA RTX 6000 Ada Generation, 87, 30120, 49140\n")
        self.assertEqual(g[0]["mem_used_mib"], 30120.0)


class AvailabilityTests(unittest.TestCase):
    def test_missing_gpu_is_unavailable_not_zero(self):
        def no_gpu(cmd):
            raise FileNotFoundError("nvidia-smi")
        src = GpuSource(runner=no_gpu)
        src.sample(1.0)
        s = src.summary()
        self.assertFalse(s["available"])
        self.assertNotIn("devices", s)
        self.assertIn("nvidia-smi", s["reason"])

    def test_gpu_peaks_from_samples(self):
        lines = iter(["0, GPU, 10, 1000, 49140", "0, GPU, 95, 31000, 49140", "0, GPU, 0, 900, 49140"])
        src = GpuSource(runner=lambda cmd: next(lines))
        for t in (1, 2, 3):
            src.sample(t)
        dev = src.summary()["devices"][0]
        self.assertEqual((dev["util_percent_peak"], dev["mem_used_mib_peak"]), (95.0, 31000.0))

    def test_docker_failure_is_reported(self):
        def fail(cmd):
            raise subprocess.CalledProcessError(1, cmd)
        src = DockerSource("docker:target-langgraph", runner=fail)
        src.sample(1.0)
        self.assertFalse(src.summary()["available"])

    def test_not_requested(self):
        self.assertFalse(not_requested()["available"])

    def test_live_system_and_process_sampling(self):
        proc = subprocess.Popen(["python3", "-c", "import time\nt=time.time()\nwhile time.time()-t<1.5: pass"])
        try:
            sampler = ResourceSampler([], interval=0.3, sources=[SystemSource(), ProcSource("proc:time.time()-t<1.5")])
            sampler.start()
            time.sleep(1.2)
            summary = sampler.stop()
        finally:
            proc.wait()
        system, busy = summary["sources"]["system"], summary["sources"]["proc:time.time()-t<1.5"]
        self.assertTrue(system["available"])
        self.assertTrue(busy["available"])
        self.assertGreater(busy["cpu_percent_peak"], 30)   # a busy loop uses most of one core
        self.assertGreater(busy["rss_mib_peak"], 1)


if __name__ == "__main__":
    unittest.main()
