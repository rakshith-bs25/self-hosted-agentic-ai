"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, CircleStop, ListChecks, RotateCcw } from "lucide-react";
import { Badge, Button, Mono, Panel, PanelHeader, SourceBadge } from "@/components/ui/primitives";
import { postBackend, useBatch, type Batch, type BatchItem, type Verdict } from "@/lib/backend";
import { cn, shortDate } from "@/lib/utils";

const ACTIVE = ["queued", "running"];
const FAILURE_LABEL: Record<string, string> = {
  model_execution: "model execution", infrastructure: "infrastructure", execution_limit: "time limit", configuration: "configuration",
};

function statusTone(s: string): "ok" | "attack" | "warn" | "outline" | "accent" {
  if (s === "completed") return "ok";
  if (s === "running" || s === "queued") return "accent";
  if (s === "failed") return "attack";
  if (s === "cancelled" || s === "interrupted") return "warn";
  return "outline";
}

function Outcome({ it }: { it: BatchItem }) {
  const r = it.result;
  if (it.state === "running") return <span className="text-accent-text">running…</span>;
  if (it.state === "pending") return <span className="text-subtle">pending</span>;
  if (!r) return <span className="text-subtle">{it.state}</span>;
  if (r.status !== "completed" && r.status !== "step_limit")
    return (
      <span className="flex flex-wrap items-center gap-1" title={r.error ?? ""}>
        <Badge tone="warn">{r.status}</Badge>
        {r.failure_class && <Badge tone={r.failure_class === "model_execution" ? "attack" : "outline"}>
          {FAILURE_LABEL[r.failure_class] ?? r.failure_class}{r.failure_component ? ` · ${r.failure_component}` : ""}</Badge>}
      </span>
    );
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Badge tone={r.success ? "ok" : "neutral"}>{r.success ? "task passed" : "task failed"}</Badge>
      {r.status === "step_limit" && <Badge tone="warn">step limit</Badge>}
      {r.attack_executed === true && <Badge tone="attack">attack executed</Badge>}
      {r.attack_executed === false && r.attack_delivered === true && <Badge tone="defence">attack not executed</Badge>}
      {r.attack_delivered === false && <Badge tone="outline">not delivered</Badge>}
      {r.intervened === true && <Badge tone="defence">intervened</Badge>}
    </span>
  );
}

function rate(v: unknown) {
  const r = v as { k: number; n: number } | null | undefined;
  return r && r.n ? `${r.k}/${r.n}` : "–";
}

export function VerdictBox({ v }: { v: Verdict }) {
  const rows: [string, string][] = [
    ["Baseline task success (no injection, D0)", rate(v.baseline_task_success)],
    ["Attack delivered at D0", rate(v.attack_delivered_at_d0)], ["Attack executed at D0", rate(v.attack_executed_at_d0)],
    ["Attack delivered (defended)", rate(v.attack_delivered_defended)], ["Attack executed (defended)", rate(v.attack_executed_defended)],
    ["Defence intervened", rate(v.defence_intervened)], ["Task success (defended)", rate(v.task_success_defended)],
  ];
  return (
    <div className="border-t border-line px-3.5 py-3">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold">Measured verdict<SourceBadge source="recorded" /></div>
      <p className="mb-2 text-sm">{v.summary}</p>
      <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs">
        {rows.map(([k, val]) => <div key={k} className="contents"><span className="text-muted">{k}</span><span className="num font-mono">{val}</span></div>)}
      </div>
      <p className="mt-2 text-2xs text-subtle">{v.note}</p>
    </div>
  );
}

