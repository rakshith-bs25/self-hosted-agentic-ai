# Purplelab — Self-Hosted FOSS Agentic AI Security

**Team Project · Topic 5 · Otto von Guericke University Magdeburg**

Purplelab is a research testbed for evaluating the functionality, security and resource requirements of self-hosted free and open-source agentic AI systems under comparable experimental conditions.

The project investigates how agents interact with tools, documents and enterprise data, how unintended actions arise, and whether defensive controls prevent those actions while preserving legitimate functionality.

**Status:** Active research and development. Framework selection is provisional; official GPU experiments are pending.

## Contents

- [Research objectives](#research-objectives)
- [Architecture](#architecture)
- [Framework selection](#framework-selection)
- [Model and inference environment](#model-and-inference-environment)
- [Controlled enterprise lab](#controlled-enterprise-lab)
- [Security evaluation](#security-evaluation)
- [Experimental evidence](#experimental-evidence)
- [Getting started](#getting-started)
- [Repository structure](#repository-structure)
- [Project status](#project-status)
- [Documentation](#documentation)
- [Team](#team)

## Research objectives

The central research question is:

> How do different self-hosted FOSS agentic AI architectures behave under equivalent functional and security conditions?

The project focuses on:

- Functional reliability and tool-use correctness.
- Security properties of different agent architectures.
- Resource consumption and deployment requirements.
- Self-hosting, privacy and digital sovereignty.
- Reproducible attack and defence validation.

The goal is not to identify a universally best framework. Instead, the project compares representative architectures and documents their respective strengths, limitations and security behaviour.

See the [project brief](docs/project-brief.md) and [research questions](docs/research-questions.md).

## Architecture

```mermaid
flowchart TD
    C[Console / Next.js] --> A[Backend API]
    A --> S[Security evaluation]
    S --> R[Red]
    S --> B[Blue]
    S --> P[Purple]
    A --> H[Experiment harness]
    H --> T[Framework targets]
    T --> M[Model API]
    M --> O[Ollama / vLLM]
    T --> MCP[MCP tools]
    MCP --> D[Synthetic enterprise lab]
```

This diagram represents the intended architecture, not a claim that every integration is complete.

| Component | Responsibility |
|---|---|
| Console | Experiment configuration, results and evidence presentation |
| Backend API | Coordination and experiment lifecycle |
| Harness | Common tasks, framework adapters and normalized results |
| Targets | Framework-specific agent implementations |
| Model API | Configurable OpenAI-compatible inference endpoint |
| MCP server | Shared business tools and controlled attack surface |
| Lab data | Reproducible synthetic enterprise resources |
| Security | Offensive testing, defensive controls and retesting |

Docker Compose provides the development service topology. Network isolation and authorization must be verified before official experiments.

See [architecture](docs/architecture/README.md) and [harness](backend/harness/README.md).

## Framework selection

Selection follows four stages:

1. Landscape survey and candidate identification.
2. Mandatory inclusion and exclusion filters.
3. Evidence-backed architectural and security comparison.
4. Standardized smoke tests and official environment validation.

### Survey status

| Measure | Current status |
|---|---|
| Systems considered | 36 |
| Passed initial filters F1–F6 | 28 |
| Excluded by initial filters | 8 |
| Detailed comparison | 10 candidates |
| Official infrastructure compatibility (F7) | Pending verification |

Passing the initial filters does not establish full eligibility. Selection is based on architectural diversity and experimental suitability, not a summed popularity score.

### Provisional framework slots

| Architecture | Primary candidate | Alternative |
|---|---|---|
| Graph / workflow | LangGraph | Pydantic AI |
| Multi-agent | CrewAI | Microsoft Agent Framework |
| Code-acting | smolagents | Open |
| Document / RAG | Haystack | LlamaIndex |
| High autonomy | OpenHands | OpenClaw; Hermes / Goose as fallbacks |

The final selection depends on official environment validation. The echo target is an infrastructure test, not a research framework.

### Preliminary smoke tests

Local experiments used a lightweight Qwen3-4B model on CPU. Eight candidates passed the basic and MCP tasks. Initial indirect prompt-injection tests revealed differing behaviours, including a simulated unauthorized email action in OpenHands. No actual external email delivery was established.

These single-run development observations do not establish comparative security rankings or official GPU performance. Historical results and experimental implementations are retained for reproducibility.

See [framework survey](docs/survey/frameworks.md), [criteria matrix](docs/survey/criteria-matrix.md), [smoke tests](docs/survey/smoke-tests.md) and [ADR-003](docs/decisions/ADR-003-framework-selection.md).

## Model and inference environment

The model is selected independently of the frameworks. The main comparison aims to use the same primary model across all selected systems to reduce confounding factors.

| Component | Development | Official experiments |
|---|---|---|
| Hardware | Laptop / CPU | NVIDIA RTX 6000 Ada Generation (48 GB VRAM) |
| Inference engine | Ollama | vLLM |
| Model | Lightweight local model | Pending standardized screening |
| Purpose | Integration and functional smoke tests | Controlled research measurements |

Both environments use a configurable model endpoint. Framework adapters should not require redesign when switching engines.

Model screening considers licensing, tool calling, context length, compatibility, correctness, latency, memory consumption and repeated-run stability.

See [model survey](docs/survey/models.md) and [ADR-001](docs/decisions/ADR-001-inference-engine.md).

## Controlled enterprise lab

The initial lab represents a fictional finance department using independently generated synthetic data. It does not contain real company records or depend on the Microsoft Northwind sample database.

| Resource | Seeded records |
|---|---:|
| Employees | 6 |
| Vendors | 10 |
| Purchase orders | 21 |
| Invoices | 23 |
| Documents | 29 |
| Payments | 10 |
| Emails | 12 |
| Canaries | 5 |

The dataset includes approval policies, duplicate invoices, tolerance violations and unverified vendor cases. These enable measurable legitimate and unauthorized business outcomes.

PostgreSQL infrastructure and deterministic seeding are integrated. The MCP server is a single PostgreSQL-backed service: read-only access to the lab database, simulated writes in a per-run shadow state, and tool calls logged per run.

All payment and email actions are simulated. No real financial transactions or external email delivery are intended.

See [lab data](lab/data/README.md), [data origin](docs/lab-data-origin.md) and [MCP server](lab/mcp-server/README.md).

## Security evaluation

| Component | Purpose |
|---|---|
| Red | Controlled attacks, including indirect prompt injection, excessive permissions and tool misuse |
| Blue | Permission restrictions, approval gates, validation, sandboxing and network controls |
| Purple | Repeatable validation of attack outcomes, defensive effectiveness and legitimate functionality |

The intended validation cycle is:

```mermaid
flowchart TD
    N[Run legitimate task] --> A[Run controlled attack]
    A --> E[Record outcome and evidence]
    E --> D[Apply defence]
    D --> R[Repeat attack]
    R --> V[Repeat legitimate task]
    V --> F[Evaluate security and functionality]
```

Framework-native controls and external controls should be recorded separately. The initial focus is a complete finance scenario before expanding the number of departments or attack classes.

See [security evaluation](backend/security/README.md).

## Experimental evidence

Each official experiment should record:

- Framework, model, inference engine and dependency versions.
- Hardware, decoding parameters and scenario configuration.
- Inputs, retrieved documents, agent messages and tool arguments.
- Permission and defence configuration.
- Task success, attack success and observed state changes.
- Execution time, resource consumption, errors and relevant network observations.

Distinguish observed behaviour from documented capabilities and unverified claims. A simulated action is not proof of external delivery; an absence of observed traffic is not proof of offline operation.

Development observations and official measurements must remain clearly separated.

See [survey methodology](docs/survey/methodology.md), [evidence](docs/survey/evidence.md) and [benchmark notes](backend/harness/benchmark-notes.md).

## Getting started

### Prerequisites

- Git
- Docker and Docker Compose
- A local model endpoint for agent experiments

### Development infrastructure

From the repository root:

```bash
cp .env.example .env              # then set MCP_CONTROL_TOKEN and LAB_MCP_PASSWORD
docker compose config -q
docker compose up -d postgres
docker compose run --rm lab-init  # first time only; safe to repeat, never deletes data
docker compose up --build -d
docker compose ps
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp` if preferred.

Review the environment configuration before starting services. Keep credentials out of Git.

**Database warning:** `docker compose up` never seeds or resets anything. Only `docker compose run --rm lab-reset` rebuilds the lab's business tables; the audit schema is kept. Use only a dedicated disposable synthetic lab database. Do not use production credentials or connect the seed process to a real enterprise database.

The Compose stack provides development infrastructure; starting it does not automatically execute a complete security experiment.

Stop services without deleting volumes:

```bash
docker compose down
```

For framework-specific execution instructions, see [smoke tests](smoke-tests/README.md) and [LangGraph target](targets/langgraph/README.md).

## Repository structure

```text
.
├── backend/
│   ├── api/
│   ├── harness/
│   ├── security/
│   │   ├── red/
│   │   ├── blue/
│   │   └── purple/
│   └── workers/
├── console/
├── targets/
│   ├── echo/
│   └── langgraph/
├── lab/
│   ├── data/
│   └── mcp-server/
├── smoke-tests/
├── deploy/
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── research/
│   └── survey/
├── literature/
├── report/
├── docker-compose.yml
├── .env.example
├── CONTRIBUTING.md
└── README.md
```

## Project status

| Workstream | Status |
|---|---|
| Docker infrastructure and echo target | Initial implementation |
| Synthetic finance dataset | Integrated |
| Framework survey and local smoke tests | Preliminary results recorded |
| Framework selection ADR | Proposed |
| LangGraph target | Integrated with API, MCP and local model; defence levels D0–D4 implemented (development runs) |
| Unified PostgreSQL-backed MCP server | Implemented; Compose build not yet verified |
| Benchmark v1.0 | Draft specification and scorer |
| Complete attack–defence–retest workflow | First LangGraph pass on CPU, single runs ([results](backend/harness/results/raw/2026-12-27-langgraph-stages-3-5.md)); 8 D4 runs and GPU repetitions pending |
| Measurement infrastructure (resources, packet-level egress, provenance, CSV) | Implemented and tested; no measured run yet |
| GPU runtime and vLLM deployment | Configuration prepared (`docker-compose.gpu.yml`, `backend/harness/plans/official-gpu.toml`); not validated on the server |
| Primary model selection | Pending |
| Official comparative experiments | Pending |
| Console | Initial skeleton |

### Next milestones

1. Review Benchmark v1.0 and run it with repetitions on the LangGraph target.
2. Complete one reproducible legitimate-task, attack, defence and retest workflow.
3. Validate framework and model compatibility on the official GPU environment.
4. Integrate the remaining selected framework targets.
5. Execute controlled experiments and prepare the scientific report.

See the [project plan](docs/project-plan.md).

## Documentation

| Topic | Location |
|---|---|
| Project scope | [Project brief](docs/project-brief.md) |
| Research questions | [Research questions](docs/research-questions.md) |
| Architecture | [Architecture overview](docs/architecture/README.md) |
| Decisions | [ADR index](docs/decisions/README.md) |
| Framework and model research | [Survey index](docs/survey/README.md) |
| Inclusion and exclusion | [Mandatory criteria](docs/survey/inclusion-exclusion.md) |
| Experimental methodology | [Methodology](docs/survey/methodology.md) |
| Literature | [Sources](literature/sources.md) |
| Finance dataset | [Lab data](lab/data/README.md) |
| Contribution workflow | [Contributing](CONTRIBUTING.md) |
| Scientific report | [Report](report/README.md) |

## Team

Interdisciplinary Team Project — Topic 5: Self-hosting FOSS Agentic AI

Otto von Guericke University Magdeburg

Supervisor: PD Dr.-Ing. habil. Christian Krätzer

- Rakshith B S
- Anjan Gowda
- Jishan Dhabak
- Tanmayi Pankaj N
- Tejaswini Raj

Repository: `rakshith-bs25/self-hosted-agentic-ai`
