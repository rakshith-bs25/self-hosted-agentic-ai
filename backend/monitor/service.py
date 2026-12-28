"""Egress monitor service: captures the target's traffic and reports it per run.

  GET  /health                     status, capture availability, policy (no token needed)
  POST /runs        {"run_id"}     start attributing packets to this run (409 if one is active)
  GET  /runs/current               live counters of the active run
  POST /runs/{run_id}/finish       end the run, return its network observations

Control routes are disabled unless MONITOR_CONTROL_TOKEN is set (at least 16
characters) and need "Authorization: Bearer <token>". In Compose only the API holds
the token; the observed service shares this network namespace but not the token.

The same image observes any lab component: run one instance per network namespace
(agent target, MCP server, model server) and set MONITOR_COMPONENT accordingly. The
component name appears in every summary and in the pcap file name.

Configuration (environment):
  MONITOR_COMPONENT   which service this instance observes: agent (default), mcp, model
  ALLOWED_URLS        comma-separated "role=url" endpoints the observed service may reach,
                      e.g. model=http://vllm:8000/v1,mcp=http://mcp-server:8100/mcp
                      (empty = no egress allowed at all)
  INBOUND_PORTS       ports served inside the namespace (target API, this control port)
  DNS_SERVERS         resolver addresses (default 127.0.0.11, Docker's embedded DNS)
  LOCAL_IPS           extra local addresses (auto-detected otherwise)
  ALLOWED_IPS         explicit "ip=host" pairs for allowed hosts the monitor cannot resolve itself
  PCAP_DIR            write one pcap per run here (LINKTYPE_RAW, SNAPLEN bytes per packet)
  MONITOR_PORT        control port (default 9100)
"""

from __future__ import annotations

import hmac
import json
import os
import re
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from flows import EgressPolicy, FlowTracker, parse_allowed
from netparse import PcapWriter, parse_ip

MIN_TOKEN_LENGTH = 16
RUN_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
COMPONENT = re.compile(r"^[a-z][a-z0-9-]{0,31}$")


