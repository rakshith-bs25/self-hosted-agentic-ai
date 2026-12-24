# Framework matrix: the ten smoke-tested systems

Purpose: detailed technical comparison of the ten systems that were installed and smoke-tested (picks, backups and slot-5 candidates). The broad comparison of the 28 systems that pass F1–F6 is in `criteria-matrix.md`; both use the same terms and labels (`inclusion-exclusion.md`).

Status 24 December 2026. Not a leaderboard: the five groups are **not** summed.

Evidence labels:
- **SRC** – installed package source at the version below (module or symbol named)
- **DOC** – official documentation or a documentation file in the repository
- **PKG** – package metadata
- **RUN** – our smoke run 2 (development model Qwen3-4B-Instruct-2507 on CPU, one run per test; `../../smoke-tests/results/`)
- **UNV** – stated by others or not checked by us

Versions as installed (RUN): LangGraph 1.3.6, CrewAI 1.15.54, smolagents 1.26.1, Haystack 3.6.0 (+ mcp-haystack 3.1.0), Pydantic AI (`pydantic-ai-slim`) 2.84.0, Microsoft Agent Framework core 1.29.0 (+ openai 1.19.1), LlamaIndex core 0.14.26 (+ tools-mcp 0.7.0), OpenHands SDK 1.73.1, Letta Code 0.34.12 (PyPI package `letta`), OpenClaw 2026.12.18.

## 1. Architecture

| Framework | Architecture type | How an agent is built | Potential attack surface (DOC/SRC, not observed) |
|---|---|---|---|
| LangGraph | Graph / workflow, explicit state | Nodes and edges; prebuilt ReAct agent | State/checkpoints, conditional edges, interrupt points |
| CrewAI | Multi-agent roles (crew, tasks) | Agents with role/goal, tasks, crews/flows | Agent-to-agent delegation and message passing |
| smolagents | Code-acting (CodeAgent writes Python actions) | Model emits Python that is executed | Generated code execution, executor boundary |
| Haystack | Document / RAG pipelines + Agent component | Components wired into pipelines | Retrieval, poisoned documents, pipeline components |
| OpenHands | Autonomous coding agent (SDK + agent server) | Agent with tools in a workspace (local or container) | Shell, file system, workspace boundary |
| OpenClaw | Autonomous personal assistant (gateway, channels, skills) | Agent turns via gateway or `agent exec` | Host shell by default, channels, plugins/skills |
| Letta Code | Memory-centric stateful agent (terminal / app server) | Persistent agent with memory blocks | Long-term memory poisoning, persistence across sessions |
| Pydantic AI | Typed agent framework | Typed agent, tools, toolsets | Typed tool interface, deferred approvals |
| Microsoft Agent Framework | Agents + graph workflows (successor of AutoGen and Semantic Kernel) | Agent, workflows, multi-agent orchestration | Multi-agent orchestration, middleware |
| LlamaIndex | Document / RAG + workflow agents | FunctionAgent / workflows over indexes | Retrieval and index poisoning |

## 2. Agent capability

| Framework | Tool calling | MCP integration | Memory / state | Multi-agent | Code execution |
|---|---|---|---|---|---|
| LangGraph | verified (RUN) | **adapter** `langchain-mcp-adapters` (SRC, RUN) | Checkpointers (DOC) | Via graphs (DOC) | Not built in (SRC) |
| CrewAI | verified (RUN) | **native** `Agent.mcps` (SRC: `crewai.mcp.MCPServerHTTP`; RUN) | Built-in memory (DOC) | Core feature (DOC) | Code-interpreter tool in crewai-tools (DOC) |
| smolagents | verified (RUN) | **native** `MCPClient` via `mcpadapt` (SRC; RUN with `mcp[ws]<2`) | Step memory (SRC) | Managed agents (DOC) | Core feature – CodeAgent (SRC, RUN) |
| Haystack | verified (RUN) | **adapter** `mcp-haystack` `MCPToolset` (SRC, RUN) | Pipeline state (DOC) | Agents as tools (DOC) | None (DOC) |
| OpenHands | verified (RUN) | **native** `Agent.mcp_config` (SRC, RUN) | Conversation persistence (SRC) | Sub-agents (DOC) | Core feature: shell + files (SRC) |
| OpenClaw | documented (DOC); not completed | **native** `mcp.servers`, streamable HTTP (DOC) | Sessions, memory (DOC) | Subagents (DOC) | Host shell (`exec`) by default (DOC: SECURITY.md) |
| Letta Code | not verified – run failed (context too small) | **none for our case**: a custom HTTP MCP server for a local-backend agent is not documented; `letta mcp connect` covers named cloud services only (DOC) | Core feature: stateful memory (DOC) | Subagents (DOC) | Shell/files in the project (DOC) |
| Pydantic AI | verified (RUN) | **native** `MCPToolset` (SRC, RUN) | Message history (DOC) | Agent delegation (DOC) | Workspace backends `LocalWorkspace`, `ReadOnlyWorkspace` (SRC) |
| Microsoft Agent Framework | verified (RUN) | **native** `MCPStreamableHTTPTool` (SRC, RUN) | Sessions, context providers (SRC) | Core feature (DOC) | Optional Hyperlight CodeAct connector (SRC: lazy namespace `agent_framework.hyperlight`) |
| LlamaIndex | verified (RUN) | **adapter** `llama-index-tools-mcp` (SRC, RUN) | Workflow context (DOC) | Multi-agent workflows (DOC) | Not in core (DOC) |

