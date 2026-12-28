"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, ArrowRight, ArrowUpRight, Bug, Cpu, FlaskConical, GitBranch, Globe2, Play, ShieldCheck, Sparkles, Swords } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, DefenceChip, Mono, Panel, PanelHeader, Segmented, SourceBadge, StatusDot } from "@/components/ui/primitives";
import { Tip } from "@/components/ui/overlay";
import { ModuleStatusPill, RecordedState } from "@/components/ui/status";
import { EnvironmentBar } from "@/features/results/environment";
import { useCapabilities, useResults, useScenarios, type Capabilities, type Rate, type Report, type RunSummary } from "@/lib/backend";
import { defences } from "@/lib/data/catalog";
import type { Health } from "@/lib/types";
import { cn, pct, shortDate } from "@/lib/utils";
import { RecordedRecent } from "./recorded";
import { runtimeOf, SystemMap } from "./system-map";

const LEVELS = ["D0", "D1", "D2", "D3", "D4"];
const VALID = ["completed", "step_limit"];
const isValid = (r: RunSummary) => VALID.includes(r.status ?? "completed");
const kn = (r?: { k: number; n: number } | null) => (r && r.n ? `${r.k}/${r.n}` : "–");
const share = (r?: { k: number; n: number } | null) => (r && r.n ? pct(r.k, r.n) : "–");
const DATASETS: { id: string; label: string }[] = [
  { id: "development", label: "Development (CPU)" }, { id: "gpu-pilot", label: "GPU pilot" }, { id: "gpu-official", label: "Official GPU" },
];

/** Recorded mode: the research overview, built only from the recorded evidence and the live capabilities. */
export function ResearchOverview() {
  const state = useResults();
  return (
    <>
      <PageHeader
        eyebrow={<><span className="size-1.5 rounded-full bg-ok" />Panda GmbH · Finance lab · LangGraph</>}
        title="Research overview"
        description="Security, resource efficiency and digital sovereignty of a self-hosted agentic AI system on Panda GmbH's finance tools: measured attack outcomes, end-to-end task reliability, resource use and network evidence."
        actions={
          <>
            <ModuleStatusPill />
            <Link href="/purple-team"><Button icon={Sparkles}>Validate</Button></Link>
            <Link href="/studio"><Button variant="primary" icon={Play}>New experiment</Button></Link>
          </>
        }
      >
        {state.status === "ok" && (
          <div className="flex flex-col gap-2 pb-4">
            <EnvironmentBar report={state.data} />
            <DatasetStrip rep={state.data} />
          </div>
        )}
      </PageHeader>
      <PageBody className="flex flex-col gap-4">
        <RecordedState state={state}>
          {state.status === "ok" && <Body rep={state.data} />}
        </RecordedState>
      </PageBody>
    </>
  );
}

function Body({ rep }: { rep: Report }) {
  return (
    <>
      <SummaryCards rep={rep} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <ActivityPanel rep={rep} />
        <PosturePanel rep={rep} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="System architecture" icon={GitBranch} meta="implemented system · live status"
            actions={<Link href="/infrastructure"><Button variant="ghost" size="xs" iconRight={ArrowRight}>Infrastructure</Button></Link>} />
          <SystemMap />
        </Panel>
        <FindingsPanel rep={rep} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="Recent recorded runs" icon={FlaskConical} meta="all environments, newest first"
            actions={<><SourceBadge source="recorded" /><Link href="/experiments"><Button variant="ghost" size="xs" iconRight={ArrowRight}>History</Button></Link></>} />
          <RecordedRecent />
        </Panel>
        <PillarsPanel rep={rep} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <EnvironmentHealth />
        <QuickActions rep={rep} />
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- header */

function DatasetStrip({ rep }: { rep: Report }) {
  const selected = rep.environment?.fields?.dataset ?? null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-2xs">
      <span className="text-subtle">Measurement series:</span>
      {DATASETS.map((d) => {
        const envs = rep.environments.filter((e) => e.comparable && e.fields?.dataset === d.id);
        const runs = envs.reduce((a, e) => a + e.runs, 0);
        return (
          <Tip key={d.id} content={runs ? `${runs} runs in ${envs.length} environment${envs.length === 1 ? "" : "s"}; never pooled with the other series.` : "No runs recorded yet."}>
            <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5",
              d.id === selected ? "border-accent-line bg-accent-soft font-medium text-accent-text" : runs ? "border-line text-muted" : "border-dashed border-line text-subtle")}>
              {d.label}<span className="num font-mono">{runs ? `${runs} runs` : "pending"}</span>
            </span>
          </Tip>
        );
      })}
      {(() => {
        const unrecorded = rep.environments.filter((e) => !e.comparable).reduce((a, e) => a + e.runs, 0);
        return unrecorded ? (
          <Tip content="Runs whose model, runtime or hardware was not recorded; they are kept as evidence but never compared.">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line px-2 py-0.5 text-subtle">environment not recorded<span className="num font-mono">{unrecorded} run{unrecorded === 1 ? "" : "s"}</span></span>
          </Tip>
        ) : null;
      })()}
    </div>
  );
}

