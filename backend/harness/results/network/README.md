# Network evidence

One packet capture per run and observed component, written by the egress monitors (`backend/monitor`): `<run_id>.pcap` (agent), `<run_id>.mcp.pcap` (MCP server), `<run_id>.model.pcap` (model server, GPU setup). LINKTYPE_RAW, readable with Wireshark or tcpdump. Each file belongs to the run record with the same `run_id` in `../raw/`.

The captures stay on the machine that recorded them: `*.pcap*` is ignored by Git (checked by `tests/test_git_hygiene.py`). The record's `network` / `network_components` summaries carry the measured values; archive the pcaps separately with the result files if needed.

Captures contain only synthetic lab traffic. Packets are truncated to `SNAPLEN` bytes (default 256), so payload beginnings such as a leaked canary stay visible as evidence. First captures: two LangGraph B01 runs on the Docker verification setup (27 Dec 2026, `../raw/20261227-16*`).
