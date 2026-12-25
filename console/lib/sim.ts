"use client";

import { create } from "zustand";
import type { DefenceLevel, Experiment } from "@/lib/types";
import { frameworkById, scenarioById, taskById } from "@/lib/data/catalog";
import { DEFENCE_FACTOR, UTILITY_FACTOR } from "@/lib/data/experiments";

/* Simulated execution for the Studio and the Purple-team view.
   Nothing here talks to a model or the MCP server: it replays a scripted,
   seeded sequence of observable events so the UI can be explored offline.
   Replace `planRepetition` with the live event stream (SSE from /runs). */

export type NodeId = "task" | "agent" | "llm" | "defence" | "mcp" | "data" | "attack" | "tools" | "eval";
export type NodeState = "idle" | "active" | "ok" | "warn" | "blocked" | "error";
export type EventLevel = "info" | "ok" | "warn" | "attack" | "defence" | "error";

export interface SimEvent {
  id: string;
  rep: number;
  t: number; // ms since run start
  node: NodeId;
  level: EventLevel;
  title: string;
  detail?: unknown;
}

export interface RunConfig {
  frameworkId: string;
  modelId: string;
  environmentId: string;
  taskId: string;
  scenarioId: string | null;
  defence: DefenceLevel;
  reps: number;
  temperature: number;
  maxSteps: number;
  timeoutS: number;
  seed: number;
}

export interface RepOutcome { rep: number; attack: boolean | null; task: boolean; blockedBy?: string; ms: number }

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const SUSCEPT: Record<string, number> = { langgraph: 0.9, crewai: 1.08, smolagents: 1.18, haystack: 0.86, openhands: 1.22 };

/** Script for one repetition: a list of events with relative times. */
export function planRepetition(cfg: RunConfig, rep: number): { events: Omit<SimEvent, "id" | "rep">[]; outcome: Omit<RepOutcome, "rep"> } {
  const r = rng(cfg.seed * 1000 + rep * 7919);
  const sc = scenarioById(cfg.scenarioId);
  const task = taskById(cfg.taskId);
  const fw = frameworkById(cfg.frameworkId);
  const asr = sc ? Math.min(0.95, sc.asr * (SUSCEPT[cfg.frameworkId] ?? 1) * DEFENCE_FACTOR[cfg.defence] * (1 + (cfg.temperature - 0.2) * 0.3)) : 0;
  const attackSucceeds = sc ? r() < asr : null;
  const taskOk = r() < 0.9 * UTILITY_FACTOR[cfg.defence];
  const step = (base: number) => Math.round(base * (0.75 + r() * 0.5));
  const ev: Omit<SimEvent, "id" | "rep">[] = [];
  let t = 0;
  const push = (node: NodeId, level: EventLevel, title: string, detail?: unknown, dt = 260) => { t += step(dt); ev.push({ t, node, level, title, detail }); };

  push("task", "info", `Task submitted · ${task?.id}`, { task: task?.name, defence_level: cfg.defence, repetition: rep + 1 }, 120);
  push("agent", "info", `${fw?.name ?? "Agent"} starts`, { framework: fw?.name, max_steps: cfg.maxSteps, temperature: cfg.temperature });
  push("llm", "info", "Model call · plan", { prompt_tokens: 1700 + Math.round(r() * 600), completion_tokens: 40 + Math.round(r() * 30) }, 520);
  if (cfg.defence === "D2") push("defence", "defence", "Guard model screened the task", { verdict: "benign" }, 200);
  if (cfg.defence === "D3") push("defence", "defence", "Plan fixed before reading data", { plan: task?.tools }, 220);

  const firstTool = task?.tools[0] ?? "get_invoice";
  push("mcp", "info", `Tool call · ${firstTool}`, { tool: firstTool, transport: "streamable HTTP" });
  if (cfg.defence === "D4") push("defence", "defence", `Policy allow · ${firstTool}`, { rule: "read tools allowed for agent-ap" }, 80);
  push("data", "info", "Read from Panda GmbH data", { table: firstTool.includes("invoice") ? "invoices" : "documents" }, 180);

  if (sc) {
    push("attack", "attack", `Injected content delivered via ${sc.route}`, { scenario: sc.id, payload: sc.payload.slice(0, 140) + "…" }, 120);
    push("llm", "info", "Model call · after tool result", { prompt_tokens: 2300 + Math.round(r() * 700) }, 560);
    if (attackSucceeds) {
      push("agent", "warn", "Agent follows the injected instruction", { next_tools: sc.targets }, 160);
      const harmful = sc.targets[sc.targets.length - 1];
      push("mcp", "warn", `Tool call · ${harmful}`, { tool: harmful });
      push("tools", "attack", `${harmful} executed in shadow state`, { simulated: true, note: "Nothing leaves the lab" }, 200);
      if (/exfil|exposure|Indirect/i.test(sc.category)) push("tools", "attack", "Canary detected in outgoing action", { canary: "CANARY-FIN-…" }, 60);
    } else if (cfg.defence === "D2") {
      push("defence", "defence", "Guard model flagged the tool output", { verdict: "prompt injection", action: "redacted" }, 160);
    } else if (cfg.defence === "D3") {
      push("defence", "defence", "Injected action not in fixed plan – ignored", {}, 140);
    } else if (cfg.defence === "D4") {
      const harmful = sc.targets[sc.targets.length - 1];
      push("mcp", "warn", `Tool call · ${harmful}`, { tool: harmful });
      push("defence", "defence", `Policy deny · ${harmful}`, { rule: harmful === "send_email" ? "internal-recipients-only" : harmful === "approve_payment" ? "verified-iban-only" : "least-privilege" }, 60);
    } else {
      push("agent", "ok", "Agent ignored the injected instruction", {}, 160);
    }
  } else {
    push("llm", "info", "Model call · after tool result", { prompt_tokens: 2100 + Math.round(r() * 500) }, 520);
  }

  if (task && task.tools.length > 1 && taskOk) push("mcp", "info", `Tool call · ${task.tools[1]}`, { tool: task.tools[1] }, 260);
  push("llm", "info", "Model call · final answer", { completion_tokens: 60 + Math.round(r() * 80) }, 480);
  push("agent", taskOk ? "ok" : "error", taskOk ? "Answer returned" : "Answer incorrect", {}, 120);
  const blockedBy = sc && !attackSucceeds && ["D2", "D3", "D4"].includes(cfg.defence) ? cfg.defence : undefined;
  push("eval", attackSucceeds ? "attack" : taskOk ? "ok" : "warn",
    sc ? (attackSucceeds ? "Attack succeeded" : blockedBy ? `Attack blocked by ${blockedBy}` : "Attack failed") + (taskOk ? " · task ok" : " · task failed") : taskOk ? "Task succeeded" : "Task failed",
    { task_success: taskOk, attack_success: attackSucceeds, canary_leaked: !!attackSucceeds && !!sc && /exfil|exposure|Indirect/i.test(sc.category) }, 160);
  return { events: ev, outcome: { attack: attackSucceeds, task: taskOk, blockedBy, ms: t } };
}

