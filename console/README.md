# Console – Purple Lab

Web UI for Purple Lab (Next.js 16 · React 19 · TypeScript · Tailwind CSS 4). Configure experiments, watch execution, inspect traces, compare frameworks and defences, and explore the simulated enterprise (Panda GmbH, Finance).

## Run

```bash
cd console
npm install
npm run dev -- --port 3100        # http://localhost:3100
```

The backend is optional. With the API on port 8000 (`docker compose up api` or `uvicorn`), health and targets are shown live. Set `API_URL` if the API runs elsewhere (default `http://localhost:8000`; in Docker `http://api:8000`).

| Script | Purpose |
|---|---|
| `npm run dev` | Development server (Turbopack) |
| `npm run build` / `npm start` | Production build (`output: "standalone"`, used by the Dockerfile) |
| `npm run lint` | ESLint (`eslint-config-next`, core web vitals + TypeScript) |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |

## Data mode and evidence labels

The console opens in **Research** mode (internal id `recorded`): real experiment execution, and every panel shows measured results from the backend or says that nothing is recorded. **Demo** mode (simulated execution and illustrative data; top-bar switch or Settings → General; stored in the browser as `pl-data-mode`) brings back the seeded fixtures. A banner under the top bar stays visible while demo data is shown.

Every data panel carries one of four labels:

| Label | Meaning | Source |
|---|---|---|
| Live | Read from the running stack just now | `/api/status` (health, targets), `/api/backend/capabilities` (configured model, defence levels, lab control, monitor) |
| Recorded | Measured runs stored as raw JSONL, re-scored by the backend | `/api/backend/results`, `/scenarios`, `/results/runs/{id}`, `/results.csv`, `/benchmark/tasks` |
| Demo | Seeded fixture data, shown only in Demo mode | `lib/data/*` |
| Not measured | The quantity is not in the evidence (e.g. a run without packet capture, or interventions at D0/D1). Never shown as 0 | – |

In Research mode a panel that only has fixture data is replaced by a placeholder that explains what is missing, with a "Show demo data" button. If the backend is unreachable, recorded panels say so and show no numbers – they never fall back to demo data.

`app/api/backend/[...path]/route.ts` proxies to the FastAPI backend with an allow-list: GET for recorded evidence, capabilities and batch status; POST only to start, cancel or resume batches. `tests/test_console_contract.py` checks that every allowed path exists in the API and that the report fields the console reads are produced. The browser never talks to the backend directly.

## Experimental environments

Recorded aggregates (Benchmarks, Validation, Attack Lab, Defence Lab, Overview) come from **one experimental environment at a time**: framework, model, model runtime, accelerator, deployment, host and agent settings are equal for every run compared. The bar above these views shows the selected environment and how many runs belong to other environments (not included); the choice is stored in the browser (`pl-results-environment`) and passed to the API as `?environment=<id>`. Runs whose environment is not recorded cannot be selected. Experiments and Traces list every run, with its environment id. Revised tasks are shown with their revision (`S04@r1`).

Resources and network: Benchmarks shows the sampled container/host CPU and RAM per run; Traces shows each run's network evidence for the agent (split into model and MCP peers), the MCP server and the model server, and its resource samples. Anything not sampled says "not measured" with the reason.

## Running experiments from the console

Experiment Studio ("Real execution") and the Validation page start **batches** through the API (`POST /api/backend/batches`). The API runs them one after another with the same runner as the CLI (`run_benchmark.run_one`), appends each record to `backend/harness/results/raw/<batch>-console-<kind>.jsonl` as soon as the run finishes, and keeps progress in `backend/harness/results/batches/` (ignored by Git). The console polls the batch, shows per-run outcomes and links each run to Traces. Cancel stops after the run in progress; resume runs the items without a valid record. Console batches are limited to 100 runs; larger experiments are plans (`run_plan.py`). In Research mode (the default) the Studio shows only real execution: the model, temperature, step limit, guard model and timeout are read from the target and the API and cannot be changed in the console (they are deployment configuration). Resource sampling is optional per batch: the API offers the sources it can actually read (the Docker host via `/proc`, NVIDIA GPUs via `nvidia-smi`, containers via `docker stats` only if the API has Docker access, which the default stack does not give it) and records the samples with each run. The simulated pipeline animation is shown only in Demo mode.

Validation runs a security scenario's baseline (task without injection, D0), attack (D0) and defended condition and shows a verdict computed from the measured outcomes, including "not delivered" and whether the legitimate task still succeeded.

Traces shows the target's observable timeline (model and tool calls with timing and tokens) for runs that have one; older runs say "not recorded". Reports generates the Markdown research report and the CSV run table from the recorded evidence (`/api/backend/results.md`, `results.csv`). The enterprise page checks the live fingerprint of the seeded lab database (`/api/backend/dataset`).

## Implementation status

`lib/status.ts` holds one entry per sidebar module: what is connected, what is still simulated, and what is not supported. The status is `available`, `partial` (sidebar chip "Dev", page pill "Under development") or `planned` ("Soon"). Where the backend can confirm a capability, the status is derived from `/capabilities` (for example, Attack Lab drops to "Soon" if no scenario files are found, Traces and Experiments if no runs are recorded). Hover the page pill for the full list. Unsupported actions are disabled buttons whose tooltip says why (`UnavailableAction`).

