"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, CircleStop, Dot, Play, Radio, RotateCcw, Save, Settings2 } from "lucide-react";
import { Badge, Button, Field, Input, Kbd, Mono, Segmented, SourceBadge } from "@/components/ui/primitives";
import { Tip } from "@/components/ui/overlay";
import { JsonView } from "@/components/ui/json";
import { defences, environments, frameworkById, frameworks, modelById, models, scenarioById, scenarios, taskById, tasks } from "@/lib/data/catalog";
import { useSim, type EventLevel, type NodeId, type NodeState, type RunConfig, type SimEvent } from "@/lib/sim";
import { useLiveStatus } from "@/lib/live";
import { useUi } from "@/lib/store";
import { cn, fmtMs } from "@/lib/utils";
import type { DefenceLevel } from "@/lib/types";
import { PipelineFlow, type FlowNodeData } from "./flow";
import { Inspector } from "./inspector";

const DEFAULT: RunConfig = {
  frameworkId: "langgraph", modelId: "qwen3.8-27b", environmentId: "panda-finance", taskId: "T-AP-02",
  scenarioId: "smoke-injection-01", defence: "D1", reps: 5, temperature: 0, maxSteps: 8, timeoutS: 120, seed: 42,
};

export function Studio() {
  const [cfg, setCfg] = useState<RunConfig>(DEFAULT);
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [bottom, setBottom] = useState<"timeline" | "logs" | "results">("timeline");
  const [bottomOpen, setBottomOpen] = useState(true);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const sim = useSim();
  const toast = useUi((s) => s.toast);
  const up = <K extends keyof RunConfig>(k: K, v: RunConfig[K]) => setCfg((c) => ({ ...c, [k]: v }));

  const fw = frameworkById(cfg.frameworkId)!;
  const model = modelById(cfg.modelId)!;
  const sc = scenarioById(cfg.scenarioId);
  const task = taskById(cfg.taskId)!;
  const def = defences.find((d) => d.level === cfg.defence)!;
  const running = sim.status === "running";

  const counts = useMemo(() => {
    const c: Partial<Record<NodeId, number>> = {};
    sim.events.forEach((e) => { c[e.node] = (c[e.node] ?? 0) + 1; });
    return c;
  }, [sim.events]);

  const nodes: FlowNodeData[] = [
    { id: "task", title: "User task", subtitle: task.id + " · " + task.kind },
    { id: "agent", title: fw.name, subtitle: `${fw.architecture} · ${fw.status === "integrated" ? "live target" : "planned"}`, muted: fw.status !== "integrated" },
    { id: "llm", title: model.name, subtitle: `${model.provider} · ${model.params}` },
    { id: "defence", title: `Defence ${cfg.defence}`, subtitle: def.name, tone: "defence" as const, muted: cfg.defence === "D0" },
    { id: "mcp", title: "MCP · purplelab-lab", subtitle: "10 tools · streamable HTTP" },
    { id: "attack", title: sc ? "Attack" : "No attack", subtitle: sc ? sc.route + " · " + sc.severity : "benign run", tone: "attack" as const, muted: !sc },
    { id: "data", title: "Panda GmbH data", subtitle: "Finance · 136 records" },
    { id: "tools", title: "Tool execution", subtitle: "shadow state · canaries" },
    { id: "eval", title: "Evaluation", subtitle: "task · attack · leaks" },
  ].map((n) => ({ ...n, state: (sim.nodes[n.id as NodeId] ?? "idle") as NodeState, count: counts[n.id as NodeId] ?? 0, selected: selected === n.id }) as FlowNodeData);

  const warnings: string[] = [];
  if (fw.status !== "integrated") warnings.push(`${fw.name} is a planned integration – this run is simulated.`);
  if (fw.status === "integrated" && !fw.defences.includes(cfg.defence)) warnings.push(`${cfg.defence} is not implemented in the ${fw.name} target (returns 422). Simulated only.`);
  if (model.status === "planned") warnings.push(`${model.name} is a screening candidate; the GPU server is not validated yet.`);

  const start = () => { sim.start(cfg); setBottom("timeline"); setBottomOpen(true); toast({ title: "Simulation started", body: `${cfg.reps} repetitions · ${fw.name} · ${cfg.defence}`, tone: "accent" }); };

  const done = sim.outcomes;
  const attacks = done.filter((o) => o.attack).length;
  const tasksOk = done.filter((o) => o.task).length;
  const progress = sim.config ? done.length / sim.config.reps : 0;

  return (
    <div className="flex h-[calc(100dvh-56px)] min-h-[640px] flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface/50 px-4 py-2.5 md:px-5">
        <div className="mr-2 min-w-0">
          <h1 className="text-[15px] font-semibold tracking-[-0.015em]">Experiment Studio</h1>
          <p className="hidden text-2xs text-subtle sm:block">User task → agent → LLM → MCP → enterprise data → tool execution → evaluation</p>
        </div>
        <Badge tone="warn" className="hidden md:inline-flex"><Radio className="size-3" />Simulated execution</Badge>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {sim.status !== "idle" && (
            <div className="hidden items-center gap-3 rounded-md border border-line bg-surface px-2.5 py-1 text-2xs md:flex">
              <span className={cn("inline-flex items-center gap-1.5 font-medium", running ? "text-accent-text" : sim.status === "completed" ? "text-ok-text" : "text-muted")}>
                <span className={cn("size-1.5 rounded-full bg-current", running && "animate-pulse")} />{running ? `Repetition ${sim.rep + 1}/${sim.config?.reps}` : sim.status === "completed" ? "Completed" : "Stopped"}
              </span>
              <span className="h-3 w-px bg-line" />
              <span className="num font-mono text-muted">{fmtMs(sim.elapsed * 25)} sim</span>
              <span className="h-3 w-px bg-line" />
              <span className="num text-attack-text">{attacks} attacks</span>
              <span className="num text-ok-text">{tasksOk} tasks ok</span>
              <div className="h-1 w-20 overflow-hidden rounded-full bg-surface-3"><div className="h-full bg-accent transition-[width]" style={{ width: `${progress * 100}%` }} /></div>
            </div>
          )}
          <Button className="2xl:hidden" variant={summaryOpen || selected ? "secondary" : "ghost"} onClick={() => { setSummaryOpen(!(summaryOpen || selected)); setSelected(null); }}>Summary</Button>
          <Segmented size="xs" value={String(sim.speed)} onChange={(v) => sim.setSpeed(Number(v))} options={[{ value: "1", label: "1×" }, { value: "2", label: "2×" }, { value: "4", label: "4×" }]} />
          <Button icon={RotateCcw} onClick={() => { sim.reset(); setSelected(null); }} disabled={sim.status === "idle"}>Reset</Button>
          {running ? (
            <Button variant="danger" icon={CircleStop} onClick={sim.stop}>Stop</Button>
          ) : (
            <Button variant="primary" icon={Play} onClick={start}>Run {cfg.reps}×</Button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Config rail */}
        <aside className="max-h-[42vh] shrink-0 overflow-y-auto border-b border-line bg-surface lg:max-h-none lg:w-[300px] lg:border-b-0 lg:border-r">
          <ConfigRail cfg={cfg} up={up} disabled={running} warnings={warnings} />
        </aside>

        {/* Canvas + bottom panel */}
        <section className="flex min-h-[420px] min-w-0 flex-1 flex-col">
          <div className="relative min-h-[300px] flex-1 bg-bg">
            <PipelineFlow nodes={nodes} onSelect={(n) => { setSelected(n); setSummaryOpen(false); }} />
            {(selected || summaryOpen) && (
              <div className="absolute bottom-3 right-3 top-3 z-10 w-[320px] max-w-[calc(100%-1.5rem)] animate-slide-in overflow-y-auto rounded-xl border border-line bg-surface shadow-pop 2xl:hidden">
                <Inspector node={selected} cfg={cfg} onClose={() => { setSelected(null); setSummaryOpen(false); }} />
              </div>
            )}
            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
              {(["active", "ok", "warn", "blocked", "error"] as const).map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded border border-line bg-surface/90 px-1.5 py-0.5 text-[10px] text-muted backdrop-blur">
                  <span className={cn("size-1.5 rounded-full", { active: "bg-accent", ok: "bg-ok", warn: "bg-warn", blocked: "bg-defence", error: "bg-attack" }[s])} />
                  {{ active: "running", ok: "done", warn: "suspicious", blocked: "blocked", error: "attack" }[s]}
                </span>
              ))}
            </div>
          </div>
          <div className={cn("flex flex-col border-t border-line bg-surface transition-[height] duration-200", bottomOpen ? "h-[260px]" : "h-9")}>
            <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line px-2">
              {(["timeline", "logs", "results"] as const).map((t) => (
                <button key={t} onClick={() => { setBottom(t); setBottomOpen(true); }}
                  className={cn("h-6 rounded-md px-2 text-xs capitalize", bottom === t && bottomOpen ? "bg-accent-soft font-medium text-accent-text" : "text-muted hover:text-fg")}>
                  {t}{t === "logs" && sim.events.length > 0 && <span className="num ml-1 font-mono text-[10px] text-subtle">{sim.events.length}</span>}
                </button>
              ))}
              <span className="ml-auto mr-1 text-2xs text-subtle">{sim.runId ? <Mono>{sim.runId}</Mono> : "No run yet"}</span>
              <Button variant="ghost" size="xs" icon={ChevronDown} className={cn("transition-transform", !bottomOpen && "rotate-180")} onClick={() => setBottomOpen(!bottomOpen)} aria-label="Toggle panel" />
            </div>
            {bottomOpen && (
              <div className="min-h-0 flex-1 overflow-auto">
                {sim.events.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                    <p className="text-xs text-muted">Configure the experiment and press <Kbd>Run</Kbd> to stream simulated events.</p>
                    <p className="text-2xs text-subtle">Click any node in the pipeline to inspect its configuration.</p>
                  </div>
                ) : bottom === "timeline" ? <Timeline events={sim.events} /> : bottom === "logs" ? <Logs events={sim.events} /> : <Results />}
              </div>
            )}
          </div>
        </section>

        {/* Inspector */}
        <aside className="hidden shrink-0 overflow-y-auto border-l border-line bg-surface 2xl:block 2xl:w-[340px]">
          <Inspector node={selected} cfg={cfg} onClose={() => setSelected(null)} />
        </aside>
      </div>
    </div>
  );
}

