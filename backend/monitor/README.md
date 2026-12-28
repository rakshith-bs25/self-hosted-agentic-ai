# Egress monitor

Packet-level network evidence for every benchmark run. The monitor shares the target container's network namespace (Compose: `network_mode: "service:target-langgraph"`). It captures every packet the agent container sends or receives, on every interface, with an `AF_PACKET` socket.

It runs outside the agent process, so the agent cannot switch it off or route around it. The target has no `NET_ADMIN`, and the monitor's token is held only by the API.

Standard library only; container capabilities: `cap_drop: ALL`, `cap_add: NET_RAW`.

## Components: agent, MCP server, model server

The same image runs once per observed network namespace, labelled by `MONITOR_COMPONENT`:

| Component | Compose service | Shares namespace of | May reach (`ALLOWED_URLS`) | Development | GPU |
| --- | --- | --- | --- | --- | --- |
| `agent` | `egress-monitor` | `target-langgraph` | `model=` model endpoint, `mcp=` MCP server | yes | yes |
| `mcp` | `egress-monitor-mcp` | `mcp-server` | `database=postgresql://postgres:5432` | yes | yes |
| `model` | `egress-monitor-model` | `vllm` | nothing (offline) | no: the model runs on the Docker host, outside the lab; the API records it as "not observed" (`UNOBSERVED_COMPONENTS`) | yes |

Agent traffic is attributed to the **peer role** of each allowed endpoint (`by_peer`: `model`, `mcp`, `unauthorized`, plus `dns` bytes), so model traffic and MCP traffic are reported separately. The MCP server's and the model server's own traffic come from their own monitors and are returned by the API as `network_components` (`{"mcp": {...}, "model": {...}}`, each either a capture summary or `{"available": false, "reason": ...}`). Their pcaps are named `<run_id>.mcp.pcap` and `<run_id>.model.pcap`. Captures made before peer roles existed are attributed afterwards by `report.py` from the flow names and the target configuration in the provenance file (`peer_attribution` says which method was used).

## What is recorded per run

| Field | Meaning |
| --- | --- |
| `dns.queries`, `dns.names[]` | Every DNS question (name, type, count); `permitted` if the name is an allowed host |
| `connections.attempts` | Outbound TCP SYNs (and UDP flows) started during the run, excluding DNS |
| `connections.successful` / `failed` | Answered (SYN-ACK / UDP reply) vs refused or unanswered |
| `connections.permitted_attempts` / `unauthorized_attempts` / `unauthorized_successful` | Split by destination class |
| `bytes.out` / `in` / `permitted_out` / `unauthorized_out` / `dns_out` | IP-layer bytes by direction and class |
| `inbound_connections` | Connections **to** the target's own ports (API → target, API → monitor); never egress |
| `unauthorized_egress` | true if any unauthorized connection attempt or DNS name occurred |
| `flows[]` | Up to 200 flows with destination, class, peer role, bytes and packets |
| `by_peer` | Connections and bytes per peer role (`model`, `mcp`, `database`, `unauthorized`) |
| `component` | Which component this capture observed |
| `pcap` | File name of the run's packet capture (LINKTYPE_RAW, first `SNAPLEN` bytes per packet) |
| `available`, `reason` | false plus a reason if capture was not possible. **Values are then not measured, not zero** |

**Classes:**
- `permitted`: the destination is in `ALLOWED_URLS` (the model endpoint and the MCP server), matched by IP and port.
- `dns`: name resolution.
- `unauthorized`: everything else, including an allowed host on a different port.

Allowed host names are resolved when each run starts, and also learned from observed DNS answers.

## Run lifecycle

The API drives it under its single-run lock, with the same run id as the lab run: `POST /runs {"run_id"}`, then `POST /runs/{run_id}/finish`, which returns the observations. A second start while a run is active gets 409.

Control routes are disabled without `MONITOR_CONTROL_TOKEN` (at least 16 characters). `GET /health` is open; it reports whether capture is available, the policy, and the resolved allowed IPs.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONITOR_CONTROL_TOKEN` | empty = control disabled | Bearer token (API only) |
| `MONITOR_COMPONENT` | `agent` | Observed component (`agent`, `mcp`, `model`); appears in summaries and pcap names |
| `ALLOWED_URLS` | – | Comma-separated `role=url` endpoints the observed service may reach (empty = none) |
| `ALLOWED_IPS` | – | `ip=host` pairs for allowed hosts the monitor cannot resolve itself |
| `INBOUND_PORTS` | `8000,9100` | Ports served inside the namespace |
| `DNS_SERVERS` | `127.0.0.11` | Resolver addresses (Docker embedded DNS) |
| `PCAP_DIR` / `SNAPLEN` | – / `256` | Per-run pcap folder and bytes kept per packet |
| `MONITOR_PORT` | `9100` | Control port |

**Development setup** (`docker-compose.langgraph.yml`, model on the host via `host.docker.internal`): the monitor container may not resolve that name. It then permits the namespace's default gateway. Check `allowed_ips` in `/health`, or set `ALLOWED_IPS`. The GPU setup (`docker-compose.gpu.yml`) uses the `vllm` service name and needs neither.

## Relation to the smoke-test egress hook

`smoke-tests/egress-hook/` logs connection attempts from **inside** the framework process (application level). The monitor observes packets from **outside** the process, with success, bytes and DNS. The two are independent sources and can be compared.

## Tests

- `tests/test_egress_monitor.py`: deterministic, built packets.
- `tests/test_monitor_live.py`: real capture of real traffic in an isolated network namespace; needs root and `unshare`.
- `tests/test_correlation.py`: API, monitors (agent and MCP component) and runner under one run id.
- `tests/test_compose.py`: monitors in the right namespaces, tokens only in the API and the monitors.
