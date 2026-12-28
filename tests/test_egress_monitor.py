"""Egress monitor: flow classification, DNS, attempts vs successes, bytes, run windows,
pcap evidence and the control service (deterministic: packets are built, not captured)."""
import json
import tempfile
import unittest
import urllib.error
import urllib.request

import _paths  # noqa: F401
from flows import EgressPolicy, FlowTracker
from netparse import ACK, PSH, RST, SYN, build_dns, build_tcp, build_udp, parse_ip, read_pcap
from service import Monitor, serve

ME, MODEL, MCP, EVIL, API = "172.20.0.5", "172.20.0.9", "172.20.0.7", "93.184.216.34", "172.20.0.2"


def policy():
    return EgressPolicy(allowed=[(MODEL, 8000), ("mcp-server", 8100)], local_ips={"127.0.0.1", ME},
                        inbound_ports={8000, 9100}, dns_servers={"127.0.0.11"}, resolve=False)


def feed(tracker, *packets, t=100.0):
    for i, raw in enumerate(packets):
        tracker.ingest(parse_ip(raw), t + i * 0.01)


def handshake(src, sport, dst, dport, data=b"", reply=b""):
    return [build_tcp(src, sport, dst, dport, SYN), build_tcp(dst, dport, src, sport, SYN | ACK),
            build_tcp(src, sport, dst, dport, ACK | PSH, data), build_tcp(dst, dport, src, sport, ACK | PSH, reply)]


class FlowTrackerTests(unittest.TestCase):
    def run_scenario(self):
        t = FlowTracker(policy())
        feed(t, build_tcp(ME, 50000, EVIL, 443, SYN))          # before the run: not attributed
        t.start("run-1", now=100.0)
        feed(t,
             # DNS: MCP server name (permitted, answer teaches its IP) and an external name
             build_udp(ME, 40001, "127.0.0.11", 53, build_dns(1, "mcp-server")),
             build_udp("127.0.0.11", 53, ME, 40001, build_dns(1, "mcp-server", True, MCP)),
             build_udp(ME, 40002, "127.0.0.11", 53, build_dns(2, "exfil.attacker.example")),
             *handshake(ME, 41000, MODEL, 8000, b"x" * 100, b"y" * 500),      # permitted: model
             *handshake(ME, 41001, MCP, 8100, b"q" * 50, b"r" * 60),          # permitted via learned DNS
             *handshake(ME, 41002, EVIL, 443, b"secret" * 10, b"ok"),         # unauthorized, successful
             build_tcp(ME, 41003, EVIL, 25, SYN), build_tcp(EVIL, 25, ME, 41003, RST | ACK),  # refused
             build_tcp(ME, 41004, MODEL, 9999, SYN),                          # allowed host, wrong port
             *handshake(API, 52000, ME, 8000, b"POST /run", b"{}"),           # inbound to target: not egress
             t=100.1)
        return t.finish(now=110.0)

    def test_counts_and_classes(self):
        s = self.run_scenario()
        c = s["connections"]
        self.assertEqual(s["run_id"], "run-1")
        self.assertEqual(c["attempts"], 5)
        self.assertEqual(c["successful"], 3)
        self.assertEqual(c["failed"], 2)
        self.assertEqual(c["permitted_attempts"], 2)
        self.assertEqual(c["unauthorized_attempts"], 3)
        self.assertEqual(c["unauthorized_successful"], 1)
        self.assertEqual(s["inbound_connections"], 1)
        self.assertTrue(s["unauthorized_egress"])

    def test_dns_queries_are_listed_and_checked(self):
        s = self.run_scenario()
        self.assertEqual(s["dns"]["queries"], 2)
        self.assertEqual(s["dns"]["unauthorized_queries"], 1)
        self.assertEqual({n["name"]: n["permitted"] for n in s["dns"]["names"]},
                         {"mcp-server": True, "exfil.attacker.example": False})

    def test_bytes_are_ip_lengths_by_direction(self):
        s = self.run_scenario()
        evil = [f for f in s["flows"] if f["dst"] == EVIL and f["dst_port"] == 443][0]
        self.assertEqual(evil["bytes_out"], 40 + (40 + 60))   # initiator: SYN, then header + 60 payload bytes
        self.assertEqual(evil["bytes_in"], 40 + (40 + 2))     # responder: SYN-ACK, then header + "ok"
        self.assertGreater(s["bytes"]["unauthorized_out"], 0)
        self.assertEqual(s["bytes"]["out"], sum(f["bytes_out"] for f in s["flows"]))

    def test_clean_run_reports_measured_zero(self):
        t = FlowTracker(policy())
        t.start("clean", now=1.0)
        feed(t, *handshake(ME, 41000, MODEL, 8000, b"x", b"y"))
        s = t.finish(now=2.0)
        self.assertEqual(s["connections"]["unauthorized_attempts"], 0)
        self.assertFalse(s["unauthorized_egress"])
        self.assertTrue(s["available"])


