# API

FastAPI service between the console, the harness and the lab. The console only talks to this API (through its
own proxy), never directly to targets, the MCP server or the database. Only the API holds the MCP and monitor
control tokens.

| Endpoint | Purpose |
|---|---|
| `GET /health`, `GET /targets`, `GET /capabilities` | liveness; targets; what is verifiably available now (targets, lab control, monitors, dataset, recorded runs, scenarios) |
| `GET /provenance` | versions and effective configuration of every service, live dataset fingerprint (no secrets) |
| `POST /runs` | one isolated run: lab run start → monitors → target → monitors and lab evidence; returns `status`, answer, tool calls, `events`, `lab`, `network`, `network_components`. Errors return the same evidence in `detail` |
| `POST /batches`, `GET /batches`, `GET /batches/{id}`, `POST /batches/{id}/cancel`, `POST /batches/{id}/resume` | console batches (selected tasks × levels × repetitions, or a validation workflow), executed sequentially with the CLI runner and appended to `results/raw/` after every run. Optional `resources` (sources from `GET /capabilities` → `resources`) and `resource_interval_s` (0.5, 1, 2 or 5) sample CPU/RAM/GPU during each run; unavailable sources are refused with the reason |
| `GET /results[?environment=]`, `GET /results.csv`, `GET /results.md[?environment=]`, `GET /results/runs/{run_id}` | recorded evidence, re-scored; aggregates of one experimental environment; CSV run table; Markdown research report; one full record |
| `GET /scenarios[?environment=]`, `GET /benchmark/tasks`, `GET /dataset` | scenario definitions with recorded outcomes; benchmark tasks; live fingerprint and row counts of the seeded lab database |

Run status values: `completed`, `step_limit`, `failed`, `timeout`, `unsupported`, `target_unavailable`, `interrupted` (see `docs/HANDBOOK.md`, section 11).

Configuration (environment): `TARGETS`, `RUN_TIMEOUT`, `MCP_CONTROL_URL`, `MCP_CONTROL_TOKEN`, `MONITOR_URL`, `MONITOR_CONTROL_TOKEN`, `COMPONENT_MONITORS`, `UNOBSERVED_COMPONENTS`, `RESULTS_DIR`, `API_SELF_URL` (batches call the API's own `/runs`), `BATCH_STATE_DIR`, `RESOURCE_CONTAINERS` (containers offered for `docker:` sampling; usable only if the API can reach Docker, which the default stack does not allow).