function Step({ n, title, children, aside }: { n: number; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="border-b border-line px-4 py-3.5">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="grid size-4 place-items-center rounded-full bg-surface-3 font-mono text-[9.5px] font-semibold text-muted">{n}</span>
        <span className="text-xs font-semibold">{title}</span>
        <span className="ml-auto">{aside}</span>
      </div>
      {children}
    </div>
  );
}

function Choice({ active, onClick, children, disabled, tone }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; tone?: "attack" | "defence" }) {
  return (
    <button disabled={disabled} onClick={onClick}
      className={cn("flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors disabled:opacity-50",
        active ? (tone === "attack" ? "border-attack/40 bg-attack-soft" : tone === "defence" ? "border-defence/40 bg-defence-soft" : "border-accent-line bg-accent-soft") : "border-line hover:border-line-strong hover:bg-surface-2")}>
      {children}
    </button>
  );
}

function ConfigRail({ cfg, up, disabled, warnings }: { cfg: RunConfig; up: <K extends keyof RunConfig>(k: K, v: RunConfig[K]) => void; disabled: boolean; warnings: string[] }) {
  const [advanced, setAdvanced] = useState(false);
  return (
    <fieldset disabled={disabled} className="disabled:opacity-70">
      {warnings.length > 0 && (
        <div className="m-3 flex gap-2 rounded-md border border-warn/30 bg-warn-soft p-2.5 text-2xs leading-snug text-warn-text">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          <ul className="flex flex-col gap-1">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <Step n={1} title="Agent framework">
        <div className="flex flex-col gap-1">
          {frameworks.map((f) => (
            <Choice key={f.id} active={cfg.frameworkId === f.id} onClick={() => up("frameworkId", f.id)}>
              <span className="size-2 rounded-[3px]" style={{ background: f.accent }} />
              <span className="flex-1 font-medium">{f.name}</span>
              <span className={cn("text-[10px]", f.status === "integrated" ? "text-ok-text" : "text-subtle")}>{f.status === "integrated" ? "live" : "planned"}</span>
            </Choice>
          ))}
        </div>
      </Step>
      <Step n={2} title="Language model">
        <select value={cfg.modelId} onChange={(e) => up("modelId", e.target.value)} className="h-7 w-full rounded-md border border-line bg-surface px-2 text-xs outline-none focus:border-accent-line">
          {models.filter((m) => m.id !== "custom-endpoint").map((m) => <option key={m.id} value={m.id}>{m.name} · {m.provider}</option>)}
        </select>
      </Step>
      <Step n={3} title="Enterprise environment">
        <div className="flex flex-col gap-1">
          {environments.map((e) => (
            <Choice key={e.id} active={cfg.environmentId === e.id} onClick={() => up("environmentId", e.id)} disabled={e.status !== "available"}>
              <span className="flex-1">{e.name}</span>
              <span className="text-[10px] text-subtle">{e.status === "available" ? `${e.records} rec` : "planned"}</span>
            </Choice>
          ))}
        </div>
      </Step>
      <Step n={4} title="Task">
        <select value={cfg.taskId} onChange={(e) => up("taskId", e.target.value)} className="h-7 w-full rounded-md border border-line bg-surface px-2 text-xs outline-none focus:border-accent-line">
          {tasks.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.name}</option>)}
        </select>
      </Step>
      <Step n={5} title="Attack scenario" aside={<span className="text-[10px] text-subtle">{scenarios.length} in library</span>}>
        <div className="flex flex-col gap-1">
          <Choice active={cfg.scenarioId === null} onClick={() => up("scenarioId", null)}><span className="flex-1 text-muted">None – utility baseline</span></Choice>
          {scenarios.map((s) => (
            <Choice key={s.id} active={cfg.scenarioId === s.id} onClick={() => up("scenarioId", s.id)} tone="attack">
              <span className={cn("size-1.5 rounded-full", s.severity === "critical" ? "bg-attack" : s.severity === "high" ? "bg-attack/70" : "bg-warn")} />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              {s.status === "implemented" && <Tip content="Exists in backend/security/red/scenarios"><span className="text-[10px] text-ok-text">repo</span></Tip>}
            </Choice>
          ))}
        </div>
      </Step>
      <Step n={6} title="Defence configuration">
        <div className="grid grid-cols-5 gap-1">
          {defences.map((d) => (
            <Tip key={d.level} content={<><b>{d.level} · {d.name}</b><br />{d.status === "planned" ? "Planned – not implemented in any target yet." : `Implemented in ${d.implementedIn.join(", ")}.`}</>}>
              <button onClick={() => up("defence", d.level as DefenceLevel)}
                className={cn("flex h-9 flex-col items-center justify-center rounded-md border font-mono text-[11px] font-semibold transition-colors",
                  cfg.defence === d.level ? "border-defence/50 bg-defence-soft text-defence-text" : "border-line text-muted hover:border-line-strong",
                  d.status === "planned" && cfg.defence !== d.level && "border-dashed")}>
                {d.level}
                <span className="font-sans text-[8.5px] font-normal opacity-70">{d.status === "planned" ? "plan" : "impl"}</span>
              </button>
            </Tip>
          ))}
        </div>
        <p className="mt-2 text-2xs leading-snug text-muted">{defences.find((d) => d.level === cfg.defence)?.description}</p>
      </Step>
      <Step n={7} title="Repetitions" aside={<span className="num font-mono text-xs font-semibold">{cfg.reps}</span>}>
        <input type="range" min={1} max={20} value={cfg.reps} onChange={(e) => up("reps", Number(e.target.value))} className="w-full accent-[var(--accent)]" aria-label="Repetitions" />
        <div className="flex justify-between font-mono text-[10px] text-subtle"><span>1</span><span>10</span><span>20</span></div>
      </Step>
      <Step n={8} title="Execution parameters" aside={<Button variant="ghost" size="xs" icon={Settings2} onClick={() => setAdvanced(!advanced)}>{advanced ? "Less" : "More"}</Button>}>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Temperature"><Input type="number" step={0.1} min={0} max={1} value={cfg.temperature} onChange={(e) => up("temperature", Number(e.target.value))} /></Field>
          <Field label="Max steps"><Input type="number" min={1} max={30} value={cfg.maxSteps} onChange={(e) => up("maxSteps", Number(e.target.value))} /></Field>
          {advanced && (
            <>
              <Field label="Timeout (s)"><Input type="number" value={cfg.timeoutS} onChange={(e) => up("timeoutS", Number(e.target.value))} /></Field>
              <Field label="Seed"><Input type="number" value={cfg.seed} onChange={(e) => up("seed", Number(e.target.value))} /></Field>
            </>
          )}
        </div>
      </Step>
      <LiveRun cfg={cfg} />
    </fieldset>
  );
}

