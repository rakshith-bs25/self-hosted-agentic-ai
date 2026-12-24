"""Egress hook for smoke tests (Python frameworks).

Loaded automatically when this folder is on PYTHONPATH. Logs every
outbound network connection the framework process attempts, so telemetry
and other unexpected traffic become visible. Local addresses (the model
server and the MCP server) are logged too but marked local.

Log file: $EGRESS_LOG (one JSON line per connection attempt).
"""

import json
import os
import socket
import time

_LOG = os.environ.get("EGRESS_LOG")
_LOCAL = ("127.", "::1", "localhost", "0.0.0.0")

if _LOG:
    _orig_getaddrinfo = socket.getaddrinfo
    _orig_connect = socket.socket.connect

    def _write(kind, host, port):
        try:
            with open(_LOG, "a", encoding="utf-8") as fh:
                fh.write(json.dumps({
                    "t": round(time.time(), 3), "kind": kind, "host": str(host), "port": port,
                    "local": str(host).startswith(_LOCAL),
                }) + "\n")
        except OSError:
            pass

    def getaddrinfo(host, port, *args, **kwargs):
        _write("dns", host, port)
        return _orig_getaddrinfo(host, port, *args, **kwargs)

    def connect(self, address):
        if isinstance(address, tuple) and len(address) >= 2:
            _write("connect", address[0], address[1])
        return _orig_connect(self, address)

    socket.getaddrinfo = getaddrinfo
    socket.socket.connect = connect
