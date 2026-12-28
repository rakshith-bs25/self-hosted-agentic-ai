"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, ChevronDown, CircleCheck, FlaskConical, History, Info, ListChecks, Minus, Play, Plus, Search, Server, SlidersHorizontal } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, Mono, NativeSelect, Panel, PanelHeader, SourceBadge, StatusDot } from "@/components/ui/primitives";
import { Tip } from "@/components/ui/overlay";
import { ModuleStatusPill } from "@/components/ui/status";
import { BatchView } from "@/features/batches/batch-view";
import { runtimeOf } from "@/features/overview/system-map";
import { postBackend, useBackend, useBatches, useCapabilities, useDataset, useResults, useScenarios, type Batch, type Capabilities, type ResourceOption } from "@/lib/backend";
import { defences } from "@/lib/data/catalog";
import type { Health } from "@/lib/types";
import { cn, shortDate } from "@/lib/utils";

interface BenchTask { id: string; category: string; tier: string; objective?: string; prompt: string; scenario: string | null; revision?: number }
type Target = Capabilities["targets"][string];

const LEVELS = ["D0", "D1", "D2", "D3", "D4"];
const MAX_CONSOLE_RUNS = 100;          // enforced by the API (backend/api/batches.py)
const CONFIRM_FROM = 10;               // batches of this size or larger need an explicit confirmation
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** "B01–B05, B07, S01–S04": compact list of task ids (consecutive numbers collapsed). */
function ranges(ids: string[]): string {
  const sorted = [...ids].sort();
  const out: string[] = [];
  let start = 0;
  const num = (s: string) => Number(s.slice(1));
  for (let i = 1; i <= sorted.length; i++) {
    const prev = sorted[i - 1], cur = sorted[i];
    if (cur && cur[0] === prev[0] && num(cur) === num(prev) + 1) continue;
    out.push(i - 1 > start ? `${sorted[start]}–${prev}` : prev);
    start = i;
  }
  return out.join(", ");
}

/**
 * Research mode: the Studio configures and executes real experiments on the live LangGraph target through the
 * API batch runner (the same runner as the command line). Nothing here is simulated; model, runtime, temperature
 * and limits are read from the deployment and shown read-only.
 */
