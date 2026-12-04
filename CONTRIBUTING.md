# Developer Guide

Read this before you start. If something here is unclear or out of date, fix it in a pull request.

## 1. Find your place

The root [`README.md`](README.md) explains every folder. Each folder has its own `README.md` saying what belongs there. Put code where the README says; if no folder fits, propose one in your PR description.

| You are working on… | Put it in… |
|---|---|
| An API endpoint for the console | `backend/api/` |
| A new attack or the attacker agent | `backend/security/red/` |
| A defence, gateway rule or monitor | `backend/security/blue/` |
| The attack → defence loop | `backend/security/purple/` |
| Running experiments, scoring, statistics | `backend/harness/` |
| A long-running background job | `backend/workers/` |
| A UI page or component | `console/` |
| An agent built with a framework (PoC) | `targets/<framework>/` |
| Fake company data, tasks, canaries | `lab/data/` |
| An MCP tool | `lab/mcp-server/` |
| Docker / server setup | `deploy/` |
| A decision with lasting impact | `docs/decisions/ADR-xxx-<topic>.md` |

## 2. Announce your task

There are no fixed roles. Before starting, say in the team group what you are taking, so two people do not build the same thing.

## 3. Branch, never commit to `main`

```bash
git checkout main
git pull
git checkout -b <type>/<short-description>
```

Branch types: `feature/`, `fix/`, `docs/`, `research/`, `restructure/`, `chore/`.
Examples: `feature/mcp-send-email`, `docs/model-survey`, `fix/run-timeout`.

## 4. Commit

- Small commits with clear messages: `Add send_email tool with logging`
- Never commit secrets, `.env`, API keys, real personal or company data
- Pin versions (models, frameworks, engines) – results must be reproducible

## 5. Pull request

```bash
git push -u origin <your-branch>
```

Then open a pull request into `main` on GitHub:

- Say what changed and why, and which research question it serves (see `docs/research-questions.md`)
- Update the README of any folder you changed
- At least one teammate reviews before merge
- Merge only when it works locally; no direct pushes to `main`

## 6. Rules for experiments

- Never mix inference engines inside one comparison; record engine, version and settings for every run
- Real results come from the server (vLLM); laptops (Ollama) are for development only
- Every result must be reproducible from the repository: config, seed, versions
- Attacks only against our own isolated lab, never against external systems

## Tech stack

Backend: Python 3.12, FastAPI, uv · Frontend: Next.js, TypeScript, Tailwind, shadcn/ui · Data: PostgreSQL + pgvector, Redis · Tools: MCP Python SDK · Containers: Docker Compose
