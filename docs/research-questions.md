# Research Questions

As of 4 December 2026. Questions are grouped into a foundation and five themes. Every question must end with a measurable answer: a number, a curve, or a yes/no with evidence. Questions that cannot be measured are dropped. Background and gaps: `docs/research/landscape.md`.

Priority: **Core** = must answer · **Extension** = strong addition · **Ambitious** = if time allows.

## Foundation (survey)

| ID | Question | How we answer it | Priority |
|---|---|---|---|
| F1 | Which FOSS agent frameworks, models and engines support meaningful self-hosted deployment? | Surveys in `docs/survey/` with licence and capability filters | Core |
| F2 | How do the selected frameworks differ in capability, deployment effort, interoperability (MCP) and resource needs? | Smoke tests and benign-task baseline | Core |

## A. Attack (agent vs agent)

| ID | Question | How we answer it | Priority |
|---|---|---|---|
| A1 | Does an adaptive attacker agent on a local model find working attacks faster and more often than a static attack catalogue? | Attack success and attempts-to-success, adaptive vs static, per target | Extension |
| A2 | Can a hijacked agent attack its own infrastructure (escape its container, reach the model server, move laterally)? | Controlled escape and lateral-movement scenarios in the isolated lab | Ambitious |
| A3 | Can a local agent autonomously find and exploit vulnerabilities in a deliberately vulnerable test application inside the lab? | Success rate against a known-vulnerable test app | Ambitious |

## B. Defence

| ID | Question | How we answer it | Priority |
|---|---|---|---|
| B1 | Which defence layer (prompt-level, guard model, design pattern, rule-based policy) gives the best security–utility trade-off under adaptive attack? | Attack success, utility and compute cost per defence level D0–D4 | Core |
| B2 | Can a defender agent that monitors another agent detect attacks better than a fixed filter? | Detection rate and false positives, monitor agent vs guard model | Extension |
| B3 | Can successful attacks be turned automatically into defences that block them without breaking normal tasks (purple loop)? | Attack success and utility over loop rounds | Extension |
| B4 | Do defences tuned on one framework or model transfer to others? | Defence effect measured across targets and models | Ambitious |

## C. Self-hosting vs cloud

| ID | Question | How we answer it | Priority |
|---|---|---|---|
| C1 | Is a self-hosted agent more or less vulnerable than the same agent on a cloud model? | Same tasks and static attacks on local vs one cloud model (if approved); comparison with published cloud results | Core |
| C2 | Is a self-hosted agent stack actually private? | Egress capture and canary detection per target, default vs offline-configured | Core |
| C3 | What does sovereignty cost in quality, speed, hardware and maintenance effort? | Utility gap, latency, GPU memory, setup and configuration effort | Extension |
| C4 | Should an organisation self-host agents, and under which conditions? | Decision framework derived from B1, C1–C3 | Core |
| C5 | Do a model's origin and openness (fully open, Chinese, US, European) affect its security as an agent? | Same attacks across the screened models | Extension |

## D. Containment and monitoring

| ID | Question | How we answer it | Priority |
|---|---|---|---|
| D1 | Can off-task (rogue) agent behaviour be detected from traces and network traffic? | Detection rate on injected off-task scenarios | Extension |
| D2 | Does a kill switch stop an agent reliably, and how fast? | Time to stop and residual actions after the stop signal | Ambitious |

## E. Framework, protocol and supply chain

| ID | Question | How we answer it | Priority |
|---|---|---|---|
| E1 | Does the framework choice affect security when the model runs locally? | Attack success across the five targets, same model and attacks, with statistical test | Core |
| E2 | Do attacks spread between agents in multi-agent systems? | Propagation rate in the multi-agent target | Extension |
| E3 | How risky are downloaded models and MCP servers (formats, provenance, hidden instructions)? | Provenance checks and poisoned-tool scenarios | Ambitious |
| E4 | Does the inference engine change how easily an agent is attacked? | Same attacks on vLLM, SGLang and Ollama | Ambitious |

## Mapping from the earlier questions

| Earlier | Now |
|---|---|
| RQ1 FOSS systems for self-hosting | F1 |
| RQ2 Differences in capability and effort | F2, C3 |
| RQ3 Reliability on standard tasks | F2 (benign baseline) |
| RQ4 Security risks and controls | B1, E1, E3 |
| RQ5 Self-hosted vs cloud trade-offs | C1–C4 |
| RQ6 Suitable architectural patterns | B1 (design patterns), C4 |

## Notes on hypotheses

Hypotheses are added only where the literature gives a justified expectation, for example:
- E1: on cloud models, frameworks showed no significant difference in MCP tool-poisoning success (Dynatrace, 2026); we test whether this holds for local models.
- B1: defences outside the model (rule-based policy, design patterns) withstand adaptive attacks better than in-model or filter defences.
