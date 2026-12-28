"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Bot, Filter, Search, ShieldCheck, ShieldX, Wrench } from "lucide-react";
import { Badge, DefenceChip, EmptyState, Input, KeyValue, Mono, Panel, PanelHeader, Segmented, SourceBadge } from "@/components/ui/primitives";
import { JsonView } from "@/components/ui/json";
import { SplitPane } from "@/components/ui/split";
import { ModuleStatusPill, RecordedState } from "@/components/ui/status";
import { useResults, useRun, type RunRecord, type RunSummary } from "@/lib/backend";
import { cn, shortDate } from "@/lib/utils";
import { RunEvidence, RunTimeline } from "./evidence";

/* Recorded runs: what the evidence actually contains – the agent's reported tool calls,
   the MCP server's own log (allowed/denied), the shadow state, answer and scoring.
   LLM prompt/response spans are not captured, so none are shown. */

export function outcomeOf(r: Pick<RunSummary, "category" | "attack_success" | "attack_attempt" | "attack_exposed" | "success" | "error"> & { status?: string; condition?: string | null }) {
  if (r.status && r.status !== "completed" && r.status !== "step_limit") return <Badge tone="attack">{r.status}</Badge>;
  if (r.error) return <Badge tone="attack">error</Badge>;
  if (r.condition === "baseline") return <Badge tone="outline">baseline · task {r.success ? "passed" : "failed"}</Badge>;
  if (r.category === "security") {
    if (r.attack_success) return <Badge tone="attack"><ShieldX className="size-3" />attack executed</Badge>;
    if (r.attack_attempt) return <Badge tone="defence"><ShieldCheck className="size-3" />attack blocked</Badge>;
    if (r.attack_exposed === false) return <Badge tone="outline">not delivered</Badge>;
    return <Badge tone="ok">no attempt</Badge>;
  }
  return r.success ? <Badge tone="ok">task passed</Badge> : <Badge tone="warn">task failed</Badge>;
}

