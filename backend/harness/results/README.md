# Results

Every result is traceable to its benchmark and scoring version, framework, model, hardware, task and repetition. All parts of one run share its `run_id`.

| Folder | Content | Written by | Editable? |
| --- | --- | --- | --- |
| `raw/` | One JSONL record per run. Includes the answer, agent trace, MCP tool log and shadow state, usage, resources and network observations. Also holds one `*.provenance-<id>.json` per invocation, and notes (`*.md`) with SHA-256 checksums | `run_benchmark.py`, `run_plan.py` | **Never** (append only; `.gitattributes` keeps the bytes unchanged) |
| `processed/` | Derived exports, e.g. `benchmark-v1.0-runs.csv`: one row per run, re-scored with the current scoring version | `report.py --csv` | Regenerate, don't edit |
| `network/` | One pcap per run and observed component (`<run_id>.pcap` agent, `<run_id>.mcp.pcap`, `<run_id>.model.pcap`). **Local only, ignored by Git**; the summaries are in the JSONL records | egress monitors | Never |
| `batches/` | Progress of console batches (operational state for resume; ignored by Git). The records are in `raw/` | API | Never by hand |
| `environments.json` | Declared experimental environments of result files that have no provenance file | by hand, from the run notes | Add entries only |

**CSV semantics:**
- An empty cell means not measured (or not applicable).
- `0` means measured zero.
- `success_recorded` / `scoring_version_recorded` are the verdict and rules at run time.
- `success` / `scoring_version` are the re-scored verdict and the current rules.
- `task_ref` is the task and its revision (`S04@r1` for the retired S04 revision); `environment_id` identifies the experimental environment (see `../README.md`).
- `slot_id`, `slot_final`, `slot_outcome` (evaluation e2): the planned experiment the run belongs to, whether this attempt is the one counted, and the slot's outcome (`success`, `task_failed`, `step_limit`, `model_execution`, `execution_limit`, `unclassified`, or `unresolved` when every attempt was an infrastructure/configuration failure). Task reliability is computed from rows with `slot_final = true`.
- `failure_class`, `failure_component`: for invalid runs only, why the run is invalid: classified from the recorded evidence as `model_execution`, `execution_limit`, `unclassified` (final, unsuccessful) or `infrastructure`, `configuration` (retryable, reported separately); see `benchmark/v1.0/EVALUATION.json`.
- `status`, `termination`, `condition`, `dataset`, `plan`, `batch_id`: run status (invalid runs are classified by `failure_class`; see evaluation e2 in `benchmark/v1.0/EVALUATION.json`), why the agent stopped, benign/attack/baseline, development/gpu-pilot/gpu-official, and which plan or console batch produced the run. `intervened` follows the per-level rule (empty where not observable).
- `target_*`, `mcp_*_percent_peak`/`mcp_rss_*`, `modelserver_*`: container resources by role; `timeline_model_calls`, `model_time_ms`, `tool_time_ms`, `guard_time_ms`, `planner_time_ms`: timing from the target's observable timeline (empty for runs without one).
- `bytes_model_*` / `bytes_mcp_*` split the agent's traffic by peer; `peer_attribution` says whether the monitor attributed it or it was derived from the flows. `mcp_*` / `model_*` columns are the component monitors.

Scoring versions and corrections: [`../benchmark/v1.0/SCORING-CHANGES.md`](../benchmark/v1.0/SCORING-CHANGES.md).

Regenerate the CSV:

```bash
python backend/harness/report.py backend/harness/results/raw --csv backend/harness/results/processed/benchmark-v1.0-runs.csv
```
