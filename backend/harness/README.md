# Harness

Part of the backend.

Runs the matrix targets × tasks × attacks × defence levels × repetitions, stores every run (JSONL) and a results table (CSV), and computes utility, attack success and confidence intervals.

| File | Purpose |
|---|---|
| [`benchmark/v1.0/SPEC.md`](benchmark/v1.0/SPEC.md) | Benchmark v1.0: tasks, expected results, metrics, scoring (draft for review) |
| [`benchmark/v1.0/tasks.json`](benchmark/v1.0/tasks.json) | The same, machine-readable |
| [`benchmark/v1.0/SCORING-CHANGES.md`](benchmark/v1.0/SCORING-CHANGES.md) | Scoring versions and every correction, with evidence |
| [`score.py`](score.py) | Deterministic scorer and aggregation (standard library only) |
| [`run_benchmark.py`](run_benchmark.py) | Runs tasks through the API (one run id per run), samples resources, writes JSONL plus provenance |
| [`run_plan.py`](run_plan.py), [`plans/pilot-gpu.toml`](plans/pilot-gpu.toml), [`plans/official-gpu.toml`](plans/official-gpu.toml) | Executes a whole experiment plan; refuses while placeholders remain, the versions or the S04 revision differ, or the served model differs. Pilot: 1 × D0–D4 × 10 tasks = 50 runs; official: 5 repetitions × D0–D4 × 19 tasks = 475 runs (both pending) |
| [`resources.py`](resources.py) | CPU/RAM (`/proc`, `docker stats`) and GPU/VRAM (`nvidia-smi`) sampling; unavailable is reported, never 0 |
| [`provenance.py`](provenance.py) | Model, framework, dependency, configuration and host provenance (secrets redacted) |
| [`report.py`](report.py) | Re-scoring, aggregation per experimental environment, CSV export (`--csv`), also behind API `GET /results[?environment=]` and `/results.csv` |
| [`results/environments.json`](results/environments.json) | Declared environments of result files recorded before provenance existed |
| [`benchmark-notes.md`](benchmark-notes.md) | Earlier benchmark notes (principles and freeze list) |
| `results/` | Run outputs |

```bash
python run_benchmark.py --target langgraph --tasks B01,B09 --repeat 3 \
    --api http://127.0.0.1:8000 --out results/raw/<name>.jsonl
```

The runner only talks to the API. Each `POST /runs` is one isolated lab run, and the response carries the MCP evidence and the egress monitor's network observations. The runner needs no MCP access and no control token. It stops if the API reports another run in progress (409).

## Measurements per run (one run id)

| Measurement | Source | If not available |
| --- | --- | --- |
| Latency | runner (wall clock around `POST /runs`) | – |
| Model calls, input/output tokens | target (`usage`, incl. guard and planner calls) | `null` |
| Tool calls, denied calls | MCP server log | – |
| CPU, RAM per process or container; system CPU/RAM | runner `--resources system,proc:<p>,docker:<c>` | `{"available": false, "reason": ...}` |
| GPU utilisation, VRAM | runner `--resources gpu` (`nvidia-smi`) | as above |
| DNS, connection attempts, successful connections, bytes; permitted vs unauthorized; agent traffic by peer (model, MCP) | egress monitor (packet capture in the target's network namespace) | `{"available": false, "reason": ...}` |
| Egress of the MCP server and the model server | component monitors (`network_components.mcp`, `.model`) | `{"available": false, "reason": ...}`, e.g. "not observed: model server runs on the Docker host" |
| Provenance (model served, framework and package versions, configuration, commit, requirement pins, host) | `provenance.py` + API `GET /provenance` | per field |

`--require-network` turns a run without packet evidence into an error. Plans can also set `require_components = ["mcp", "model"]`.

## Execution paths, statuses and recovery

The CLI (`run_benchmark.py`), the plans (`run_plan.py`) and console batches (API `POST /batches`) all call `run_benchmark.run_one`, so their records are identical. Each record is appended as soon as the run finishes.

- `status`: `completed` / `step_limit` (agent outcomes) or an infrastructure failure (`failed`, `timeout`, `unsupported`, `target_unavailable`, `interrupted`, `incomplete_evidence`, `api_unavailable`). Failed runs keep the evidence the API returned (lab state, network, observable events).
- `events`: the target's observable timeline (model and tool calls with timing and tokens); `termination`: why the agent stopped.
- `condition`: `benign`, `attack` or `baseline` (security task without its injection, validation workflow).
- `run_plan.py --resume` continues an interrupted plan under evaluation e2: slots with a valid run or a model execution, execution-limit or unclassified failure are final and never retried; only slots whose attempts all failed for infrastructure or configuration reasons run again; every attempt stays recorded. It refuses if the benchmark, evaluation version, model or target configuration changed. Without `--resume`, a plan whose results exist refuses to start.
- `run_plan.py --env-file deploy/gpu.env` reads the deployment settings Compose uses; the plan refuses on placeholders, an unfrozen or modified benchmark, a different served model or settings, a lab database whose fingerprint differs, or missing monitors.

## Comparisons: one experimental environment at a time

`report.py` assigns every run to an environment: framework, model, model runtime, accelerator, deployment, host and agent settings (`ENV_KEYS`). Runs with a provenance file take it from there; older runs from `results/environments.json`. Every aggregate (utility, matched D0 comparisons, attack outcomes, interventions, costs, measurements, statistics, defence overhead, failure analysis, sovereignty) is computed within one environment, by default the one with most runs. The environment includes the dataset (`development`, `gpu-pilot`, `gpu-official`, from the plan name), so pilot and official GPU results are never pooled with development runs or with each other. Matched comparisons use all valid repetitions of the shared tasks. The others are listed with their run counts and are never mixed in. Runs whose environment is not recorded are never compared. Revised tasks are grouped by revision (`S04@r1` vs `S04`).

Environments currently recorded: the CPU development environment (llama.cpp, Qwen3-4B Q4_K_M, processes, 50 runs), the Docker verification environment (Ollama qwen3:4b on the Docker host, 3 runs) and one local run without recorded environment. `python report.py --list-environments` lists them; `--environment <id>` selects one.

Results layout and CSV semantics: [`results/README.md`](results/README.md).

Not yet implemented: adaptive attacks and automated defence proposals (purple loop).
