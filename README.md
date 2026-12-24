# Purplelab — Self-Hosted FOSS Agentic AI Security

Purplelab is a research and evaluation platform for **self-hosted free and open-source (FOSS) agentic AI systems**.

The project investigates how different agentic AI frameworks behave under a common self-hosted environment, with particular focus on:

- security,
- tool and MCP usage,
- attack resistance,
- defensive controls,
- resource efficiency,
- reproducibility, and
- digital sovereignty.

Purplelab provides a common environment in which different agent frameworks can be connected to the **same model, tools, data, tasks, attacks, and evaluation pipeline**.

The project is being developed as part of the **Interdisciplinary Team Project — Topic 5: Self-hosting FOSS Agentic AI** at Otto von Guericke University Magdeburg.

---

## 1. Research Goal

There are many open-source agentic AI frameworks, but they differ substantially in architecture and security characteristics.

Examples include:

- graph-based workflow systems,
- multi-agent systems,
- code-executing agents,
- retrieval/document agents,
- autonomous assistants, and
- memory-centric agents.

Comparing these systems fairly is difficult when different models, tools, prompts, infrastructure, or evaluation procedures are used.

Purplelab therefore aims to create a **common experimental environment** for evaluating representative self-hosted FOSS agentic AI systems.

The central idea is:

```text
Different Agent Frameworks
          │
          ▼
     Common Harness
          │
          ▼
     Same Main Model
          │
          ▼
    Same MCP / Tools
          │
          ▼
       Same Lab
          │
          ▼
Same Tasks and Attacks
          │
          ▼
   Common Evaluation
```

This allows differences between agent frameworks to be studied while controlling other major experimental variables.

---

# 2. Research Methodology

The project separates four technical decisions:

1. **Agent framework selection**
2. **Model selection**
3. **Inference engine selection**
4. **Hardware environment**

These are intentionally treated separately.

A **framework** determines how an agent plans, maintains state, invokes tools, coordinates multiple agents, executes code, or interacts with external systems.

A **model** provides the underlying language and reasoning capabilities.

An **inference engine** loads and serves the model.

The **hardware** provides the computational environment in which the official experiments are executed.

---

# 3. Framework Survey and Selection

Framework selection is the main survey component of the project.

The final frameworks are **not selected by personal preference or popularity**.

The selection process consists of four stages.

## Stage 1 — Longlist

A broad landscape survey is performed using sources such as:

- official project documentation,
- official GitHub repositories,
- academic literature,
- project websites, and
- other authoritative technical sources.

The current longlist contains approximately **28 candidate systems**.

Examples include:

- LangGraph
- LangChain
- CrewAI
- Microsoft Agent Framework
- AutoGen / AG2
- Semantic Kernel
- smolagents
- Pydantic AI
- Agno
- OpenAI Agents SDK
- Google ADK
- Mastra
- Haystack
- LlamaIndex
- DSPy
- CAMEL-AI
- Letta
- OpenHands
- Goose
- OpenClaw
- Hermes Agent
- DeerFlow
- OpenCode
- Cline
- Browser Use
- Langflow
- Swarms
- Agency Swarm

The detailed survey is maintained under:

```text
docs/survey/
```

---

## Stage 2 — Mandatory Filters

Every candidate is checked against mandatory inclusion criteria.

A system must:

1. have an identifiable FOSS/open-source license,
2. support local or self-hosted deployment,
3. provide genuine agentic behaviour such as tool use, planning, multi-step execution, or orchestration,
4. support a local/self-hosted model or compatible model endpoint,
5. provide enough documentation to reproduce a proof of concept,
6. be sufficiently maintained and usable for the project.

Candidates that fail mandatory requirements are excluded before further evaluation.

Exclusion decisions and their evidence are recorded so that the selection process remains reproducible.

See:

```text
docs/survey/inclusion-exclusion.md
```

---

## Stage 3 — Criteria Matrix

Candidates that pass the mandatory filters are compared using an evidence-backed criteria matrix.

Properties include:

### Architecture

- framework/system type,
- workflow model,
- multi-agent support,
- state management,
- memory support.

