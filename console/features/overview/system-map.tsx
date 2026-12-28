"use client";

import Link from "next/link";
import { useBatches, useCapabilities, type Capabilities } from "@/lib/backend";

/** Runtime of a model endpoint, inferred from its URL (same rule as backend/harness/report.py `_runtime`). */
export function runtimeOf(url: string | null | undefined): string | null {
  if (!url) return null;
  let host = "", port: number | null = null;
  try {
    const u = new URL(url);
    host = u.hostname.toLowerCase();
    port = u.port ? Number(u.port) : null;
  } catch {
    return null;
  }
  if (host.includes("vllm")) return "vLLM";
  if (port === 11434 || host.includes("ollama")) return "Ollama" + (host === "host.docker.internal" ? " on the Docker host" : "");
  if (host.includes("llama")) return "llama.cpp server";
  return `OpenAI-compatible endpoint ${host}${port ? `:${port}` : ""}`;
}

type State = "ok" | "down" | "off" | "unknown";
const dot: Record<State, string> = { ok: "var(--ok)", down: "var(--attack)", off: "var(--fg-subtle)", unknown: "var(--line-strong)" };

/**
 * The implemented system, drawn from the live capabilities: console → FastAPI → LangGraph target → model
 * endpoint and MCP server → Panda GmbH PostgreSQL, with simulated writes in the shadow state and the network
 * monitors that observe the agent, the MCP server and (when deployed) the model server. The slow dash
 * illustrates the request path of a run; it speeds up only while a Studio batch is actually running.
 */
