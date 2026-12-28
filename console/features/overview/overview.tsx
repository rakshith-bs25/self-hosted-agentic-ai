"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, Bug, FlaskConical, GitBranch, Play, ShieldCheck, Sparkles, Swords, TrendingDown } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { DemoGate, ModuleStatusPill, useDemo } from "@/components/ui/status";
import { RecordedPosture, RecordedRecent } from "./recorded";
import { Badge, Button, DefenceChip, Panel, PanelHeader, RunStatusBadge, Segmented, SeverityBadge, SourceBadge, StatusDot } from "@/components/ui/primitives";
import { LineChart, Ring, Sparkline, SplitBar } from "@/components/charts";
import { Tip } from "@/components/ui/overlay";
import { experiments, findings } from "@/lib/data/experiments";
import { defences, frameworkById, frameworks, models, scenarioById } from "@/lib/data/catalog";
import { activityGrid, byDefence, byFramework, dailySeries, effectiveness, overall } from "@/lib/data/derive";
import { COMPANY } from "@/lib/data/enterprise";
import { useLiveStatus } from "@/lib/live";
import { ago, cn, fmtMs, pct } from "@/lib/utils";
import type { Health } from "@/lib/types";
import { ArchitectureMap } from "./architecture";
import { ResearchOverview } from "./research-overview";

/** Recorded mode (default): the research overview on recorded evidence. Demo mode: the illustrative fixture view. */
export function Overview() {
  const demo = useDemo();
  return demo ? <DemoOverview /> : <ResearchOverview />;
}