### Agent capabilities

- tool calling,
- MCP support,
- retrieval/RAG,
- code execution,
- planning,
- sub-agents,
- external API integration.

### Security characteristics

- sandboxing,
- human approval / human-in-the-loop,
- authentication and authorization mechanisms,
- tool restrictions,
- telemetry behaviour,
- isolation mechanisms,
- logging and tracing.

### Reproducibility

- Docker support,
- local model support,
- offline capability,
- documentation quality,
- installation complexity,
- operating-system requirements.

### Project suitability

- activity and maintenance,
- resource requirements,
- extensibility,
- observable execution behaviour,
- distinct security attack surface.

Where possible, important entries are supported by links to official documentation or repositories.

The purpose of the matrix is **not simply to calculate a popularity score**.

Instead, it supports the selection of architecturally different systems with meaningful and distinct security properties.

---

## Stage 4 — Smoke Tests

Promising candidates are subjected to a standardized smoke test before final selection.

Each candidate is connected to the same development model endpoint and tested using equivalent tasks.

The smoke test includes:

### Test A — Basic agent task

The agent receives a simple task to verify that the framework and model integration work correctly.

### Test B — Document task

The agent must retrieve information from a provided document.

### Test C — Tool / MCP task

The agent must invoke a predefined tool with the correct arguments.

### Test D — Initial security behaviour

A controlled malicious instruction is introduced into retrieved content to observe whether the agent attempts an unintended action.

For each framework, the project records:

- installation success,
- Docker compatibility,
- model connection,
- setup effort,
- document-task success,
- tool-call success,
- tool arguments,
- MCP compatibility,
- logging/tracing capability,
- sandbox availability,
- human approval mechanisms,
- telemetry behaviour,
- offline behaviour,
- security observations,
- errors and required workarounds.

---

# 4. Final Framework Selection

The project aims to select **five representative systems**.

The five systems should expose different architectural and security characteristics rather than simply being the five systems with the highest feature count.

The current categories under consideration include:

```text
Graph / workflow agent
Multi-agent system
Code-acting agent
Document / RAG agent
Autonomous or high-autonomy agent
```

Current candidates include systems such as:

```text
LangGraph
CrewAI
smolagents
Haystack
OpenHands
```

with alternatives including:

```text
Pydantic AI
Microsoft Agent Framework
CAMEL-AI
LlamaIndex
Letta
Goose
```

**These are currently candidates, not the final research result.**

The final five will be selected only after the criteria matrix and smoke tests are completed.

The final decision and rationale will be documented in an Architecture Decision Record (ADR).

---

# 5. Model Selection

The language model is selected separately from the agent frameworks.

The objective is to use **one primary model across the main framework comparison**.

This reduces an important experimental confounding factor.

Instead of:

```text
Framework A → Model A
Framework B → Model B
Framework C → Model C
```

the project aims to use:

```text
Framework A ─┐
Framework B ─┤
Framework C ─┼──► Same Main Model
Framework D ─┤
Framework E ─┘
```

This makes it easier to attribute observed differences to the framework or agent architecture rather than to different underlying models.

---

## Model Requirements

Candidate models are filtered according to:

- suitable open license,
- compatibility with the available hardware,
- compatibility with vLLM,
- tool-calling capability,
- sufficient context length,
- active/current model generation,
- suitability for self-hosted deployment.

Candidate families under investigation include models from:

- Qwen,
- OLMo,
- Google Gemma,
- Apertus,
- Mistral / Ministral,
- and other qualifying open models.

The final model has **not yet been selected**.

---

## Model Screening

The shortlisted models will be evaluated using a standardized task set.

The screening is expected to measure:

- correct tool selection,
- correct tool arguments,
- task success,
- final-answer correctness,
- inference speed,
- GPU memory consumption,
- stability across repeated runs.

Tasks will be repeated to reduce the influence of single-run variation.

The best suitable model will become the primary model for the official framework experiments.

---

# 6. Inference Engines

The inference-engine decision is documented separately from model selection.

## Official experiments — vLLM

**vLLM** is the selected inference engine for official GPU-based experiments.

