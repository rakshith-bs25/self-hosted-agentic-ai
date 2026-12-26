# Tests

Small automated checks for the lab safeguards, using Python's built-in `unittest` (no extra framework). Run them from the repository root:

```bash
python -m unittest discover -s tests -v
```

Each module skips itself when what it needs is missing, so the command always runs.

| Module | Checks | Needs |
|---|---|---|
| `test_runs.py` | One active run at a time; no tool calls outside a run; lease expiry; concurrent starts and writes | – |
| `test_control_auth.py` | Control endpoints disabled without a token (or with a weak one); wrong or missing tokens refused | – |
| `test_benchmark_results.py` | Scorer cases; preserved raw results unchanged (checksum); B01/B09 still pass and B10 still fails when rescored | – |
| `test_compose.py` | `docker compose up` never seeds or resets; `lab-init` and `lab-reset` are explicit; the token only reaches `api` and `mcp-server`; targets have no database network; MCP uses the restricted role | docker CLI (no engine needed) |
| `test_api_runs.py` | `POST /runs` holds one lock over start, execution and evidence collection; a concurrent request gets 409; errors still finish the run | `pip install -r backend/requirements.txt` |
| `test_lab_database.py` | `init` is repeatable and non-destructive; `reset` needs the database name and keeps audit data; app and system databases refused; role permissions (read-only business tables, insert-only audit); live MCP server: control auth, refused calls outside a run, 409, evidence in `audit.runs`, business tables unchanged | PostgreSQL admin URL in `LAB_TEST_ADMIN_URL`; `pip install -r lab/mcp-server/requirements.txt` |

`test_lab_database.py` creates its own throwaway database (`lab_test_<random>`) and role, and drops both at the end. It never touches `lab` or `purplelab`. Against the Compose PostgreSQL:

```bash
LAB_TEST_ADMIN_URL=postgresql://purplelab:<POSTGRES_PASSWORD>@localhost:5433/postgres python -m unittest discover -s tests -p "test_lab_database.py" -v
```