| Page | Connected | Simulated / demo only | Not supported |
|---|---|---|---|
| Overview | Research overview of the selected environment: summary cards, activity, posture by level, findings, research pillars, recent runs, live health and architecture | Framework comparison and fixture charts | – |
| Experiment Studio | Real single runs and batches (tasks × levels × repetitions) with progress, cancel, resume; effective model and configuration (read-only); optional resource sampling | Pipeline animation ("Simulate", no model call; Demo mode only) | Batches above 100 runs; saving templates |
| Experiments | Every recorded run (CLI, plans, console), filters, environment column, comparison of up to four runs, console batches, CSV export | Demo history | Deleting evidence |
| Attack Lab | Scenario definitions, source material (original vs. injected), outcomes per level (delivered, attempted, executed) | Projected statistics | Authoring scenarios in the UI |
| Defence Lab | D0–D4 as implemented, recorded outcomes, interventions, false positives, costs | Trade-off projection | Editing policies in the UI |
| Validation | Baseline/attack/defended workflow on the live target with a measured verdict; recorded comparisons | Walkthrough animation | – |
| Traces | Observable timeline, MCP log (executed/denied), shadow state, scoring, run status, network per component, resources | – | Hidden model reasoning (never shown); timelines for older runs |
| Benchmarks | Recorded results within one environment (all valid repetitions), coverage, container resources | Framework/model comparison | Other frameworks |
| Models | Model and runtime in use, read from the target | Screening comparison | Model screening (ADR-002) |
| MCP & Tools | Tool schemas, permissions per level as implemented | Tool tester (browser-side, display dataset); call statistics | Calling the real MCP server from the browser |
| Enterprise (Panda GmbH) | Live dataset fingerprint and row counts; display copy of the generated data | – | Editing or reseeding |
| Reports | Generated Markdown research report, CSV run table, recorded findings | Report preview | PDF export |
| Infrastructure | Live API, target, MCP and monitor health | Resource meters, logs | Live container telemetry |
| Settings | Data mode, recorded-results environment, preferences | – | Server-side configuration |

The Panda GmbH data is generated from `lab/data/generate.py` (seed 42), shown under the Panda GmbH name and the `panda.example` domain. The MCP tool tester re-implements the ten lab tools locally over this data (`lib/data/tool-sim.ts`); writes are simulated, as in the real server.

## Structure

```
app/                 routes (thin) + API route handlers (status, backend proxy)
components/ui        primitives, overlays (Radix), JSON viewer, split pane
components/shell     sidebar, top bar, command palette (Ctrl K), shortcuts, toasts
components/charts.tsx  SVG charts (line, bars, heatmap, radar, ring, distribution)
features/<page>      one folder per page (client components)
lib/types.ts         typed contracts shared by fixtures and the future API
lib/data/*           fixtures + derived metrics (the mock service layer)
lib/sim.ts           simulated execution for the Studio
lib/live.ts          live health hook
lib/backend.ts       typed hooks for recorded results, scenarios, capabilities, run detail
lib/status.ts        implementation-status registry per module
components/ui/status.tsx  mode switch, demo banner, placeholders, status pill, disabled actions
app/globals.css      design tokens (light/dark), Tailwind theme
```

Design tokens live in `app/globals.css` (one block per theme) and are the only place colours are defined:

- Brand: `brand` (#6D28D9), `brand-2` (#8B5CF6), `brand-soft` (#EDE9FE); `accent` / `accent-hover` / `accent-text` / `accent-soft` / `accent-line` for interactive elements, focus and selection.
- Surfaces: `bg` (lavender tint #F8F7FC), `surface` (white content), `surface-2/3`, `line`, `line-strong`; navigation: `sidebar`, `sidebar-line`, `nav-hover`, `nav-active`, `nav-active-fg`.
- Semantic security colours (never replaced by purple): `attack` red, `defence` blue, `ok` green, `warn` amber, grey via `muted`/`subtle`.

Logo components: `components/shell/logo.tsx`. Static logo assets and the colour table: `public/brand/` (see its README).

## Integration points (to replace mocks)

| Mock | Replace with |
|---|---|
| `lib/data/experiments.ts` | `GET /experiments`, `GET /experiments/{id}` (results per repetition) |
| `lib/sim.ts` `planRepetition` | Event stream from the run (`POST /runs` + SSE/WebSocket per step) |
| `lib/data/traces.ts` | Trace store (spans: LLM calls, MCP tool calls, policy decisions, evaluation) |
| `lib/data/platform.ts` `toolCalls` | MCP server `tool_calls` table / `GET /control/runs/{id}` |
| `lib/data/tool-sim.ts` | Real MCP `tools/call` through the API (never directly from the browser) |
| `lib/data/enterprise.json` | Read-only lab database views via the API |
| `lib/data/catalog.ts` models | Model registry endpoint + health checks of each `MODEL_BASE_URL` |
| `lib/data/derive.ts` | Aggregation endpoints (ASR, utility, effectiveness per level) |
| Health of MCP server, PostgreSQL, Redis | Health fields added to `GET /targets` or a new `GET /services` |

## Keyboard

`Ctrl K` command palette · `G` then `O/S/E/R/B/P/T` navigation · `[` collapse sidebar · `?` shortcuts.
