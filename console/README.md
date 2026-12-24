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

## What is live and what is demo

Every data panel carries a badge: **Live**, **Recorded** or **Demo data**.

| Source | What | Where |
|---|---|---|
| Live | API health and targets (`GET /health`, `GET /targets`), proxied by `app/api/status/route.ts`; single runs on a live target (`POST /runs`) via `app/api/runs/route.ts` | Sidebar status, Overview, Infrastructure, Framework detail, Studio "Run once on live target" |
| Recorded | Smoke-test results (23–24 Dec 2026) and the LangGraph end-to-end test (`targets/langgraph/e2e_result.json`), including the recorded D1 trace | Frameworks, Experiments (`REC-*`), Traces (`TR-REC-*`), Findings F-001…F-003 |
| Demo | Experiment history, benchmarks, D2–D4 effectiveness, model latency, logs | Everything else, deterministic (seeded) |

The Panda GmbH data is generated from `lab/data/generate.py` (seed 42), shown under the Panda GmbH name and the `panda.example` domain. The MCP tool tester re-implements the ten lab tools locally over this data (`lib/data/tool-sim.ts`); writes are simulated, as in the real server.

## Structure

```
app/                 routes (thin) + API route handlers (status, runs)
components/ui        primitives, overlays (Radix), JSON viewer, split pane
components/shell     sidebar, top bar, command palette (Ctrl K), shortcuts, toasts
components/charts.tsx  SVG charts (line, bars, heatmap, radar, ring, distribution)
features/<page>      one folder per page (client components)
lib/types.ts         typed contracts shared by fixtures and the future API
lib/data/*           fixtures + derived metrics (the mock service layer)
lib/sim.ts           simulated execution for the Studio
lib/live.ts          live health hook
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