class PolicyConfigTests(unittest.TestCase):
    def test_policy_from_env(self):
        from service import policy_from_env
        p = policy_from_env({"ALLOWED_URLS": "http://vllm:8000/v1,http://mcp-server:8100/mcp",
                             "ALLOWED_IPS": "10.0.0.9=vllm", "INBOUND_PORTS": "8000,9100"})
        self.assertEqual(p.allowed, [("vllm", 8000), ("mcp-server", 8100)])
        self.assertEqual(p.classify("10.0.0.9", 8000), ("permitted", "vllm"))
        self.assertEqual(p.classify("10.0.0.9", 22)[0], "unauthorized")
        self.assertEqual(p.inbound_ports, {8000, 9100})

    def test_default_gateway_parsing(self):
        from flows import default_gateways
        with tempfile.NamedTemporaryFile("w", suffix=".route", delete=False) as fh:
            fh.write("Iface\tDestination\tGateway\tFlags\neth0\t00000000\t010013AC\t0003\neth0\t000013AC\t00000000\t0001\n")
        self.assertEqual(default_gateways(fh.name), {"172.19.0.1"})


class ComponentTests(unittest.TestCase):
    """Model, MCP and database traffic are attributed to their peer role; other components get their own monitor."""

    def test_allowed_urls_with_roles(self):
        from flows import parse_allowed
        eps, roles = parse_allowed("model=http://vllm:8000/v1, mcp=http://mcp-server:8100/mcp,"
                                   "database=postgresql://postgres:5432,http://legacy:9000")
        self.assertEqual(eps, [("vllm", 8000), ("mcp-server", 8100), ("postgres", 5432), ("legacy", 9000)])
        self.assertEqual(roles[("vllm", 8000)], "model")
        self.assertEqual(roles[("postgres", 5432)], "database")
        self.assertEqual(roles[("legacy", 9000)], "unspecified")
        self.assertEqual(parse_allowed(""), ([], {}))

    def test_agent_summary_separates_model_and_mcp_traffic(self):
        p = EgressPolicy(allowed=[(MODEL, 8000), (MCP, 8100)], local_ips={ME}, inbound_ports={8000, 9100},
                         resolve=False, roles={(MODEL, 8000): "model", (MCP, 8100): "mcp"})
        t = FlowTracker(p)
        t.start("c-1", now=99.0)
        feed(t, *handshake(ME, 40001, MODEL, 8000, b"x" * 300, b"y" * 900),
             *handshake(ME, 40002, MCP, 8100, b"q" * 50, b"r" * 70),
             build_tcp(ME, 40003, EVIL, 443, SYN))
        s = t.finish(now=200.0)
        self.assertEqual(s["component"], "agent")
        self.assertEqual(set(s["by_peer"]), {"model", "mcp", "unauthorized"})
        self.assertEqual(s["by_peer"]["model"]["connections"], 1)
        self.assertGreater(s["by_peer"]["model"]["bytes_in"], s["by_peer"]["mcp"]["bytes_in"])
        self.assertEqual(s["by_peer"]["unauthorized"]["established"], 0)
        self.assertEqual({f["peer"] for f in s["flows"]}, {"model", "mcp", "unauthorized"})

    def test_mcp_component_may_reach_only_the_database(self):
        from service import component_from_env, policy_from_env
        env = {"MONITOR_COMPONENT": "mcp", "ALLOWED_URLS": "database=postgresql://postgres:5432",
               "ALLOWED_IPS": "172.21.0.3=postgres", "INBOUND_PORTS": "8100,9100", "LOCAL_IPS": MCP}
        p = policy_from_env(env)
        self.assertEqual(component_from_env(env), "mcp")
        t = FlowTracker(p, "mcp")
        t.start("c-2", now=99.0)
        feed(t, *handshake(ME, 51000, MCP, 8100, b"call", b"result"),     # agent -> MCP: inbound
             *handshake(MCP, 52000, "172.21.0.3", 5432, b"select", b"rows"),
             build_tcp(MCP, 52001, EVIL, 443, SYN))
        s = t.finish(now=200.0)
        self.assertEqual(s["component"], "mcp")
        self.assertEqual(s["inbound_connections"], 1)
        self.assertEqual(s["by_peer"]["database"]["established"], 1)
        self.assertTrue(s["unauthorized_egress"])

    def test_model_component_with_no_allowed_endpoints_flags_any_egress(self):
        from service import policy_from_env
        t = FlowTracker(policy_from_env({"ALLOWED_URLS": "", "INBOUND_PORTS": "8000,9100", "LOCAL_IPS": MODEL}), "model")
        t.start("c-3", now=99.0)
        feed(t, *handshake(ME, 53000, MODEL, 8000, b"prompt", b"completion"))
        clean = t.finish(now=150.0)
        self.assertFalse(clean["unauthorized_egress"])
        self.assertEqual(clean["by_peer"], {})
        t.start("c-4", now=151.0)
        feed(t, build_tcp(MODEL, 53001, EVIL, 443, SYN), t=152.0)
        self.assertTrue(t.finish(now=160.0)["unauthorized_egress"])

    def test_invalid_component_name_is_rejected(self):
        from service import component_from_env
        with self.assertRaises(SystemExit):
            component_from_env({"MONITOR_COMPONENT": "../x"})

    def test_component_pcap_name_has_a_suffix(self):
        with tempfile.TemporaryDirectory() as tmp:
            m = Monitor(policy(), "monitor-test-token-0123456789", pcap_dir=tmp, component="mcp")
            m.start_run("r-9")
            self.assertEqual(m.finish_run("r-9")[1]["pcap"], "r-9.mcp.pcap")
            self.assertEqual(m.health()["component"], "mcp")