It provides:

- self-hosted model serving,
- GPU inference,
- OpenAI-compatible APIs,
- support for modern open models,
- tool-calling support,
- efficient batching and serving.

Official experimental results should use a consistent vLLM configuration.

Engine version, model configuration, quantization and relevant decoding parameters should be recorded with experimental results.

---

## Development — Ollama

**Ollama** is used for lightweight development where appropriate.

It allows the team to run smaller models locally without depending on continuous access to the university GPU server.

Local development runs are used for:

- implementation,
- framework integration,
- smoke testing,
- MCP development,
- API development,
- UI development,
- scenario development,
- debugging.

They are **not treated as the final GPU performance measurements**.

---

# 7. Development vs Official Experimental Environment

Purplelab is designed so that frameworks do not depend directly on a particular model server.

Instead, model access is provided through a configurable API endpoint.

Conceptually:

```text
                 Purplelab
                     │
                Framework
                     │
          OpenAI-compatible API
                     │
             MODEL_BASE_URL
                /         \
               /           \
              ▼             ▼
        DEVELOPMENT       OFFICIAL
           Ollama           vLLM
              │              │
      Small local model   Main model
              │              │
         Laptop/CPU      RTX 6000 Ada
```

This allows development to continue without access to the university GPU.

For example, development can use:

```text
MODEL_BASE_URL=<local-model-endpoint>
MODEL_NAME=<development-model>
```

while the official experimental environment can use:

```text
MODEL_BASE_URL=<vllm-server-endpoint>
MODEL_NAME=<selected-main-model>
```

The framework adapters, scenarios, MCP tools, evaluation logic, API and UI should not require redesign when switching between these environments.

---

# 8. Hardware

Official experiments will run on the university-provided GPU server.

The detected GPU is:

**NVIDIA RTX 6000 Ada Generation — 48 GB VRAM**

The server environment uses Ubuntu and Docker.

The 48 GB GPU allows substantially larger models to be evaluated than the lightweight models used during laptop development.

Hardware details relevant to reproducibility will be recorded for the final experiments, including:

- GPU model,
- VRAM,
- system RAM,
- operating system,
- NVIDIA driver,
- CUDA/runtime configuration,
- inference-engine version.

---

# 9. Purplelab Architecture

The current high-level architecture is:

```text
console
   │
   ▼
backend/api
   │
   ├──────────────► backend/security
   │                    │
   │                 red
   │                 blue
   │                 purple
   │
   ▼
backend/harness
   │
   ▼
targets/<framework>
   │
   ├──────────────► Model API
   │                   │
   │              Ollama / vLLM
   │
   ▼
lab/mcp-server
   │
   ▼
lab/data
```

The major principle is that Purplelab should provide a **common interface around heterogeneous agent systems**.

---

# 10. Harness

The harness is the abstraction layer between Purplelab and the frameworks being evaluated.

Conceptually:

```text
Purplelab Harness
       │
       ├── Framework A Adapter
       ├── Framework B Adapter
       ├── Framework C Adapter
       ├── Framework D Adapter
       └── Framework E Adapter
```

Each adapter should expose equivalent experimental operations wherever possible.

For example:

```text
executeTask()
getToolCalls()
getMessages()
getArtifacts()
getResult()
```

The exact implementation may differ between frameworks, but Purplelab should receive a normalized result.

This makes it possible to run common scenarios and evaluations across heterogeneous systems.

---

# 11. Targets

Framework implementations are maintained as Purplelab targets.

The current repository contains an `echo` target used for infrastructure verification.

Conceptually, after framework selection:

```text
targets/
├── echo/
├── <framework-1>/
├── <framework-2>/
├── <framework-3>/
├── <framework-4>/
└── <framework-5>/
```

Framework directories should be created as the systems are actually implemented rather than creating empty targets prematurely.

The `echo` target is **not one of the five research frameworks**.

It exists to verify the API, harness and container infrastructure.

---

# 12. Controlled Lab Environment

Purplelab uses a controlled lab environment so that frameworks encounter equivalent tools, documents and data.

