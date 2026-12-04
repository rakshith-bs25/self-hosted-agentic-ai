# Purplelab – Self-Hosted FOSS Agentic AI Security

Master's IT Security team project (OVGU), Topic 5: Self-hosting FOSS Agentic AI.

Purplelab (working name) is an open, self-hosted security lab for AI agents:

- **Red:** attacks agents (static attack catalogue plus an adaptive attacker agent)
- **Blue:** defends them (security gateway, defence levels D0–D4, egress monitor, off-task detection)
- **Purple:** closes the loop – a successful attack becomes a new defence, which is re-tested and its cost measured

Everything runs on our own hardware with open-source software and open-weight models.

> **Developers: start with [`CONTRIBUTING.md`](CONTRIBUTING.md).** It explains where code goes, how to branch and how to open a pull request.

## How the parts fit together

```
console  ──►  backend/api  ──►  backend/security (red · blue · purple)
                   │                    │
                   ▼                    ▼
            backend/harness  ──►  targets/<framework>  ──►  lab/mcp-server  ──►  lab/data
                                        │
                                        ▼
                                 model engine (Ollama on laptops, vLLM on the server)
```

- **console** – what you see: start runs, watch traces, view results
- **backend** – our brain: attack, defend, measure, store results
- **targets** – the victims: one agent per framework (the PoCs)
- **lab** – the fake company the agents work in: data and tools

## Stack layers

| Layer | Development | Real runs |
|---|---|---|
| Hardware | Laptop | RTX A6000 server (48 GB) |
| Engine | Ollama | vLLM |
| Model | Small local model | Chosen by screening (see `docs/survey/models.md`) |
| Framework | One target first | 5 targets (see `docs/survey/frameworks.md`) |
| Tools | MCP tool server | MCP tool server |

## Repository structure

| Folder | What it does |
|---|---|
| `backend/` | Python + FastAPI. Everything that runs the lab (see below) |
| `backend/api/` | REST API and live updates (SSE) used by the console: start runs, read results, reports |
| `backend/security/red/` | Attack catalogue and adaptive attacker agent |
| `backend/security/blue/` | Security gateway, defence levels D0–D4, egress monitor, off-task detector |
| `backend/security/purple/` | Attack → defence → re-test → cost loop |
| `backend/harness/` | Experiment runner, scoring, statistics; `results/` holds run outputs |
| `backend/workers/` | Background jobs for long runs |
| `console/` | Web UI (Next.js + TypeScript). Talks only to `backend/api` |
| `targets/` | The PoCs: one agent per framework, each in its own container, same `/run` interface |
| `lab/data/` | The fake company: seed data, state checks, canary secrets, benign tasks |
| `lab/mcp-server/` | MCP tool server shared by all targets (incl. poisoned variants) |
| `deploy/` | Docker Compose and server setup (no secrets) |
| `docs/` | Research questions, surveys, decisions (ADRs), architecture, project plan |
| `literature/` | Sources and reading notes |
| `report/` | Material for the scientific report |

## Security

Never commit secrets, API keys, passwords, private company data, production datasets or `.env` files. Attacks run only against our own isolated lab.