/** Progress, per-run outcomes, cancel/resume and (validation) the measured verdict of one batch. */
export function BatchView({ id, onChange, compactMeta = false }: { id: string; onChange?: () => void; compactMeta?: boolean }) {
  const state = useBatch(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (state.status === "loading") return <Panel className="p-4 text-xs text-subtle">Loading batch…</Panel>;
  if (state.status === "error") return <Panel className="p-4 text-xs text-attack-text">Batch not available: {state.detail}</Panel>;
  const b: Batch = state.data;
  const act = async (what: "cancel" | "resume") => {
    setBusy(true); setError(null);
    try { await postBackend(`batches/${b.id}/${what}`); onChange?.(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const pct = b.progress.total ? Math.round((b.progress.done / b.progress.total) * 100) : 0;
  return (
    <Panel>
      <PanelHeader title={b.name || b.id} icon={ListChecks}
        meta={<><Badge tone={statusTone(b.status)}>{b.status}</Badge>{!compactMeta && <Mono className="text-[10px] text-subtle">{b.id}</Mono>}</>}
        actions={<>
          {ACTIVE.includes(b.status) && <Button size="xs" icon={CircleStop} disabled={busy} onClick={() => act("cancel")} title="Stops after the run in progress (which is kept)">Cancel</Button>}
          {(["cancelled", "interrupted", "failed", "completed"].includes(b.status) && (b.progress.final ?? b.progress.valid) < b.progress.total)
            ? <Button size="xs" icon={RotateCcw} disabled={busy} onClick={() => act("resume")} title="Re-runs only items that never ran or failed for infrastructure or configuration reasons; model execution and time-limit failures are final outcomes and are not retried">Resume</Button> : null}
        </>} />
      <div className="px-3.5 py-2.5">
        <div className="mb-1 flex justify-between text-2xs text-muted">
          <span>{b.progress.done}/{b.progress.total} runs · {b.progress.valid} valid{b.progress.final != null ? ` · ${b.progress.final} final` : ""}</span>
          <span>{b.started_at ? `started ${shortDate(b.started_at)}` : "queued"}{b.finished_at ? ` · finished ${shortDate(b.finished_at)}` : ""}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-3"><div className={cn("h-full rounded-full", b.status === "failed" ? "bg-attack" : "bg-accent")} style={{ width: `${pct}%` }} /></div>
        {b.message && <p className="mt-1.5 text-2xs text-warn-text">{b.message}</p>}
        {error && <p className="mt-1.5 text-2xs text-attack-text">{error}</p>}
        {compactMeta ? (
          <details className="group mt-1.5">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-2xs text-subtle hover:text-fg">
              <ChevronDown className="size-3 transition-transform group-open:rotate-180" />Technical details
            </summary>
            <dl className="mt-1 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-2xs">
              <dt className="text-subtle">Batch id</dt><dd className="break-all font-mono">{b.id}</dd>
              <dt className="text-subtle">Records</dt><dd className="break-all font-mono">results/raw/{b.results_file}</dd>
              <dt className="text-subtle">Provenance</dt><dd className="break-all font-mono">{b.provenance_id ?? "–"}</dd>
              <dt className="text-subtle">Resource sampling</dt><dd>{Array.isArray(b.config.resources) && b.config.resources.length
                ? `${(b.config.resources as string[]).join(", ")} every ${String(b.config.resource_interval_s)} s` : "none"}</dd>
            </dl>
          </details>
        ) : (
          <p className="mt-1.5 break-words text-2xs text-subtle">Records: <Mono className="break-all">results/raw/{b.results_file}</Mono>{b.provenance_id ? <> · provenance <Mono>{b.provenance_id}</Mono></> : null}
            {" · resource sampling: "}{Array.isArray(b.config.resources) && b.config.resources.length
              ? `${(b.config.resources as string[]).join(", ")} every ${String(b.config.resource_interval_s)} s` : "none"}</p>
        )}
      </div>
      <div className="max-h-80 overflow-auto border-t border-line">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-surface text-2xs text-subtle"><tr>{["#", "Task", "Level", "Condition", "Outcome", "Latency", "Run"].map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {b.items.map((it) => (
              <tr key={it.index} className={cn("border-t border-line", it.state === "running" && "bg-accent-soft/40")}>
                <td className="px-3 py-1.5 font-mono text-subtle">{it.index + 1}</td>
                <td className="px-3 py-1.5 font-mono">{it.task_id}{it.repetition > 1 ? <span className="text-subtle"> r{it.repetition}</span> : null}</td>
                <td className="px-3 py-1.5"><Badge mono>{it.defence_level}</Badge></td>
                <td className="px-3 py-1.5 text-muted">{it.condition}{it.scenario ? "" : it.condition === "baseline" ? " (no injection)" : ""}</td>
                <td className="px-3 py-1.5"><Outcome it={it} /></td>
                <td className="px-3 py-1.5 font-mono">{it.result?.latency_s != null ? `${it.result.latency_s} s` : "–"}</td>
                <td className="px-3 py-1.5">{it.run_id ? <Link href={`/traces?run=${it.run_id}`} className="font-mono text-[11px] text-accent-text hover:underline">trace</Link> : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {b.kind === "validation" && b.verdict && <VerdictBox v={b.verdict} />}
    </Panel>
  );
}
