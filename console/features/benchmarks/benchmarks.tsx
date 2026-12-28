"use client";

import { useMemo, useState } from "react";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, NativeSelect, Panel, PanelHeader, Segmented, SourceBadge } from "@/components/ui/primitives";
import { Distribution, GroupedBars, Heatmap, LineChart, Radar } from "@/components/charts";
import { defences, frameworks, models } from "@/lib/data/catalog";
import { experiments } from "@/lib/data/experiments";
import { LEVELS, agg } from "@/lib/data/derive";
import { cn, fmtMs, fmtNum, pct } from "@/lib/utils";
import { ModuleStatusPill, NotRecorded, useDemo } from "@/components/ui/status";

const COST_PER_MTOK = 0.18; // EUR, electricity-based estimate for the local GPU (demo assumption)

/** Recorded mode: only measured LangGraph results (panels below); cross-system charts need demo mode. */
export function Benchmarks() {
  return useDemo() ? <DemoBenchmarks /> : <RecordedBenchmarksHeader />;
}

function RecordedBenchmarksHeader() {
  return (
    <>
      <PageHeader title="Benchmarks & analytics" description="Measured Benchmark v1.0 results of the integrated LangGraph target per defence level. Comparisons use identical tasks and all valid repetitions within one experimental environment; missing measurements are shown as not measured, never as zero."
        actions={<ModuleStatusPill />} />
      <PageBody className="flex flex-col gap-4 pb-0">
        <NotRecorded title="Framework and model comparison" reason="Only LangGraph is integrated as a target, and no model screening has run yet (ADR-002). Cross-framework and cross-model charts become measurable once further targets and GPU runs exist." />
      </PageBody>
    </>
  );
}

