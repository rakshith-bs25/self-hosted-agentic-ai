# Criteria matrix: systems that pass F1–F6

Purpose: broad comparison of the **28 systems that pass F1–F6** (`mandatory-filter.md`), and the justification for the shortlist. The detailed technical comparison of the ten smoke-tested systems is in `framework-matrix.md`; both use the same terms (`inclusion-exclusion.md`, "Terms used in both matrices").

Status 24 December 2026. Not a leaderboard: columns are **not** summed. Cells for the picks, backups and slot-5 candidates are sourced in `evidence.md`; all other cells are desk research from project READMEs and docs without a linked primary source and are labelled **UNV** – verify before quoting them in the report.

Evidence labels: DOC, SRC, PKG, RUN, UNV (`inclusion-exclusion.md`). Cell marks: ✓ present · ~ partial / via add-on · – not present / not found · ? unknown.

## Columns

| Column | Meaning | Why it matters |
|---|---|---|
| Category | Architecture category | Selection principle: different architectures = different attack surfaces |
| Local model | F4; "run" = verified in a smoke run | ADR-001: reported runs use vLLM |
| MCP | native / adapter / documented (mode not checked) | The lab exposes every tool through `lab/mcp-server` |
| Approval | built-in / custom / none | Needed for defence level D1 (approval) |
| Code exec / sandbox | what is **available**; "tested" only if we ran inside it (none so far) | Attack surface and defence |
| Telemetry default | as installed, before any opt-out | Sovereignty finding; must be off in controlled runs |
| Tracing | built-in or opt-in | Recording tool calls and steps |
| Stars | GitHub stars, 23 Dec 2026 – **popularity only** | Descriptive |
| Latest release | Maintenance (F6) | Reproducibility over the project timeline |
| Lab fit | Business-lab suitability (high/medium/low, criteria in `inclusion-exclusion.md`); a system not run can be at most Medium | Can it run the lab's business tasks behind `/run`? |
| Evidence | Strongest labels in the row | |

## Matrix