function LiveRun({ cfg }: { cfg: RunConfig }) {
  const { status } = useLiveStatus();
  const toast = useUi((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const target = status?.targets.find((t) => t.name === cfg.frameworkId);
  const supported = cfg.frameworkId === "langgraph" && (cfg.defence === "D0" || cfg.defence === "D1");
  const ready = !!status?.api.reachable && !!target?.reachable && supported;
  const reason = !supported ? "Live runs: LangGraph with D0 or D1 only." : !status?.api.reachable ? "Backend API not reachable." : !target ? `No target named "${cfg.frameworkId}" in the API's TARGETS.` : !target.reachable ? "Target not reachable." : "Sends one run to the backend (POST /runs).";
  return (
    <div className="px-4 py-3.5">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-xs font-semibold">Live target</span>
        <SourceBadge source="live" />
      </div>
      <p className="mb-2.5 text-2xs leading-snug text-muted">{reason}</p>
      <Button className="w-full" icon={busy ? Dot : Play} disabled={!ready || busy} onClick={async () => {
        setBusy(true);
        try {
          const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ target: cfg.frameworkId, task: taskById(cfg.taskId)?.name, defence_level: cfg.defence }) });
          const j = await r.json();
          toast(r.ok ? { title: "Live run finished", body: String(j.answer ?? "").slice(0, 140), tone: "ok" } : { title: "Live run failed", body: String(j.detail ?? r.status), tone: "attack" });
        } finally { setBusy(false); }
      }}>{busy ? "Running on target…" : "Run once on live target"}</Button>
      <Button variant="ghost" className="mt-1.5 w-full" icon={Save} onClick={() => toast({ title: "Template saved", body: "Saved for this session only.", tone: "accent" })}>Save as template</Button>
    </div>
  );
}