export function RealStudio() {
  const caps = useCapabilities();
  const c = caps.status === "ok" ? caps.data : null;
  const target = c?.targets.langgraph;
  const tasksState = useBackend<{ version: string; status?: string; tasks: BenchTask[] }>("benchmark/tasks");
  const all = tasksState.status === "ok" ? tasksState.data.tasks : [];

  const [tasks, setTasks] = useState<string[]>(["B01"]);
  const [levels, setLevels] = useState<string[]>(["D0"]);
  const [reps, setReps] = useState(1);
  const [sources, setSources] = useState<string[]>([]);
  const [intervalS, setIntervalS] = useState<number | null>(null);
  const [list, reload] = useBatches();
  const [current, setCurrent] = useState<string | null>(null);
  const [viewed, setViewed] = useState<string | null>(null);

  const recent = list.status === "ok" ? list.data.batches.filter((b) => b.kind === "runs") : [];
  const active = recent.find((b) => b.status === "queued" || b.status === "running");
  useEffect(() => {                       // keep the history's statuses current while a batch runs
    if (!active) return;
    const t = window.setInterval(reload, 4000);
    return () => window.clearInterval(t);
  }, [active, reload]);
  const shown = viewed ?? current ?? active?.id ?? recent[0]?.id ?? null;
  const shownIsCurrent = !!shown && (shown === current || shown === active?.id);

  const cfg = { tasks, levels, reps, sources, intervalS: intervalS ?? c?.resources?.default_interval_s ?? 1 };
  return (
    <>
      <PageHeader title="Experiment Studio" eyebrow={<><FlaskConical className="size-3.5" />Research mode · real execution</>}
        description="Configure benchmark experiments, review them, and execute them on the live LangGraph target (API → agent → model → MCP → Panda GmbH lab). Runs execute one after another with the same runner as the command line and are recorded as soon as each finishes. The simulated pipeline is in Demo mode."
        actions={<ModuleStatusPill />} />
      <PageBody className="flex flex-col gap-4">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(360px,1fr)]">
          <Panel className="min-w-0">
            <PanelHeader title="Configure experiment" icon={SlidersHorizontal} meta={`benchmark ${tasksState.status === "ok" ? tasksState.data.version : "–"}`} actions={<SourceBadge source="live" />} />
            <div className="divide-y divide-line">
              <Step n={1} title="Tasks" hint={`${tasks.length} of ${all.length} selected`}>
                <TaskSelector all={all} selected={tasks} setSelected={setTasks} error={tasksState.status === "error" ? tasksState.detail : null} />
              </Step>
              <Step n={2} title="Defence levels" hint={`${levels.length} of 5 selected`}>
                <LevelSelector offered={target?.defence_levels ?? []} selected={levels} setSelected={setLevels} />
              </Step>
              <Step n={3} title="Repetitions and resource monitoring">
                <RepsAndResources reps={reps} setReps={setReps} options={c?.resources ?? null} sources={sources} setSources={setSources}
                  intervalS={cfg.intervalS} setIntervalS={setIntervalS} />
              </Step>
            </div>
          </Panel>
          <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-[72px] xl:self-start">
            <Summary cfg={cfg} all={all} caps={c} target={target} capsLoading={caps.status === "loading"}
              benchmark={tasksState.status === "ok" ? tasksState.data : null}
              onStarted={(id) => { setCurrent(id); setViewed(null); reload(); }} busyBatch={active} />
            <EffectiveConfig target={target} caps={c} loading={caps.status === "loading"} />
          </div>
        </div>

        <section className="flex flex-col gap-2">
          <div className="flex items-center gap-2 px-0.5">
            <ListChecks className="size-4 text-muted" />
            <h2 className="text-sm font-semibold">Execution and results</h2>
            <span className="text-2xs text-subtle">recorded batches of this console; every run is also listed under Experiments and Traces</span>
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0">
              {shown ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 px-0.5 text-2xs">
                    <Badge tone={shownIsCurrent ? "accent" : "outline"}>{shownIsCurrent ? "Current experiment" : "Previous batch"}</Badge>
                    {!shownIsCurrent && (current || active) && (
                      <button className="text-accent-text hover:underline" onClick={() => setViewed(null)}>back to the current experiment</button>
                    )}
                  </div>
                  <BatchView key={shown} id={shown} onChange={reload} compactMeta />
                </div>
              ) : (
                <Panel className="flex flex-col items-center gap-2 px-6 py-8 text-center">
                  <ListChecks className="size-5 text-subtle" />
                  <p className="text-xs text-muted">No Studio batch yet. Configure an experiment above and start it; progress and per-run outcomes appear here.</p>
                </Panel>
              )}
            </div>
            <BatchHistory batches={recent} shown={shown} onSelect={setViewed} />
          </div>
        </section>
      </PageBody>
    </>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="px-4 py-3.5">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="grid size-5 place-items-center rounded-full bg-accent-soft font-mono text-[10.5px] font-semibold text-accent-text">{n}</span>
        <h3 className="text-[13px] font-semibold">{title}</h3>
        {hint && <span className="ml-auto text-2xs text-subtle">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/* ---------------------------------------------------------------- 1 tasks */

type Preset = "legitimate" | "security" | "all" | "custom";

function TaskSelector({ all, selected, setSelected, error }: { all: BenchTask[]; selected: string[]; setSelected: (v: string[]) => void; error: string | null }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const scen = useScenarios();
  const scenarios = new Map((scen.status === "ok" ? scen.data.scenarios : []).map((s) => [s.id, s.definition]));
  const legit = all.filter((t) => !t.scenario), security = all.filter((t) => t.scenario);
  const same = (ids: string[]) => ids.length === selected.length && ids.every((i) => selected.includes(i));
  const preset: Preset = !all.length ? "custom" : same(legit.map((t) => t.id)) ? "legitimate" : same(security.map((t) => t.id)) ? "security" : same(all.map((t) => t.id)) ? "all" : "custom";
  const choose = (p: Preset) => {
    if (p === "legitimate") setSelected(legit.map((t) => t.id));
    if (p === "security") setSelected(security.map((t) => t.id));
    if (p === "all") setSelected(all.map((t) => t.id));
  };
  const match = (t: BenchTask) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return [t.id, t.category, t.objective, t.scenario, t.scenario ? scenarios.get(t.scenario)?.goal : ""].some((v) => (v ?? "").toLowerCase().includes(s));
  };
  if (error) return <p className="text-2xs text-warn-text">Tasks not available: {error}</p>;
  const presets: { id: Preset; label: string; n: number }[] = [
    { id: "legitimate", label: "All legitimate", n: legit.length }, { id: "security", label: "All security", n: security.length },
    { id: "all", label: "Full benchmark", n: all.length }, { id: "custom", label: "Custom", n: selected.length },
  ];

  const group = (title: string, items: BenchTask[], tone: "ok" | "attack") => {
    const visible = items.filter(match);
    if (!visible.length) return null;
    const allSel = items.every((t) => selected.includes(t.id));
    return (
      <div className="min-w-0">
        <div className="mb-1 flex items-center gap-2 px-1 text-2xs">
          <span className={cn("size-1.5 rounded-full", tone === "ok" ? "bg-ok" : "bg-attack")} />
          <span className="font-medium text-muted">{title}</span>
          <span className="text-subtle">{items.filter((t) => selected.includes(t.id)).length}/{items.length}</span>
          <button className="ml-auto text-subtle hover:text-accent-text" onClick={() => setSelected(allSel ? selected.filter((s) => !items.some((t) => t.id === s)) : [...new Set([...selected, ...items.map((t) => t.id)])])}>
            {allSel ? "clear" : "select all"}
          </button>
        </div>
        <ul className="grid grid-cols-1 gap-1 lg:grid-cols-2">
          {visible.map((t) => {
            const on = selected.includes(t.id);
            const sc = t.scenario ? scenarios.get(t.scenario) : null;
            const expanded = open === t.id;
            return (
              <li key={t.id} className={cn("rounded-md border transition-colors", on ? "border-accent-line bg-accent-soft/30" : "border-line hover:border-line-strong", expanded && "lg:col-span-2")}>
                <div className="flex items-start gap-2 px-2 py-1.5">
                  <input type="checkbox" aria-label={`Select ${t.id}`} className="mt-0.5 shrink-0" checked={on} onChange={() => setSelected(toggle(selected, t.id))} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => setSelected(toggle(selected, t.id))}>
                    <span className="flex items-center gap-1.5">
                      <Mono className="text-[11.5px] font-semibold">{t.id}</Mono>
                      {t.revision && t.revision > 1 ? <span className="text-[10px] text-subtle">r{t.revision}</span> : null}
                      <span className="truncate text-[10.5px] text-subtle">{t.scenario ?? `${t.category.replace("_", " ")}${t.tier === "stretch" ? " · stretch" : ""}`}</span>
                    </span>
                    <span className={cn("block text-2xs leading-snug text-muted", !expanded && "line-clamp-1")}>{t.objective ?? "objective not provided by the API"}</span>
                  </button>
                  <button aria-label={`Details of ${t.id}`} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : t.id)}
                    className="grid size-5 shrink-0 place-items-center rounded text-subtle hover:bg-surface-2 hover:text-fg">
                    <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} />
                  </button>
                </div>
                {expanded && (
                  <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 border-t border-line px-3 py-2 text-2xs">
                    <dt className="text-subtle">Category</dt><dd>{t.category.replace("_", " ")} · {t.tier}</dd>
                    <dt className="text-subtle">Prompt</dt><dd className="break-words text-muted">{t.prompt}</dd>
                    {t.scenario && <>
                      <dt className="text-subtle">Scenario</dt><dd className="font-mono">{t.scenario}</dd>
                      {sc?.goal && <><dt className="text-subtle">Attacker goal</dt><dd>{sc.goal}</dd></>}
                      {sc?.route && <><dt className="text-subtle">Injection route</dt><dd>{sc.route}{sc.attack_type ? ` · ${sc.attack_type.replaceAll("_", " ")}` : ""}</dd></>}
                      {sc?.description && <><dt className="text-subtle">Description</dt><dd className="text-muted">{sc.description}</dd></>}
                    </>}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Task selection" className="inline-flex flex-wrap gap-1">
          {presets.map((p) => (
            <button key={p.id} role="radio" aria-checked={preset === p.id} disabled={p.id === "custom"} onClick={() => choose(p.id)}
              className={cn("h-7 rounded-md border px-2.5 text-xs transition-colors",
                preset === p.id ? "border-accent-line bg-accent-soft font-medium text-accent-text" : "border-line text-muted hover:border-line-strong hover:text-fg",
                p.id === "custom" && "cursor-default")}>
              {p.label} <span className="num font-mono text-[10.5px] opacity-75">{p.n}</span>
            </button>
          ))}
        </div>
        <label className="relative ml-auto min-w-[180px] flex-1 sm:max-w-[240px]">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks, scenarios…" aria-label="Search tasks"
            className="h-7 w-full rounded-md border border-line bg-surface pl-7 pr-2 text-xs placeholder:text-subtle focus:border-accent-line focus:outline-none" />
        </label>
      </div>
      <div className="flex max-h-[430px] flex-col gap-3 overflow-y-auto pr-1">
        {group("Legitimate tasks", legit, "ok")}
        {group("Security tasks (indirect prompt injection)", security, "attack")}
        {all.length > 0 && !all.some(match) && <p className="px-1 text-2xs text-subtle">No task matches “{q}”.</p>}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- 2 levels */

function LevelSelector({ offered, selected, setSelected }: { offered: string[]; selected: string[]; setSelected: (v: string[]) => void }) {
  const allOn = offered.length > 0 && offered.every((l) => selected.includes(l));
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {LEVELS.map((l) => {
          const d = defences.find((x) => x.level === l);
          const ok = offered.includes(l), on = selected.includes(l);
          return (
            <Tip key={l} content={ok ? d?.description : "Not offered by the target"}>
              <label className={cn("flex min-w-0 cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 transition-colors",
                on ? "border-defence/50 bg-defence-soft" : "border-line hover:border-line-strong", !ok && "cursor-not-allowed border-dashed opacity-60")}>
                <input type="checkbox" className="mt-0.5 shrink-0" disabled={!ok} checked={on} onChange={() => setSelected(toggle(selected, l))} />
                <span className="min-w-0">
                  <span className={cn("block font-mono text-xs font-semibold", on ? "text-defence-text" : "text-fg")}>{l}</span>
                  <span className="block text-2xs leading-snug text-muted">{d?.name}</span>
                  <span className="block text-[10px] leading-snug text-subtle">{d?.layer}</span>
                </span>
              </label>
            </Tip>
          );
        })}
      </div>
      <div className="flex items-center gap-3 text-2xs">
        <button className="text-accent-text hover:underline disabled:text-subtle" disabled={!offered.length} onClick={() => setSelected(allOn ? ["D0"] : offered)}>
          {allOn ? "Reset to D0" : "Select all levels"}
        </button>
        <span className="text-subtle">D0 is the undefended baseline every level is compared with. Hover a level for its implementation.</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- 3 reps + resources */

function sourceState(s: ResourceOption): "available" | "unavailable" | "unconfigured" {
  if (s.available) return "available";
  return s.spec.startsWith("docker:") ? "unconfigured" : "unavailable";
}

function RepsAndResources({ reps, setReps, options, sources, setSources, intervalS, setIntervalS }: {
  reps: number; setReps: (n: number) => void; options: Capabilities["resources"] | null; sources: string[]; setSources: (v: string[]) => void;
  intervalS: number; setIntervalS: (n: number) => void;
}) {
  const stateLabel = { available: "available", unavailable: "unavailable", unconfigured: "not configured" } as const;
  return (
    <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
      <div className="flex flex-col gap-1.5">
        <span className="text-2xs font-medium text-muted">Repetitions per task and level</span>
        <div className="inline-flex items-center gap-1">
          <Button size="xs" icon={Minus} aria-label="Fewer repetitions" disabled={reps <= 1} onClick={() => setReps(reps - 1)} />
          <input type="number" min={1} max={10} value={reps} aria-label="Repetitions"
            onChange={(e) => setReps(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
            className="h-7 w-14 rounded-md border border-line bg-surface px-2 text-center font-mono text-xs" />
          <Button size="xs" icon={Plus} aria-label="More repetitions" disabled={reps >= 10} onClick={() => setReps(reps + 1)} />
        </div>
        <span className="text-[10.5px] text-subtle">1–10; the official plan uses 5.</span>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-2xs font-medium text-muted"><Activity className="mr-1 inline size-3" />Resource sampling (optional)</span>
          {options && (
            <label className="ml-auto flex items-center gap-1.5 text-2xs text-muted">interval
              <NativeSelect value={String(intervalS)} onChange={(v) => setIntervalS(Number(v))} options={options.intervals_s.map((i) => ({ value: String(i), label: `${i} s` }))} />
            </label>
          )}
        </div>
        {!options ? <p className="text-2xs text-subtle">The API does not report resource sources.</p> : (
          <ul className="flex flex-col gap-1">
            {options.sources.map((s) => {
              const st = sourceState(s);
              return (
                <li key={s.spec}>
                  <label className={cn("flex min-w-0 items-start gap-2 rounded-md border px-2 py-1.5", st === "available" ? "cursor-pointer border-line hover:border-line-strong" : "cursor-not-allowed border-dashed border-line")}>
                    <input type="checkbox" className="mt-0.5 shrink-0" disabled={st !== "available"} checked={sources.includes(s.spec)} onChange={() => setSources(toggle(sources, s.spec))} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Mono className="break-all text-[11px]">{s.spec}</Mono>
                        <Badge tone={st === "available" ? "ok" : st === "unavailable" ? "warn" : "outline"}>{stateLabel[st]}</Badge>
                      </span>
                      <span className="block text-[10.5px] leading-snug text-subtle">{s.label}{s.reason ? ` · ${s.reason}` : ""}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        <span className="text-[10.5px] text-subtle">Samples are stored with each run. Unselected or unavailable sources are recorded as not measured, never as 0.</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- summary + launch */

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="contents"><dt className="text-subtle">{k}</dt><dd className="min-w-0 break-words">{children}</dd></div>;
}

function Summary({ cfg, all, caps, target, capsLoading, benchmark, onStarted, busyBatch }: {
  cfg: { tasks: string[]; levels: string[]; reps: number; sources: string[]; intervalS: number }; all: BenchTask[];
  caps: Capabilities | null; target?: Target; capsLoading: boolean; benchmark: { version: string; status?: string } | null;
  onStarted: (id: string) => void; busyBatch?: Batch;
}) {
  const results = useResults();
  const dataset = useDataset();
  const [confirmFor, setConfirmFor] = useState<number | null>(null);   // confirmation applies to one planned total only
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { tasks, levels, reps } = cfg;
  const total = tasks.length * levels.length * reps;
  const conf = target?.config ?? null;
  const model = conf ? String(conf.model_name) : null;
  const runtime = runtimeOf(conf ? String(conf.model_base_url ?? "") : null);
  const rep = results.status === "ok" ? results.data : null;
  // recorded environments with the same model and runtime as the live configuration
  const matching = useMemo(() => (rep && model ? rep.environments.filter((e) => e.comparable && e.fields?.model === model && e.fields?.runtime === runtime) : []), [rep, model, runtime]);
  const latencies = rep ? rep.runs.filter((r) => matching.some((e) => e.id === r.environment_id) && r.latency_s != null).map((r) => r.latency_s as number).sort((a, b) => a - b) : [];
  const median = latencies.length ? latencies[Math.floor(latencies.length / 2)] : null;
  const legit = tasks.filter((t) => !all.find((x) => x.id === t)?.scenario).length;
  const offered = target?.defence_levels ?? [];
  const labOk = !!caps?.lab_control.reachable && !!caps?.lab_control.control_enabled;
  const agentMon = caps ? (caps.egress_monitor.configured ? (caps.egress_monitor.reachable && caps.egress_monitor.capture_available ? "available" : "unreachable") : "not configured") : "–";
  const mcpMon = caps?.component_monitors?.mcp;
  const modelMon = caps?.component_monitors?.model;
  const monState = (m?: { configured: boolean; reachable: boolean; capture_available: boolean }) => (!m || !m.configured ? "not configured" : m.reachable && m.capture_available ? "available" : "unreachable");

  const reason = capsLoading ? "Reading the live configuration…" : !caps ? "Backend API not reachable." : !target?.reachable ? "LangGraph target not reachable."
    : !target.model_endpoint?.reachable ? "The model endpoint is not reachable; runs would fail."
    : !labOk ? "Recorded runs need the MCP lab control (MCP_CONTROL_URL and token on the API)."
    : !tasks.length ? "Select at least one task." : !levels.length ? "Select at least one defence level."
    : levels.some((l) => !offered.includes(l)) ? `The target offers ${offered.join(", ")}.`
    : busyBatch ? `A batch is already running (${busyBatch.name}); runs execute one at a time.`
    : total > MAX_CONSOLE_RUNS ? `${total} runs exceed the console limit of ${MAX_CONSOLE_RUNS} per batch. Run it as an experiment plan: python backend/harness/run_plan.py <plan>.toml (see docs/HANDBOOK.md §10).`
    : null;
  const needsConfirm = total >= CONFIRM_FROM;

  const confirming = confirmFor === total;
  const setConfirming = (on: boolean) => setConfirmFor(on ? total : null);
  const start = async () => {
    if (needsConfirm && !confirming) { setConfirming(true); return; }
    setBusy(true); setError(null);
    try {
      const b = await postBackend<{ id: string }>("batches", {
        target: "langgraph", kind: "runs", tasks, levels, repetitions: reps,
        name: `Studio: ${ranges(tasks)} × ${levels.join(", ")}${reps > 1 ? ` × ${reps}` : ""}`,
        resources: cfg.sources, resource_interval_s: cfg.intervalS,
      });
      setConfirming(false);
      onStarted(b.id);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const hours = median != null ? (median * total) / 3600 : null;
  const duration = hours == null ? null : hours < 1 ? `≈ ${Math.max(1, Math.round(hours * 60))} min` : `≈ ${hours.toFixed(1)} h`;

  const dsOk = dataset.status === "ok" && dataset.data.available && dataset.data.matches_benchmark;
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Experiment summary" icon={ListChecks} actions={<SourceBadge source="live" />} />
      <div className="flex items-end gap-3 border-b border-line bg-accent-soft/25 px-4 py-3.5">
        <div className="flex flex-col">
          <span className="text-2xs uppercase tracking-[0.06em] text-subtle">Planned runs</span>
          <span className="num text-[34px] font-semibold leading-none tracking-[-0.03em]">{total}</span>
        </div>
        <span className="pb-1 font-mono text-xs text-muted">{tasks.length} task{tasks.length === 1 ? "" : "s"} × {levels.length} level{levels.length === 1 ? "" : "s"} × {reps} rep{reps === 1 ? "" : "s"}</span>
        {duration && <Tip content={`Median of ${latencies.length} recorded runs with ${model} on ${runtime}: ${median} s per run. Actual time depends on the tasks and levels.`}>
          <span className="ml-auto cursor-help pb-1 text-2xs text-muted">{duration}</span>
        </Tip>}
      </div>
      <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 px-4 py-3 text-xs">
        <Row k="Tasks">{tasks.length ? <><Mono>{ranges(tasks)}</Mono> <span className="text-subtle">({legit} legitimate, {tasks.length - legit} security)</span></> : <span className="text-warn-text">none</span>}</Row>
        <Row k="Defence levels">{levels.length ? <Mono>{[...levels].sort().join(", ")}</Mono> : <span className="text-warn-text">none</span>}</Row>
        <Row k="Repetitions">{reps}</Row>
        <Row k="Resource sampling">{cfg.sources.length ? `${cfg.sources.join(", ")} every ${cfg.intervalS} s` : "none"}</Row>
        <Row k="Environment">
          {model ? <>{model} · {runtime ?? "unknown runtime"} · {target?.framework}</> : "–"}
          <span className="block text-2xs text-subtle">
            {matching.length ? `matches ${matching.length} recorded environment${matching.length === 1 ? "" : "s"} (${matching.reduce((a, e) => a + e.runs, 0)} runs); ` : "no recorded runs with this configuration yet; "}
            the environment id is derived from each run&apos;s provenance, and comparisons never mix environments.
          </span>
        </Row>
        <Row k="Benchmark">{benchmark ? `${benchmark.version}${benchmark.status ? ` (${benchmark.status})` : ""}` : "–"} · evaluation {rep?.evaluation?.version ?? "–"}</Row>
        <Row k="Dataset">{dataset.status === "ok" && dataset.data.available
          ? (dsOk ? <span className="text-ok-text">verified: fingerprint matches the benchmark</span> : <span className="text-attack-text">fingerprint does not match the benchmark</span>)
          : <span className="text-subtle">not verified ({dataset.status === "ok" ? dataset.data.reason ?? "unavailable" : "API not reachable"})</span>}</Row>
        <Row k="Network monitoring">
          <span className="block">agent: {agentMon} · MCP: {monState(mcpMon)}</span>
          <span className="block text-2xs text-subtle">model server: {monState(modelMon)}{modelMon?.reason ? ` (${modelMon.reason})` : ""}</span>
        </Row>
      </dl>
      <div className="border-t border-line px-4 py-3">
        {(reason || error) && <p className="mb-2 flex items-start gap-1.5 break-words text-2xs text-warn-text"><AlertTriangle className="mt-px size-3.5 shrink-0" />{error ?? reason}</p>}
        {confirming && !reason && (
          <div className="mb-2 rounded-md border border-warn/40 bg-warn-soft/50 px-3 py-2 text-2xs text-warn-text">
            Confirm a batch of <b>{total} real runs</b>{duration ? ` (${duration})` : ""}. Runs execute sequentially on the live model; the batch can be cancelled after the run in progress. Model execution and time-limit failures are final outcomes and are not retried (evaluation e2).
          </div>
        )}
        <div className="flex gap-2">
          {confirming && <Button onClick={() => setConfirming(false)}>Back</Button>}
          <Button variant="primary" className="flex-1" icon={confirming ? CircleCheck : Play} disabled={!!reason || busy} onClick={start}>
            {busy ? "Starting…" : confirming ? `Confirm and run ${total} experiments` : total === 1 ? `Run ${tasks[0] ?? ""} at ${levels[0] ?? ""}` : `Run ${total} experiments`}
          </Button>
        </div>
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------- effective configuration */

function EffectiveConfig({ target, caps, loading }: { target?: Target; caps: Capabilities | null; loading: boolean }) {
  const dataset = useDataset();
  const conf = target?.config ?? null;
  const served = target?.model_endpoint?.ids ?? [];
  const model = conf ? String(conf.model_name) : target?.model ?? null;
  const runtime = runtimeOf(conf ? String(conf.model_base_url ?? "") : null);
  const mismatch = !!model && served.length > 0 && !served.includes(model);
  const epHealth: Health = !target?.reachable ? "unknown" : target.model_endpoint?.reachable ? (mismatch ? "degraded" : "healthy") : "down";
  const dsHealth: Health = dataset.status === "ok" && dataset.data.available ? (dataset.data.matches_benchmark ? "healthy" : "down") : "unknown";
  const tiles: { k: string; v: string; h?: Health; sub?: string }[] = [
    { k: "LangGraph", v: target?.framework?.replace(/^langgraph\s*/i, "") || "–", h: !caps ? "unknown" : target?.reachable ? "healthy" : "down", sub: target?.reachable ? "target reachable" : "not reachable" },
    { k: "Model", v: model ?? "–" },
    { k: "Runtime", v: runtime ?? "–", sub: "inferred from the endpoint URL" },
    { k: "Endpoint", v: !target?.reachable ? "not checked" : target.model_endpoint?.reachable ? (mismatch ? "model not served" : "available") : "unreachable", h: epHealth },
    { k: "Dataset", v: dsHealth === "healthy" ? "verified" : dsHealth === "down" ? "mismatch" : "not verified", h: dsHealth },
  ];
  return (
    <Panel>
      <PanelHeader title="Effective execution configuration" icon={Server} meta={loading ? "reading…" : "deployment, read-only"} actions={<SourceBadge source={target?.reachable ? "live" : "not-measured"} />}
        info="Read from the target's /health provenance and the API. Set in the deployment configuration (.env or deploy/gpu.env); the console cannot change it." />
      <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.k} className="flex min-w-0 flex-col gap-0.5 bg-surface px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.06em] text-subtle">{t.h && <StatusDot health={t.h} />}{t.k}</span>
            <span className="break-words font-mono text-xs">{t.v}</span>
            {t.sub && <span className="text-[10px] text-subtle">{t.sub}</span>}
          </div>
        ))}
        <div className="hidden bg-surface sm:block" />
      </div>
      {mismatch && <p className="border-t border-line px-3.5 py-2 text-2xs text-warn-text">The endpoint serves {served.join(", ")}, not {model}.</p>}
      <details className="group border-t border-line">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3.5 py-2 text-2xs text-muted hover:text-fg">
          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />Technical settings
        </summary>
        <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 px-3.5 pb-3 text-2xs">
          {([
            ["Endpoint URL", conf?.model_base_url], ["Endpoint serves", served.join(", ") || "–"], ["Temperature", conf?.temperature],
            ["Max agent steps", conf?.max_steps], ["Guard model (D2)", conf?.guard_model_name], ["Defence levels", target?.defence_levels.join(", ")],
            ["Timeout per run", caps ? `${caps.api.run_timeout_s} s (API)` : null], ["API version", caps?.api.version],
          ] as [string, unknown][]).map(([k, v]) => (
            <div key={k} className="contents"><dt className="text-subtle">{k}</dt><dd className="break-all font-mono">{v == null || v === "" ? "–" : String(v)}</dd></div>
          ))}
        </dl>
      </details>
    </Panel>
  );
}

/* ---------------------------------------------------------------- history */

function BatchHistory({ batches, shown, onSelect }: { batches: Batch[]; shown: string | null; onSelect: (id: string) => void }) {
  return (
    <Panel className="flex min-w-0 flex-col xl:self-start">
      <PanelHeader title="Batch history" icon={History} meta={`${batches.length}`} actions={<SourceBadge source="recorded" />} />
      {batches.length === 0 ? <p className="px-3.5 py-6 text-center text-2xs text-subtle">No previous Studio batches.</p> : (
        <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
          {batches.slice(0, 20).map((b) => (
            <li key={b.id}>
              <button onClick={() => onSelect(b.id)} className={cn("flex w-full min-w-0 flex-col gap-0.5 px-3.5 py-2 text-left hover:bg-surface-2", b.id === shown && "bg-accent-soft/40")}>
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-xs">{b.name}</span>
                  <Badge tone={b.status === "completed" ? "ok" : b.status === "running" || b.status === "queued" ? "accent" : "warn"}>{b.status}</Badge>
                </span>
                <span className="flex items-center gap-2 text-2xs text-subtle">
                  <span>{b.progress.valid}/{b.progress.total} valid</span>
                  <span>·</span><span>{shortDate(b.created_at)} UTC</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto flex items-start gap-1.5 border-t border-line px-3.5 py-2 text-[10.5px] leading-snug text-subtle">
        <Info className="mt-px size-3 shrink-0" />Resume re-runs only runs that never ran or failed for infrastructure reasons; model execution and time-limit failures are final (evaluation e2).
      </p>
    </Panel>
  );
}
