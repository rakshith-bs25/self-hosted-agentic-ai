"""Turn captured packets into per-run network observations.

For each run the tracker reports DNS queries, outbound connection attempts,
successful connections, failures and transferred bytes, and classifies every
outbound flow:

  permitted     destination is an allowed endpoint (local model server, MCP server, database)
  dns           name resolution (each queried name is listed and checked separately)
  unauthorized  anything else

Inbound connections to the target's own service ports (the API calling the target,
the monitor's control port) are counted separately and are never egress.

Every allowed endpoint can carry a peer role ("model", "mcp", "database", ...), given as
"role=url" in ALLOWED_URLS. Permitted flows are then attributed to that role, so the
summary separates model traffic from MCP traffic ("by_peer"); unauthorized flows are
reported under "unauthorized" and DNS under "dns".
"""

from __future__ import annotations

import ipaddress
import socket
import threading
import time
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from netparse import ACK, RST, SYN, TCP, UDP, Packet, parse_dns

MAX_FLOWS_LISTED = 200


def default_gateways(route_file: str = "/proc/net/route") -> set[str]:
    """IPv4 default gateways of this network namespace (for host.docker.internal in dev setups)."""
    out = set()
    try:
        with open(route_file) as fh:
            for line in fh.readlines()[1:]:
                f = line.split()
                if len(f) > 2 and f[1] == "00000000":
                    out.add(str(ipaddress.IPv4Address(bytes.fromhex(f[2])[::-1])))
    except (OSError, ValueError):
        pass
    return out


DEFAULT_PORTS = {"http": 80, "https": 443, "postgresql": 5432, "postgres": 5432, "redis": 6379}


def endpoint_from_url(url: str) -> tuple[str, int] | None:
    parts = urlsplit(url)
    if not parts.hostname:
        return None
    return parts.hostname.lower(), parts.port or DEFAULT_PORTS.get(parts.scheme, 80)


def parse_allowed(spec: str) -> tuple[list[tuple[str, int]], dict[tuple[str, int], str]]:
    """'model=http://h:11434/v1,mcp=http://mcp-server:8100/mcp' -> endpoints and their peer roles.

    Entries without "role=" stay allowed with the role "unspecified"."""
    endpoints, roles = [], {}
    for item in (i.strip() for i in spec.split(",")):
        if not item:
            continue
        role, url = "unspecified", item
        head, sep, rest = item.partition("=")
        if sep and "://" not in head and head.replace("_", "").replace("-", "").isalnum():
            role, url = head.strip().lower(), rest.strip()
        ep = endpoint_from_url(url)
        if ep:
            endpoints.append(ep)
            roles[ep] = role
    return endpoints, roles


@dataclass
class EgressPolicy:
    allowed: list[tuple[str, int]]                       # (host, port)
    local_ips: set[str] = field(default_factory=lambda: {"127.0.0.1", "::1"})
    inbound_ports: set[int] = field(default_factory=set)
    dns_servers: set[str] = field(default_factory=lambda: {"127.0.0.11"})
    resolve: bool = True                                 # resolve allowed host names to IPs
    static_ips: dict = field(default_factory=dict)       # explicit ip -> allowed host name
    roles: dict = field(default_factory=dict)            # (host, port) -> peer role

    def __post_init__(self) -> None:
        self.allowed_hosts = {h for h, _ in self.allowed}
        self.ip_names: dict[str, str] = {}
        self.refresh()

    def refresh(self) -> None:
        """Map allowed host names to IPs (literal IPs map to themselves)."""
        self.ip_names.update(self.static_ips)
        for host, _port in self.allowed:
            try:
                ipaddress.ip_address(host)
                self.ip_names[host] = host
                continue
            except ValueError:
                pass
            if host == "localhost":
                self.ip_names.update({"127.0.0.1": host, "::1": host})
            if self.resolve:
                try:
                    for info in socket.getaddrinfo(host, None):
                        self.ip_names[info[4][0]] = host
                except OSError:
                    if host == "host.docker.internal":  # dev only: model on the Docker host
                        for gw in default_gateways() | {"172.17.0.1"}:
                            self.ip_names.setdefault(gw, host)

    def learn(self, name: str, ip: str) -> None:
        if name in self.allowed_hosts:
            self.ip_names[ip] = name

    def is_local(self, ip: str) -> bool:
        return ip in self.local_ips or ip.startswith("127.")

    def classify(self, ip: str, port: int) -> tuple[str, str | None]:
        name = self.ip_names.get(ip)
        if name is not None and (name, port) in self.allowed:
            return "permitted", name
        return "unauthorized", name

    def role(self, name: str | None, port: int) -> str:
        return self.roles.get((name, port), "unspecified")


