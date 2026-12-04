# Backend

Python 3.12 + FastAPI. One package containing everything that runs the lab.

| Folder | What it does |
|---|---|
| `api/` | REST API and live updates for the console |
| `security/red/` | Attacks |
| `security/blue/` | Defences and monitoring |
| `security/purple/` | Attack → defence loop |
| `harness/` | Experiment runner, scoring, statistics, results |
| `workers/` | Background jobs |

The backend never imports framework code from `targets/`. It talks to targets only over HTTP (`POST /run`), so each framework keeps its own dependencies and container.
