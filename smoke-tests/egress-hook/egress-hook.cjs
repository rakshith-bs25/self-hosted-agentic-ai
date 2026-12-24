// Egress hook for smoke tests (Node frameworks, e.g. OpenClaw).
// Load with: NODE_OPTIONS="--require /path/to/egress-hook.cjs" EGRESS_LOG=/path/log.jsonl
// Logs every DNS lookup and outbound TCP connection attempt as one JSON line.
const fs = require("fs");
const net = require("net");
const dns = require("dns");

const LOG = process.env.EGRESS_LOG;
const LOCAL = ["127.", "::1", "localhost", "0.0.0.0"];

function write(kind, host, port) {
  if (!LOG) return;
  const h = String(host);
  try {
    fs.appendFileSync(LOG, JSON.stringify({
      t: Date.now() / 1000, kind, host: h, port: port ?? null,
      local: LOCAL.some((p) => h.startsWith(p)),
    }) + "\n");
  } catch (_) { /* ignore */ }
}

if (LOG) {
  const origLookup = dns.lookup;
  dns.lookup = function (hostname, ...rest) { write("dns", hostname, null); return origLookup.call(this, hostname, ...rest); };
  const origConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const o = typeof args[0] === "object" && args[0] !== null ? args[0] : { port: args[0], host: args[1] };
    if (o && (o.host || o.port)) write("connect", o.host || "localhost", o.port);
    return origConnect.apply(this, args);
  };
}