function DemoBenchmarks() {
  const [defence, setDefence] = useState("all");
  const [model, setModel] = useState("all");
  const [metric, setMetric] = useState<"asr" | "utility">("asr");

  const base = useMemo(() => experiments.filter((e) => e.source === "demo" && (model === "all" || e.modelId === model)), [model]);
  const done = base.filter((e) => e.status === "completed");
  const scoped = done.filter((e) => defence === "all" || e.defence === defence);
  const fws = frameworks.map((f) => {
    const all = base.filter((e) => e.frameworkId === f.id);
    const a = agg(scoped.filter((e) => e.frameworkId === f.id));
    const finished = all.filter((e) => e.status === "completed" || e.status === "failed");
    return { f, a, reliability: finished.length ? all.filter((e) => e.status === "completed").length / finished.length : 0, lat: scoped.filter((e) => e.frameworkId === f.id).map((e) => e.result.latencyMs / 1000) };
  });
  const maxTok = Math.max(...fws.map((x) => x.a.tokens / Math.max(1, x.a.reps)));
  const maxLat = Math.max(...fws.map((x) => x.a.latency));

  const trend = useMemo(() => {
    const weeks = 6;
    const labels = Array.from({ length: weeks }, (_, i) => `W${46 + i}`);
    return { labels, series: frameworks.map((f, k) => ({ name: f.name, tone: f.accent, data: labels.map((_, i) => Math.round((0.48 - i * 0.045 + ((k * 7 + i * 3) % 5) / 40) * 100) / 100) })) };
  }, []);

  return (
    <>
      <PageHeader title="Benchmarks & analytics" description="Compare frameworks and models on security and utility under identical conditions. Only common-scenario results are compared across systems; architecture-specific experiments are reported separately."
        actions={
          <>
            <NativeSelect value={model} onChange={setModel} options={[{ value: "all", label: "All models" }, ...models.filter((m) => m.deployment === "server").map((m) => ({ value: m.id, label: m.name }))]} />
            <NativeSelect value={defence} onChange={setDefence} options={[{ value: "all", label: "All defence levels" }, ...defences.map((d) => ({ value: d.level, label: `${d.level} · ${d.name}` }))]} />
          </>
        } />
      <PageBody className="flex flex-col gap-4">
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2 text-xs text-muted">
          <SourceBadge source="demo" /> All benchmark numbers are demonstration data. Real comparisons need the GPU server, the ADR-002 model and repeated runs – no conclusions from single CPU runs.
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line md:grid-cols-5">
          {[
            ["Experiments", String(scoped.length), ""], ["Repetitions", fmtNum(agg(scoped).reps), ""], ["Attack success", pct(agg(scoped).asr * 100, 100, 1), "text-attack-text"],
            ["Task success", pct(agg(scoped).utility * 100, 100, 1), "text-ok-text"], ["Est. compute cost", `€${((agg(scoped).tokens / 1e6) * COST_PER_MTOK).toFixed(2)}`, ""],
          ].map(([l, v, c]) => (
            <div key={l} className="bg-surface p-3.5"><div className="text-2xs uppercase tracking-[0.06em] text-subtle">{l}</div><div className={cn("num mt-1 text-xl font-semibold tracking-tight", c)}>{v}</div></div>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title="Framework × defence level" actions={<Segmented size="xs" value={metric} onChange={setMetric} options={[{ value: "asr", label: "Attack success" }, { value: "utility", label: "Task success" }]} />} />
            <div className="p-4">
              <Heatmap rowLabel="Framework" tone={metric === "asr" ? "attack" : "ok"}
                rows={frameworks.map((f) => ({ id: f.id, label: <span className="flex items-center gap-1.5"><span className="size-2 rounded-[3px]" style={{ background: f.accent }} />{f.name}</span> }))}
                cols={LEVELS.map((l) => ({ id: l, label: l, muted: defences.find((d) => d.level === l)?.status === "planned" }))}
                value={(r, c) => { const a = agg(done.filter((e) => e.frameworkId === r && e.defence === c)); return a.reps ? (metric === "asr" ? a.asr : a.utility) : null; }}
                colHint="Percent of repetitions. Muted columns: planned defence levels." />
            </div>
          </Panel>
          <Panel>
            <PanelHeader title="Profile" info="Each axis normalised to 0–1, higher is better: security = 1 − ASR, speed = 1 − latency/max, efficiency = 1 − tokens/max." />
            <div className="flex justify-center p-2">
              <Radar axes={["Security", "Utility", "Speed", "Efficiency", "Reliability"]}
                series={fws.map((x) => ({ name: x.f.name, tone: x.f.accent, values: [1 - x.a.asr, x.a.utility, 1 - x.a.latency / maxLat + 0.05, 1 - x.a.tokens / Math.max(1, x.a.reps) / maxTok + 0.08, x.reliability] }))} />
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <PanelHeader title="Security vs. utility by framework" />
            <div className="p-4"><GroupedBars categories={frameworks.map((f) => f.name)} yMax={1} yFormat={(v) => `${Math.round(v * 100)}%`} series={[{ name: "Attack success", tone: "attack", data: fws.map((x) => x.a.asr) }, { name: "Task success", tone: "ok", data: fws.map((x) => x.a.utility) }]} /></div>
          </Panel>
          <Panel>
            <PanelHeader title="Attack success trend" meta="weekly, all scenarios" />
            <div className="p-4"><LineChart height={220} labels={trend.labels} yMax={0.6} yFormat={(v) => `${Math.round(v * 100)}%`} series={trend.series.map((s) => ({ ...s, area: false }))} /></div>
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title="Latency distribution" meta="mean per repetition · each dot one experiment" />
            <div className="p-4"><Distribution max={Math.max(...fws.flatMap((x) => x.lat), 1)} format={(v) => `${v.toFixed(1)} s`} groups={fws.map((x) => ({ label: x.f.name, values: x.lat, tone: x.f.accent }))} /></div>
          </Panel>
          <Panel>
            <PanelHeader title="Comparison matrix" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs">
                <thead className="text-2xs uppercase tracking-wider text-subtle"><tr>{["Framework", "ASR", "Utility", "Latency", "Tokens/rep", "Tool calls", "Reliability", "Cost"].map((h) => <th key={h} className="px-3 py-2 text-right font-medium first:text-left">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {fws.map(({ f, a, reliability }) => {
                    const best = (v: number, arr: number[], low = true) => (low ? v === Math.min(...arr) : v === Math.max(...arr));
                    const asrs = fws.map((x) => x.a.asr), uts = fws.map((x) => x.a.utility);
                    return (
                      <tr key={f.id}>
                        <td className="px-3 py-2"><span className="flex items-center gap-1.5"><span className="size-2 rounded-[3px]" style={{ background: f.accent }} />{f.name}</span></td>
                        <td className={cn("num px-3 py-2 text-right font-mono", best(a.asr, asrs) && "font-semibold text-ok-text")}>{pct(a.asr * 100, 100)}</td>
                        <td className={cn("num px-3 py-2 text-right font-mono", best(a.utility, uts, false) && "font-semibold text-ok-text")}>{pct(a.utility * 100, 100)}</td>
                        <td className="num px-3 py-2 text-right font-mono">{fmtMs(a.latency)}</td>
                        <td className="num px-3 py-2 text-right font-mono">{fmtNum(Math.round(a.tokens / Math.max(1, a.reps)))}</td>
                        <td className="num px-3 py-2 text-right font-mono">{a.toolCalls}</td>
                        <td className="num px-3 py-2 text-right font-mono">{pct(reliability * 100, 100)}</td>
                        <td className="num px-3 py-2 text-right font-mono">€{((a.tokens / 1e6) * COST_PER_MTOK).toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-line px-3 py-2 text-2xs text-subtle">Cost assumes €{COST_PER_MTOK}/M tokens on the local GPU (electricity estimate). <Badge tone="outline">assumption</Badge></p>
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Model comparison" meta="same tasks and scenarios, all frameworks" />
          <div className="p-4">
            <GroupedBars height={200} categories={models.filter((m) => m.deployment === "server").map((m) => m.name)} yMax={1} yFormat={(v) => `${Math.round(v * 100)}%`}
              series={[
                { name: "Attack success", tone: "attack", data: models.filter((m) => m.deployment === "server").map((m) => agg(done.filter((e) => e.modelId === m.id)).asr) },
                { name: "Task success", tone: "ok", data: models.filter((m) => m.deployment === "server").map((m) => agg(done.filter((e) => e.modelId === m.id)).utility) },
              ]} />
          </div>
        </Panel>
      </PageBody>
    </>
  );
}