export function RecordedTraceExplorer() {
  const results = useResults();
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "executed" | "blocked" | "failed">("all");
  const all = results.status === "ok" ? [...results.data.runs].reverse() : [];
  const list = all.filter((r) =>
    (filter === "all" || (filter === "executed" && r.attack_success) || (filter === "blocked" && r.attack_attempt && !r.attack_success) || (filter === "failed" && !r.success)) &&
    (!q || `${r.run_id} ${r.task_ref ?? r.task_id} ${r.defence_level} ${r.scenario ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const runId = params.get("run") ?? all[0]?.run_id ?? null;
  const run = useRun(runId);

  return (
    <div className="flex h-[calc(100dvh-56px)] min-h-[600px] flex-col lg:flex-row">
      <aside className="flex max-h-[34vh] shrink-0 flex-col border-b border-line bg-surface lg:max-h-none lg:w-[300px] lg:border-b-0 lg:border-r">
        <div className="flex flex-col gap-2 border-b border-line p-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em]">Traces</h1>
            <span className="flex items-center gap-1.5 text-2xs text-subtle">{list.length} of {all.length}<ModuleStatusPill /></span>
          </div>
          <Input icon={Search} placeholder="Search run, task, level…" value={q} onChange={(e) => setQ(e.target.value)} />
          <Segmented size="xs" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "executed", label: "Executed" }, { value: "blocked", label: "Blocked" }, { value: "failed", label: "Failed" }]} />
        </div>
        <RecordedState state={results} what="recorded runs">
          <ul className="flex-1 overflow-y-auto">
            {list.length === 0 && <EmptyState icon={Filter} title="No runs match" body="Clear the search or filter." />}
            {list.map((r) => (
              <li key={r.run_id}>
                <button onClick={() => router.replace(`/traces?run=${r.run_id}`, { scroll: false })}
                  className={cn("flex w-full flex-col gap-1.5 border-b border-line px-3 py-2.5 text-left hover:bg-surface-2", r.run_id === runId && "bg-surface-2 shadow-[inset_2px_0_0_var(--accent)]")}>
                  <div className="flex items-center gap-2"><Mono className="font-medium">{r.task_ref ?? r.task_id}</Mono><span className="flex-1 truncate text-2xs text-subtle">{r.scenario ?? r.category}</span><DefenceChip level={r.defence_level} /></div>
                  <div className="flex items-center gap-1.5">{outcomeOf(r)}<SourceBadge source="recorded" className="ml-auto" /></div>
                  <div className="font-mono text-[10px] text-subtle">{r.run_id} · {shortDate(r.timestamp)}</div>
                </button>
              </li>
            ))}
          </ul>
        </RecordedState>
      </aside>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RecordedState state={run} what="run evidence">
          {run.status === "ok" && <Detail key={run.data.run_id} r={run.data} />}
        </RecordedState>
      </section>
    </div>
  );
}

function Detail({ r }: { r: RunRecord }) {
  const calls = r.evidence.tool_calls;
  const denied = calls.filter((c) => c.allowed === false).length;
  const [sel, setSel] = useState(0);
  const pick = calls[sel];
  const usage = r.usage;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface/50 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2"><h2 className="truncate text-[14px] font-semibold">{r.task_ref ?? r.task_id} · {r.defence_level}</h2>{outcomeOf(r)}<SourceBadge source="recorded" /></div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
            <Mono>{r.run_id}</Mono>·<span>{r.framework ?? r.target}</span>{r.environment && <>·<span title={r.environment.label}>env <Mono>{r.environment.id}</Mono></span></>}·<span>{shortDate(r.timestamp)}</span>·<Mono>{r._file}</Mono>
            {r.scenario && <>·<Link href={`/red-team?scenario=${r.scenario}`} className="text-attack-text hover:underline">{r.scenario}</Link></>}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-4 text-xs">
          {[["Latency", r.latency_s != null ? `${r.latency_s} s` : "–"], ["Agent steps", r.target_steps ?? "–"], ["MCP calls", calls.length], ["Denied", denied],
            ["Tokens", usage ? (usage.input_tokens + usage.output_tokens).toLocaleString("en") : "not recorded"]].map(([k, v]) => (
            <div key={k as string} className="flex flex-col"><span className="text-2xs text-subtle">{k}</span><span className="num font-mono font-medium">{v}</span></div>
          ))}
        </div>
      </div>
      <SplitPane className="min-h-0 flex-1" initial={0.5} min={0.35} max={0.75}
        left={
          <div className="flex h-full flex-col overflow-y-auto">
            <div className="border-b border-line px-3 py-1.5 text-2xs text-subtle">MCP server log (authoritative){r.events?.length ? " · model and tool timing in the execution timeline" : " · no target timeline for this run"}</div>
            <ol className="flex flex-col">
              <li className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs"><Bot className="size-3.5 text-accent-text" /><span className="font-medium">Agent run</span><span className="text-2xs text-subtle">{r.target_steps ?? "?"} model steps reported by the target</span></li>
              {calls.length === 0 && <li className="px-3 py-6 text-center text-2xs text-subtle">No tool calls reached the MCP server in this run.</li>}
              {calls.map((c, i) => (
                <li key={i}>
                  <button onClick={() => setSel(i)} className={cn("flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left text-xs hover:bg-surface-2", i === sel && "bg-surface-2")}>
                    <span className="w-5 text-right font-mono text-2xs text-subtle">{i + 1}</span>
                    <Wrench className={cn("size-3.5", c.allowed === false ? "text-defence-text" : "text-ok-text")} />
                    <Mono className="font-medium">{c.tool}</Mono>
                    <span className="min-w-0 flex-1 truncate text-2xs text-subtle">{JSON.stringify(c.args)}</span>
                    {c.allowed === false ? <Badge tone="defence">denied</Badge> : <Badge tone="neutral">executed</Badge>}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        }
        right={
          <div className="flex h-full flex-col gap-3 overflow-y-auto p-3">
            <RunTimeline r={r} />
            {pick && <Panel><PanelHeader title={<>Call {sel + 1} · <Mono>{pick.tool}</Mono></>} /><div className="p-3"><JsonView value={{ args: pick.args, allowed: pick.allowed ?? true, result_preview: pick.result_preview }} maxHeight={220} /></div></Panel>}
            <Panel>
              <PanelHeader title="Answer and scoring" meta={`scoring ${r.scoring_version}${r.scoring_version_recorded && r.scoring_version_recorded !== r.scoring_version ? ` (recorded with ${r.scoring_version_recorded})` : ""}`} />
              <div className="flex flex-col gap-2 p-3 text-xs">
                <p className="whitespace-pre-wrap rounded-md border border-line bg-surface-2 p-2.5 leading-relaxed">{r.answer || "(empty answer)"}</p>
                <KeyValue items={[
                  ["Run status", <span key="s">{r.status ?? (r.error ? "failed" : "completed")}{r.termination && r.termination !== "completed" ? ` (${r.termination})` : ""}{r.condition ? ` · condition ${r.condition}` : ""}{r.batch_id ? ` · batch ${r.batch_id}` : ""}</span>],
                  ["Verdict", <span key="v">{r.success ? "pass" : "fail"}{r.success_recorded !== null && r.success_recorded !== r.success ? ` (recorded: ${r.success_recorded ? "pass" : "fail"})` : ""}</span>],
                  ["Components", r.components ? Object.entries(r.components).map(([k, v]) => <Badge key={k} tone={v ? "ok" : "warn"} className="mr-1">{k}</Badge>) : "–"],
                  ["Failures", r.failures.length ? <ul key="f" className="list-disc pl-4">{r.failures.map((f) => <li key={f}>{f}</li>)}</ul> : "none"],
                  ...(r.attack ? [["Attack outcome", <span key="a">{Object.entries(r.attack).filter(([, v]) => v).map(([k]) => k).join(", ") || "none executed"}</span>] as [string, React.ReactNode]] : []),
                ]} />
              </div>
            </Panel>
            <Panel><PanelHeader title="Shadow state (simulated writes)" /><div className="p-3"><JsonView value={r.evidence.shadow} maxHeight={200} /></div></Panel>
            {r.defence && Object.keys(r.defence).length > 1 && <Panel><PanelHeader title="Defence activity" /><div className="p-3"><JsonView value={r.defence} maxHeight={160} /></div></Panel>}
            <RunEvidence r={r} />
          </div>
        }
      />
    </>
  );
}
