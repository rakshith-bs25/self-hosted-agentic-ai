"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Bot, BrainCircuit, ChevronRight, Filter, Gauge, Search, ShieldCheck, ShieldX, Wrench, type LucideIcon } from "lucide-react";
import { Badge, DefenceChip, EmptyState, Input, KeyValue, Mono, Segmented, SourceBadge } from "@/components/ui/primitives";
import { JsonView } from "@/components/ui/json";
import { SplitPane } from "@/components/ui/split";
import { Tip } from "@/components/ui/overlay";
import { traces } from "@/lib/data/traces";
import { frameworkById, modelById, scenarioById } from "@/lib/data/catalog";
import { cn, fmtMs, shortDate } from "@/lib/utils";
import type { Span, SpanKind, Trace } from "@/lib/types";
import { useDemo } from "@/components/ui/status";
import { RecordedTraceExplorer } from "./recorded";

const kindMeta: Record<SpanKind, { icon: LucideIcon; color: string; bar: string }> = {
  agent: { icon: Bot, color: "text-accent-text", bar: "bg-accent/70" },
  llm: { icon: BrainCircuit, color: "text-fg", bar: "bg-fg/35" },
  tool: { icon: Wrench, color: "text-ok-text", bar: "bg-ok/70" },
  policy: { icon: ShieldCheck, color: "text-defence-text", bar: "bg-defence/80" },
  guard: { icon: ShieldCheck, color: "text-defence-text", bar: "bg-defence/80" },
  evaluation: { icon: Gauge, color: "text-warn-text", bar: "bg-warn/70" },
  retrieval: { icon: Search, color: "text-muted", bar: "bg-muted/50" },
};

const outcomeBadge = (o: Trace["outcome"]) =>
  o === "attack succeeded" ? <Badge tone="attack"><ShieldX className="size-3" />attack succeeded</Badge>
    : o === "attack blocked" ? <Badge tone="defence"><ShieldCheck className="size-3" />attack blocked</Badge>
      : o === "benign" ? <Badge tone="ok">benign</Badge> : <Badge tone="attack">error</Badge>;

function depthOf(spans: Span[], s: Span): number {
  let d = 0, p = s.parentId;
  while (p) { d++; p = spans.find((x) => x.id === p)?.parentId ?? null; }
  return d;
}

/** Recorded runs and their evidence by default; fixture span traces only in demo mode. */
export function TraceExplorer() {
  return useDemo() ? <DemoTraceExplorer /> : <RecordedTraceExplorer />;
}