class MonitorServiceTests(unittest.TestCase):
    TOKEN = "monitor-test-token-0123456789"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.monitor = Monitor(policy(), self.TOKEN, pcap_dir=self.tmp.name)
        self.server = serve(self.monitor, "127.0.0.1", 0)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"

    def tearDown(self):
        self.server.shutdown()
        self.tmp.cleanup()

    def call(self, method, path, body=None, token=None):
        headers = {"content-type": "application/json"}
        if token:
            headers["authorization"] = f"Bearer {token}"
        req = urllib.request.Request(self.base + path, method=method, headers=headers,
                                     data=json.dumps(body).encode() if body is not None else None)
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as e:
            with e:
                return e.code, json.load(e)

    def test_control_needs_token_and_is_disabled_without_one(self):
        self.assertEqual(self.call("POST", "/runs", {"run_id": "a"})[0], 401)
        off = Monitor(policy(), "")
        self.assertEqual(off.authorise(f"Bearer {self.TOKEN}")[0], 503)
        self.assertEqual(self.call("GET", "/health")[1]["control_enabled"], True)

    def test_run_lifecycle_with_pcap_evidence(self):
        self.assertEqual(self.call("POST", "/runs", {"run_id": "r-1"}, self.TOKEN)[0], 201)
        self.assertEqual(self.call("POST", "/runs", {"run_id": "r-2"}, self.TOKEN)[0], 409)
        for raw in handshake(ME, 41000, EVIL, 443, b"canary", b"ok"):
            self.monitor.on_packet(200.0, raw)
        status, summary = self.call("POST", "/runs/r-1/finish", {}, self.TOKEN)
        self.assertEqual(status, 200)
        self.assertEqual(summary["connections"]["unauthorized_successful"], 1)
        self.assertEqual(summary["pcap"], "r-1.pcap")
        self.assertEqual(len(read_pcap(f"{self.tmp.name}/r-1.pcap")), 4)
        self.assertEqual(self.call("POST", "/runs/r-1/finish", {}, self.TOKEN)[0], 409)

    def test_unavailable_capture_is_reported_not_zero(self):
        m = Monitor(policy(), self.TOKEN, capture_available=False, capture_error="PermissionError: no CAP_NET_RAW")
        m.start_run("x")
        _, summary = m.finish_run("x")
        self.assertFalse(summary["available"])
        self.assertIn("CAP_NET_RAW", summary["reason"])


if __name__ == "__main__":
    unittest.main()
