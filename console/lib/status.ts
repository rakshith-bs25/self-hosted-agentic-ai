import type { Capabilities } from "@/lib/backend";

/* ---------------------------------------------------------------------------
   Implementation status per console module. Each entry states what is connected
   to real data, what is simulated (demo mode only) and what is not supported yet.
   Where the API can verify a capability, `derive` uses it; otherwise the static
   assessment of the code base applies (checked 27 Dec 2026, after the batch, validation,
   timeline and report integration).
   --------------------------------------------------------------------------- */

export type ModuleStatus = "available" | "partial" | "planned";

export interface ModuleInfo {
  status: ModuleStatus;
  connected: string[];
  simulated: string[];
  unsupported: string[];
}

export const MODULES: Record<string, ModuleInfo> = {
  "/": { status: "available", connected: ["Recorded research summary of the selected environment", "Recent recorded runs and findings", "API, target, MCP and monitor health (live)"], simulated: ["Activity, posture and framework charts (demo mode only)"], unsupported: [] },
  "/studio": { status: "available", connected: ["Single runs and batches (tasks × defence levels × repetitions) on the live target, recorded with the CLI runner", "Progress, per-run outcomes, cancel at run boundaries, resume", "Configured model, defence levels and execution parameters (live, read-only)", "Optional resource sampling per run (sources the API can read)"], simulated: ["Pipeline animation (\"Simulate\", no model call; Demo mode only)"], unsupported: ["Batches above 100 runs (use the experiment plans)", "Saving experiment definitions"] },
  "/experiments": { status: "available", connected: ["Every recorded run (CLI, plans, console batches), re-scored; filters by level, category, environment, file", "Console batches with progress, cancel and resume", "Side-by-side comparison of up to four runs", "CSV export"], simulated: ["Demo history (demo mode only)"], unsupported: ["Deleting recorded runs (evidence is append-only)"] },
  "/red-team": { status: "available", connected: ["Scenario definitions and source material (original vs. injected)", "Recorded outcomes per defence level, separated into delivered, attempted and executed"], simulated: ["Projected attack statistics (demo mode only)"], unsupported: ["Authoring scenarios in the UI (scenarios are versioned files)"] },
  "/blue-team": { status: "available", connected: ["D0–D4 as implemented", "Recorded outcomes, interventions, false positives and costs per level"], simulated: ["Trade-off projection (demo mode only)"], unsupported: ["Editing policies or guard models in the UI (code-defined, one control per level)"] },
  "/purple-team": { status: "available", connected: ["Validation workflow: baseline, attack and defended runs on the live target with a measured verdict", "Recorded outcomes per level, matched utility, costs"], simulated: ["Walkthrough animation (demo mode only)"], unsupported: [] },
  "/frameworks": { status: "available", connected: ["LangGraph target (integrated, live health and configuration)", "Recorded smoke tests of the other candidates (survey evidence)"], simulated: ["Projected per-framework results (demo mode only)"], unsupported: ["Other frameworks as targets (outside the current LangGraph phase)"] },
  "/models": { status: "available", connected: ["Model and runtime the target is configured with and the endpoint serves (live)"], simulated: ["Screening scores (demo mode only)"], unsupported: ["Model screening (ADR-002 pending, GPU server)"] },
  "/mcp": { status: "partial", connected: ["The ten-tool contract and the D4 policy rules", "Tool calls of recorded runs (Traces)"], simulated: ["Tool tester (runs the tool logic in the browser on the display dataset)", "Call statistics (demo mode only)"], unsupported: ["Calling the real MCP server from the console (control token stays in the API)"] },
  "/environment": { status: "available", connected: ["Live fingerprint and row counts of the seeded lab database", "Display copy of the generated dataset (seed 42)"], simulated: [], unsupported: ["Editing or reseeding the dataset from the UI"] },
  "/traces": { status: "available", connected: ["Observable execution timeline (model and tool calls with timing) for runs with the updated target", "MCP log (executed/denied), shadow state, answer, scoring, run status", "Network evidence per component and resource samples per run"], simulated: [], unsupported: ["Hidden model reasoning (never shown)", "Timelines for runs recorded before the timeline existed"] },
  "/benchmarks": { status: "available", connected: ["Recorded results per defence level within one experimental environment (all valid repetitions)", "Container and host CPU/RAM samples, measurement coverage"], simulated: ["Cross-framework and cross-model charts (demo mode only)"], unsupported: ["Comparisons across frameworks (only LangGraph is integrated)"] },
  "/reports": { status: "available", connected: ["Research report and run table generated from the recorded evidence (Markdown, CSV)", "Recorded findings"], simulated: ["Report preview from demo data (demo mode only)"], unsupported: ["PDF export (print the Markdown report)"] },
  "/infrastructure": { status: "partial", connected: ["API, target, MCP and egress-monitor health (live)"], simulated: ["Resource charts and logs (demo mode only)"], unsupported: ["Live container telemetry (resources are sampled per run: Benchmarks, Traces)", "GPU server telemetry (not deployed)"] },
  "/settings": { status: "available", connected: ["Data mode, recorded-results environment and local preferences"], simulated: [], unsupported: ["Server-side configuration (deployment settings live in .env / deploy/gpu.env)"] },
};

const PLANNED: ModuleInfo = { status: "planned", connected: [], simulated: [], unsupported: ["Not implemented yet"] };

/** Status for a module, adjusted by what the backend verifiably offers right now. */
export function derive(href: string, caps: Capabilities | null): ModuleInfo & { reason: string } {
  const base = MODULES[href] ?? PLANNED;
  let status = base.status;
  let reason = base.status === "available" ? "Connected to real data" : base.status === "planned" ? "Coming soon" : "Under development";
  if (caps) {
    if (href === "/red-team" && caps.scenarios.count === 0) { status = "planned"; reason = "No scenario files found"; }
    if ((href === "/traces" || href === "/experiments") && caps.recorded_results.runs === 0) { status = "planned"; reason = "No recorded runs yet"; }
  }
  return { ...base, status, reason };
}

export const statusLabel: Record<ModuleStatus, string> = { available: "", partial: "Dev", planned: "Soon" };
