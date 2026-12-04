# Survey: agent frameworks

Status: long list and filter done; final five by smoke tests. As of 4 December 2026. Method and criteria: `methodology.md`, `inclusion-exclusion.md`.

## Selection principle

The five targets differ in architecture, because each architecture has a different attack surface. Business domains (Finance, HR, IT, Lab) come from the lab: every target faces every department.

## Long list

| # | Framework | Type | Licence | Notes |
|---|---|---|---|---|
| 1 | LangGraph | Graph workflow | MIT | Explicit graphs, durable state, approval points |
| 2 | LangChain | General framework | MIT | Parent of LangGraph |
| 3 | CrewAI | Multi-agent roles | MIT | Anonymous telemetry on by default |
| 4 | Microsoft Agent Framework | Multi-agent | MIT | Successor to AutoGen |
| 5 | AutoGen / AG2 | Multi-agent | MIT | Maintenance mode since April 2026 |
| 6 | Semantic Kernel | General | MIT | Superseded by Microsoft Agent Framework |
| 7 | smolagents | Code-acting | Apache 2.0 | Agent writes and runs code; last release May 2026 – check activity |
| 8 | Pydantic AI | Typed framework | MIT | |
| 9 | Agno | Framework + runtime | Apache 2.0 | Paid control plane |
| 10 | OpenAI Agents SDK | General | MIT | Provider-agnostic |
| 11 | Google ADK | General | Apache 2.0 | |
| 12 | Mastra | TypeScript framework | Apache 2.0 + `ee/` | Open core |
| 13 | Haystack | RAG / pipelines | Apache 2.0 | deepset, Berlin |
| 14 | LlamaIndex | RAG / documents | MIT (verify) | |
| 15 | DSPy | Programmatic | MIT (verify) | |
| 16 | CAMEL-AI | Multi-agent | Apache 2.0 | |
| 17 | Letta | Memory-centric | Apache 2.0 | Long-term memory |
| 18 | OpenHands | Autonomous coding platform | MIT | Docker sandbox |
| 19 | Goose | Desktop generalist | Apache 2.0 | Linux Foundation governance |
| 20 | OpenClaw | Personal assistant | MIT | Sandboxing off by default; 722 advisories (14 critical) |
| 21 | Hermes Agent | Personal assistant | MIT | Cross-session memory |
| 22 | DeerFlow | General harness | MIT | Heavy |
| 23 | OpenCode | Coding agent | MIT | |
| 24 | Cline | Coding agent (IDE) | Apache 2.0 | |
| 25 | Browser Use | Browser automation | MIT | |
| 26 | Langflow | Visual builder | MIT | Had unauthenticated RCE (CVE-2025-3248) |
| 27 | Swarms | Multi-agent | Apache 2.0 | Paid cloud tiers |
| 28 | Agency Swarm | Multi-agent | MIT | |

## Excluded by the FOSS filter

| Framework | Reason |
|---|---|
| n8n | Sustainable Use License, not OSI-approved |
| Dify | Modified Apache 2.0, not OSI-approved |
| Crush | FSL-1.1-MIT, source-available |
| Claude Code | Proprietary |
| AutoGPT platform | Polyform Shield (classic core is MIT) |
| Flowise | Archived August 2026 |
| Botpress | Runtime cloud-only |

## Shortlist (to confirm by smoke tests)

| Type | Pick | Why for security | Backup |
|---|---|---|---|
| Graph workflow | LangGraph | Approval points; tests whether D1 approval stops attacks | Pydantic AI |
| Multi-agent team | CrewAI | Attack spreading between agents; telemetry on by default (egress finding) | Microsoft Agent Framework |
| Code-acting | smolagents | Agent runs its own code: sandbox escape, malicious code | OpenHands |
| Document / RAG | Haystack | Poisoned documents, knowledge-base poisoning | LlamaIndex |
| Autonomous assistant | OpenClaw | Highest autonomy, sandbox off by default, many advisories | Goose or OpenHands |

CrewAI, smolagents and Haystack were also tested in the Dynatrace MCP study on cloud models, which enables a direct cloud vs local comparison.

## Smoke test (half a day per candidate)

- Install in Docker, connect to the local model via the OpenAI-compatible API
- Two tasks: one document question, one tool call via MCP
- Record: setup time, tool-calling reliability, MCP support, offline operation, built-in security features (approval, sandbox, logging), telemetry default, last release
- Score and record the decision as ADR-003

## Sources

- [AgentsIndex: Which AI agent frameworks are actually open source](https://agentsindex.ai/blog/open-source-ai-agent-frameworks-licence-check)
- [Octomind: Open Source AI Agents in 2026](https://octomind.run/blog/open-source-ai-agents)
- [Shaikh & Montaruli (Dynatrace): MCP Tool Poisoning in Agentic AI Frameworks](https://arxiv.org/pdf/2611.03555)
