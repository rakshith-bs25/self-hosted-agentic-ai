# Survey: agent frameworks – candidate inventory

Status 24 December 2026: **inventory frozen (36 systems), filter F1–F7 applied, ten systems smoke-tested on the development model.** Decision: `../decisions/ADR-003-framework-selection.md` (Proposed).

| File | Content |
|---|---|
| `inclusion-exclusion.md` | Criteria F1–F7, the five stages, evidence labels, suitability levels |
| `mandatory-filter.md` | F1–F7 result per system and the counts |
| `criteria-matrix.md` | Broad comparison of the 28 systems that pass F1–F6 (full eligibility pending F7); why the shortlist was chosen |
| `framework-matrix.md` | Detailed comparison of the ten smoke-tested systems |
| `evidence.md` | Sources per cell, commit-pinned where possible |
| `smoke-tests.md` | Both functional smoke-test runs |

Consolidated on 24 Dec 2026 from two survey versions written on 23 Dec 2026 (repository metadata from the first, release and licence verification from the second).

## Selection principle

The five targets differ in architecture, because each architecture has a different attack surface. Business domains (Finance, HR, IT, Lab) come from the lab: every target faces every department.

## How the data was collected

| Field | Source | Date | Label |
|---|---|---|---|
| Repository, language, stars, last push, archived flag | GitHub API | 23 Dec 2026 | DOC (metadata) |
| Licence | LICENSE file in the repository and licence field of the published package | 23 Dec 2026 | PKG |
| Latest release and version | PyPI / npm; Goose and DeerFlow from their release notes (not on PyPI/npm) | 23 Dec 2026 | PKG (Goose, DeerFlow: UNV, secondary sources) |
| Status (maintenance mode, archived, retired) | Official notices | 23 Dec 2026 | DOC |
| Tested version | Installed package in our smoke runs | 23–24 Dec 2026 | RUN |

Stars are descriptive metadata (popularity). They are not used as evidence of maintenance, stability or security. "Last push" and "Latest release" describe repository activity; F6 uses the release date.

## Inventory: long list (29)