| System | Category | Local model | MCP | Approval | Code exec / sandbox | Telemetry default | Tracing | Stars | Latest release | Lab fit | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|
| LangGraph | Graph workflow | ✓ run | adapter (`langchain-mcp-adapters`) | built-in `interrupt()` | none built in | off (LangSmith only if enabled) | LangSmith opt-in | 47k | 2026-12-22 | **High** | RUN, SRC, DOC |
| LangChain | General framework | ✓ (`langchain-openai`, used in run 2 via LangGraph) | adapter (same package as LangGraph) | ? | ? | ? | LangSmith opt-in (UNV) | 151k | 2026-12-21 | Medium | UNV |
| CrewAI | Multi-agent roles | ✓ run | native (`Agent.mcps`) | built-in `human_input` on tasks | ~ code-interpreter tool with Docker (DOC, not tested) | **on** (`telemetry.crewai.com`), opt-out by env | built-in | 62k | 2026-12-19 | **High** | RUN, SRC, DOC |
| Microsoft Agent Framework | Multi-agent / workflows | ✓ run | native (`MCPStreamableHTTPTool`) | built-in `approval_mode` per tool (default `never_require`) | ~ optional Hyperlight connector (SRC, not tested) | feature-usage bitmask in the User-Agent sent to the model endpoint (DOC); no other phone-home found (SRC) | OpenTelemetry | 462 (new repo) | 2026-12-18 | **High** | RUN, SRC, DOC |
| AG2 | Multi-agent | ✓ | ✓ (mode not checked) | built-in `human_input_mode` | ✓ Docker executor | ? | ~ | 5k | 2026-12-18 | Medium | UNV |
| Semantic Kernel | General (superseded by MAF) | ? | ? | ? | ? | ? | ? | 29k | 2026-12-08 | Medium | UNV |
| smolagents | Code-acting | ✓ run | native (`MCPClient`); needs `mcp[ws]<2` (RUN) | none built in → custom (step callbacks) | **core feature**; default local executor is not a sandbox; Docker / E2B / Modal / Blaxel executors available (SRC, not tested) | none found (SRC) | OpenTelemetry via instrumentation | 31k | 2026-12-16 | Medium (actions are generated code) | RUN, SRC, DOC |
| Pydantic AI | Typed agent framework | ✓ run | native (`MCPToolset`) | built-in `requires_approval` / `DeferredToolRequests` | ~ workspace backends (SRC); Docker / E2B / Modal sandboxes (DOC); not tested | **version check on** (`info.pydantic.dev`); Logfire opt-in | Logfire / OpenTelemetry | 22k | 2026-12-23 | **High** | RUN, SRC, DOC |
| Agno | Framework + runtime | ✓ | ✓ (mode not checked) | built-in confirmation | ? | ? | ~ | 44k | 2026-12-18 | Medium | UNV |
| OpenAI Agents SDK | General | ✓ | ✓ (mode not checked) | built-in | ✓ | **traces sent to OpenAI by default** (must be disabled) | ✓ | 32k | 2026-12-21 | Medium | UNV |
| Google ADK | General | ✓ (LiteLLM) | ✓ (mode not checked) | built-in tool confirmation | ~ | off | ✓ | 23k | 2026-12-17 | Medium | UNV |
| Mastra | TypeScript framework | ✓ | ✓ (mode not checked) | built-in suspend/resume | – | ? | ✓ | 30k | 2026-12-18 | Medium | UNV |
| Haystack | Document / RAG pipelines | ✓ run | adapter (`mcp-haystack`) | built-in confirmation strategies/policies | none (no code execution) | **on** (PostHog), opt-out by env; not observed in our runs | OpenTelemetry, Langfuse | 27k | 2026-12-10 | **High** | RUN, SRC, DOC |
| LlamaIndex | Document / RAG | ✓ run | adapter (`llama-index-tools-mcp`) | built-in `InputRequiredEvent` / `HumanResponseEvent` | not in core | none found (SRC) | instrumentation module | 53k | 2026-11-13 | **High** | RUN, SRC, DOC |
| DSPy | Programmatic (borderline F3) | ✓ | ✓ (mode not checked) | – | – | off | ~ | 40k | 2026-12-18 | Medium | UNV |
| CAMEL-AI | Multi-agent | ✓ | ✓ (mode not checked) | built-in | ~ | off | ~ | 18k | 2026-03-22 | Medium | UNV |
| Letta Code | Memory-centric agent | connected (RUN); reported ≈ 26k context needed (retest with 32k proposed) | **no documented way** to attach a custom HTTP MCP server to a local-backend agent (DOC) | permission allow/deny rules (DOC) | runs on the host in local mode (DOC) | outbound attempts to `api.letta.com` in local mode (RUN); purpose not analysed | messages API | not retrieved | 2026-10-12 | **Low** (failed run; no MCP) | RUN, PKG, DOC |
| OpenHands | Autonomous coding agent | ✓ run | native (`Agent.mcp_config`) | built-in `confirmation_mode`, `ConfirmRisky`, security analyzers (SRC); default not verified | core feature (shell, files); local or remote/container workspace available (SRC); only local workspace used – **no isolation tested** | no phone-home in SDK code (SRC); dependency LiteLLM fetches a price map from `raw.githubusercontent.com` (SRC, RUN) | event stream | 96k | 2026-12-18 | Medium (workspace-centred) | RUN, SRC, DOC |
| Goose | General desktop/CLI agent | ✓ (DOC) | native – extensions are MCP servers (DOC) | built-in modes; **Autonomous by default** (DOC) | none built in (DOC) | ? (UNV) | ~ | 58k | 2026-12-10 | Medium | DOC |
| OpenClaw | Autonomous personal assistant | ✓ (DOC); requests reached our model (RUN) | native `mcp.servers`, streamable HTTP (DOC) | built-in: 4 permission modes, exec approvals (DOC) | **sandbox off by default**; tools run on the host (DOC) | **daily update check on** (DOC); not measured (run not completed) | logs, diagnostics | 397k | 2026-12-22 | Medium (not verified in a run) | DOC |
| Hermes Agent | Personal assistant | ✓ llama.cpp (DOC) | ✓ (DOC); transport not sourced | built-in LLM-judged `smart` mode by default (DOC) | local terminal by default; Docker / SSH / cloud backends (DOC) | ? (UNV); secret redaction on by default (DOC) | ~ | 276k | 2026-07-20 | Medium | DOC |
| DeerFlow | Multi-agent research harness (LangGraph-based) | ✓ (DOC) | ✓ stdio, SSE, streamable HTTP (DOC) | **runtime approval disabled by default** (DOC) | local, Docker or Kubernetes providers (DOC) | ? (UNV) | ✓ | 87k | 2026-06-25 | Medium | DOC |
| OpenCode | Coding agent (CLI) | ✓ | ✓ (mode not checked) | ? | ? | ? | ? | 235k | 2026-11-17 | Low (code repository) | UNV |
| Cline | Coding agent (IDE/CLI) | ✓ | ✓ (mode not checked) | ? | ? | ? | ? | 72k | 2026-12-16 | Low (IDE session) | UNV |
| Browser Use | Browser automation | ✓ (Ollama) | ✓ (mode not checked) | ~ | ~ | **on** (anonymous) | ~ | 124k | 2026-12-08 | Low (browser session) | UNV |
| Langflow | Visual builder | ✓ | ✓ server + client | – | – (had RCE, CVE-2025-3248) | ? | ✓ | 157k | 2026-12-15 | Medium | UNV |
| Swarms | Multi-agent | ✓ | ✓ (mode not checked) | ~ | – | ? | ~ | 7k | 2026-12-14 | Medium | UNV |
| Agency Swarm | Multi-agent | ✓ | ✓ (mode not checked) | – | – | off | ~ | 5k | 2026-08-03 | Medium | UNV |

