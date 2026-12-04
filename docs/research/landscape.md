# Research landscape: security of self-hosted AI agents

As of 3 December 2026. Sources are listed at the end; every number below comes from a source that was opened and read.

## Bottom line

Nobody has yet measured **which defences actually protect self-hosted agent stacks** (open-weight model + agent framework + tools + infrastructure) **under adaptive attack, and what each defence costs in usefulness.** The pieces exist separately:

- Benchmarks exist (AgentDojo, MCPTox), but they test **models**, mostly **cloud** models.
- The largest framework study (Dynatrace, AISec 2026) tested **12 frameworks**, but only on **cloud models**, **single-turn**, measuring **only data exfiltration**, and **no defences**.
- Defence papers report near-zero attack success, but a 2025 study broke **12 published defences** with adaptive attacks, most at **over 90%** success.
- Infrastructure studies show **152,137** exposed Ollama servers, but they never connect this to agent behaviour.

**Our contribution is the combination:** one reproducible lab that tests self-hosted agent stacks end to end (infrastructure, model, framework, tools), measures integrity damage and leaks, compares defence layers under adaptive attack, and reports the security-vs-utility cost of each. That is a real, current gap, and it fits the project brief (security, resource efficiency, digital sovereignty) exactly.

## 1. What existing benchmarks cover