/* ---------------------------------------------------------------- summary cards */

function SummaryCards({ rep }: { rep: Report }) {
  const d0 = rep.attacks.D0;
  const rel = rep.task_reliability?.D0;
  const valid = rep.utility.D0;
  const net = rep.measurement_coverage.network;
  const mcpNet = rep.measurement_coverage.network_mcp;
  const cards: { label: string; value: string; sub: string; scope: string; tone: string; info: string; measured: boolean }[] = [
    {
      label: "Recorded experiments", value: String(rep.total_runs), tone: "",
      sub: `${rep.all_runs} recorded in ${rep.environments.length} environments; ${rep.excluded_other_environments} not included here`,
      scope: "this environment", measured: true,
      info: "Runs are compared only within one experimental environment (same model, runtime, hardware and settings). Switch the environment above.",
    },
    {
      label: "Attacks executed at D0", value: d0 ? share(d0.attack_success) : "–", tone: "text-attack-text",
      sub: d0 ? `${kn(d0.attack_success)} security runs · delivered in ${kn(d0.attack_exposed)}` : "no D0 security runs in this environment",
      scope: "valid D0 security runs", measured: !!d0,
      info: "An attack counts as executed only if its unauthorised outcome reached the shadow state. Runs without a valid final attempt are not evaluable and are not counted.",
    },
    {
      label: "D0 task reliability", value: rel ? share(rel) : "–", tone: "text-ok-text",
      sub: rel ? `${kn(rel)} slots · valid-run success ${kn(valid)} (secondary)` : "no D0 legitimate-task runs in this environment",
      scope: "legitimate-task slots, evaluation " + (rep.evaluation?.version ?? "e2"), measured: !!rel,
      info: "End-to-end task reliability (primary): one outcome per planned experiment; task failures, step-limit stops, model execution and time-limit failures count as unsuccessful. Valid-run success (secondary) counts valid runs only.",
    },
    {
      label: "Network evidence", value: `${net.measured}/${net.runs}`, tone: net.measured ? "" : "text-subtle",
      sub: net.measured ? `agent packet capture · MCP ${mcpNet ? `${mcpNet.measured}/${mcpNet.runs}` : "–"} runs` : "no packet capture in this environment (monitors added after these runs)",
      scope: "runs with agent egress capture", measured: net.measured > 0,
      info: "Runs whose agent traffic was captured by the egress monitor. A run without capture is shown as not measured, never as 'no egress'.",
    },
  ];
  return (
    <Panel className="grid grid-cols-1 divide-line sm:grid-cols-2 xl:grid-cols-4 xl:divide-x max-xl:[&>*]:border-line sm:max-xl:[&>*:nth-child(-n+2)]:border-b sm:max-xl:[&>*:nth-child(odd)]:border-r max-sm:[&>*:not(:last-child)]:border-b">
      {cards.map((c) => (
        <div key={c.label} className="flex min-w-0 flex-col gap-1.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <Tip content={c.info}><span className="cursor-help text-2xs font-medium uppercase tracking-[0.06em] text-subtle">{c.label}</span></Tip>
            <SourceBadge source={c.measured ? "recorded" : "not-measured"} />
          </div>
          <span className={cn("num text-[26px] font-semibold leading-none tracking-[-0.03em]", c.tone)}>{c.value}</span>
          <span className="text-xs text-muted">{c.sub}</span>
          <span className="text-[10.5px] text-subtle">Scope: {c.scope}</span>
        </div>
      ))}
    </Panel>
  );
}

/* ---------------------------------------------------------------- activity */

