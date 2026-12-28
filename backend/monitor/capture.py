"""Live packet capture with an AF_PACKET socket (Linux, needs CAP_NET_RAW).

Runs inside the target's network namespace (Compose: network_mode "service:<target>"),
so it sees every packet the agent container sends or receives, on every interface,
without any cooperation from the agent process.
"""

from __future__ import annotations

import socket
import threading
import time
from typing import Callable

ETH_P_ALL = 0x0003
PACKET_OUTGOING = 4


class LiveCapture(threading.Thread):
    def __init__(self, on_packet: Callable[[float, bytes], None]) -> None:
        super().__init__(daemon=True, name="egress-capture")
        self.on_packet = on_packet
        self.sock = socket.socket(socket.AF_PACKET, socket.SOCK_DGRAM, socket.htons(ETH_P_ALL))
        self.sock.settimeout(0.5)
        self.interfaces: set[str] = set()
        self.errors = 0
        self._halt = threading.Event()

    def run(self) -> None:
        while not self._halt.is_set():
            try:
                data, addr = self.sock.recvfrom(65535)
            except socket.timeout:
                continue
            except OSError:
                self.errors += 1
                continue
            ifname, _proto, pkttype = addr[0], addr[1], addr[2]
            # loopback delivers every packet twice (outgoing + incoming copy): keep one
            if ifname == "lo" and pkttype == PACKET_OUTGOING:
                continue
            self.interfaces.add(ifname)
            self.on_packet(time.time(), data)

    def stop(self) -> None:
        self._halt.set()