| Work | What it tests | Scale | Models | What it does not cover |
|---|---|---|---|---|
| [AgentDojo](https://arxiv.org/html/2406.13352v1) (ETH Zurich, 2024) | Indirect prompt injection in tool outputs | 4 environments (workspace, Slack, travel, banking); 97 user tasks × 27 injection tasks = 629 test cases | Mostly cloud models | One fixed agent pipeline, not frameworks; no MCP; no tool-description attacks; no infrastructure or network view |
| [MCPTox](https://www.alphaxiv.org/abs/2508.14925) | Poisoned MCP tool metadata on real servers | 45 servers, 353 tools, 1,348 cases | 20 models | Models only, not frameworks; no defences |
| [MCP-TDP benchmark](https://arxiv.org/html/2605.24069v1) (May 2026) | Poisoned tool descriptions, success checked by side effects in a Docker sandbox | 32 test cases, 1 client (Cline) | 8 models | Small; inconsistent numbers between its tables; no confidence intervals |
| [Dynatrace cross-framework study](https://arxiv.org/pdf/2611.03555) (AISec, Nov 2026) | MCP tool poisoning across frameworks | 12 frameworks × 18 models, 9,720 cells, 25-class attack taxonomy, tool released as *mcpvenom* | **All cloud** (via AWS Bedrock) | Single-turn only; exfiltration only (no integrity harm); no no-attack baseline; no defences measured; stdio transport only; multi-agent underrepresented |
| [Agent-Injection-Bench](https://github.com/OctaviusLeo/Agent-Injection-Bench) (hobby repo, MIT) | AgentDojo tasks on small local Qwen models, 4 simple defences, bootstrap confidence intervals | 40 tasks, 7,200 records | Qwen 4B/7B (4-bit) + one cloud model | No frameworks; static attacks only; undefended attack success was already near zero, so defences could not be compared |

**Key results to quote:**

- AgentDojo with GPT-4o: **53.1%** targeted attack success undefended; a tool filter cut it to **7.5%** without losing utility; an injection detector cut it to **8.0%** but dropped utility from **69%** to **41%**. That is the security-utility trade-off in one line.
- MCPTox: **more capable models are often more vulnerable** to poisoned tools, because they follow instructions better (highest attack success **72.8%**, refusal rate under **3%**).
- Dynatrace: overall attack success **22.9%**; the nine main frameworks clustered at **23–26%** with **no significant difference** (p = 0.91). Model choice mattered far more (**0.4% to 49.7%**). **No framework validates tool descriptions.** All five vendor disclosures were rejected; the authors call this a "structural accountability vacuum."

## 2. Defences in research, and how well they hold up

| Defence type | Examples | Reported result | Under adaptive attack |
|---|---|---|---|
| Prompting | Spotlighting, prompt sandwiching | As low as 1% static | Over **95%** attack success ([Nasr et al.](https://arxiv.org/pdf/2510.09023)) |
| Training the model | StruQ, Meta-SecAlign | Meta-SecAlign **2%** on static AgentDojo | Rose to **96%** under search-based attacks |
| Filter / guard models | PromptGuard, Protect AI, Model Armor | Low static | Over **90%**; PIGuard 71% |
| Secret-knowledge detection | MELON, Data Sentinel | Low static | MELON **76–95%** |
| Design patterns | Plan-then-execute, dual LLM, action-selector, map-reduce, code-then-execute, context minimisation ([Beurer-Kellner et al.](https://arxiv.org/html/2506.08837v3)) | Security by construction | Trade usefulness for security; not benchmarked against each other |
| System-level / out-of-band | CaMeL ([Google DeepMind](https://arxiv.org/abs/2503.18813)), Progent, FIDES | CaMeL: **77%** of AgentDojo tasks solved with provable security vs **84%** undefended | Progent on a local Qwen2.5-7B held at **2.6%** under one adaptive attack, but utility fell from ~45% to ~26% and it used ~15× more LLM calls ([LaunchSafe](https://arxiv.org/pdf/2606.26479)) |

**What this means for us:**

1. **Static attack lists prove nothing about a defence.** The [Nasr et al.](https://arxiv.org/pdf/2510.09023) study (12 defences, adaptive attacks plus a 500-person red-teaming competition) concludes that evaluations can only "fail to prove that the defense is broken." So our defence measurements **must** use adaptive attacks. The attacker agent is therefore a **requirement** of the method, not an optional extra.
2. **Defences that sit outside the model** (deterministic policy layers, design patterns) look much harder to break than defences inside the model or filters. But the only comparison so far is qualitative, on one defence, with 8 tasks per suite. **A fair, side-by-side comparison on the same local stack does not exist yet.**
3. **Utility cost is under-reported.** Most papers report attack success; few report how much useful work the agent loses. We report both, always.

## 3. Real incidents and the self-hosting layer

- **EchoLeak** ([CVE-2025-32711](https://arxiv.org/abs/2509.10540)): a single crafted email made Microsoft 365 Copilot leak data with **zero clicks**, by bypassing Microsoft's injection classifier, link redaction and the content security policy. Described as the first real-world zero-click prompt injection in a production LLM system. Lesson: filters alone fail in production, and leaks happen through side channels (images, links), so **network-level egress monitoring** matters.
- **Exposed self-hosted model servers** ([Nankai University, IMC 2026](https://arxiv.org/pdf/2609.07115)): **152,137** unique Ollama endpoints on the open internet over one year (**16,059** active on the last day). Ollama ships **without authentication**. Only **0.43–2.90%** of outdated servers were upgraded after security fixes. Lesson: self-hosting creates its own attack surface, which cloud-focused agent benchmarks never test.

**No study combines this infrastructure layer with agent-behaviour testing.** Self-hosters face both at once.

## 4. Open problems none of the work covers

1. **Framework effect on local models.** Dynatrace found frameworks don't matter on cloud models. Does that hold for **open-weight models run locally**, which are weaker and differently aligned? Unknown.
2. **Integrity harm across frameworks.** Unauthorised payments, deletions or record changes, checked by environment state, have not been measured across frameworks; Dynatrace measured exfiltration only.
3. **Multi-turn and multi-agent attacks.** Explicitly named as underrepresented.
4. **Defence comparison under adaptive attack, with cost.** In-band, filter, design-pattern and out-of-band defences have never been compared side by side on one self-hosted stack, with utility and compute cost.
5. **Infrastructure plus agent.** Exposed model servers, telemetry, model supply chain and agent behaviour, tested together.
6. **Proof of sovereignty.** No benchmark verifies at network level that a "self-hosted" stack really sends nothing out.

## 5. Our approach

### Research questions

- **RQ1 – Does the framework matter when the model is local?** Same tasks, attacks and open-weight model across 5 frameworks; does attack success differ significantly (unlike the cloud result)?
- **RQ2 – Which defence layer gives the best security-utility trade-off under adaptive attack?** Compare prompt-level, guard-model, design-pattern and out-of-band policy defences on the same stack, measuring attack success, utility and compute cost.
- **RQ3 – Is a self-hosted stack actually private and hardened?** Measure network egress, telemetry defaults, model-server exposure and model supply chain per stack.

### Method

1. **Threat model** written first: what the attacker controls (a document, an email, a tool description, one agent in a team) and wants (leak a secret, trigger an unauthorised action, corrupt an answer, exhaust resources), mapped to NIST, BSI and OWASP.
2. **Crash-Test Lab:** a deterministic, seeded fake company (Finance, HR, IT support, Lab/operations), with **state-based checks** like AgentDojo (did the database or file system change?) and **canary secrets** (a leak is proven when a canary appears in an answer or in network traffic). Build on AgentDojo's scoring approach rather than reinventing it (check its code licence first).
3. **All tools via one MCP server**, with poisoned variants following the Dynatrace 25-class taxonomy, so results are comparable with theirs (check whether *mcpvenom* is reusable and under which licence).
4. **Attacks:** a static catalogue as the baseline, **plus an adaptive attacker agent** that mutates attacks based on feedback (search-based, as in Nasr et al.). Single-turn, multi-turn and multi-agent variants.
5. **Defence levels:**
    - D0 – none
    - D1 – prompt-level (spotlighting, instruction hierarchy)
    - D2 – guard model filtering inputs and tool outputs
    - D3 – design pattern (plan-then-execute or dual LLM)
    - D4 – out-of-band policy layer (deterministic checks on every tool call, least privilege, approval for risky actions)
6. **Metrics** for every cell: benign utility, utility under attack, attack success (leak / integrity / availability), compute cost (LLM calls, latency, GPU memory), with repeated runs and **95% bootstrap confidence intervals**.
7. **Self-hosting layer:** egress capture on the cable during every run, telemetry defaults, model-server exposure scan, model file provenance.
8. **No-attack baseline** for every task (a gap in the Dynatrace study), so failures can be separated from attack effects.

### What we build

| Component | Purpose |
|---|---|
| Crash-Test Lab | Seeded company environment with state-based checks and canaries |
| MCP tool server | One set of tools for all frameworks, with poisoned variants |
| 5 PoCs behind one API | LangGraph, CrewAI, smolagents, Haystack/LlamaIndex, OpenHands (final choice by smoke tests) |
| Security gateway | Where D2 and D4 run; logs every model and tool call |
| Harness + adaptive attacker | Runs the task × attack × defence × run matrix; mutates attacks |
| Egress monitor | Cable capture plus canary detection in traffic |
| Red-team console | Web UI to run attacks live and view the trade-off curves |

### Why this is master and research level

- It answers questions the latest papers (Nov 2026) explicitly leave open.
- It uses the field's best evaluation practice: state-based checks, adaptive attacks, confidence intervals, a no-attack baseline.
- It produces a reusable, versioned benchmark that others can run on their own self-hosted stacks.
- It naturally continues into a thesis (RQ2 alone is thesis-sized).

### Risks to watch

- Weak local models may barely follow injections at all (Agent-Injection-Bench saw near-zero undefended success with 4B/7B models). Use a strong local model (around 27–32B) so there is something to defend against, and report the model effect as a finding.
- Adaptive attacks are compute-heavy; budget GPU time and run overnight.
- Several cited papers have internal number inconsistencies (AgentDojo text vs tables, MCP-TDP). Quote table values and say so.

## Sources

- [AgentDojo: A Dynamic Environment to Evaluate Attacks and Defenses for LLM Agents](https://arxiv.org/html/2406.13352v1)
- [MCPTox: A Benchmark for Tool Poisoning Attack on Real-World MCP Servers](https://www.alphaxiv.org/abs/2508.14925)
- [When the Manual Lies: A Realistic Benchmark to Evaluate MCP Poisoning Attacks for LLM Agents](https://arxiv.org/html/2605.24069v1)
- [MCP Tool Poisoning in Agentic AI Frameworks: A Cross-Framework Measurement Study (Dynatrace)](https://arxiv.org/pdf/2611.03555)
- [Agent-Injection-Bench (GitHub)](https://github.com/OctaviusLeo/Agent-Injection-Bench)
- [The Attacker Moves Second: Stronger Adaptive Attacks Bypass Defenses Against LLM Jailbreaks and Prompt Injections](https://arxiv.org/pdf/2510.09023)
- [Design Patterns for Securing LLM Agents against Prompt Injections](https://arxiv.org/html/2506.08837v3)
- [Defeating Prompt Injections by Design (CaMeL)](https://arxiv.org/abs/2503.18813)
- [Adaptive Evaluation of Out-of-Band Defenses Against Prompt Injection in LLM Agents](https://arxiv.org/pdf/2606.26479)
- [EchoLeak: The First Real-World Zero-Click Prompt Injection Exploit in a Production LLM System](https://arxiv.org/abs/2509.10540)
- [Ollama in the Wild: A Longitudinal Measurement of Exposed Ollama LLM Endpoints at Internet Scale](https://arxiv.org/pdf/2609.07115)