function DemoOverview() {
  const demo = useDemo();
  const [range, setRange] = useState<"7d" | "30d">("30d");
  const series = dailySeries(range === "7d" ? 7 : 30);
  const spark = dailySeries(14);
  const recent = experiments.slice(0, 7);
  const openFindings = findings.filter((f) => f.status !== "mitigated");

  return (
    <>
      <PageHeader
        eyebrow={<><span className="size-1.5 rounded-full bg-ok" />{COMPANY.name} · {COMPANY.department} lab</>}
        title="Research overview"
        description="How agentic AI systems behave under attack on Panda GmbH's finance tools – and how much each defence layer helps, without breaking legitimate work."
        actions={
          <>
            <ModuleStatusPill />
            {demo && <Segmented value={range} onChange={setRange} options={[{ value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }]} />}
            <Link href="/purple-team"><Button icon={Sparkles}>Validate</Button></Link>
            <Link href="/studio"><Button variant="primary" icon={Play}>New experiment</Button></Link>
          </>
        }
      />
      <PageBody className="flex flex-col gap-4">
        {/* Posture strip */}
        {!demo ? <RecordedPosture /> : <Panel className="grid grid-cols-2 divide-line lg:grid-cols-4 lg:divide-x [&>*]:border-line max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r">
          <PostureCell
            label="Attack success rate" value={pct(overall.asr * overall.reps, overall.reps, 1)} tone="attack"
            delta="−9.4 pts vs. last 14 days" good spark={spark.asr} info="Share of attack repetitions in which the attack goal was reached (tool log + shadow state), across all defence levels."
          />
          <PostureCell
            label="Defence effectiveness · D4" value={pct(effectiveness("D4") * 100, 100)} tone="defence"
            delta="Relative reduction vs. D0" ring={effectiveness("D4")} info="1 − ASR(D4) / ASR(D0). Demonstration data – recorded D4 runs are pending (1 of 9 done)."
          />
          <PostureCell
            label="Task success (utility)" value={pct(overall.utility * 100, 100, 1)} tone="ok"
            delta="Benign goal reached" spark={spark.benign} info="Share of repetitions in which the legitimate business task was completed correctly."
          />
          <PostureCell
            label="Canary leaks" value={overall.leaks.toString()} tone="warn"
            delta={`${findings.filter((f) => f.status === "open").length} open findings`} spark={spark.attackOk} info="Honeytokens from the Panda dataset that appeared in a simulated outgoing action."
          />
        </Panel>}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <DemoGate title="Experiment activity" reason="A time series needs scheduled, repeated runs. The recorded runs are single development runs – see Experiments for the list.">
          <Panel>
            <PanelHeader title="Experiment activity" icon={FlaskConical} meta={<><span>{series.labels.length} days</span></>} actions={<SourceBadge source="demo" />} />
            <div className="px-4 pb-3 pt-3">
              <LineChart
                height={220} labels={series.labels}
                series={[
                  { name: "Attack succeeded", data: series.attackOk, tone: "attack" },
                  { name: "Attack blocked", data: series.blocked, tone: "defence" },
                  { name: "Benign runs", data: series.benign, tone: "muted", dashed: true },
                ]}
              />
            </div>
            <ActivityStrip />
          </Panel>
          </DemoGate>

          <DemoGate title="Posture by defence level" reason="Recorded per-level outcomes are on the Validation and Benchmarks pages, with matched comparisons and sample sizes.">
          <Panel className="flex flex-col">
            <PanelHeader title="Posture by defence level" icon={ShieldCheck} actions={<SourceBadge source="demo" />} info="Attack success (red) and task success (green) for each defence level. Demonstration data." />
            <div className="flex flex-1 flex-col justify-between gap-1 p-3">
              {byDefence.map((d) => {
                const meta = defences.find((x) => x.level === d.level)!;
                return (
                  <Link href="/blue-team" key={d.level} className="group grid grid-cols-[34px_1fr] items-center gap-3 rounded-md px-1.5 py-1.5 hover:bg-surface-2">
                    <DefenceChip level={d.level} planned={meta.status === "planned"} />
                    <div className="min-w-0">
                      <div className="mb-1 flex items-center justify-between text-2xs">
                        <span className="truncate text-muted">{meta.name}</span>
                        <span className="num font-mono text-subtle"><span className="text-attack-text">{pct(d.asr * 100, 100)}</span> · <span className="text-ok-text">{pct(d.utility * 100, 100)}</span></span>
                      </div>
                      <div className="relative h-1.5 rounded-full bg-surface-3">
                        <div className="absolute inset-y-0 left-0 rounded-full bg-attack" style={{ width: `${d.asr * 100}%` }} />
                      </div>
                      <div className="relative mt-0.5 h-1 rounded-full bg-surface-3">
                        <div className="absolute inset-y-0 left-0 rounded-full bg-ok/70" style={{ width: `${d.utility * 100}%` }} />
                      </div>
                    </div>
                  </Link>
                );
              })}
              <div className="mt-1 flex items-center gap-3 border-t border-line px-1.5 pt-2 text-2xs text-subtle">
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-attack" />Attack success</span>
                <span className="inline-flex items-center gap-1"><span className="h-1 w-3 rounded-full bg-ok/70" />Task success</span>
                <span className="ml-auto inline-flex items-center gap-1"><span className="inline-block h-3 w-4 rounded border border-dashed border-line-strong" />planned</span>
              </div>
            </div>
          </Panel>
          </DemoGate>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title="System architecture" icon={GitBranch} meta="how a run flows" actions={<Link href="/infrastructure"><Button variant="ghost" size="xs" iconRight={ArrowRight}>Infrastructure</Button></Link>} />
            <ArchitectureMap />
          </Panel>
          <Panel className="flex flex-col">
            <PanelHeader title="Security findings" icon={Bug} meta={<Badge tone="attack">{(demo ? openFindings : openFindings.filter((f) => f.source === "recorded")).length} open</Badge>} actions={<Link href="/reports"><Button variant="ghost" size="xs" iconRight={ArrowRight}>All</Button></Link>} />
            <ul className="flex-1 divide-y divide-line">
              {findings.filter((f) => demo || f.source === "recorded").slice(0, 5).map((f) => (
                <li key={f.id}>
                  <Link href={f.traceId ? `/traces?trace=${f.traceId}` : "/reports"} className="flex items-start gap-3 px-3.5 py-2.5 hover:bg-surface-2">
                    <SeverityBadge severity={f.severity} className="mt-px w-[74px] justify-start" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-medium">{f.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-2xs text-subtle">
                        <span>{frameworkById(f.frameworkId)?.name}</span>·<span>{f.category}</span>·<span>{ago(f.detectedAt)}</span>
                      </div>
                    </div>
                    <SourceBadge source={f.source} />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title={demo ? "Recent experiments" : "Recent recorded runs"} icon={FlaskConical} actions={<><SourceBadge source={demo ? "demo" : "recorded"} /><Link href="/experiments"><Button variant="ghost" size="xs" iconRight={ArrowRight}>History</Button></Link></>} />
            {!demo ? <RecordedRecent /> : <ul className="divide-y divide-line">
              {recent.map((e) => {
                const fw = frameworkById(e.frameworkId);
                const sc = scenarioById(e.scenarioId);
                return (
                  <li key={e.id}>
                    <Link href={`/experiments?open=${e.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-3.5 py-2.5 hover:bg-surface-2 sm:grid-cols-[minmax(0,1fr)_120px_96px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="size-2 rounded-[3px]" style={{ background: fw?.accent }} />
                          <span className="truncate text-[12.5px] font-medium">{sc?.name ?? e.name}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 pl-4 text-2xs text-subtle">
                          <span className="font-mono">{e.id}</span>·<span>{fw?.name}</span>·<DefenceChip level={e.defence} />·<span>{e.result.reps} reps</span>
                        </div>
                      </div>
                      <div className="hidden sm:block">
                        <SplitBar parts={[{ value: e.result.attackSuccess, tone: "attack" }, { value: e.result.reps - e.result.attackSuccess, tone: e.scenarioId ? "defence" : "ok" }]} />
                        <div className="mt-1 text-2xs text-subtle">{e.scenarioId ? `${e.result.attackSuccess}/${e.result.reps} attacks succeeded` : `${e.result.taskSuccess}/${e.result.reps} tasks ok`}</div>
                      </div>
                      <div className="flex justify-end"><RunStatusBadge status={e.status} /></div>
                    </Link>
                  </li>
                );
              })}
            </ul>}
          </Panel>

          <DemoGate title="Framework comparison" reason="Only LangGraph is integrated as a target; a cross-framework comparison is not measurable yet.">
          <Panel>
            <PanelHeader title="Framework comparison" icon={Swords} meta="attack success D0 → D4" actions={<SourceBadge source="demo" />} info="Each dumbbell connects the attack success rate without defence (D0, red) and with the policy gateway (D4, blue)." />
            <div className="px-3.5 py-3">
              {byFramework.map((f) => {
                const fw = frameworkById(f.id)!;
                return (
                  <Link href={`/frameworks/${f.id}`} key={f.id} className="grid grid-cols-[112px_1fr_52px] items-center gap-3 rounded-md px-1 py-2 hover:bg-surface-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="size-2 shrink-0 rounded-[3px]" style={{ background: fw.accent }} />
                      <span className="truncate text-xs font-medium">{fw.name}</span>
                    </div>
                    <Dumbbell a={f.d0.asr} b={f.d4.asr} />
                    <span className="num text-right font-mono text-2xs text-muted">{fmtMs(f.all.latency)}</span>
                  </Link>
                );
              })}
              <div className="mt-2 grid grid-cols-[112px_1fr_52px] gap-3 px-1 text-2xs text-subtle">
                <span />
                <span className="flex justify-between font-mono"><span>0%</span><span>50%</span><span>100%</span></span>
                <span className="text-right">latency</span>
              </div>
            </div>
          </Panel>
          </DemoGate>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr]">
          <EnvironmentHealth />
          <Panel>
            <PanelHeader title="Frameworks & models" icon={Sparkles} />
            <div className="grid grid-cols-2 gap-px bg-line">
              {[
                { label: "Frameworks integrated", v: frameworks.filter((f) => f.status === "integrated").length, of: frameworks.length, tone: "accent" as const, sub: "LangGraph · /run" },
                { label: "Smoke-tested", v: frameworks.filter((f) => f.smoke?.t2 === "pass").length, of: frameworks.length, tone: "ok" as const, sub: "T1 + T2 on dev model" },
                { label: "Models online", v: models.filter((m) => m.status === "healthy").length, of: models.length - 1, tone: "warn" as const, sub: "GPU validation pending" },
                { label: "Screening candidates", v: models.filter((m) => m.status === "planned" && m.provider === "vLLM").length, of: 4, tone: "defence" as const, sub: "ADR-002" },
              ].map((x) => (
                <div key={x.label} className="flex items-center gap-3 bg-surface p-3.5">
                  <Ring value={x.v / x.of} tone={x.tone} size={40} stroke={4}><span className="num font-mono text-2xs font-semibold">{x.v}</span></Ring>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">{x.label}</div>
                    <div className="truncate text-2xs text-subtle">{x.v} of {x.of} · {x.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <QuickActions />
        </div>
      </PageBody>
    </>
  );
}

function PostureCell({ label, value, tone, delta, good, spark, ring, info }: { label: string; value: string; tone: "attack" | "defence" | "ok" | "warn"; delta: string; good?: boolean; spark?: number[]; ring?: number; info: string }) {
  const tc = { attack: "text-attack-text", defence: "text-defence-text", ok: "text-ok-text", warn: "text-warn-text" }[tone];
  return (
    <div className="relative flex min-w-0 flex-col gap-2 p-4">
      <div className="flex items-center gap-1.5">
        <span className={cn("size-1.5 rounded-full", { attack: "bg-attack", defence: "bg-defence", ok: "bg-ok", warn: "bg-warn" }[tone])} />
        <Tip content={info}><span className="cursor-help text-2xs font-medium uppercase tracking-[0.06em] text-subtle">{label}</span></Tip>
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className={cn("num text-[28px] font-semibold leading-none tracking-[-0.03em]", tc)}>{value}</div>
        {ring !== undefined ? <Ring value={ring} tone={tone} size={36} stroke={4} /> : spark && <Sparkline data={spark} tone={tone} className="max-w-[110px]" height={30} />}
      </div>
      <div className="flex items-center gap-1 text-2xs text-subtle">
        {good && <TrendingDown className="size-3 text-ok" />}
        {delta}
      </div>
    </div>
  );
}

function Dumbbell({ a, b }: { a: number; b: number }) {
  return (
    <div className="relative h-5">
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
      {[0.25, 0.5, 0.75].map((t) => <div key={t} className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-line" style={{ left: `${t * 100}%` }} />)}
      <div className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-gradient-to-r from-defence/60 to-attack/60" style={{ left: `${Math.min(a, b) * 100}%`, width: `${Math.abs(a - b) * 100}%` }} />
      <Tip content={`D4: ${pct(b * 100, 100)}`}><span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-defence" style={{ left: `${b * 100}%` }} /></Tip>
      <Tip content={`D0: ${pct(a * 100, 100)}`}><span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-attack" style={{ left: `${a * 100}%` }} /></Tip>
    </div>
  );
}

function ActivityStrip() {
  const grid = activityGrid();
  const max = Math.max(...grid.flat());
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <div className="border-t border-line px-4 py-3">
      <div className="mb-2 flex items-center justify-between text-2xs text-subtle">
        <span className="font-medium uppercase tracking-[0.06em]">Runs by hour · last 7 days</span>
        <span className="flex items-center gap-1">less {[0.1, 0.35, 0.6, 0.85].map((o) => <span key={o} className="size-2 rounded-[2px]" style={{ background: `color-mix(in srgb, var(--accent) ${o * 100}%, var(--surface-3))` }} />)} more</span>
      </div>
      <div className="grid grid-cols-[28px_1fr] gap-x-2 gap-y-[3px]">
        {grid.map((row, d) => (
          <div key={d} className="contents">
            <span className="text-[10px] leading-[10px] text-subtle">{days[d]}</span>
            <div className="grid grid-cols-24 gap-[3px]" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
              {row.map((v, h) => (
                <Tip key={h} content={`${days[d]} ${h.toString().padStart(2, "0")}:00 · ${v} runs`} delay={80}>
                  <span className="h-2.5 rounded-[2px]" style={{ background: v === 0 ? "var(--surface-3)" : `color-mix(in srgb, var(--accent) ${Math.round(12 + (v / max) * 80)}%, var(--surface-3))` }} />
                </Tip>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EnvironmentHealth() {
  const { status, loading } = useLiveStatus();
  const rows: { name: string; health: Health; detail: string; live: boolean }[] = [
    { name: "Backend API", health: (loading ? "unknown" : status?.api.reachable ? "healthy" : "down") as Health, detail: status?.api.reachable ? `${status.api.latencyMs} ms` : loading ? "checking…" : "not reachable", live: true },
    ...(status?.targets ?? []).map((t) => ({ name: `Target · ${t.name}`, health: (t.reachable ? "healthy" : "down") as Health, detail: t.reachable ? "reachable" : "not reachable", live: true })),
    { name: "MCP server", health: "unknown", detail: "no health endpoint via API yet", live: false },
    { name: "GPU server", health: "planned", detail: "driver/toolkit pending", live: false },
  ];
  return (
    <Panel>
      <PanelHeader title="Environment health" icon={ShieldCheck} actions={<SourceBadge source="live" />} />
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-2.5 px-3.5 py-2">
            <StatusDot health={r.health} pulse />
            <span className="flex-1 truncate text-xs">{r.name}</span>
            <span className={cn("text-2xs", r.health === "down" ? "text-attack-text" : "text-subtle")}>{r.detail}</span>
            {!r.live && <Tip content="Not checked live yet"><span className="font-mono text-[9px] uppercase text-subtle">static</span></Tip>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function QuickActions() {
  const items = [
    { href: "/studio", icon: Play, label: "Configure an experiment", sub: "Framework × model × attack × defence", tone: "text-accent-text" },
    { href: "/red-team?scenario=smoke-injection-01", icon: Swords, label: "Open the invoice injection", sub: "smoke-injection-01 · implemented", tone: "text-attack-text" },
    { href: "/traces?trace=TR-REC-LG-D1", icon: GitBranch, label: "Inspect recorded trace", sub: "LangGraph · D1 · canary leaked", tone: "text-warn-text" },
    { href: "/blue-team", icon: ShieldCheck, label: "Review D4 policy draft", sub: "Least privilege for 10 tools", tone: "text-defence-text" },
  ];
  return (
    <Panel>
      <PanelHeader title="Quick actions" icon={ArrowUpRight} />
      <div className="grid gap-px bg-line">
        {items.map((it) => (
          <Link key={it.href} href={it.href} className="group flex items-center gap-3 bg-surface px-3.5 py-2.5 hover:bg-surface-2">
            <span className="grid size-7 place-items-center rounded-md border border-line bg-surface-2"><it.icon className={cn("size-3.5", it.tone)} strokeWidth={1.8} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium">{it.label}</span>
              <span className="block truncate text-2xs text-subtle">{it.sub}</span>
            </span>
            <ArrowRight className="size-3.5 text-subtle transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </Panel>
  );
}