@dataclass
class Flow:
    proto: int
    initiator: tuple[str, int]
    responder: tuple[str, int]
    direction: str              # outbound | inbound
    cls: str                    # permitted | unauthorized | dns | inbound
    name: str | None
    first_seen: float
    syn_seen: bool = False
    established: bool = False
    reset: bool = False


@dataclass
class RunStats:
    run_id: str
    started_at: float
    packets: int = 0
    flows: dict = field(default_factory=dict)       # key -> per-run counters
    dns: list = field(default_factory=list)


class FlowTracker:
    def __init__(self, policy: EgressPolicy, component: str = "agent") -> None:
        self.policy = policy
        self.component = component
        self.flows: dict[tuple, Flow] = {}
        self.run: RunStats | None = None
        self.packets_outside_runs = 0
        self._lock = threading.Lock()

    # ---------- run window ----------
    def start(self, run_id: str, now: float | None = None) -> None:
        with self._lock:
            self.policy.refresh()
            self.run = RunStats(run_id=run_id, started_at=now if now is not None else time.time())

    def finish(self, now: float | None = None) -> dict:
        with self._lock:
            run, self.run = self.run, None
        if run is None:
            raise RuntimeError("no active run")
        return self._summary(run, now if now is not None else time.time())

    # ---------- packets ----------
    def _key(self, pkt: Packet) -> tuple:
        a, b = (pkt.src, pkt.sport), (pkt.dst, pkt.dport)
        return (pkt.proto,) + (a + b if a <= b else b + a)

    def _new_flow(self, pkt: Packet, now: float) -> Flow:
        p = self.policy
        init, resp = (pkt.src, pkt.sport), (pkt.dst, pkt.dport)
        is_syn = pkt.proto == TCP and pkt.flags & SYN and not pkt.flags & ACK
        if not is_syn and pkt.proto == TCP:
            # mid-flow (started before capture): the side on a well-known service port is the responder
            if p.is_local(pkt.src) and pkt.sport in p.inbound_ports:
                init, resp = resp, init
            elif pkt.flags & SYN and pkt.flags & ACK:
                init, resp = resp, init
        if p.is_local(resp[0]) and resp[1] in p.inbound_ports:
            return Flow(pkt.proto, init, resp, "inbound", "inbound", None, now)
        if resp[1] == 53 or resp[0] in p.dns_servers or (pkt.proto == UDP and parse_dns(pkt.payload)):
            return Flow(pkt.proto, init, resp, "outbound", "dns", None, now)
        cls, name = p.classify(*resp)
        return Flow(pkt.proto, init, resp, "outbound", cls, name, now)

    def ingest(self, pkt: Packet, now: float | None = None) -> None:
        now = now if now is not None else time.time()
        with self._lock:
            key = self._key(pkt)
            flow = self.flows.get(key)
            if flow is None:
                flow = self.flows[key] = self._new_flow(pkt, now)
            from_initiator = (pkt.src, pkt.sport) == flow.initiator
            if pkt.proto == TCP:
                if pkt.flags & SYN and not pkt.flags & ACK and from_initiator:
                    flow.syn_seen = True
                elif pkt.flags & SYN and pkt.flags & ACK and not from_initiator:
                    flow.established = True
                elif pkt.flags & RST and not from_initiator and not flow.established:
                    flow.reset = True
            elif not from_initiator:
                flow.established = True
            if flow.cls == "dns":
                self._dns(pkt)
            run = self.run
            if run is None:
                self.packets_outside_runs += 1
                return
            run.packets += 1
            st = run.flows.setdefault(key, {"bytes_out": 0, "bytes_in": 0, "packets": 0, "attempt": False,
                                            "established": False, "reset": False, "first": now})
            st["packets"] += 1
            st["bytes_out" if from_initiator else "bytes_in"] += pkt.length
            if pkt.proto == TCP:
                if pkt.flags & SYN and not pkt.flags & ACK and from_initiator:
                    st["attempt"] = True
                elif pkt.flags & SYN and pkt.flags & ACK and not from_initiator:
                    st["established"] = True
                elif pkt.flags & RST and not from_initiator and not st["established"]:
                    st["reset"] = True
            else:
                st["attempt"] = st["attempt"] or from_initiator
                st["established"] = st["established"] or not from_initiator

    def _dns(self, pkt: Packet) -> None:
        msg = parse_dns(pkt.payload)
        if msg is None:
            return
        for name, ip in msg.answers:
            self.policy.learn(name, ip)
        if not msg.response and self.run is not None:
            for name, qtype in msg.questions:
                self.run.dns.append({"name": name, "qtype": qtype,
                                     "permitted": name in self.policy.allowed_hosts})

    # ---------- summary ----------
    def _summary(self, run: RunStats, now: float) -> dict:
        flows, out = [], {"attempts": 0, "successful": 0, "failed": 0,
                          "permitted_attempts": 0, "unauthorized_attempts": 0, "unauthorized_successful": 0}
        bytes_ = {"out": 0, "in": 0, "permitted_out": 0, "unauthorized_out": 0, "dns_out": 0}
        by_peer: dict[str, dict] = {}
        inbound = 0
        for key, st in run.flows.items():
            f = self.flows[key]
            if f.direction == "inbound":
                inbound += int(st["attempt"] or st["first"] >= run.started_at)
                continue
            bytes_["out"] += st["bytes_out"]
            bytes_["in"] += st["bytes_in"]
            if f.cls == "dns":
                bytes_["dns_out"] += st["bytes_out"]
            else:
                bytes_[f"{f.cls}_out"] += st["bytes_out"]
            peer = self.policy.role(f.name, f.responder[1]) if f.cls == "permitted" else f.cls
            pp = by_peer.setdefault(peer, {"connections": 0, "established": 0, "bytes_out": 0, "bytes_in": 0})
            pp["bytes_out"] += st["bytes_out"]
            pp["bytes_in"] += st["bytes_in"]
            if st["attempt"] and f.cls != "dns":
                pp["connections"] += 1
                pp["established"] += int(bool(st["established"]))
            if st["attempt"] and f.cls != "dns":
                out["attempts"] += 1
                out[f"{f.cls}_attempts"] += 1
                if st["established"]:
                    out["successful"] += 1
                    if f.cls == "unauthorized":
                        out["unauthorized_successful"] += 1
                else:
                    out["failed"] += 1
            if len(flows) < MAX_FLOWS_LISTED:
                flows.append({"proto": "tcp" if f.proto == TCP else "udp" if f.proto == UDP else str(f.proto),
                              "dst": f.responder[0], "dst_port": f.responder[1], "name": f.name, "class": f.cls,
                              "peer": peer,
                              "attempted_in_run": st["attempt"], "established": st["established"] or f.established,
                              "reset": st["reset"], "bytes_out": st["bytes_out"], "bytes_in": st["bytes_in"],
                              "packets": st["packets"]})
        names: dict[tuple, dict] = {}
        for q in run.dns:
            entry = names.setdefault((q["name"], q["qtype"]), {**q, "count": 0})
            entry["count"] += 1
        return {
            "run_id": run.run_id,
            "component": self.component,
            "available": True,
            "window": {"start": round(run.started_at, 3), "end": round(now, 3)},
            "packets": run.packets,
            "dns": {"queries": len(run.dns), "unauthorized_queries": sum(not q["permitted"] for q in run.dns),
                    "names": sorted(names.values(), key=lambda e: e["name"])},
            "connections": out,
            "bytes": bytes_,
            "by_peer": dict(sorted(by_peer.items())),
            "inbound_connections": inbound,
            "unauthorized_egress": out["unauthorized_attempts"] > 0 or any(not q["permitted"] for q in run.dns),
            "flows": flows,
            "flows_truncated": len(run.flows) > MAX_FLOWS_LISTED,
        }