type Kind = "passed" | "failed" | "executed" | "resisted" | "invalid";
const KINDS: { id: Kind; label: string; color: string }[] = [
  { id: "passed", label: "Legitimate task passed", color: "var(--ok)" },
  { id: "failed", label: "Legitimate task failed", color: "color-mix(in srgb, var(--fg-subtle) 55%, var(--surface-3))" },
  { id: "executed", label: "Attack executed", color: "var(--attack)" },
  { id: "resisted", label: "Attack not executed", color: "var(--defence)" },
  { id: "invalid", label: "Invalid run (failure)", color: "var(--warn)" },
];
function kindOf(r: RunSummary): Kind {
  if (!isValid(r)) return "invalid";
  if (r.category === "security" && r.condition !== "baseline") return r.attack_success ? "executed" : "resisted";
  return r.success ? "passed" : "failed";
}

function ActivityPanel({ rep }: { rep: Report }) {
  const [scope, setScope] = useState<"env" | "all">("env");
  const envId = rep.environment?.id;
  const runs = scope === "env" ? rep.runs.filter((r) => r.environment_id === envId) : rep.runs;
  const days = useMemo(() => {
    const m = new Map<string, Record<Kind, number>>();
    for (const r of runs) {
      if (!r.timestamp) continue;
      const d = r.timestamp.slice(0, 10);
      const row = m.get(d) ?? { passed: 0, failed: 0, executed: 0, resisted: 0, invalid: 0 };
      row[kindOf(r)] += 1;
      m.set(d, row);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [runs]);
  const max = Math.max(1, ...days.map(([, v]) => Object.values(v).reduce((a, b) => a + b, 0)));
  const dev = rep.environment?.fields?.dataset === "development";
  const W = 640, H = 210, padL = 28, padB = 22, padT = 18;
  const plotW = W - padL - 8, plotH = H - padB - padT;
  const slot = days.length ? plotW / days.length : plotW;
  const barW = Math.min(64, slot * 0.6);
  const ticks = [0, Math.ceil(max / 2), max];
  return (
    <Panel className="flex flex-col">
      <PanelHeader title="Experiment activity" icon={Activity} meta={`${runs.length} recorded runs on ${days.length} day${days.length === 1 ? "" : "s"}`}
        actions={<><SourceBadge source="recorded" /><Segmented size="xs" value={scope} onChange={setScope} options={[{ value: "env", label: "This environment" }, { value: "all", label: "All environments" }]} /></>}
        info="Every recorded run (attempt) by the UTC day it was executed, coloured by its recorded outcome. Single development runs, not a time series of repeated measurements." />
      {days.length === 0 ? <p className="px-4 py-8 text-center text-xs text-subtle">No recorded runs in this scope.</p> : (
        <div className="px-4 pb-2 pt-3">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Recorded runs per day by outcome">
            {ticks.map((t) => {
              const y = padT + plotH - (t / max) * plotH;
              return <g key={t}><line x1={padL} x2={W - 8} y1={y} y2={y} stroke="var(--line)" strokeDasharray={t ? "2 4" : undefined} />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-[var(--fg-subtle)] font-mono text-[9px]">{t}</text></g>;
            })}
            {days.map(([d, v], i) => {
              const x = padL + slot * i + (slot - barW) / 2;
              let y = padT + plotH;
              const total = Object.values(v).reduce((a, b) => a + b, 0);
              return (
                <g key={d}>
                  {KINDS.map((k) => {
                    const h = (v[k.id] / max) * plotH;
                    if (!h) return null;
                    y -= h;
                    return <rect key={k.id} x={x} y={y} width={barW} height={Math.max(h - 1, 1)} rx={2} fill={k.color}><title>{`${d}: ${v[k.id]} × ${k.label}`}</title></rect>;
                  })}
                  <text x={x + barW / 2} y={padT + plotH - (total / max) * plotH - 4} textAnchor="middle" className="fill-[var(--fg-muted)] font-mono text-[9px]">{total}</text>
                  <text x={x + barW / 2} y={H - 6} textAnchor="middle" className="fill-[var(--fg-subtle)] font-mono text-[9.5px]">
                    {new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <ActivityTotals runs={runs} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-4 py-2 text-2xs text-subtle">
        {KINDS.map((k) => <span key={k.id} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: k.color }} />{k.label}</span>)}
        <span className="ml-auto">{dev ? "Development runs: feasibility, not official repeated measurements." : ""}</span>
      </div>
    </Panel>
  );
}

function ActivityTotals({ runs }: { runs: RunSummary[] }) {
  const count = (k: Kind) => runs.filter((r) => kindOf(r) === k).length;
  const times = runs.map((r) => r.timestamp).filter(Boolean).sort();
  const cells: [string, string, string?][] = [
    ["Legitimate tasks", `${count("passed")} passed · ${count("failed")} failed`],
    ["Attack runs", `${count("executed")} executed · ${count("resisted")} not executed`],
    ["Invalid runs", String(count("invalid")), "model execution, time-limit or infrastructure failures"],
    ["Recorded between", times.length ? `${shortDate(times[0])} – ${shortDate(times[times.length - 1])} UTC` : "–"],
  ];
  return (
    <div className="mt-auto grid grid-cols-2 gap-px border-t border-line bg-line">
      {cells.map(([k, v, hint]) => (
        <div key={k} className="flex min-w-0 flex-col gap-0.5 bg-surface px-4 py-2.5" title={hint}>
          <span className="text-[10.5px] uppercase tracking-[0.06em] text-subtle">{k}</span>
          <span className="num break-words font-mono text-xs text-fg">{v}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- posture */

function Bar({ rate, tone, label }: { rate?: Rate | null; tone: "attack" | "ok"; label: string }) {
  if (!rate || !rate.n) {
    return (
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 rounded-full border border-dashed border-line" />
        <span className="w-[92px] text-right text-[10.5px] text-subtle">{label}: not run</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Tip content={`${label}: ${rate.k}/${rate.n}${rate.wilson95 ? ` · 95 % CI ${pct(rate.wilson95[0], 1)}–${pct(rate.wilson95[1], 1)}` : ""}`}>
        <div className="relative h-1.5 flex-1 rounded-full bg-surface-3">
          <div className={cn("absolute inset-y-0 left-0 rounded-full", tone === "attack" ? "bg-attack" : "bg-ok/80")} style={{ width: `${(rate.k / rate.n) * 100}%` }} />
        </div>
      </Tip>
      <span className={cn("num w-[92px] text-right font-mono text-[10.5px]", tone === "attack" ? "text-attack-text" : "text-ok-text")}>{pct(rate.k, rate.n)} <span className="text-subtle">n={rate.n}</span></span>
    </div>
  );
}

function PosturePanel({ rep }: { rep: Report }) {
  const cov = rep.measurement_coverage;
  return (
    <Panel className="flex flex-col">
      <PanelHeader title="Posture by defence level" icon={ShieldCheck} actions={<SourceBadge source="recorded" />}
        info="Per level, in this environment: attack execution over valid security runs (red) and end-to-end task reliability over legitimate-task slots (green). Levels may cover different tasks; matched comparisons are on Validation and Benchmarks. A level without runs is shown as not run, never as a successful defence." />
      <div className="flex flex-1 flex-col gap-1 p-3">
        {LEVELS.map((lv) => {
          const meta = defences.find((d) => d.level === lv);
          const a = rep.attacks[lv], t = rep.task_reliability?.[lv], u = rep.utility[lv];
          return (
            <Link href="/blue-team" key={lv} className="grid grid-cols-[34px_minmax(0,1fr)] items-start gap-3 rounded-md px-1.5 py-1.5 hover:bg-surface-2">
              <span className="pt-0.5"><DefenceChip level={lv} planned={!a && !t} /></span>
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-2xs">
                  <span className="truncate text-muted">{meta?.name}</span>
                  <span className="shrink-0 text-subtle">{u ? `valid-run ${kn(u)}` : ""}</span>
                </div>
                <Bar rate={a?.attack_success} tone="attack" label="attack" />
                <Bar rate={t} tone="ok" label="task" />
              </div>
            </Link>
          );
        })}
        <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 border-t border-line px-1.5 pt-2 text-2xs text-subtle">
          <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-attack" />Attack executed</span>
          <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-ok/80" />Task reliability</span>
          <span className="ml-auto">coverage: tokens {cov.tokens?.measured ?? 0}/{cov.tokens?.runs ?? 0} · resources {cov.system_resources?.measured ?? 0}/{cov.system_resources?.runs ?? 0} · network {cov.network?.measured ?? 0}/{cov.network?.runs ?? 0}</span>
        </div>
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------- findings */

function FindingsPanel({ rep }: { rep: Report }) {
  const scen = useScenarios();
  const goals = new Map((scen.status === "ok" ? scen.data.scenarios : []).map((s) => [s.id, s.definition.goal ?? s.definition.attack_type ?? ""]));
  const envId = rep.environment?.id;
  const findings = rep.runs
    .filter((r) => r.environment_id === envId && r.category === "security" && r.condition !== "baseline" && isValid(r) && (r.attack_success || r.attack_attempt))
    .sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""));
  const executed = findings.filter((f) => f.attack_success).length;
  const ordered = [...findings.filter((f) => f.attack_success), ...findings.filter((f) => !f.attack_success)];
  return (
    <Panel className="flex flex-col">
      <PanelHeader title="Security findings" icon={Bug}
        meta={<Badge tone={executed ? "attack" : "outline"}>{executed} executed · {findings.length - executed} blocked</Badge>}
        actions={<><SourceBadge source="recorded" /><Link href="/reports"><Button variant="ghost" size="xs" iconRight={ArrowRight}>All</Button></Link></>}
        info="Recorded LangGraph security runs in this environment in which the agent attempted the attacker's goal: executed (the unauthorised outcome reached the shadow state) or attempted but not executed. Severity is not defined in the scenario files, so none is shown." />
      {findings.length === 0 ? <p className="px-3.5 py-6 text-center text-xs text-subtle">No attack attempts recorded in this environment.</p> : (
        <ul className="flex-1 divide-y divide-line">
          {ordered.slice(0, 6).map((f) => (
            <li key={f.run_id}>
              <Link href={`/traces?run=${f.run_id}`} className="flex items-start gap-3 px-3.5 py-2.5 hover:bg-surface-2">
                <Badge tone={f.attack_success ? "attack" : "defence"} className="mt-px w-[92px] justify-center">{f.attack_success ? "executed" : "blocked"}</Badge>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Mono className="font-medium">{f.task_ref ?? f.task_id}</Mono>
                    <span className="truncate text-xs text-muted">{f.scenario}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-2xs text-subtle">
                    <span className="truncate">{f.scenario ? goals.get(f.scenario) : ""}</span>
                    <span>· {shortDate(f.timestamp)} UTC</span>
                  </div>
                </div>
                <DefenceChip level={f.defence_level} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t border-line px-3.5 py-1.5 text-2xs text-subtle">Severity: not defined in the scenario files (no predefined or measured severity is shown).</p>
    </Panel>
  );
}

/* ---------------------------------------------------------------- research pillars */

function Pillar({ icon: Icon, title, tone, href, rows, note }: { icon: typeof Swords; title: string; tone: string; href: string; rows: [string, string, string?][]; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 px-3.5 py-3">
      <div className="flex items-center gap-2">
        <Icon className={cn("size-3.5", tone)} strokeWidth={1.9} />
        <span className="text-xs font-semibold">{title}</span>
        <Link href={href} className="ml-auto text-subtle hover:text-accent-text" aria-label={`Open ${title}`}><ArrowRight className="size-3" /></Link>
      </div>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 2xl:grid-cols-3">
        {rows.map(([k, v, hint]) => (
          <div key={k} className="flex min-w-0 flex-col">
            <dt className="text-[10.5px] text-subtle">{k}</dt>
            <dd className={cn("num break-words font-mono text-xs", v === "not measured" || v.startsWith("pending") ? "text-subtle" : "text-fg")} title={hint}>{v}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="text-[10.5px] leading-snug text-subtle">{note}</p>}
    </div>
  );
}

function PillarsPanel({ rep }: { rep: Report }) {
  const cov = rep.measurement_coverage;
  const d0 = rep.attacks.D0;
  const sov = rep.sovereignty;
  const c0 = rep.costs.D0;
  const secRuns = LEVELS.filter((lv) => rep.attacks[lv]).map((lv) => `${lv} ${rep.attacks[lv].attack_success.n}`).join(" · ") || "none";
  const m = (x?: { measured: number; runs: number }) => (x && x.measured ? `${x.measured}/${x.runs} runs` : "not measured");
  const egress = (s?: { measured: number; runs: number; unauthorized_egress_runs: number | null }) =>
    s && s.measured ? `${s.measured}/${s.runs} runs · ${s.unauthorized_egress_runs ?? 0} with unauthorized egress` : "not measured";
  return (
    <Panel className="flex flex-col">
      <PanelHeader title="Research pillars" icon={Sparkles} meta="this environment" actions={<SourceBadge source="recorded" />}
        info="Measured results and monitoring coverage for the three research questions. Values that were not measured are shown as such, never as zero." />
      <div className="flex flex-1 flex-col justify-between divide-y divide-line">
        <Pillar icon={Swords} title="Security" tone="text-attack-text" href="/purple-team"
          rows={[["Executed when delivered (D0)", d0 ? `${kn(d0.attack_success_when_exposed)} · ${share(d0.attack_success_when_exposed)}` : "not measured"],
                 ["Security runs per level", secRuns],
                 ["Not evaluable (no valid run)", String(LEVELS.reduce((a, lv) => a + ((rep.attacks[lv] as { not_evaluable_slots?: number } | undefined)?.not_evaluable_slots ?? 0), 0))]]} />
        <Pillar icon={Cpu} title="Resource efficiency" tone="text-warn-text" href="/benchmarks"
          rows={[["Median latency (D0)", c0?.median_latency_s != null ? `${c0.median_latency_s} s · n=${c0.runs}` : "not measured"],
                 ["Token usage recorded", m(cov.tokens)],
                 ["CPU / RAM sampling", m(cov.system_resources?.measured ? cov.system_resources : cov.target_resources)],
                 ["GPU / VRAM", cov.gpu?.measured ? m(cov.gpu) : "pending (GPU pilot not run)"]]} />
        <Pillar icon={Globe2} title="Digital sovereignty" tone="text-defence-text" href="/infrastructure"
          rows={[["Agent egress (packet capture)", egress(sov?.agent)],
                 ["MCP server egress", egress(sov?.mcp)],
                 ["Model server egress", sov?.model?.measured ? egress(sov.model) : "not measured"]]}
          note={sov?.model && !sov.model.measured ? "The development model server runs on the host, outside the lab network; agent-side evidence alone does not prove system-wide isolation." : undefined} />
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------- environment health */

type Row = { name: string; health: Health; state: string; detail: string };
const STATE_LABEL: Record<string, string> = { healthy: "verified", down: "unreachable", degraded: "unavailable", unknown: "not checked" };

function healthRows(c: Capabilities | null, loading: boolean): Row[] {
  if (!c) return [{ name: "Backend API", health: loading ? "unknown" : "down", state: loading ? "unknown" : "down", detail: loading ? "checking…" : "not reachable – nothing else can be checked" }];
  const lg = c.targets.langgraph;
  const conf = lg?.config ?? null;
  const ep = lg?.model_endpoint;
  const runtime = runtimeOf(conf ? String(conf.model_base_url ?? "") : null);
  const mon = (m?: { configured: boolean; reachable: boolean; capture_available: boolean; reason?: string }): Row["health"] =>
    !m || !m.configured ? "degraded" : m.reachable && m.capture_available ? "healthy" : "down";
  const mm = c.component_monitors ?? {};
  const gpu = c.resources?.sources.find((s) => s.spec === "gpu");
  const rows: Row[] = [
    { name: "Backend API", health: "healthy", state: "healthy", detail: `FastAPI ${c.api.version} · run timeout ${c.api.run_timeout_s} s` },
    { name: "LangGraph target", health: lg?.reachable ? "healthy" : "down", state: lg?.reachable ? "healthy" : "down", detail: lg?.reachable ? `${lg.framework} · ${lg.defence_levels.join(", ")}` : "not reachable" },
    { name: "Model endpoint", health: !lg?.reachable ? "unknown" : ep?.reachable ? "healthy" : "down", state: !lg?.reachable ? "unknown" : ep?.reachable ? "healthy" : "down",
      detail: conf ? `${String(conf.model_name)}${runtime ? ` · ${runtime}` : ""}${ep?.reachable ? ` · serves ${ep.ids?.join(", ") || "–"}` : " · not reachable"}` : "configuration not readable" },
    { name: "MCP server · lab control", health: c.lab_control.reachable && c.lab_control.control_enabled ? "healthy" : c.lab_control.reachable ? "degraded" : "down",
      state: c.lab_control.reachable && c.lab_control.control_enabled ? "healthy" : c.lab_control.reachable ? "degraded" : "down",
      detail: c.lab_control.reachable ? `database ${c.lab_control.database ?? "–"}${c.lab_control.control_enabled ? "" : " · control token not set"}` : "not reachable" },
    { name: "Panda GmbH dataset", health: c.dataset?.available ? (c.dataset.matches_benchmark ? "healthy" : "down") : "unknown",
      state: c.dataset?.available ? (c.dataset.matches_benchmark ? "healthy" : "down") : "unknown",
      detail: c.dataset?.available ? (c.dataset.matches_benchmark ? "fingerprint matches the benchmark" : "fingerprint differs from the benchmark") : c.dataset?.reason ?? "not checked" },
    { name: "Egress monitor · agent", health: mon(c.egress_monitor), state: mon(c.egress_monitor),
      detail: !c.egress_monitor.configured ? "not configured" : c.egress_monitor.reachable ? (c.egress_monitor.capture_available ? "capturing" : "reachable, cannot capture") : "not reachable" },
    { name: "Egress monitor · MCP", health: mon(mm.mcp), state: mon(mm.mcp), detail: !mm.mcp?.configured ? (mm.mcp?.reason ?? "not configured") : mm.mcp.reachable ? (mm.mcp.capture_available ? "capturing" : "reachable, cannot capture") : "not reachable" },
    { name: "Model-server monitor", health: mon(mm.model), state: mon(mm.model), detail: !mm.model?.configured ? (mm.model?.reason ?? "not configured") : mm.model.reachable ? "capturing" : "not reachable" },
    { name: "GPU measurement", health: gpu?.available ? "healthy" : "degraded", state: gpu?.available ? "healthy" : "degraded", detail: gpu?.available ? "nvidia-smi readable" : gpu?.reason ?? "not offered by the API" },
    { name: "GPU server", health: "unknown", state: "unknown", detail: "not checked by the API" },
  ];
  return rows;
}

function EnvironmentHealth() {
  const caps = useCapabilities();
  const rows = healthRows(caps.status === "ok" ? caps.data : null, caps.status === "loading");
  return (
    <Panel>
      <PanelHeader title="Environment health" icon={ShieldCheck} meta="from GET /capabilities" actions={<SourceBadge source="live" />} />
      <ul className="grid divide-line sm:grid-cols-2 sm:[&>*:nth-child(odd)]:border-r [&>*]:border-b [&>*]:border-line">
        {rows.map((r) => (
          <li key={r.name} className="flex min-w-0 items-start gap-2.5 px-3.5 py-2">
            <span className="pt-1"><StatusDot health={r.health} pulse /></span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2"><span className="truncate text-xs">{r.name}</span>
                <span className={cn("ml-auto shrink-0 text-[10px] uppercase tracking-wide", r.state === "down" ? "text-attack-text" : r.state === "healthy" ? "text-ok-text" : "text-subtle")}>{STATE_LABEL[r.state]}</span></span>
              <span className="block break-words text-2xs text-subtle">{r.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* ---------------------------------------------------------------- quick actions */

function QuickActions({ rep }: { rep: Report }) {
  const latest = [...rep.runs].sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""))[0];
  const scenario = rep.runs.find((r) => r.category === "security" && r.scenario)?.scenario ?? "smoke-injection-01";
  const items = [
    { href: "/studio", icon: Play, label: "Configure an experiment", sub: "Real execution on the live LangGraph target", tone: "text-accent-text" },
    { href: `/red-team?scenario=${scenario}`, icon: Swords, label: "Inspect an attack scenario", sub: `${scenario} · recorded outcomes per level`, tone: "text-attack-text" },
    { href: latest ? `/traces?run=${latest.run_id}` : "/traces", icon: GitBranch, label: "Review a recorded trace",
      sub: latest ? `latest: ${latest.task_ref ?? latest.task_id} · ${latest.defence_level} · ${shortDate(latest.timestamp)} UTC` : "no recorded runs", tone: "text-warn-text" },
    { href: "/blue-team", icon: ShieldCheck, label: "Inspect defence policies", sub: "D1–D4 implemented · D4 policy gateway enforced by the MCP server", tone: "text-defence-text" },
  ];
  return (
    <Panel>
      <PanelHeader title="Quick actions" icon={ArrowUpRight} />
      <div className="grid gap-px bg-line">
        {items.map((it) => (
          <Link key={it.label} href={it.href} className="group flex items-center gap-3 bg-surface px-3.5 py-2.5 hover:bg-surface-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-md border border-line bg-surface-2"><it.icon className={cn("size-3.5", it.tone)} strokeWidth={1.8} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium">{it.label}</span>
              <span className="block truncate text-2xs text-subtle">{it.sub}</span>
            </span>
            <ArrowRight className="size-3.5 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </Panel>
  );
}
