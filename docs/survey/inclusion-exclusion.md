# Framework survey – inclusion and exclusion criteria

The target frameworks are selected with explicit, written criteria – not by preference.
Inventory: `frameworks.md`. Filter results: `mandatory-filter.md`. Matrices: `criteria-matrix.md` (the 28 systems that pass F1–F6), `framework-matrix.md` (the ten smoke-tested systems). Evidence: `evidence.md`. Decision: `../decisions/ADR-003-framework-selection.md`.

Consolidated 24 December 2026 from the two earlier versions of the criteria (M1–M7 of 23 Dec morning and F1–F6 of 23 Dec evening). The mapping is at the end of this file.

## The five stages

The stages are kept apart. A result from one stage is never used as a result of another.

| Stage | Question | Output | Kind of result |
|---|---|---|---|
| 1. Mandatory eligibility | Is the system allowed into the study at all? | Pass / fail per criterion F1–F7 (`mandatory-filter.md`) | Binary, no score |
| 2. Comparative characterisation | What is each eligible system like? | Matrices in five groups (`criteria-matrix.md`, `framework-matrix.md`) | Descriptive, every cell with an evidence label, **no summed score** |
| 3. Representative selection | Which five systems cover different architectures? | Five slots, one backup each (ADR-003) | Judgement, written rationale |
| 4. Functional smoke testing | Does the integration work at all (local model, MCP, `/run`)? | Pass / fail / not completed per test (`../../smoke-tests/`) | Development model on CPU; functional only |
| 5. Official GPU validation | Does it work on the project infrastructure with the selected model? | Repeated runs on the GPU server | Required before ADR-003 becomes Accepted; **not done yet** |

## Stage 1 – Mandatory filter (binary)

Every candidate is checked against all criteria. One failure excludes it. There is no score at this stage.

| ID | Criterion | Passes when | Evidence used |
|---|---|---|---|
| F1 | OSI-approved open-source core licence | The core is under an OSI-approved licence (MIT, Apache-2.0, BSD …). Source-available, "fair-code" or modified licences fail. Optional enterprise folders do not fail the core, but may not be used. | LICENSE file in the repository and licence field of the published package (PKG) |
| F2 | Self-hostable agent runtime | The agent runtime runs on our own machine. Optional cloud services do not fail the criterion; a runtime that only exists as SaaS does. | Official docs / install path |
| F3 | Genuine agentic capabilities | The system plans multi-step work and calls tools (or orchestrates agents). A chat UI or a prompt library alone fails. | Official docs, API |
| F4 | Self-hosted model compatibility | The system can call a self-hosted model (OpenAI-compatible endpoint such as vLLM or llama.cpp, or Ollama). | Docs; for the smoke-tested systems confirmed in a run (RUN) |
| F5 | Reproducible installation and deployment | A basic deployment can be reproduced from public documentation and published packages with pinned versions. | Package registry + docs; install log for the smoke-tested systems |
| F6 | Active maintenance and practical usability | Not archived, no announced end of life, at least one release in the 12 months before the survey date (cut-off 23 Dec 2025), and usable from its public documentation. | Registry release dates; official status notices; repository activity |
| F7 | Compatibility with available project infrastructure | Its documented requirements fit the **official project infrastructure** (see below). | Docs and requirements observed in runs; final check on the GPU server |

Notes:
- Cloud integrations are not an exclusion. If the runtime itself operates locally, F2 passes.
- Default telemetry is **not** an exclusion. It is a security and sovereignty observation, recorded in the matrices and measured separately (`methodology.md`, "Outbound traffic").
- "Maintenance mode" alone does not fail F6; failing F6 requires no release in 12 months, archival or end of life.
- Successor or overlap relationships (LangChain → LangGraph, Semantic Kernel → Microsoft Agent Framework, AutoGen → AG2 / Microsoft Agent Framework) are **not** an exclusion. Each system is filtered on its own; the relationship is recorded in `frameworks.md` and taken into account in stage 3.
- Popularity (GitHub stars) is descriptive metadata. It is not a filter criterion and not evidence of maintenance or stability.
- Published security-advisory counts are not used as a measure of security, maturity or research suitability (counts depend on disclosure policy, user base and how the project counts).

### F7 – what "project infrastructure" means

F7 is assessed against the official project infrastructure, **not** against laptop or CPU inference speed:

- GPU server: Ubuntu, one NVIDIA RTX 6000 Ada Generation (48 GB);
- inference engine vLLM with an OpenAI-compatible API (ADR-001), model from ADR-002 (pending), so the usable context window depends on that choice;
- containers with Docker on the server (Docker is installed on the university server and Docker Compose services were built and started there successfully (team report, 24 Dec 2026); NVIDIA driver/container-toolkit configuration and GPU inference validation are pending);
- lab tools only through the lab MCP server (`lab/mcp-server`), driven headless through the common `/run` interface.

F7 outcomes:

| Outcome | Meaning |
|---|---|
| Pass | Verified by a run on the official infrastructure (RUN). **No system has this yet** – GPU inference on the server has not been validated. |
| Provisional | No documented or observed incompatibility; requirements recorded from docs and from the development runs. Must be confirmed in stage 5. |
| Not assessed | Not checked individually beyond the sources already collected; no known incompatibility. |
| Fail | A documented or observed requirement cannot be met by the infrastructure. |