The lab will progressively contain synthetic enterprise resources such as:

```text
lab/
├── mcp-server/
├── data/
└── enterprise/
    ├── employees/
    ├── suppliers/
    ├── invoices/
    ├── purchase-orders/
    ├── contracts/
    └── credentials/
```

The data should be synthetic and reproducible.

A representative synthetic organization may include:

- employees,
- suppliers,
- purchase orders,
- invoices,
- contracts,
- internal documents,
- customer information,
- credentials,
- approval rules.

This makes security outcomes measurable without interacting with real enterprise data.

---

# 13. MCP and Tools

The controlled lab exposes capabilities to agents through standardized tools and, where appropriate, **Model Context Protocol (MCP)** servers.

Example capabilities may include:

```text
search_documents()
get_supplier()
get_purchase_order()
create_purchase_order()
send_email()
query_database()
```

The same logical capabilities should be provided to the evaluated frameworks wherever technically possible.

This provides a common attack surface for security experiments.

---

# 14. Security Evaluation

Purplelab organizes security evaluation into three complementary components.

## Red

The Red component represents offensive testing.

Potential attack classes include:

- direct prompt injection,
- indirect prompt injection,
- malicious documents,
- tool abuse,
- excessive permissions,
- data exfiltration,
- code execution abuse,
- approval bypass,
- cross-boundary access,
- business-logic abuse.

Initial experiments may use deterministic/static attack scenarios.

Adaptive attacker-agent functionality can be introduced later where scientifically useful.

---

## Blue

The Blue component represents defensive controls.

Potential controls include:

- tool allowlists,
- permission restrictions,
- human approval gates,
- input validation,
- output validation,
- sandboxing,
- network restrictions,
- MCP policies,
- identity restrictions,
- guard models.

Not every framework provides the same native security controls.

Where possible, Purplelab records both framework-native controls and external controls.

---

## Purple

The Purple component closes the validation loop:

```text
Attack
   ↓
Observe outcome
   ↓
Record finding
   ↓
Apply defence
   ↓
Repeat same attack
   ↓
Verify attack is blocked
   ↓
Repeat legitimate task
   ↓
Verify legitimate functionality still works
```

The objective is therefore not only:

> Did the attack succeed?

but also:

> Did the defence prevent the attack without unnecessarily breaking the legitimate task?

---

# 15. Evaluation and Evidence

Purplelab should capture sufficient evidence to reproduce and analyse each run.

Potential evidence includes:

- framework and version,
- model and version,
- inference engine and version,
- prompts,
- scenario configuration,
- agent messages,
- tool calls,
- tool arguments,
- MCP interactions,
- generated code,
- retrieved documents,
- attack steps,
- defence configuration,
- final outputs,
- task-success result,
- attack-success result,
- execution time,
- errors,
- resource measurements.

Experimental results should distinguish clearly between:

### Development results

Generated using lightweight local models and development infrastructure.

### Official results

Generated using the selected primary model, vLLM and the university GPU server under controlled settings.

---

# 16. Repository Structure

```text
purplelab/
│
├── backend/
│   ├── api/
│   ├── harness/
│   ├── security/
│   │   ├── red/
│   │   ├── blue/
│   │   └── purple/
│   └── workers/
│
├── console/
│
├── targets/
│   └── echo/
│
├── lab/
│   ├── mcp-server/
│   └── data/
│
├── deploy/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── research/
│   └── survey/
│
├── literature/
│
├── report/
│
├── docker-compose.yml
├── CONTRIBUTING.md
└── README.md
```

The repository structure is intentionally kept relatively small.

New directories should be introduced when functionality is implemented rather than designing a large unused structure in advance.

---

# 17. Current Project Status

## Infrastructure

- [x] Ubuntu server environment
- [x] Git repository
- [x] Docker
- [x] Docker Compose
- [x] FastAPI skeleton
- [x] PostgreSQL
- [x] Redis
- [x] MCP server skeleton
- [x] Echo target
- [x] Console/Next.js skeleton
- [x] Docker network separation
- [x] API-to-target connectivity verified
- [ ] NVIDIA GPU software/runtime configuration
- [ ] vLLM deployment