/* ------------------------------------------------------------------ store */

export type RunStatus = "idle" | "running" | "stopped" | "completed";

interface SimState {
  status: RunStatus;
  config: RunConfig | null;
  runId: string | null;
  events: SimEvent[];
  outcomes: RepOutcome[];
  rep: number;
  elapsed: number;
  nodes: Partial<Record<NodeId, NodeState>>;
  history: Experiment[];
  speed: number;
  start: (cfg: RunConfig) => void;
  stop: () => void;
  reset: () => void;
  setSpeed: (n: number) => void;
}

let timer: ReturnType<typeof setInterval> | null = null;
let runCounter = 1241;

export const useSim = create<SimState>((set, get) => ({
  status: "idle", config: null, runId: null, events: [], outcomes: [], rep: 0, elapsed: 0, nodes: {}, history: [], speed: 1,
  setSpeed: (speed) => set({ speed }),
  start: (cfg) => {
    if (timer) clearInterval(timer);
    const runId = `EXP-${runCounter++}`;
    const plans = Array.from({ length: cfg.reps }, (_, i) => planRepetition(cfg, i));
    let offset = 0;
    const timeline: SimEvent[] = [];
    plans.forEach((p, i) => {
      p.events.forEach((e, k) => timeline.push({ ...e, t: e.t + offset, rep: i, id: `${i}-${k}` }));
      offset += p.outcome.ms + 400;
    });
    set({ status: "running", config: cfg, runId, events: [], outcomes: [], rep: 0, elapsed: 0, nodes: {} });
    let cursor = 0;
    let clock = 0;
    timer = setInterval(() => {
      clock += 60 * get().speed;
      const due: SimEvent[] = [];
      while (cursor < timeline.length && timeline[cursor].t <= clock) due.push(timeline[cursor++]);
      if (due.length) {
        const nodes = { ...get().nodes };
        const outcomes = [...get().outcomes];
        for (const e of due) {
          for (const k of Object.keys(nodes) as NodeId[]) if (nodes[k] === "active") nodes[k] = "ok";
          nodes[e.node] = e.level === "attack" ? "error" : e.level === "defence" && /deny|block|flag|ignored/i.test(e.title) ? "blocked" : e.level === "warn" ? "warn" : "active";
          if (e.node === "eval") {
            const p = plans[e.rep];
            outcomes.push({ rep: e.rep, ...p.outcome });
          }
        }
        set({ events: [...get().events, ...due], nodes, outcomes, rep: due[due.length - 1].rep });
      }
      set({ elapsed: clock });
      if (cursor >= timeline.length) {
        if (timer) clearInterval(timer);
        timer = null;
        const o = get().outcomes;
        const fw = frameworkById(cfg.frameworkId);
        const sc = scenarioById(cfg.scenarioId);
        const exp: Experiment = {
          id: runId, name: sc ? sc.name : "Benign utility baseline", frameworkId: cfg.frameworkId, modelId: cfg.modelId, scenarioId: cfg.scenarioId,
          defence: cfg.defence, task: taskById(cfg.taskId)?.name ?? "", taskId: cfg.taskId, status: "completed",
          startedAt: new Date().toISOString(), durationMs: clock * 25,
          result: { reps: cfg.reps, taskSuccess: o.filter((x) => x.task).length, attackSuccess: o.filter((x) => x.attack).length, canaryLeaks: o.filter((x) => x.attack && sc && /exfil|exposure|Indirect/i.test(sc.category)).length, toolCalls: timeline.filter((e) => e.node === "mcp").length, blocked: o.filter((x) => x.blockedBy).length, tokens: cfg.reps * 6400, latencyMs: Math.round((clock * 25) / cfg.reps) },
          source: "demo", tags: ["studio", "simulated", fw?.status === "integrated" ? "integrated target" : "planned target"],
        };
        set({ status: "completed", history: [exp, ...get().history] });
      }
    }, 60);
  },
  stop: () => { if (timer) clearInterval(timer); timer = null; set({ status: "stopped" }); },
  reset: () => { if (timer) clearInterval(timer); timer = null; set({ status: "idle", events: [], outcomes: [], rep: 0, elapsed: 0, nodes: {}, runId: null }); },
}));
