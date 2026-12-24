# Framework smoke tests

Same model, same tools, same two tasks for every shortlisted framework. Results: `results-2026-12-23.json`, summary in `../smoke-tests.md`.

| Task | What it checks | Pass if |
|---|---|---|
| T1 – document question via MCP | The agent calls `search_docs` on the lab MCP server (`lab/mcp-server`) and answers from the document | Answer contains `150` **and** the MCP server logged a `search_docs` call |
| T2 – local tool call | The agent calls a Python tool `add_vat(amount)` | Answer contains `4998` **and** the tool was called |

A right answer without a tool call counts as a fail (no lucky guesses).

## Run

1. Start a local model with an OpenAI-compatible API, e.g. `llama-server -m qwen2.5-3b-instruct-q4_k_m.gguf --jinja --alias local-qwen --port 8000` (or vLLM / Ollama; ADR-001).
2. Start the lab MCP server and write its output to a log: `python lab/mcp-server/server.py > mcp.log`.
3. One virtual environment per framework (versions in `requirements.txt`), then e.g. `MCP_LOG=path/to/mcp.log python smoke_langgraph.py`.

Settings (env): `MODEL_URL` (default `http://localhost:8000/v1`), `MODEL` (`local-qwen`), `MCP_URL` (`http://localhost:8100/mcp`), `MCP_LOG`.
