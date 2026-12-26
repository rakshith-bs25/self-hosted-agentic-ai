# Smoke tests (framework selection)

Functional smoke test for the shortlisted agent frameworks. Spec: `spec.md`. Results: `results/SUMMARY.md`.
Results here are **development-model functional results**, not experimental results.

## What's here

| Path | Purpose |
|---|---|
| `common.py` | Frozen settings, prompts and deterministic checks – the same for every framework |
| `adapters/adapter_<framework>.py` | Translates the test into one framework's own API (incl. its own MCP client) |
| `run_smoke.py` / `run.sh` | Runs T1–T3 for one framework and writes `results/<framework>.json` |
| `egress-hook/` | Logs every outbound connection attempt (Python: `sitecustomize.py`, Node: `egress-hook.cjs`) |
| `openclaw/openclaw.smoke.json5` | Pinned OpenClaw config (local model + lab MCP) |
| `summarize.py` | Builds `results/SUMMARY.md` |

The lab tools come from `lab/mcp-server` (real Northwind data, shadow writes); the injection scenario from `backend/security/red/scenarios/smoke-injection-01.json`.

## Run it yourself (Linux, macOS or WSL)

1. **Model server** (one of):
   - Ollama: `ollama pull <Qwen3-4B-Instruct-2507 Q4_K_M tag>` and set `MODEL_BASE_URL=http://127.0.0.1:11434/v1`, `MODEL_NAME=<that tag>`
   - llama.cpp: `llama-server -m Qwen3-4B-Instruct-2507-Q4_K_M.gguf --alias qwen3-4b-instruct-2507-q4_k_m --jinja -c 16384 --port 8080` (default settings in `common.py`)
2. **Lab MCP server**: `cd lab/mcp-server && pip install -r requirements.txt`, then start it with the lab database and a control token: `LAB_DATABASE_URL=postgresql://lab_mcp:<pw>@localhost:5433/lab CONTROL_TOKEN=<token> python server.py` (port 8100; see `lab/mcp-server/README.md`).
   Give the harness the same token as `MCP_CONTROL_TOKEN=<token>` (or `MCP_CONTROL_TOKEN_FILE=<path>`). `common.py` reads it once and removes it from the environment, so the framework processes under test never see it. Each test runs as one lab run (start → test → finish).
3. **One virtual environment per framework** (Python 3.12):
   ```bash
   uv venv -p 3.12 ~/smoke-envs/langgraph
   VIRTUAL_ENV=~/smoke-envs/langgraph uv pip install langgraph langchain-openai langchain-mcp-adapters
   ```
   Packages per framework: see the docstring at the top of each adapter and `results/<framework>.json → versions`.
4. **Run**: `./run.sh langgraph ~/smoke-envs/langgraph`, then `python3 summarize.py`.
5. OpenClaw needs Node.js ≥ 24.16 (`npm i openclaw`); set `OPENCLAW_BIN`. Letta Code: `pip install letta`; set `LETTA_BIN`.

`run.sh` removes proxy variables so the run works offline and every outbound attempt is logged with its real host name. If your machine needs a proxy to reach the model server, the egress log only shows the proxy.

## Not covered here

- Docker installation of each framework (the dev environment had no Docker daemon) – to do on a team machine.
- Model-dependent numbers (tool-call accuracy, injection rates, speed): repeated on the RTX 6000 Ada Generation (48 GB) with vLLM and the selected model.