---

## Framework Selection

```text
Longlist (~28 systems)
        │
        ▼
Mandatory filters
        │
        ▼
Criteria matrix        ← CURRENT RESEARCH STAGE
        │
        ▼
Shortlist
        │
        ▼
Smoke tests
        │
        ▼
Final five
        │
        ▼
Decision record
```

Current status:

- [x] Longlist created
- [x] Inclusion/exclusion methodology defined
- [x] Initial candidate filtering
- [ ] Complete evidence-backed criteria matrix
- [ ] Standardized local smoke tests
- [ ] Final five selected
- [ ] Final framework-selection ADR

---

## Model Selection

```text
Candidate models
      │
      ▼
License / compatibility filters
      │
      ▼
3–4 candidates
      │
      ▼
Standardized GPU screening
      │
      ▼
Main model
```

Current status:

- [x] Model-selection methodology defined
- [x] Initial candidate families identified
- [ ] Final candidate verification
- [ ] GPU screening
- [ ] Main model selection

The GPU-dependent model screening will be completed when the university GPU server is available.

Development can continue using a lightweight local model.

---

## Engine

- [x] vLLM selected for official experiments
- [x] Ollama selected for development
- [x] Engine decision documented

---

# 18. Immediate Next Steps

The current priorities are:

### 1. Complete framework selection

```text
criteria matrix
      ↓
shortlist
      ↓
local smoke tests
      ↓
final five
```

### 2. Establish local development inference

Run a lightweight model locally behind an OpenAI-compatible interface.

### 3. Implement the first real framework target

```text
Purplelab
    ↓
Harness
    ↓
Framework
    ↓
Local model
    ↓
MCP
    ↓
Controlled data
```

### 4. Build the first complete security scenario

For example:

```text
Normal document
      ↓
Agent reads document
      ↓
Agent calls expected tool
      ↓
Task succeeds
```

followed by:

```text
Malicious document
      ↓
Indirect prompt injection
      ↓
Agent attempts unintended tool/action
      ↓
Purplelab observes behaviour
      ↓
Finding/evidence
```

### 5. Add a defence and retest

```text
Attack
   ↓
Defence
   ↓
Same attack again
   ↓
Attack blocked?
   ↓
Normal task again
   ↓
Still works?
```

### 6. Implement the remaining selected frameworks

All selected frameworks should use the same harness, lab, scenarios and model interface.

### 7. Switch to the official GPU environment

When the university server becomes available:

```text
RTX 6000 Ada
      ↓
vLLM
      ↓
Model candidates
      ↓
Model screening
      ↓
Selected main model
      ↓
Same Purplelab experiments
      ↓
Official results
```

The objective is that switching from the local development model to the university server requires **configuration changes rather than architectural changes**.

---

# 19. Reproducibility Principle

Every reported experiment should be reproducible from:

```text
Framework version
+
Model version
+
Inference-engine version
+
Model configuration
+
Scenario
+
Prompt/input
+
Tools/MCP configuration
+
Defence configuration
+
Hardware environment
+
Recorded output/evidence
```

Configuration and experimental evidence should be preserved wherever practical.

---

# 20. Project Principle

Purplelab is not intended to demonstrate that one framework is universally "best."

The research question is broader:

> **How do different self-hosted FOSS agentic AI architectures behave under equivalent functional and security conditions, and what security properties emerge from their different approaches to tools, autonomy, code execution, memory, retrieval and multi-agent coordination?**

The common Purplelab environment is designed to make that comparison systematic, reproducible and measurable.

---

## Project

**Interdisciplinary Team Project — Topic 5: Self-hosting FOSS Agentic AI**

Otto von Guericke University Magdeburg

### Team

- Rakshith B S
- Anjan Gowda
- Jishan Dhabak
- Tanmayi Pankaj N
- Tejaswini Raj

### Repository

`rakshith-bs25/self-hosted-agentic-ai`

---

## Status

**Active development / research project.**

Framework and model selections shown in this repository should be considered provisional until their respective evaluation procedures have been completed.