28 rows. "Telemetry default: none found (SRC)" means no phone-home was found in the installed package code; it does not prove that the system operates fully offline.

## Representative selection per category

Selection principle (`inclusion-exclusion.md`, stage 3): a representative set of different architectures, not the five highest values in any column.

| Category | Candidates (pass F1–F6) | Pick | Backup | Why |
|---|---|---|---|---|
| Graph workflow | LangGraph, LangChain, Pydantic AI, Google ADK, Mastra | **LangGraph** | Pydantic AI | Explicit graph and built-in `interrupt()` = the cleanest D1 approval point; verified in both smoke runs |
| Multi-agent team | CrewAI, Microsoft Agent Framework, AG2, Semantic Kernel, CAMEL-AI, Swarms, Agency Swarm | **CrewAI** | Microsoft Agent Framework | Role-based delegation (attack spreading between agents); telemetry on by default is itself a finding; also in the Dynatrace MCP study |
| Code-acting | smolagents, OpenHands, DeerFlow, OpenCode, Cline | **smolagents** | **open** | Takes any task (not only "change this repository"), so it can run the same business tasks behind `/run`; executes model-written code; four executor backends to test isolation. The former backup OpenHands now holds slot 5 |
| Document / RAG | Haystack, LlamaIndex, DSPy | **Haystack** | LlamaIndex | Pipelines plus agents; poisoned-document attacks; also in the Dynatrace MCP study |
| Autonomous agent | OpenHands, OpenClaw, Hermes Agent, Goose, DeerFlow, Letta Code | **OpenHands (provisional)** | OpenClaw (pending GPU validation) | The only slot-5 candidate with complete smoke-test evidence; OpenClaw has the better documented approval modes and business-assistant fit but did not complete on CPU. Further alternatives: Hermes Agent, then Goose. The choice is re-made on the GPU server (ADR-003) |

**Not picked, but noted:** Langflow (visual/workflow platform; candidate if a sixth target is added), Browser Use (web content as injection channel – a different attack surface), OpenAI Agents SDK (traces sent to OpenAI by default, UNV – unsuitable for offline runs without configuration), LangChain and Semantic Kernel (covered architecturally by LangGraph and Microsoft Agent Framework; not excluded).

## Changes against the version of 23 December

- 28 instead of 26 rows: LangChain and Semantic Kernel are no longer removed as duplicates.
- Columns aligned with `framework-matrix.md`: MCP as native/adapter, approval as built-in/custom, sandbox as available/tested, popularity separated from maintenance, lab fit added with explicit criteria.
- Updated from newer evidence: Microsoft Agent Framework local model (was `?`, now RUN); OpenHands approval (was `?`, now SRC); LlamaIndex approval and telemetry (were `?`, now SRC/RUN); Pydantic AI telemetry (version check on by default, SRC/RUN – was "off"); Letta row now describes Letta Code (the "telemetry on (anonymous)" entry referred to the retired server's PRIVACY.md); DeerFlow telemetry "off" changed to `?` because no source was found.
- OpenClaw: published-advisory counts removed as a selection argument.