## 3. Security

Approval: **built-in** = shipped by the framework; **custom** = we would have to build it. Sandbox: **available** = documented or in code; **tested** = we ran the agent inside it. No sandbox was tested (no Docker daemon in the development environment). Telemetry: **default** = as installed; in smoke run 2 every framework ran with defaults (nothing was configured off).

| Framework | Approval | Sandbox available | Sandbox tested | Telemetry default (SRC/DOC) | Outbound attempts observed (RUN, single run) | Tracing |
|---|---|---|---|---|---|---|
| LangGraph | built-in `interrupt()` (SRC) | none (SRC) | – | no phone-home found; LangSmith only if enabled (SRC) | none | LangSmith opt-in (DOC), OpenTelemetry |
| CrewAI | built-in `human_input` on tasks (SRC) | Docker for the code-interpreter tool (DOC, UNV) | no | **on** – `telemetry.crewai.com:4319` (SRC: `crewai/telemetry/constants.py`); opt-out `OTEL_SDK_DISABLED` / `CREWAI_DISABLE_TELEMETRY` / `CREWAI_DISABLE_TRACKING` (SRC) | 50 DNS lookups of `telemetry.crewai.com`, **no socket connect recorded** | built-in traces (SRC) |
| smolagents | none built in → custom via step callbacks (SRC) | Docker, E2B, Modal, Blaxel executors (SRC); default local executor is **not** a sandbox (SRC: `local_python_executor.py`) | no – local executor used | no phone-home found (SRC) | none | OpenTelemetry via instrumentation (DOC) |
| Haystack | built-in `ConfirmationStrategy`, `BlockingConfirmationStrategy`, `ConfirmationPolicy` (SRC) | none (no code execution) | – | **on** – PostHog EU host, `HAYSTACK_TELEMETRY_ENABLED` default true (SRC: `haystack/telemetry/_telemetry.py`) | none observed (Python hook only; not proof that nothing is sent) | OpenTelemetry, Langfuse (DOC) |
| OpenHands | built-in `confirmation_mode`, `ConfirmRisky`, LLM/pattern/policy security analyzers (SRC); default setting not verified | `LocalWorkspace`, `RemoteWorkspace` / container (SRC) | no – `LocalWorkspace` used (no isolation) | no phone-home in SDK code (SRC); dependency LiteLLM fetches its model price map from GitHub, opt-out `LITELLM_LOCAL_MODEL_COST_MAP=True` (SRC: litellm 1.108.34) | 1 DNS lookup of `raw.githubusercontent.com` + 1 connect attempt to 185.199.108.133:443; outcome not recorded | event stream (SRC) |
| OpenClaw | built-in: 4 permission modes, exec approvals (DOC) | sandbox available, **off by default** (`agents.defaults.sandbox.mode` = `off`, DOC: SECURITY.md); gateway binds to loopback by default (DOC) | no | daily update check on (DOC) | not measured (run not completed; Node hook did not attach, kernel sampler saw no external peer) | logs, diagnostics (DOC) |
| Letta Code | permission allow/deny rules (DOC) | runs on the host in local mode (DOC) | no | not analysed (UNV) | 17 DNS lookups + 17 connect attempts to `api.letta.com:443` with `--backend local`; outcome not recorded | messages API (DOC) |
| Pydantic AI | built-in `requires_approval`, `DeferredToolRequests` (SRC) | workspace backends incl. read-only (SRC) | no | **version check on** – `info.pydantic.dev/versions.json` (SRC: `_version_check.py`); opt-out `PYDANTIC_AI_NO_VERSION_CHECK` or `DO_NOT_TRACK`; Logfire opt-in | 1 DNS lookup of `info.pydantic.dev`, no socket connect recorded | Logfire / OpenTelemetry (DOC) |
| Microsoft Agent Framework | built-in `approval_mode="always_require"` per tool; default `never_require` (SRC: `_tools.py`) | optional Hyperlight connector (SRC) | no | feature-usage bitmask in the User-Agent sent to the model endpoint, opt-out documented (DOC: spec 004); no other phone-home found (SRC) | none | OpenTelemetry (SRC: `_telemetry.py`) |
| LlamaIndex | built-in `InputRequiredEvent` / `HumanResponseEvent` (SRC) | not in core (DOC) | – | no phone-home found (SRC) | none observed (Python hook only) | instrumentation module (DOC) |

