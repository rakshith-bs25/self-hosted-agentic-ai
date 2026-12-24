# Mandatory filter F1–F7: results

Criteria and outcomes: `inclusion-exclusion.md`. Inventory and metadata (repositories, languages, licences, stars, activity, releases, tested versions): `frameworks.md`. Evidence: `evidence.md`.

Status 24 December 2026. This file replaces the earlier M1–M7 result table (23 Dec), which removed LangChain and Semantic Kernel as duplicates and passed 26 systems. That step is withdrawn (see "Changes against earlier versions").

Result column: "Pass F1–F6" – full eligibility is pending F7 validation. Legend: ✓ pass · ✗ fail · Prov. = provisional (no known incompatibility; not yet verified on the GPU server) · n.a. = not assessed individually, no known incompatibility · blank = not checked because an earlier criterion failed. Evidence for F1 is PKG/DOC (licence files and package metadata, 23 Dec 2026); F4 is RUN for the systems marked "run", otherwise DOC/UNV; F6 uses the release dates in `frameworks.md`.

## Long list (29)

| # | System | F1 | F2 | F3 | F4 | F5 | F6 | F7 | Result | Note |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | LangGraph | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | |
| 2 | LangChain | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Overlaps with LangGraph (LangGraph is the agent runtime of the LangChain ecosystem); not a duplicate |
| 3 | CrewAI | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | |
| 4 | Microsoft Agent Framework | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | Successor of AutoGen and Semantic Kernel |
| 5a | AutoGen (Microsoft) | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | | **Excluded (F6)** | Maintenance mode, last release 2025-09-30 (before cut-off) |
| 5b | AG2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Community fork of AutoGen, separate project |
| 6 | Semantic Kernel | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Superseded by Microsoft Agent Framework (successor relationship); still released, so F6 passes |
| 7 | smolagents | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | Requires `mcp[ws]<2` (RUN) |
| 8 | Pydantic AI | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | |
| 9 | Agno | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Paid control plane optional; core Apache-2.0 |
| 10 | OpenAI Agents SDK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Traces sent to OpenAI by default (UNV) – must be configured off |
| 11 | Google ADK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | |
| 12 | Mastra | ✓ core | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6 (core only)** | `ee/` folders are not FOSS and may not be used |
| 13 | Haystack | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | |
| 14 | LlamaIndex | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | |
| 15 | DSPy | ✓ | ✓ | ✓ borderline | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6 (borderline F3)** | Mainly prompt programming; has ReAct agents with tools |
| 16 | CAMEL-AI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Last release 2026-03-22 – inside the window, watch |
| 17 | Letta Code | ✓ | ✓ | ✓ | ✓ run (connected) | ✓ | ✓ | Prov. – retest | **Pass F1–F6** | Reported needing ≈ 26,128 tokens of context (Letta's own estimate, RUN). Proposed retest configuration: model served with 32k context – not a proven minimum requirement. The retired Letta server is not a candidate (see `frameworks.md`) |
| 18 | OpenHands | ✓ | ✓ | ✓ | ✓ run | ✓ | ✓ | Prov. | **Pass F1–F6** | Container workspace not tested yet; Docker is installed on the university server (team report) |
| 19 | Goose | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | |
| 20 | OpenClaw | ✓ | ✓ | ✓ | ✓ (connected; DOC) | ✓ | ✓ | Prov. | **Pass F1–F6** | Node ≥ 24.16 (RUN install). Did not complete on CPU – speed is not an F7 criterion |
| 21 | Hermes Agent | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | LICENSE file MIT; GitHub licence field shows NOASSERTION |
| 22 | DeerFlow | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | |
| 23 | OpenCode | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | |
| 24 | Cline | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | IDE-centred; headless operation on the server not checked (UNV) |
| 25 | Browser Use | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Needs a browser on the server (UNV) |
| 26 | Langflow | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Had unauthenticated RCE (CVE-2025-3248) – relevant for testing, not an exclusion |
| 27 | Swarms | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | Paid cloud tiers optional |
| 28 | Agency Swarm | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n.a. | **Pass F1–F6** | |

## Previously excluded (7)

| # | System | Failed | Reason |
|---|---|---|---|
| X1 | n8n | F1 | Sustainable Use License (fair-code), not OSI-approved |
| X2 | Dify | F1 | Modified Apache-2.0 (multi-tenant and logo conditions) |
| X3 | Crush | F1 | FSL-1.1-MIT (source-available) |
| X4 | Claude Code | F1 | Proprietary |
| X5 | AutoGPT platform | F1 | Polyform Shield for `autogpt_platform/` (classic code is MIT) |
| X6 | Flowise | F6 | Archived August 2026, end of life 31 Aug 2026 (core is Apache-2.0, so not F1) |
| X7 | Botpress | F2 | Repository holds developer tools for Botpress Cloud; the runtime is cloud-only |

## Counts

| | Count |
|---|---|
| Systems in the inventory | **36** (29 long list + 7 previously excluded) |
| Pass F1–F6 | **28** |
| Excluded under F1–F6 | **8** – F1: 5 (n8n, Dify, Crush, Claude Code, AutoGPT platform) · F2: 1 (Botpress) · F6: 2 (AutoGen, Flowise) |
| F7 applied to the 28 | Pass (verified on the GPU server): **0** · Provisional: **10** (the smoke-tested systems; Letta Code to be retested with a larger context) · Not assessed: **18** · Fail: **0** |
| Full eligibility (F1–F7) | **Pending F7 validation** – 28 pass F1–F6; F7 verified for none |

F7 therefore excludes no system today, but it also confirms none. The count is not final until stage 5.

## Changes against earlier versions

- **LangChain and Semantic Kernel** were removed as "duplicates" in the M1–M7 version (26 systems into the matrix). They are distinct systems with an overlap or successor relationship and are now pass F1–F6 on their own (28).
- **AutoGen / AG2** was one row. They are separate projects with different licences and status: AutoGen fails F6, AG2 passes. This split is the only change to the long-list size (28 → 29).
- **Flowise** was listed as a licence exclusion; the correct reason is F6 (archived).
- **Botpress** had no named criterion; it is an F2 exclusion.
- **Letta**: the M1–M7 table assessed the repository `letta-ai/letta`, which now holds the retired V1 server. The candidate is Letta Code (package `letta` 0.34.12, source `letta-ai/letta-code`); licence re-checked (PKG: Apache-2.0).
- **M7** ("push in the last 3 months") and **M6** ("runnable on team infrastructure") are replaced by F6 and F7 (see `inclusion-exclusion.md`).