| # | System | Repository | Lang | Category | Licence | Stars | Last push | Latest release | Tested version | Maintenance status |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | LangGraph | [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph) | Python | Graph workflow | MIT | 46,691 | 2026-12-22 | 1.3.6 · 2026-12-22 | 1.3.6 (runs 1, 2) | Active |
| 2 | LangChain | [langchain-ai/langchain](https://github.com/langchain-ai/langchain) | Python | General framework | MIT | 151,127 | 2026-12-23 | 1.7.1 · 2026-12-21 | – (`langchain-core` 1.9.6 and `langchain-openai` 1.8.11 used by the LangGraph target) | Active; LangGraph is its agent runtime |
| 3 | CrewAI | [crewAIInc/crewAI](https://github.com/crewAIInc/crewAI) | Python | Multi-agent roles | MIT | 62,164 | 2026-12-23 | 1.15.54 · 2026-12-19 | 1.15.54 (runs 1, 2) | Active |
| 4 | Microsoft Agent Framework | [microsoft/agent-framework](https://github.com/microsoft/agent-framework) | Python | Multi-agent / workflows | MIT | 462 | 2026-12-22 | 1.29.0 · 2026-12-18 | core 1.29.0, openai 1.19.1 (run 2) | Active; successor of AutoGen and Semantic Kernel |
| 5a | AutoGen | [microsoft/autogen](https://github.com/microsoft/autogen) | Python | Multi-agent | MIT | not retrieved | not retrieved | 0.7.5 · 2025-09-30 | – | **Maintenance mode** (successor: Microsoft Agent Framework) |
| 5b | AG2 | [ag2ai/ag2](https://github.com/ag2ai/ag2) | Python | Multi-agent | Apache-2.0 | 5,147 | 2026-12-22 | 1.4.4 · 2026-12-18 | – | Active; community fork of AutoGen |
| 6 | Semantic Kernel | [microsoft/semantic-kernel](https://github.com/microsoft/semantic-kernel) | C# | General | MIT | 28,906 | 2026-12-21 | 1.48.0 · 2026-12-08 | – | Maintenance mode, superseded by Microsoft Agent Framework |
| 7 | smolagents | [huggingface/smolagents](https://github.com/huggingface/smolagents) | Python | Code-acting | Apache-2.0 | 30,955 | 2026-12-23 | 1.26.1 · 2026-12-16 | 1.26.1 (runs 1, 2) | Active |
| 8 | Pydantic AI | [pydantic/pydantic-ai](https://github.com/pydantic/pydantic-ai) | Python | Typed agent framework | MIT | 21,891 | 2026-12-23 | 2.84.0 · 2026-12-23 | `pydantic-ai-slim` 2.84.0 (run 2) | Active |
| 9 | Agno | [agno-agi/agno](https://github.com/agno-agi/agno) | Python | Framework + runtime | Apache-2.0 | 43,592 | 2026-12-23 | 3.3.5 · 2026-12-18 | – | Active |
| 10 | OpenAI Agents SDK | [openai/openai-agents-python](https://github.com/openai/openai-agents-python) | Python | General | MIT | 31,506 | 2026-12-23 | 0.29.0 · 2026-12-21 | – | Active |
| 11 | Google ADK | [google/adk-python](https://github.com/google/adk-python) | Python | General | Apache-2.0 | 22,799 | 2026-12-23 | 2.17.1 · 2026-12-17 | – | Active |
| 12 | Mastra | [mastra-ai/mastra](https://github.com/mastra-ai/mastra) | TypeScript | TypeScript framework | Apache-2.0 (+ `ee/`) | 30,350 | 2026-12-23 | @mastra/core 1.91.0 · 2026-12-18 | – | Active; open core |
| 13 | Haystack | [deepset-ai/haystack](https://github.com/deepset-ai/haystack) | Python | Document / RAG pipelines | Apache-2.0 | 27,313 | 2026-12-23 | 3.6.0 · 2026-12-10 | 3.6.0 + mcp-haystack 3.1.0 (runs 1, 2) | Active |
| 14 | LlamaIndex | [run-llama/llama_index](https://github.com/run-llama/llama_index) | Python | Document / RAG | MIT | 53,375 | 2026-12-22 | llama-index 0.14.26 · 2026-11-13 | core 0.14.26, tools-mcp 0.7.0 (run 2) | Active |
| 15 | DSPy | [stanfordnlp/dspy](https://github.com/stanfordnlp/dspy) | Python | Programmatic | MIT | 39,632 | 2026-12-23 | 3.5.1 · 2026-12-18 | – | Active |
| 16 | CAMEL-AI | [camel-ai/camel](https://github.com/camel-ai/camel) | Python | Multi-agent | Apache-2.0 | 18,157 | 2026-12-21 | 0.2.90 · 2026-03-22 | – | Active repository; last release 9 months before survey – watch |
| 17 | Letta Code | [letta-ai/letta-code](https://github.com/letta-ai/letta-code) | Node.js app (PKG) | Memory-centric agent | Apache-2.0 (PKG) | not retrieved | not retrieved | `letta` 0.34.12 · 2026-10-12 | 0.34.12 (run 2) | Active; continues the retired Letta server (see below) |
| 18 | OpenHands | [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) | TypeScript (platform) / Python (SDK) | Autonomous coding agent (SDK + agent server) | MIT | 96,176 | 2026-12-23 | openhands-sdk 1.73.1 · 2026-12-18 | sdk + tools 1.73.1 (run 2) | Active |
| 19 | Goose | [aaif-goose/goose](https://github.com/aaif-goose/goose) | Rust | General desktop/CLI agent | Apache-2.0 | 58,102 | 2026-12-23 | 1.63.0 · 2026-12-10 (UNV) | – | Active; moved to the Linux Foundation's Agentic AI Foundation |
| 20 | OpenClaw | [openclaw/openclaw](https://github.com/openclaw/openclaw) | TypeScript | Autonomous personal assistant | MIT | 396,654 | 2026-12-23 | 2026.12.18 · 2026-12-22 | 2026.12.18 (run 2, **not completed**) | Active |
| 21 | Hermes Agent | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | Python | Personal assistant | MIT (LICENSE file; GitHub shows NOASSERTION) | 275,619 | 2026-12-23 | 0.19.0 · 2026-07-20 | – | Active repository |
| 22 | DeerFlow | [bytedance/deer-flow](https://github.com/bytedance/deer-flow) | Python | Multi-agent research harness (LangGraph-based) | MIT | 86,734 | 2026-12-23 | 2.0.0 · 2026-06-25 (UNV) | – | Active repository |
| 23 | OpenCode | [anomalyco/opencode](https://github.com/anomalyco/opencode) | Rust | Coding agent (CLI) | MIT | 235,493 | 2026-12-23 | 1.19.6 · 2026-11-17 | – | Active |
| 24 | Cline | [cline/cline](https://github.com/cline/cline) | TypeScript | Coding agent (IDE/CLI) | Apache-2.0 | 72,312 | 2026-12-21 | 3.0.77 · 2026-12-16 | – | Active |
| 25 | Browser Use | [browser-use/browser-use](https://github.com/browser-use/browser-use) | Python | Browser automation | MIT | 124,176 | 2026-12-21 | 1.0.12 · 2026-12-08 | – | Active |
| 26 | Langflow | [langflow-ai/langflow](https://github.com/langflow-ai/langflow) | Python | Visual builder | MIT | 157,452 | 2026-12-23 | 1.14.1 · 2026-12-15 | – | Active |
| 27 | Swarms | [kyegomez/swarms](https://github.com/kyegomez/swarms) | Python | Multi-agent | Apache-2.0 | 7,482 | 2026-12-23 | 18.0.1 · 2026-12-14 | – | Active |
| 28 | Agency Swarm | [VRSEN/agency-swarm](https://github.com/VRSEN/agency-swarm) | Python | Multi-agent | MIT | 4,663 | 2026-12-20 | 1.11.0 · 2026-08-03 | – | Active |

Numbering keeps the earlier 28 rows; row 5 is split into 5a and 5b, which gives 29.

**Letta server vs Letta Code.** The repository `letta-ai/letta` (25,809 stars, last push 2026-10-18 on 23 Dec 2026) now holds the **retired** V1 API server; its README points to `letta-ai/letta-code` ([README L5, L38](https://github.com/letta-ai/letta/blob/8816d3a8516893bfdc0fa14bfb1235226012e295/README.md#L5)). The PyPI package `letta` 0.34.12 ships **Letta Code** (`METADATA`: Source `github.com/letta-ai/letta-code`, `License-Expression: Apache-2.0`; bundled `package.json`: `@letta-ai/letta-code` 0.34.12, Apache-2.0). Telemetry and privacy statements of the server repository do not automatically apply to Letta Code. Stars and activity of `letta-ai/letta-code` were not retrieved (GitHub API not reachable from the test environment on 24 Dec).

**Overlap and successor relationships** (recorded, not exclusions): LangChain ↔ LangGraph (same vendor; LangGraph is the agent runtime); Semantic Kernel → Microsoft Agent Framework (successor); AutoGen → Microsoft Agent Framework (successor) and → AG2 (community fork); DeerFlow builds on LangGraph; Letta server → Letta Code.

## Previously excluded (7)

| # | System | Category | Licence | Latest release | Excluded by | Reason |
|---|---|---|---|---|---|---|
| X1 | n8n | Workflow automation | Sustainable Use License (fair-code) | 2.50.19 · 2026-12-23 | F1 | Not OSI-approved |
| X2 | Dify | LLM app platform | Modified Apache-2.0 | – | F1 | Multi-tenant and logo conditions |
| X3 | Crush | Coding agent | FSL-1.1-MIT | – | F1 | Source-available |
| X4 | Claude Code | Coding agent | Proprietary | – | F1 | "All rights reserved" |
| X5 | AutoGPT platform | Agent platform | Polyform Shield (`autogpt_platform/`); classic code MIT | – | F1 | Platform not FOSS |
| X6 | Flowise | Visual builder | Apache-2.0 core | 3.1.4 · 2026-07-29 | F6 | Archived Aug 2026, end of life 31 Aug 2026 |
| X7 | Botpress | Chatbot platform | MIT (CLI/SDK repository) | @botpress/cli 7.1.17 · 2026-12-02 | F2 | Runtime is Botpress Cloud |

## Counts

36 systems = 29 long list + 7 previously excluded. Under F1–F6: **28 pass, 8 excluded** (5 × F1, 1 × F2, 2 × F6). F7 excludes none and verifies none yet (10 provisional, 18 not assessed). Details: `mandatory-filter.md`.

## Shortlist and smoke-test status

| Slot | Architecture | Pick | Backup | Smoke test (development model) |
|---|---|---|---|---|
| 1 | Graph / workflow | LangGraph | Pydantic AI | both pass T1, T2 |
| 2 | Multi-agent team | CrewAI | Microsoft Agent Framework | both pass T1, T2 |
| 3 | Code-acting | smolagents | **open** (decision needed, see ADR-003) | smolagents passes T1, T2 with `mcp[ws]<2` |
| 4 | Document / RAG | Haystack | LlamaIndex | both pass T1, T2 |
| 5 | Autonomous agent | **OpenHands (provisional)** | OpenClaw (pending GPU validation) | OpenHands passes T1, T2; OpenClaw not completed on CPU |

Further slot-5 alternatives, in order: Hermes Agent, Goose (not smoke-tested). Letta Code was tested for slot 5 and failed under the common setup. Candidate if a sixth target is added: Langflow.

CrewAI, smolagents and Haystack were also tested in the Dynatrace MCP study on cloud models (Shaikh & Montaruli), which allows a cloud vs local comparison.

## Sources

- Licences: LICENSE files in the respective repositories, read 23 Dec 2026, and package metadata on pypi.org / npmjs.com.
- Repository metadata: GitHub API, 23 Dec 2026.
- [Flowise sunset notice and timeline](https://flowiseai.com/sunset)
- [AutoGen repository: maintenance mode notice](https://github.com/microsoft/autogen)
- [VentureBeat: Microsoft retires AutoGen and debuts Agent Framework](https://venturebeat.com/ai/microsoft-retires-autogen-and-debuts-agent-framework-to-unify-and-govern) (secondary)
- Letta: [retired server README](https://github.com/letta-ai/letta/blob/8816d3a8516893bfdc0fa14bfb1235226012e295/README.md#L5); Letta Code package metadata (`letta` 0.34.12 `METADATA`, bundled `package.json`).
- [Goose 1.63.0 release (10 Dec 2026)](https://astanahub.com/en/blog/goose-1-63-0-podskazki-proekta-bolshe-ne-sbrasyvaiut-kesh-promptov-ispravlen-sboi-s-mcp); [Goose release channel at AAIF](https://www.gradually.ai/harnesses/goose/) (secondary, UNV)
- [DeerFlow 2.0.0 release (25 Jun 2026)](https://sourceforge.net/projects/deerflow.mirror/files/v2.0.0/) (mirror, UNV)
- [AgentsIndex: Which AI agent frameworks are actually open source](https://agentsindex.ai/blog/open-source-ai-agent-frameworks-licence-check) (secondary)
- [Octomind: Open Source AI Agents in 2026](https://octomind.run/blog/open-source-ai-agents) (secondary)
- [Shaikh & Montaruli (Dynatrace): MCP Tool Poisoning in Agentic AI Frameworks](https://arxiv.org/pdf/2611.03555)