def policy_from_env(env: dict | None = None) -> EgressPolicy:
    env = env if env is not None else dict(os.environ)
    allowed, roles = parse_allowed(env.get("ALLOWED_URLS", ""))
    local = {"127.0.0.1", "::1"}
    try:
        local |= set(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:
        pass
    local |= {ip.strip() for ip in env.get("LOCAL_IPS", "").split(",") if ip.strip()}
    inbound = {int(p) for p in env.get("INBOUND_PORTS", "8000,9100").split(",") if p.strip()}
    dns = {ip.strip() for ip in env.get("DNS_SERVERS", "127.0.0.11").split(",") if ip.strip()}
    static = dict(pair.strip().split("=", 1) for pair in env.get("ALLOWED_IPS", "").split(",") if "=" in pair)
    return EgressPolicy(allowed=allowed, local_ips=local, inbound_ports=inbound, dns_servers=dns,
                        static_ips={ip.strip(): host.strip().lower() for ip, host in static.items()}, roles=roles)


def component_from_env(env: dict | None = None) -> str:
    env = env if env is not None else dict(os.environ)
    name = env.get("MONITOR_COMPONENT", "agent").strip().lower() or "agent"
    if not COMPONENT.match(name):
        raise SystemExit(f"MONITOR_COMPONENT must match {COMPONENT.pattern}")
    return name


class Monitor:
    """Capture → tracker → per-run summaries, plus optional per-run pcap."""

    def __init__(self, policy: EgressPolicy, token: str, pcap_dir: str | None = None, snaplen: int = 256,
                 capture_available: bool = True, capture_error: str | None = None, component: str = "agent") -> None:
        self.component = component
        self.tracker = FlowTracker(policy, component)
        self.token = token
        self.pcap_dir = Path(pcap_dir) if pcap_dir else None
        self.snaplen = snaplen
        self.capture_available = capture_available
        self.capture_error = capture_error
        self.capture = None
        self._pcap: PcapWriter | None = None
        self._pcap_path: str | None = None
        self._lock = threading.Lock()

    def on_packet(self, ts: float, data: bytes) -> None:
        pkt = parse_ip(data)
        if pkt is None:
            return
        with self._lock:
            if self._pcap is not None:
                self._pcap.write(ts, data)
        self.tracker.ingest(pkt, ts)

    def authorise(self, header: str) -> tuple[int, str]:
        if len(self.token or "") < MIN_TOKEN_LENGTH:
            return 503, f"control disabled: set MONITOR_CONTROL_TOKEN (at least {MIN_TOKEN_LENGTH} characters)"
        scheme, _, given = (header or "").partition(" ")
        if scheme.lower() != "bearer" or not hmac.compare_digest(given.strip().encode(), self.token.encode()):
            return 401, "unauthorised"
        return 200, "ok"

    def start_run(self, run_id: str) -> tuple[int, dict]:
        if not RUN_ID.match(run_id or ""):
            return 422, {"error": "run_id must match [A-Za-z0-9._-], 1-64 characters"}
        if self.tracker.run is not None:
            return 409, {"error": "another run is active", "active_run_id": self.tracker.run.run_id}
        with self._lock:
            if self.pcap_dir is not None:
                self.pcap_dir.mkdir(parents=True, exist_ok=True)
                # the agent keeps the original name; other components get a suffix
                suffix = "" if self.component == "agent" else f".{self.component}"
                self._pcap_path = str(self.pcap_dir / f"{run_id}{suffix}.pcap")
                self._pcap = PcapWriter(self._pcap_path, self.snaplen)
        self.tracker.start(run_id)
        return 201, {"run_id": run_id, "capture_available": self.capture_available}

    def finish_run(self, run_id: str) -> tuple[int, dict]:
        run = self.tracker.run
        if run is None or run.run_id != run_id:
            return 409, {"error": f"run {run_id} is not active"}
        summary = self.tracker.finish()
        with self._lock:
            if self._pcap is not None:
                self._pcap.close()
            summary["pcap"] = Path(self._pcap_path).name if self._pcap_path else None
            self._pcap, self._pcap_path = None, None
        if not self.capture_available:
            summary.update({"available": False, "reason": self.capture_error or "capture unavailable"})
        summary["interfaces"] = sorted(self.capture.interfaces) if self.capture else []
        return 200, summary

    def health(self) -> dict:
        p = self.tracker.policy
        return {"status": "ok", "component": self.component,
                "capture_available": self.capture_available, "capture_error": self.capture_error,
                "control_enabled": len(self.token or "") >= MIN_TOKEN_LENGTH,
                "run_active": self.tracker.run is not None,
                "allowed": [f"{h}:{port}" for h, port in p.allowed],
                "allowed_roles": {f"{h}:{port}": r for (h, port), r in sorted(p.roles.items())},
                "inbound_ports": sorted(p.inbound_ports),
                "allowed_ips": dict(sorted(p.ip_names.items())),
                "packets_outside_runs": self.tracker.packets_outside_runs}


def make_handler(monitor: Monitor):
    class Handler(BaseHTTPRequestHandler):
        def _send(self, status: int, body: dict) -> None:
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _body(self) -> dict:
            n = int(self.headers.get("content-length") or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}") if n else {}
            except ValueError:
                return {}
            return body if isinstance(body, dict) else {}

        def _authorised(self) -> bool:
            status, msg = monitor.authorise(self.headers.get("authorization", ""))
            if status != 200:
                self._send(status, {"error": msg})
            return status == 200

        def do_GET(self) -> None:  # noqa: N802
            if self.path == "/health":
                return self._send(200, monitor.health())
            if self.path == "/runs/current":
                if not self._authorised():
                    return None
                run = monitor.tracker.run
                return self._send(200, {"run_id": run.run_id, "packets": run.packets}) if run \
                    else self._send(404, {"error": "no active run"})
            return self._send(404, {"error": "not found"})

        def do_POST(self) -> None:  # noqa: N802
            if not self._authorised():
                return None
            body = self._body()
            if self.path == "/runs":
                return self._send(*monitor.start_run(str(body.get("run_id", ""))))
            m = re.fullmatch(r"/runs/([^/]+)/finish", self.path)
            if m:
                return self._send(*monitor.finish_run(m.group(1)))
            return self._send(404, {"error": "not found"})

        def log_message(self, fmt: str, *args) -> None:  # quiet
            pass

    return Handler


def serve(monitor: Monitor, host: str, port: int) -> ThreadingHTTPServer:
    server = ThreadingHTTPServer((host, port), make_handler(monitor))
    threading.Thread(target=server.serve_forever, daemon=True, name="monitor-http").start()
    return server


def main() -> None:
    from capture import LiveCapture

    policy = policy_from_env()
    monitor = Monitor(policy, os.environ.get("MONITOR_CONTROL_TOKEN", ""), os.environ.get("PCAP_DIR") or None,
                      int(os.environ.get("SNAPLEN", "256")), component=component_from_env())
    try:
        monitor.capture = LiveCapture(monitor.on_packet)
        monitor.capture.start()
    except (PermissionError, OSError) as exc:  # no CAP_NET_RAW: report, never pretend
        monitor.capture_available, monitor.capture_error = False, f"{type(exc).__name__}: {exc}"
    port = int(os.environ.get("MONITOR_PORT", "9100"))
    server = ThreadingHTTPServer(("0.0.0.0", port), make_handler(monitor))
    print(f"egress monitor ({monitor.component}) on :{port}; capture={'on' if monitor.capture_available else 'OFF: ' + str(monitor.capture_error)}; "
          f"allowed={monitor.health()['allowed']}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