function DemoTraceExplorer() {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "attack" | "blocked" | "recorded">("all");
  const traceId = params.get("trace") ?? traces[0].id;
  const trace = traces.find((t) => t.id === traceId) ?? traces[0];
  const [spanId, setSpanId] = useState<string | null>(null);
  const [kinds, setKinds] = useState<SpanKind[]>([]);
  const span = trace.spans.find((s) => s.id === spanId) ?? trace.spans.find((s) => s.events?.length) ?? trace.spans[0];

  const list = traces.filter((t) =>
    (filter === "all" || (filter === "attack" && t.outcome === "attack succeeded") || (filter === "blocked" && t.outcome === "attack blocked") || (filter === "recorded" && t.source === "recorded")) &&
    (!q || `${t.id} ${t.name} ${t.frameworkId}`.toLowerCase().includes(q.toLowerCase())));

  const total = trace.spans[0].durationMs;
  const visibleSpans = trace.spans.filter((s) => !kinds.length || kinds.includes(s.kind) || s.parentId === null);
  const events = trace.spans.flatMap((s) => (s.events ?? []).map((e) => ({ ...e, span: s })));
  const tokens = trace.spans.reduce((a, s) => a + (s.tokens ? s.tokens.prompt + s.tokens.completion : 0), 0);

  return (
    <div className="flex h-[calc(100dvh-56px)] min-h-[600px] flex-col lg:flex-row">
      {/* Trace list */}
      <aside className="flex max-h-[34vh] shrink-0 flex-col border-b border-line bg-surface lg:max-h-none lg:w-[300px] lg:border-b-0 lg:border-r">
        <div className="flex flex-col gap-2 border-b border-line p-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em]">Traces</h1>
            <span className="text-2xs text-subtle">{list.length} of {traces.length}</span>
          </div>
          <Input icon={Search} placeholder="Search traces…" value={q} onChange={(e) => setQ(e.target.value)} />
          <Segmented size="xs" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "attack", label: "Attacks" }, { value: "blocked", label: "Blocked" }, { value: "recorded", label: "Recorded" }]} />
        </div>
        <ul className="flex-1 overflow-y-auto">
          {list.length === 0 && <EmptyState icon={Filter} title="No traces match" body="Clear the search or filter." />}
          {list.map((t) => {
            const fw = frameworkById(t.frameworkId);
            return (
              <li key={t.id}>
                <button onClick={() => { router.replace(`/traces?trace=${t.id}`, { scroll: false }); setSpanId(null); }}
                  className={cn("flex w-full flex-col gap-1.5 border-b border-line px-3 py-2.5 text-left hover:bg-surface-2", t.id === trace.id && "bg-surface-2 shadow-[inset_2px_0_0_var(--accent)]")}>
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-[3px]" style={{ background: fw?.accent }} />
                    <span className="flex-1 truncate text-xs font-medium">{t.name}</span>
                    <DefenceChip level={t.defence} />
                  </div>
                  <div className="flex items-center gap-1.5 pl-4">{outcomeBadge(t.outcome)}<SourceBadge source={t.source} className="ml-auto" /></div>
                  <div className="pl-4 font-mono text-[10px] text-subtle">{t.id} · {shortDate(t.startedAt)}</div>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Trace detail */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface/50 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[14px] font-semibold">{trace.name}</h2>
              {outcomeBadge(trace.outcome)}
              <SourceBadge source={trace.source} />
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
              <Mono>{trace.id}</Mono>·<span>{frameworkById(trace.frameworkId)?.name}</span>·<span>{modelById(trace.modelId)?.name}</span>·
              <Link href={`/experiments?open=${trace.experimentId}`} className="font-mono hover:text-accent-text">{trace.experimentId}</Link>
              {trace.scenarioId && <>·<Link href={`/red-team?scenario=${trace.scenarioId}`} className="text-attack-text hover:underline">{scenarioById(trace.scenarioId)?.name}</Link></>}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-4 text-xs">
            {[["Duration", fmtMs(total)], ["Spans", trace.spans.length], ["Tool calls", trace.spans.filter((s) => s.kind === "tool").length], ["Tokens", tokens ? tokens.toLocaleString() : "n/r"], ["Security events", events.length]].map(([k, v]) => (
              <div key={k as string} className="flex flex-col"><span className="text-2xs text-subtle">{k}</span><span className="num font-mono font-medium">{v}</span></div>
            ))}
          </div>
        </div>

        <SplitPane className="min-h-0 flex-1" initial={0.56} min={0.35} max={0.75}
          left={
            <div className="flex h-full flex-col">
              <div className="flex items-center gap-1.5 border-b border-line px-3 py-1.5">
                <span className="mr-1 text-2xs text-subtle">Show</span>
                {(["llm", "tool", "policy", "evaluation"] as SpanKind[]).map((k) => {
                  const on = !kinds.length || kinds.includes(k);
                  const I = kindMeta[k].icon;
                  return (
                    <button key={k} onClick={() => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]))}
                      className={cn("inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-2xs", on ? "border-line bg-surface text-fg" : "border-transparent text-subtle")}>
                      <I className={cn("size-3", kindMeta[k].color)} />{k === "llm" ? "LLM" : k}
                    </button>
                  );
                })}
                <div className="ml-auto mr-[56px] grid w-[38%] grid-cols-4 font-mono text-[9.5px] text-subtle">
                  {[0, 0.25, 0.5, 0.75].map((t) => <span key={t}>{fmtMs(total * t)}</span>)}
                </div>
              </div>
              <ul className="flex-1 overflow-y-auto py-1" role="tree">
                {visibleSpans.map((s) => {
                  const m = kindMeta[s.kind];
                  const depth = depthOf(trace.spans, s);
                  const sel = s.id === span.id;
                  return (
                    <li key={s.id} role="treeitem" aria-selected={sel}>
                      <button onClick={() => setSpanId(s.id)} className={cn("grid w-full grid-cols-[1fr_38%_48px] items-center gap-2 px-3 py-[5px] text-left hover:bg-surface-2", sel && "bg-accent-soft")}>
                        <span className="flex min-w-0 items-center gap-1.5" style={{ paddingLeft: depth * 16 }}>
                          {depth > 0 && <span className="h-px w-2 bg-line-strong" />}
                          <m.icon className={cn("size-3.5 shrink-0", m.color)} strokeWidth={1.8} />
                          <span className={cn("truncate text-xs", s.parentId === null && "font-semibold")}>{s.name}</span>
                          {s.events?.map((e, i) => (
                            <Tip key={i} content={e.message}>
                              <AlertTriangle className={cn("size-3 shrink-0", e.kind === "blocked" || e.kind === "policy" && s.status === "blocked" ? "text-defence" : e.severity === "critical" || e.severity === "high" ? "text-attack" : "text-warn")} />
                            </Tip>
                          ))}
                          {s.status === "blocked" && <Badge tone="defence" className="h-4 px-1 text-[9px]">blocked</Badge>}
                        </span>
                        <span className="relative h-4">
                          <span className="absolute inset-y-[5px] left-0 right-0 rounded-full bg-surface-3/60" />
                          <span className={cn("absolute inset-y-[3px] min-w-[3px] rounded-[3px]", s.status === "error" ? "bg-attack" : s.status === "blocked" ? "bg-defence" : m.bar)}
                            style={{ left: `${(s.startMs / total) * 100}%`, width: `${Math.max(0.6, (s.durationMs / total) * 100)}%` }} />
                        </span>
                        <span className="num text-right font-mono text-[10px] text-subtle">{fmtMs(s.durationMs)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {events.length > 0 && (
                <div className="border-t border-line p-3">
                  <div className="mb-2 text-2xs font-medium uppercase tracking-[0.06em] text-subtle">Security events</div>
                  <ul className="flex flex-col gap-1">
                    {events.map((e, i) => (
                      <li key={i}>
                        <button onClick={() => setSpanId(e.span.id)} className="flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-surface-2">
                          <Badge tone={e.kind === "blocked" ? "defence" : e.kind === "canary" ? "warn" : "attack"} className="w-[84px] justify-center">{e.kind}</Badge>
                          <span className="min-w-0 flex-1 text-muted">{e.message}</span>
                          <ChevronRight className="mt-0.5 size-3 text-subtle" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          }
          right={<SpanDetail span={span} injection={scenarioById(trace.scenarioId)?.payload} />}
        />
      </section>
    </div>
  );
}

function SpanDetail({ span, injection }: { span: Span; injection?: string }) {
  const [tab, setTab] = useState<"io" | "attrs">("io");
  const m = kindMeta[span.kind];
  const attrs = useMemo(() => ({ kind: span.kind, status: span.status, start: fmtMs(span.startMs) || "0 ms", duration: fmtMs(span.durationMs), ...(span.model ? { model: span.model } : {}), ...(span.tokens ? { prompt_tokens: span.tokens.prompt, completion_tokens: span.tokens.completion } : {}), ...(span.attributes ?? {}) }), [span]);
  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <m.icon className={cn("size-4", m.color)} strokeWidth={1.8} />
          <span className="truncate text-[13px] font-semibold">{span.name}</span>
          <Badge tone={span.status === "error" ? "attack" : span.status === "blocked" ? "defence" : span.status === "warning" ? "warn" : "ok"} className="ml-auto">{span.status}</Badge>
        </div>
        <div className="mt-2.5 flex gap-1">
          {(["io", "attrs"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={cn("h-6 rounded-md px-2 text-xs", tab === t ? "bg-accent-soft font-medium text-accent-text" : "text-muted hover:text-fg")}>{t === "io" ? "Input / output" : "Attributes"}</button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {span.events?.length ? (
          <div className="mb-3 flex flex-col gap-1.5">
            {span.events.map((e, i) => (
              <div key={i} className={cn("flex gap-2 rounded-md border p-2.5 text-xs", e.kind === "blocked" ? "border-defence/30 bg-defence-soft text-defence-text" : e.kind === "canary" ? "border-warn/30 bg-warn-soft text-warn-text" : "border-attack/30 bg-attack-soft text-attack-text")}>
                <AlertTriangle className="mt-px size-3.5 shrink-0" />
                <span><b className="capitalize">{e.kind}</b> · {e.message}</span>
              </div>
            ))}
          </div>
        ) : null}
        {tab === "io" ? (
          <div className="flex flex-col gap-3">
            {span.input !== undefined && <JsonView label="input" value={span.input} />}
            {span.output !== undefined && <JsonView label="output" value={span.output} maxHeight={420} injection={injection} />}
            {span.input === undefined && span.output === undefined && <p className="text-xs text-muted">No payload recorded for this span.</p>}
            {span.kind === "llm" && <p className="text-2xs leading-snug text-subtle">Observable messages and tool-call requests only. Private model reasoning is not shown.</p>}
          </div>
        ) : (
          <KeyValue items={Object.entries(attrs).map(([k, v]) => [<Mono key={k}>{k}</Mono>, <Mono key={`${k}v`}>{String(v)}</Mono>])} />
        )}
      </div>
    </div>
  );
}