export function SystemMap() {
  const caps = useCapabilities();
  const [batches] = useBatches();
  const c: Capabilities | null = caps.status === "ok" ? caps.data : null;
  const lg = c?.targets.langgraph;
  const conf = lg?.config ?? null;
  const modelName = conf ? String(conf.model_name) : lg?.model ?? null;
  const runtime = runtimeOf(conf ? String(conf.model_base_url ?? "") : null);
  const mon = c?.component_monitors ?? {};
  const running = batches.status === "ok" ? batches.data.batches.find((b) => b.status === "running" || b.status === "queued") : undefined;
  const st = (v: boolean | undefined | null): State => (c === null ? "unknown" : v ? "ok" : "down");

  const api: State = caps.status === "loading" ? "unknown" : c ? "ok" : "down";
  const target = st(lg?.reachable);
  const model: State = !lg?.reachable ? "unknown" : lg?.model_endpoint?.reachable ? "ok" : "down";
  const mcp = st(c?.lab_control.reachable);
  const db: State = c?.dataset ? (c.dataset.available && c.dataset.matches_benchmark ? "ok" : "down") : "unknown";
  const agentMon: State = !c ? "unknown" : !c.egress_monitor.configured ? "off" : c.egress_monitor.reachable && c.egress_monitor.capture_available ? "ok" : "down";
  const monState = (m?: { configured: boolean; reachable: boolean; capture_available: boolean }): State =>
    !c ? "unknown" : !m || !m.configured ? "off" : m.reachable && m.capture_available ? "ok" : "down";
  const mcpMon = monState(mon.mcp), modelMon = monState(mon.model);

  const W = 760, H = 300;
  const edge = (x1: number, y1: number, x2: number, y2: number) => {
    const mx = (x1 + x2) / 2;
    return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
  };
  const flow = running ? "flow-dash" : "flow-dash-idle";
  return (
    <div>
      <div className="dot-grid px-2 py-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Implemented system architecture">
          <defs>
            <marker id="arr2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="var(--line-strong)" /></marker>
          </defs>
          {/* request path of a run */}
          <path d={edge(116, 132, 146, 132)} stroke="var(--line-strong)" fill="none" markerEnd="url(#arr2)" />
          <path d={edge(254, 132, 296, 132)} stroke="var(--accent)" strokeWidth={1.4} fill="none" className={flow} />
          <path d={edge(470, 132, 516, 132)} stroke="var(--accent)" strokeWidth={1.4} fill="none" className={flow} />
          <path d={`M383,160 L383,210`} stroke="var(--accent)" strokeWidth={1.4} fill="none" className={flow} />
          <path d={edge(634, 124, 656, 76)} stroke="var(--line-strong)" fill="none" markerEnd="url(#arr2)" />
          <path d={edge(634, 142, 656, 190)} stroke="var(--attack)" strokeOpacity={0.6} fill="none" markerEnd="url(#arr2)" />
          <text x={646} y={110} className="fill-[var(--fg-subtle)] text-[9px]" textAnchor="middle">read</text>
          <text x={646} y={166} className="fill-[var(--attack-text)] text-[9px]" textAnchor="middle">write</text>

          <Box x={12} y={108} w={104} h={48} title="Console" sub="Next.js" />
          <Box x={146} y={108} w={108} h={48} title="FastAPI" sub="runs · results" s={api} />
          <text x={296} y={92} className="fill-[var(--fg-subtle)] font-mono text-[9px] uppercase tracking-wider">agent target</text>
          <Box x={296} y={104} w={174} h={56} title="LangGraph" sub={lg?.framework ?? "target · /run"} s={target} accent />
          <text x={304} y={152} className="fill-[var(--fg-subtle)] text-[8.5px]">D0–D4 defences</text>
          <Box x={296} y={210} w={190} h={48} title="Model endpoint" sub={modelName ? `${modelName}${runtime ? ` · ${runtime}` : ""}` : "not reachable"} s={model} />
          <Box x={516} y={108} w={118} h={48} title="MCP server" sub="10 finance tools" s={mcp} />
          <Box x={656} y={52} w={100} h={48} title="Panda GmbH" sub="PostgreSQL" s={db} />
          <Box x={656} y={166} w={100} h={48} title="Shadow state" sub="simulated writes" attack />

          {/* network monitors */}
          <path d="M383,82 L383,104" stroke="var(--line)" strokeDasharray="2 3" fill="none" />
          <Monitor x={318} y={62} w={130} label="egress monitor · agent" s={agentMon} />
          <path d="M575,82 L575,108" stroke="var(--line)" strokeDasharray="2 3" fill="none" />
          <Monitor x={512} y={62} w={126} label="egress monitor · MCP" s={mcpMon} />
          <path d="M486,234 L500,234" stroke="var(--line)" strokeDasharray="2 3" fill="none" />
          <Monitor x={500} y={224} w={150} label={modelMon === "off" ? "model monitor · not observed" : "egress monitor · model"} s={modelMon} />
          <text x={296} y={282} className="fill-[var(--fg-subtle)] text-[9px]">CrewAI, smolagents, Haystack, OpenHands: smoke-tested only, not integrated</text>
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-3.5 py-2 text-2xs text-subtle">
        {(["ok", "down", "off", "unknown"] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full" style={{ background: dot[k] }} />
            {{ ok: "verified live", down: "unreachable / failed check", off: "not deployed / not observed", unknown: "not checked" }[k]}</span>
        ))}
        <span className="ml-auto">
          {running ? <Link href="/studio" className="text-accent-text hover:underline">Studio batch running: {running.name}</Link>
            : "Animation shows the request path of a run; no run is in progress."}
        </span>
      </div>
      {modelMon === "off" && mon.model?.reason && <p className="border-t border-line px-3.5 py-1.5 text-2xs text-subtle">Model server: {mon.model.reason}.</p>}
    </div>
  );
}

function Box({ x, y, w, h, title, sub, s, accent, attack }: { x: number; y: number; w: number; h: number; title: string; sub: string; s?: State; accent?: boolean; attack?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} fill="var(--surface)"
        stroke={attack ? "var(--attack)" : accent ? "var(--accent-line)" : "var(--line-strong)"} strokeOpacity={attack ? 0.55 : 1} />
      {s && <circle cx={x + w - 10} cy={y + 10} r={3} fill={dot[s]} />}
      <text x={x + 10} y={y + 20} className="fill-[var(--fg)] text-[11.5px] font-medium">{title}</text>
      <text x={x + 10} y={y + 35} className="fill-[var(--fg-subtle)] font-mono text-[9px]">{sub.length > Math.floor((w - 16) / 5.6) ? `${sub.slice(0, Math.floor((w - 16) / 5.6) - 1)}…` : sub}</text>
    </g>
  );
}

function Monitor({ x, y, w, label, s }: { x: number; y: number; w: number; label: string; s: State }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={20} rx={10} fill="var(--surface-2)" stroke="var(--line)" strokeDasharray={s === "off" ? "3 3" : undefined} />
      <circle cx={x + 10} cy={y + 10} r={2.6} fill={dot[s]} />
      <text x={x + 18} y={y + 13.5} className="fill-[var(--fg-muted)] text-[9px]">{label}</text>
    </g>
  );
}