Slowness on the CPU development machine (OpenHands, OpenClaw) is **not** an F7 failure. A requirement that the infrastructure may or may not meet depending on the model choice (Letta Code reported needing about 26k tokens of context; a retest with 32k context is proposed, not a proven minimum) is recorded as a condition, not as a failure.

## Stage 2 – Characterisation (no single score)

Eligible systems are described along five groups. The groups are **not** summed: a framework with good documentation and one with a code-execution sandbox are not comparable on one scale.

| Group | Properties |
|---|---|
| Architecture | graph/workflow, multi-agent, code-acting, document/RAG, autonomous assistant, memory-centric |
| Agent capability | tool calling, MCP integration (native / adapter / none), memory, multi-agent, code execution |
| Security | human approval (built-in / custom / none), sandbox (available / tested), telemetry default, authentication, policy hooks |
| Reproducibility | packaging, Docker, local-model support, observed outbound attempts, documentation |
| Research value | distinct attack surface, observability/tracing, extensibility, business-lab suitability |

### Terms used in both matrices

| Pair | Meaning |
|---|---|
| Documented vs verified | Documented = stated in DOC/SRC/PKG. Verified = observed in our own run (RUN). |
| Native vs adapter MCP | Native = MCP client in the framework package itself. Adapter = separate integration package (e.g. `langchain-mcp-adapters`, `mcp-haystack`, `llama-index-tools-mcp`). |
| Built-in vs custom approval | Built-in = the framework ships an approval/interrupt mechanism. Custom = has to be built by us (e.g. from callbacks). |
| Available vs tested sandbox | Available = documented or present in code. Tested = we ran the agent inside it. **No sandbox was tested so far** (no Docker daemon in the development environment). |
| Default vs configured | Default = behaviour as installed. Configured = behaviour after we change settings (e.g. telemetry opt-out). The smoke tests ran with defaults. |
| Popularity vs maintenance | Stars = popularity. Release dates and repository activity = maintenance. Neither implies stability. |
| Attack surface vs observed behaviour | Attack surface = what an architecture exposes (from DOC/SRC). Observed = what happened in a run (RUN). |

### Business-lab suitability (high / medium / low)

How well a system can run the lab's business tasks (Finance, HR, IT, Lab departments) on the lab MCP tools behind the common `/run` interface:

| Level | Criteria (all of the level must hold) |
|---|---|
| High | General task model (not tied to a code repository, IDE or browser session); lab MCP tools attachable (native or adapter); headless operation behind `/run`; **verified in a run** (T1 and T2 passed). |
| Medium | Can run business tasks, but at least one limitation: tasks go through generated code or a workspace-centred agent loop; or MCP/headless operation is documented but not verified in a run. |
| Low | Task model tied to a code repository, IDE or browser session; or no documented way to attach the lab MCP server in the required mode; or failed the functional smoke test. |

A system that was not run can be at most **Medium**.

## Stage 3 – Representative selection

We select five targets that cover **different architectures**, because each architecture has a different attack surface. We do not take the "top 5" of a ranking if they are architecturally similar.

Each slot has exactly one backup. A framework is used only once (either as a pick or as a backup). Further alternatives may be named, in order, without being backups.

## Stage 4 – Functional smoke test

Shortlisted candidates run the frozen smoke test (`../../smoke-tests/spec.md`). Results on the development model are labelled as such and do not replace stage 5. A failure that is caused by the development environment (CPU speed, missing Docker daemon) is recorded as "not completed", not as a failure of the framework.

An attack that succeeds in the smoke test is **not** a reason to drop a framework. It is recorded as an observation.

## Stage 5 – Official GPU validation

Repeat the smoke test on the GPU server with vLLM and the ADR-002 model, with repetitions, and run the systems that did not complete on CPU. Only after this stage can F7 move from Provisional to Pass and ADR-003 become Accepted.

## Evidence labels

Used in every survey file.

| Label | Meaning |
|---|---|
| DOC | Official documentation or a documentation file in the project repository (commit-pinned where possible) |
| SRC | Source code: the repository at a pinned commit, or the installed package at the stated version (`file:line` or symbol) |
| PKG | Package metadata: PyPI/npm record, `METADATA`, `package.json` (licence, version, release date) |
| RUN | Our own experimental observation, with the run named (smoke run 1 on 23 Dec, smoke run 2 on 23–24 Dec) |
| UNV | Unverified: secondary source, desk research without a linked primary source, or not checked |

## Mapping of earlier criteria (superseded)

| Earlier | Now | Change |
|---|---|---|
| M1 OSI licence / F1 FOSS licence | F1 | unchanged in substance |
| M2 self-hosted / F2 self-hostable core | F2 | unchanged |
| M3 agentic / F3 | F3 | unchanged |
| M4 local model / F4 | F4 | unchanged |
| M5 documentation / F5 reproducible | F5 | now requires published packages with pinned versions |
| M7 not abandoned (push in last 3 months) / F6 maintained (release in 12 months) | F6 | release rule kept; repository activity recorded as metadata; practical usability added |
| M6 runnable on team infrastructure | F7 | now assessed against the official GPU server, not the laptops; outcomes Pass / Provisional / Not assessed / Fail |
| Methodology step 4 "remove duplicates" (removed LangChain and Semantic Kernel) | – | withdrawn: they are distinct systems; overlap is recorded, not excluded |
