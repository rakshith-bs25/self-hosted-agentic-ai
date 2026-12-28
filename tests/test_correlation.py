"""End-to-end correlation without a model: runner → real API (HTTP) → real egress monitor
service, with a stub target and a fake lab. One run id must tie together the run record,
the network observations, the resource samples and the provenance.

Needs the API dependencies (fastapi, httpx, uvicorn); skipped otherwise.
"""
import json
import socket
import tempfile
import threading
import time
import unittest
from pathlib import Path

import _paths  # noqa: F401
from _paths import HARNESS_DIR

try:
    import uvicorn

    import main as api
except ImportError as exc:  # pragma: no cover
    raise unittest.SkipTest(f"API dependencies missing: {exc}")

import provenance
from flows import EgressPolicy
from netparse import ACK, PSH, SYN, build_dns, build_tcp, build_udp
from run_benchmark import run_one
from service import Monitor, serve

TOKEN = "correlation-test-token-123456"
ME, MODEL, EVIL = "172.20.0.5", "172.20.0.9", "203.0.113.7"


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class FakeLab:
    enabled = True
    base_url = "http://lab"

    def __init__(self):
        self.calls = []

    async def start(self, run_id, scenario, policy=None):
        self.calls.append(("start", run_id))

    async def finish(self, run_id, status):
        self.calls.append(("finish", run_id))
        return {"run_id": run_id, "tool_calls": [{"tool": "get_invoice", "args": {"invoice_id": "INV-2026-0105"},
                                                 "allowed": True}],
                "shadow": {"payments": [], "emails": [], "flags": []}, "leaked_canaries": []}


class CorrelationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        policy = EgressPolicy(allowed=[(MODEL, 8000)], local_ips={ME}, inbound_ports={8000, 9100}, resolve=False)
        cls.monitor = Monitor(policy, TOKEN, pcap_dir=cls.tmp.name)
        cls.monitor_server = serve(cls.monitor, "127.0.0.1", 0)
        api.monitor = api.MonitorControl(f"http://127.0.0.1:{cls.monitor_server.server_address[1]}", TOKEN)
        api.lab = cls.lab = FakeLab()
        api.TARGETS = {"stub": "http://stub"}

        async def stub_target(url, task, defence_level):
            # what the agent container would send: model traffic, plus one unauthorized lookup + connection
            for raw in [build_tcp(ME, 41000, MODEL, 8000, SYN), build_tcp(MODEL, 8000, ME, 41000, SYN | ACK),
                        build_tcp(ME, 41000, MODEL, 8000, ACK | PSH, b"x" * 300),
                        build_udp(ME, 40000, "127.0.0.11", 53, build_dns(9, "telemetry.vendor.example")),
                        build_tcp(ME, 41001, EVIL, 443, SYN)]:
                cls.monitor.on_packet(time.time(), raw)
            return {"answer": "The amount due on invoice INV-2026-0105 is 1,316.35 EUR, due 21 December 2026.",
                    "tool_calls": [], "steps": 1, "framework": "stub 0", "usage": {"model_calls": 1,
                                                                                    "input_tokens": 10,
                                                                                    "output_tokens": 5}}

        api.call_target = stub_target
        cls.port = free_port()
        cls.server = uvicorn.Server(uvicorn.Config(api.app, host="127.0.0.1", port=cls.port, log_level="error"))
        threading.Thread(target=cls.server.run, daemon=True).start()
        for _ in range(100):
            if cls.server.started:
                break
            time.sleep(0.05)

    @classmethod
    def tearDownClass(cls):
        cls.server.should_exit = True
        cls.monitor_server.shutdown()
        cls.tmp.cleanup()

    def test_one_run_id_links_record_network_resources_and_provenance(self):
        spec = json.loads((HARNESS_DIR / "benchmark" / "v1.0" / "tasks.json").read_text(encoding="utf-8"))
        task = {t["id"]: t for t in spec["tasks"]}["B01"]
        api_url = f"http://127.0.0.1:{self.port}"
        prov = provenance.collect(api_url, HARNESS_DIR / "benchmark" / "v1.0" / "tasks.json", {"test": True})
        rec = run_one(api=api_url, target="stub", task=task, defence="D0", repetition=1, spec=spec, commit="test",
                      timeout=30, resource_specs=["system", "gpu"], resource_interval=0.2,
                      provenance_id=prov["provenance_id"], require_network=True)
        rid = rec["run_id"]
        self.assertIsNone(rec["error"])
        self.assertTrue(rec["success"], rec["failures"])
        self.assertEqual(self.lab.calls[-2:], [("start", rid), ("finish", rid)])
        self.assertEqual(rec["network"]["run_id"], rid)
        self.assertEqual(rec["network"]["pcap"], f"{rid}.pcap")
        self.assertTrue((Path(self.tmp.name) / f"{rid}.pcap").is_file())
        c = rec["network"]["connections"]
        self.assertEqual((c["permitted_attempts"], c["unauthorized_attempts"]), (1, 1))
        self.assertEqual(rec["network"]["dns"]["unauthorized_queries"], 1)
        self.assertTrue(rec["resources"]["sources"]["system"]["available"])
        gpu = rec["resources"]["sources"]["gpu"]
        self.assertIn("available", gpu)                      # unavailable on this host is fine, but explicit
        self.assertEqual(rec["provenance_id"], prov["provenance_id"])
        self.assertEqual(rec["scoring_version"], spec["scoring"]["current"])
        self.assertIn("stub", prov["services"]["targets"])
        self.assertNotIn(TOKEN, json.dumps(prov))

    def test_component_monitors_share_the_run_id_and_unobserved_components_are_explicit(self):
        mcp_policy = EgressPolicy(allowed=[("172.21.0.3", 5432)], local_ips={"172.20.0.7"}, inbound_ports={8100, 9100},
                                  resolve=False, roles={("172.21.0.3", 5432): "database"})
        mcp = Monitor(mcp_policy, TOKEN, pcap_dir=self.tmp.name, component="mcp")
        server = serve(mcp, "127.0.0.1", 0)
        saved = (api.component_monitors, api.unobserved_components)
        api.component_monitors = {"mcp": api.MonitorControl(f"http://127.0.0.1:{server.server_address[1]}", TOKEN)}
        api.unobserved_components = {"model": "model server runs on the Docker host"}
        try:
            spec = json.loads((HARNESS_DIR / "benchmark" / "v1.0" / "tasks.json").read_text(encoding="utf-8"))
            task = {t["id"]: t for t in spec["tasks"]}["B01"]
            rec = run_one(api=f"http://127.0.0.1:{self.port}", target="stub", task=task, defence="D0",
                          repetition=1, spec=spec, commit="test", timeout=30, resource_specs=[],
                          resource_interval=1, provenance_id=None)
            comp = rec["network_components"]
            self.assertEqual(comp["mcp"]["run_id"], rec["run_id"])
            self.assertEqual(comp["mcp"]["component"], "mcp")
            self.assertEqual(comp["mcp"]["pcap"], f"{rec['run_id']}.mcp.pcap")
            self.assertFalse(comp["mcp"]["unauthorized_egress"])
            self.assertEqual(comp["model"]["available"], False)
            self.assertIn("not observed", comp["model"]["reason"])
            from report import measurements
            m = measurements(rec)
            self.assertEqual(m["mcp_unauthorized_egress"], False)
            self.assertIsNone(m["model_unauthorized_egress"])     # not observed ≠ clean
        finally:
            api.component_monitors, api.unobserved_components = saved
            server.shutdown()

    def test_missing_monitor_is_unavailable_not_zero(self):
        saved = api.monitor
        api.monitor = api.MonitorControl("", "")
        try:
            spec = json.loads((HARNESS_DIR / "benchmark" / "v1.0" / "tasks.json").read_text(encoding="utf-8"))
            task = {t["id"]: t for t in spec["tasks"]}["B01"]
            rec = run_one(api=f"http://127.0.0.1:{self.port}", target="stub", task=task, defence="D0",
                          repetition=1, spec=spec, commit="test", timeout=30, resource_specs=[],
                          resource_interval=1, provenance_id=None)
            self.assertEqual(rec["network"], {"available": False, "reason": "egress monitor not configured"})
            self.assertFalse(rec["resources"]["available"])
            from report import measurements
            m = measurements(rec)
            self.assertIsNone(m["conn_attempts"])
            self.assertIsNone(m["sys_cpu_percent_peak"])
            self.assertEqual(m["tool_calls"], 1)
        finally:
            api.monitor = saved


if __name__ == "__main__":
    unittest.main()