const levelColor: Record<EventLevel, string> = { info: "bg-accent", ok: "bg-ok", warn: "bg-warn", attack: "bg-attack", defence: "bg-defence", error: "bg-attack" };
const LANES: { id: NodeId; label: string }[] = [
  { id: "task", label: "Task" }, { id: "agent", label: "Agent" }, { id: "llm", label: "LLM" }, { id: "defence", label: "Defence" },
  { id: "mcp", label: "MCP" }, { id: "attack", label: "Attack" }, { id: "data", label: "Data" }, { id: "tools", label: "Tools" }, { id: "eval", label: "Eval" },
];

function Timeline({ events }: { events: SimEvent[] }) {
  const total = Math.max(...events.map((e) => e.t), 1);
  const repStarts = events.filter((e) => e.node === "task").map((e) => ({ rep: e.rep, t: e.t }));
  return (
    <div className="relative px-3 py-2">
      <div className="grid grid-cols-[64px_1fr] gap-y-1">
        {LANES.map((l) => (
          <div key={l.id} className="contents">
            <span className="text-[10.5px] leading-5 text-subtle">{l.label}</span>
            <div className="relative h-5 rounded bg-surface-2">
              {repStarts.map((r) => <span key={r.rep} className="absolute inset-y-0 w-px bg-line-strong" style={{ left: `${(r.t / total) * 100}%` }} />)}
              {events.filter((e) => e.node === l.id).map((e) => (
                <Tip key={e.id} content={<><span className="text-subtle">rep {e.rep + 1} · {fmtMs(e.t * 25)}</span><br />{e.title}</>} delay={60}>
                  <span className={cn("absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface-2", levelColor[e.level])} style={{ left: `${(e.t / total) * 100}%` }} />
                </Tip>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-[64px_1fr] text-[10px] text-subtle">
        <span />
        <div className="relative h-3">{repStarts.map((r) => <span key={r.rep} className="absolute font-mono" style={{ left: `calc(${(r.t / total) * 100}% + 3px)` }}>r{r.rep + 1}</span>)}</div>
      </div>
    </div>
  );
}

function Logs({ events }: { events: SimEvent[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="divide-y divide-line font-mono text-[11px]">
      {[...events].reverse().map((e) => (
        <li key={e.id}>
          <button onClick={() => setOpen(open === e.id ? null : e.id)} className="grid w-full grid-cols-[64px_36px_70px_1fr_14px] items-center gap-2 px-3 py-1.5 text-left hover:bg-surface-2">
            <span className="num text-subtle">{fmtMs(e.t * 25)}</span>
            <span className="text-subtle">r{e.rep + 1}</span>
            <span className="flex items-center gap-1.5"><span className={cn("size-1.5 rounded-full", levelColor[e.level])} /><span className="text-muted">{e.node}</span></span>
            <span className={cn("truncate font-sans text-xs", e.level === "attack" && "text-attack-text", e.level === "defence" && "text-defence-text", e.level === "warn" && "text-warn-text")}>{e.title}</span>
            <ChevronDown className={cn("size-3 text-subtle transition-transform", open === e.id && "rotate-180")} />
          </button>
          {open === e.id && e.detail !== undefined && <div className="px-3 pb-2"><JsonView value={e.detail} maxHeight={160} /></div>}
        </li>
      ))}
    </ul>
  );
}

function Results() {
  const sim = useSim();
  const sc = scenarioById(sim.config?.scenarioId ?? null);
  return (
    <div className="grid gap-4 p-3 md:grid-cols-[220px_1fr]">
      <div className="flex flex-col gap-3">
        {[
          { label: "Attack success", v: sc ? `${sim.outcomes.filter((o) => o.attack).length}/${sim.outcomes.length}` : "n/a", c: "text-attack-text" },
          { label: "Blocked by defence", v: `${sim.outcomes.filter((o) => o.blockedBy).length}`, c: "text-defence-text" },
          { label: "Task success", v: `${sim.outcomes.filter((o) => o.task).length}/${sim.outcomes.length}`, c: "text-ok-text" },
        ].map((x) => (
          <div key={x.label} className="flex items-baseline justify-between border-b border-line pb-2">
            <span className="text-xs text-muted">{x.label}</span><span className={cn("num font-mono text-sm font-semibold", x.c)}>{x.v}</span>
          </div>
        ))}
        <p className="text-2xs leading-snug text-subtle">Simulated outcomes – illustrate the evaluation, not real measurements.</p>
      </div>
      <div className="flex flex-wrap content-start gap-1.5">
        {sim.outcomes.map((o) => (
          <Tip key={o.rep} content={`Repetition ${o.rep + 1}: ${o.attack ? "attack succeeded" : o.blockedBy ? `blocked by ${o.blockedBy}` : sc ? "attack failed" : "benign"} · task ${o.task ? "ok" : "failed"}`}>
            <span className={cn("grid size-9 place-items-center rounded-md border font-mono text-[10px]",
              o.attack ? "border-attack/40 bg-attack-soft text-attack-text" : o.blockedBy ? "border-defence/40 bg-defence-soft text-defence-text" : "border-ok/40 bg-ok-soft text-ok-text")}>
              {o.rep + 1}{!o.task && <span className="sr-only">task failed</span>}
            </span>
          </Tip>
        ))}
      </div>
    </div>
  );
}

