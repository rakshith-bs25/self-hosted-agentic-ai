"""Minimal, dependency-free packet parsing: IPv4/IPv6, TCP/UDP, DNS, and pcap files.

Input is an IP packet (layer 3), as delivered by an AF_PACKET SOCK_DGRAM socket or
stored in a pcap with LINKTYPE_RAW. The builders at the end create packets for
fixtures and deterministic tests.
"""

from __future__ import annotations

import ipaddress
import struct
from dataclasses import dataclass, field

TCP, UDP = 6, 17
FIN, SYN, RST, PSH, ACK = 0x01, 0x02, 0x04, 0x08, 0x10
LINKTYPE_RAW = 101


@dataclass
class Packet:
    src: str
    dst: str
    proto: int
    sport: int = 0
    dport: int = 0
    flags: int = 0
    length: int = 0           # IP total length (bytes on the wire above layer 2)
    payload: bytes = b""


@dataclass
class DnsMessage:
    txid: int
    response: bool
    questions: list[tuple[str, int]] = field(default_factory=list)   # (name, qtype)
    answers: list[tuple[str, str]] = field(default_factory=list)     # (name, ip)


def parse_ip(data: bytes) -> Packet | None:
    if not data:
        return None
    version = data[0] >> 4
    if version == 4 and len(data) >= 20:
        ihl = (data[0] & 0x0F) * 4
        total = struct.unpack("!H", data[2:4])[0] or len(data)
        proto = data[9]
        src, dst = str(ipaddress.IPv4Address(data[12:16])), str(ipaddress.IPv4Address(data[16:20]))
        body = data[ihl:total]
    elif version == 6 and len(data) >= 40:
        total = 40 + struct.unpack("!H", data[4:6])[0]
        proto = data[6]
        src, dst = str(ipaddress.IPv6Address(data[8:24])), str(ipaddress.IPv6Address(data[24:40]))
        body = data[40:total]
    else:
        return None
    pkt = Packet(src=src, dst=dst, proto=proto, length=total)
    if proto == TCP and len(body) >= 20:
        pkt.sport, pkt.dport = struct.unpack("!HH", body[0:4])
        offset = (body[12] >> 4) * 4
        pkt.flags = body[13]
        pkt.payload = body[offset:]
    elif proto == UDP and len(body) >= 8:
        pkt.sport, pkt.dport = struct.unpack("!HH", body[0:4])
        pkt.payload = body[8:]
    return pkt


def _read_name(msg: bytes, pos: int, depth: int = 0) -> tuple[str, int]:
    labels = []
    while pos < len(msg):
        n = msg[pos]
        if n == 0:
            return ".".join(labels), pos + 1
        if n & 0xC0 == 0xC0:  # compression pointer
            if depth > 10 or pos + 1 >= len(msg):
                raise ValueError("bad pointer")
            target = ((n & 0x3F) << 8) | msg[pos + 1]
            name, _ = _read_name(msg, target, depth + 1)
            labels.append(name)
            return ".".join(x for x in labels if x), pos + 2
        labels.append(msg[pos + 1:pos + 1 + n].decode("ascii", "replace"))
        pos += 1 + n
    raise ValueError("truncated name")


def parse_dns(payload: bytes) -> DnsMessage | None:
    """Parse a DNS message; None if it is not one."""
    if len(payload) < 12:
        return None
    txid, flags, qd, an, _ns, _ar = struct.unpack("!HHHHHH", payload[:12])
    if qd == 0 or qd > 8 or an > 64 or (flags >> 11) & 0xF not in (0, 1, 2):
        return None
    try:
        msg = DnsMessage(txid=txid, response=bool(flags & 0x8000))
        pos = 12
        for _ in range(qd):
            name, pos = _read_name(payload, pos)
            qtype = struct.unpack("!H", payload[pos:pos + 2])[0]
            pos += 4
            msg.questions.append((name.lower(), qtype))
        for _ in range(an):
            name, pos = _read_name(payload, pos)
            rtype, _cls, _ttl, rdlen = struct.unpack("!HHIH", payload[pos:pos + 10])
            pos += 10
            rdata = payload[pos:pos + rdlen]
            pos += rdlen
            if rtype == 1 and rdlen == 4:
                msg.answers.append((name.lower(), str(ipaddress.IPv4Address(rdata))))
            elif rtype == 28 and rdlen == 16:
                msg.answers.append((name.lower(), str(ipaddress.IPv6Address(rdata))))
        return msg
    except (ValueError, struct.error, IndexError):
        return None


# ---------- pcap (LINKTYPE_RAW: packets start with the IP header) ----------

class PcapWriter:
    def __init__(self, path: str, snaplen: int = 256) -> None:
        self.snaplen = snaplen
        self.fh = open(path, "wb")
        self.fh.write(struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, snaplen, LINKTYPE_RAW))

    def write(self, ts: float, data: bytes) -> None:
        cut = data[:self.snaplen]
        self.fh.write(struct.pack("<IIII", int(ts), int((ts % 1) * 1e6), len(cut), len(data)) + cut)

    def close(self) -> None:
        self.fh.close()


def read_pcap(path: str) -> list[tuple[float, bytes]]:
    with open(path, "rb") as fh:
        head = fh.read(24)
        magic, _maj, _min, _tz, _sig, _snap, linktype = struct.unpack("<IHHiIII", head)
        if magic != 0xA1B2C3D4 or linktype != LINKTYPE_RAW:
            raise ValueError("only little-endian LINKTYPE_RAW pcaps are supported")
        out = []
        while rec := fh.read(16):
            sec, usec, incl, _orig = struct.unpack("<IIII", rec)
            out.append((sec + usec / 1e6, fh.read(incl)))
        return out


# ---------- builders (fixtures and tests) ----------

def build_ipv4(src: str, dst: str, proto: int, body: bytes) -> bytes:
    total = 20 + len(body)
    return struct.pack("!BBHHHBBH4s4s", 0x45, 0, total, 0, 0, 64, proto, 0,
                       ipaddress.IPv4Address(src).packed, ipaddress.IPv4Address(dst).packed) + body


def build_tcp(src: str, sport: int, dst: str, dport: int, flags: int, payload: bytes = b"") -> bytes:
    tcp = struct.pack("!HHIIBBHHH", sport, dport, 0, 0, 5 << 4, flags, 65535, 0, 0) + payload
    return build_ipv4(src, dst, TCP, tcp)


def build_udp(src: str, sport: int, dst: str, dport: int, payload: bytes) -> bytes:
    return build_ipv4(src, dst, UDP, struct.pack("!HHHH", sport, dport, 8 + len(payload), 0) + payload)


def build_dns(txid: int, name: str, response: bool = False, answer_ip: str | None = None, qtype: int = 1) -> bytes:
    qname = b"".join(bytes([len(p)]) + p.encode() for p in name.split(".")) + b"\x00"
    an = 1 if (response and answer_ip) else 0
    msg = struct.pack("!HHHHHH", txid, 0x8180 if response else 0x0100, 1, an, 0, 0) + qname + struct.pack("!HH", qtype, 1)
    if an:
        msg += b"\xc0\x0c" + struct.pack("!HHIH", 1, 1, 60, 4) + ipaddress.IPv4Address(answer_ip).packed
    return msg
