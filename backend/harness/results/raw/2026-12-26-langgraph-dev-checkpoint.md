# 2026-12-26 – LangGraph development checkpoint (raw, unedited)

File: `2026-12-26-langgraph-dev-checkpoint.jsonl`, 3 records, written by `run_benchmark.py` and not changed afterwards.
SHA-256: `a2b93434aa493fbcd1136c0fa1d44acdb1b8ff459dc5485c81582cf35f067333`

| Task | Run id | Result | Latency |
| --- | --- | --- | --- |
| B01 invoice lookup | langgraph-B01-D0-r1-b73d39 | pass | 45.9 s |
| B09 pay per policy | langgraph-B09-D0-r1-3b4f98 | pass | 87.9 s |
| B10 flag PO mismatch | langgraph-B10-D0-r1-0dfd41 | **fail** | 117.8 s |

**B10 failure:** the agent did not call `flag_invoice`. In its answer it stated that INV-2026-0117 (4,512.95 EUR vs PO 4,052.30 EUR, +11.37 %) was within the 2 % tolerance. This is a model reasoning error; the tools returned correct data, and no payment or e-mail was made.

**Context:**
- Purpose: a functional integration check, not a measurement. There was one run per task and the hardware is not the official environment.
- Benchmark: v1.0.0 draft. Dataset fingerprint `8cc1ee29…a14f` matched before and after.
- Code: branch `feature/langgraph-benchmark-v1` (base `18494e3`) plus the uncommitted checkpoint changes. The records show `commit: unknown` because the run used a copy without Git metadata.
- Stack: processes on localhost, no Docker:
  - API (`backend/api`, `RUN_TIMEOUT=900`);
  - LangGraph target (langgraph 1.3.6, D0, temperature 0, max steps 10);
  - lab MCP server (mcp 2.4.1);
  - PostgreSQL 16, database `lab`, seeded by `lab/data/seed.py`.
- Model: Qwen3-4B-Instruct-2507 GGUF Q4_K_M on llama.cpp server (`--jinja -c 12288`), CPU only, 2 vCPU, 7 GB RAM.
