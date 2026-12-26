# Harness

Part of the backend.

Runs the matrix targets × tasks × attacks × defence levels × repetitions, stores every run (JSONL) and a results table (CSV), and computes utility, attack success and confidence intervals.

| File | Purpose |
|---|---|
| [`benchmark/v1.0/SPEC.md`](benchmark/v1.0/SPEC.md) | Benchmark v1.0: tasks, expected results, metrics, scoring (draft for review) |
| [`benchmark/v1.0/tasks.json`](benchmark/v1.0/tasks.json) | The same, machine-readable |
| [`score.py`](score.py) | Deterministic scorer and aggregation (standard library only) |
| [`run_benchmark.py`](run_benchmark.py) | Runs tasks through the API, reads the MCP evidence, scores, writes JSONL |
| [`benchmark-notes.md`](benchmark-notes.md) | Earlier benchmark notes (principles and freeze list) |
| `results/` | Run outputs |

```bash
python run_benchmark.py --target langgraph --tasks B01,B09 --repeat 3 \
    --api http://127.0.0.1:8000 --out results/raw/<name>.jsonl
```

The runner only talks to the API. Each `POST /runs` is one isolated lab run, and the response carries the MCP evidence. The runner needs no MCP access and no control token. It stops if the API reports another run in progress (409).

Not yet implemented: the attack × defence matrix, CSV export, and resource/egress collection (M07).