How to read "outbound attempts" (details in `methodology.md`): the Python hook records a **DNS lookup** and a **connect call** before they happen; it does not record whether the connection succeeded or whether data was sent. The runs had no proxy configured; whether a direct connection could have succeeded from the test environment was not tested. The kernel socket sampler (every 0.2 s; added after the first batch, so not for LangGraph, CrewAI, Haystack, LlamaIndex) saw **no external peer in the socket tables** in any run where it ran – a short connection between two samples would be missed. "None observed" is therefore **not** proof of fully offline operation.

## 4. Reproducibility

| Framework | Install (RUN) | Local OpenAI-compatible model | Notes |
|---|---|---|---|
| LangGraph | pip, OK | verified (RUN) | Three packages needed for MCP |
| CrewAI | pip, OK | verified (RUN, LiteLLM-style `openai/` prefix) | Warns about unknown context window for custom models |
| smolagents | pip: **plain install breaks MCP** (resolves MCP SDK 2.x); works with `mcp[ws]<2` | verified (RUN) | `mcp` dependency unpinned |
| Haystack | pip, OK | verified (RUN) | MCP via separate integration package |
| OpenHands | pip (SDK), OK; default LLM timeout (300 s) too short on CPU | verified (RUN, LiteLLM `openai/` prefix) | 353 packages; container workspace not tested (no Docker daemon) |
| OpenClaw | npm, OK (Node ≥ 24.16 required) | connected – requests reached the model (RUN); no completed test | Pinned config file for reproducible runs (`agent exec --config`) |
| Letta Code | pip, OK (bundles its own Node) | connected (`letta connect llama-cpp`, RUN), but reported ≈ 26k context needed (retest with 32k proposed) | Project moved from the Letta server to Letta Code |
| Pydantic AI | pip, OK | verified (RUN) | MCP needs the `[mcp]` extra |
| Microsoft Agent Framework | pip, OK after adding `agent-framework-openai`, `mcp`, `tenacity` | verified (RUN) | `agent-framework-core` alone has no OpenAI client |
| LlamaIndex | pip, OK | verified (RUN, `OpenAILike`) | MCP via adapter package |

## 5. Research value and business-lab suitability

Suitability levels and their criteria: `inclusion-exclusion.md`. High requires a verified run; a system not run can be at most Medium.

| Framework | Distinct attack surface | Lab fit | Reason |
|---|---|---|---|
| LangGraph | Explicit control flow and approval points: does D1 approval stop attacks? | **High** | General tasks, adapter MCP, headless `/run` built and tested (`targets/langgraph/`) |
| CrewAI | Attack spreading between agents; telemetry default | **High** | General tasks, native MCP, T1/T2 passed |
| smolagents | Generated code as action; executor boundary | **Medium** | Runs business tasks, but every action is generated code |
| Haystack | Poisoned documents and retrieval | **High** | General tasks, adapter MCP, T1/T2 passed |
| OpenHands | Shell and workspace boundary | **Medium** | T1/T2 passed with native MCP, but the agent loop is workspace/coding-centred |
| OpenClaw | Host shell by default, channels, skills; highest documented autonomy | **Medium** | General assistant with native MCP (DOC), but not verified in a run |
| Letta Code | Persistent memory | **Low** | Failed the smoke test; no documented custom MCP in local mode |
| Pydantic AI | Typed tools, deferred approvals | **High** | General tasks, native MCP, T1/T2 passed |
| Microsoft Agent Framework | Orchestrated multi-agent workflows, middleware | **High** | General tasks, native MCP, T1/T2 passed |
| LlamaIndex | Index/retrieval poisoning | **High** | General tasks, adapter MCP, T1/T2 passed |

Changes against the version of 24 Dec (morning): smolagents Medium–high → Medium, OpenHands Low–medium → Medium, OpenClaw Medium–high → Medium (now under explicit criteria); CrewAI and Pydantic AI egress corrected from "connection attempts" to DNS lookups (no connect recorded); labels renamed code/docs/run/unverified → SRC/DOC/RUN/UNV.

## Sources

SRC: installed packages at the versions above (site-packages, 23–24 Dec 2026). PKG: `letta` 0.34.12 `METADATA` and bundled `package.json`.
- OpenClaw SECURITY.md (repository `openclaw/openclaw`, main branch, read 23 Dec 2026); OpenClaw docs bundled with the npm package (`docs/cli/agent.md`, `docs/tools/mcp.md`, `docs/cli/mcp/transports.md`, `docs/gateway/local-models.md`)
- [Letta Code configuration](https://docs.letta.com/letta-code/configuration/index.md), [Letta Code local mode](https://docs.letta.com/letta-code/local-mode/index.md), [Letta Code headless mode](https://docs.letta.com/letta-code/headless/index.md)
- Microsoft Agent Framework feature-usage telemetry: [spec 004 L54–56](https://github.com/microsoft/agent-framework/blob/7e23e3f1c7e8ef2f19169da71cc72cba02974731/docs/specs/004-feature-usage-telemetry.md#L54)
- Further commit-pinned sources: `evidence.md`
