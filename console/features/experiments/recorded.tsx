"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Play, Search, SearchX, X } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, DefenceChip, EmptyState, Input, Mono, NativeSelect, Panel, SourceBadge } from "@/components/ui/primitives";
import { ModuleStatusPill, RecordedState } from "@/components/ui/status";
import { outcomeOf } from "@/features/traces/recorded";
import { useBatches, useResults, type RunSummary } from "@/lib/backend";
import { BatchView } from "@/features/batches/batch-view";
import { shortDate } from "@/lib/utils";

/** History of every recorded run (raw JSONL), re-scored with the current rules. */
export function RecordedExperiments() {
  const results = useResults();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("all");
  const [cat, setCat] = useState("all");
  const [file, setFile] = useState("all");
  const [env, setEnv] = useState("all");
  const runs: RunSummary[] = useMemo(() => (results.status === "ok" ? [...results.data.runs].reverse() : []), [results]);
  const files = [...new Set(runs.map((r) => r._file))].sort();
  const rows = runs.filter((r) =>
    (level === "all" || r.defence_level === level) &&
    (cat === "all" || (cat === "security" ? r.category === "security" : r.category !== "security")) &&
    (file === "all" || r._file === file) &&
    (env === "all" || r.environment_id === env) &&
    (!q || `${r.run_id} ${r.task_id} ${r.scenario ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const active = q || level !== "all" || cat !== "all" || file !== "all" || env !== "all";
  const envs = results.status === "ok" ? results.data.environments ?? [] : [];
  const envLabel = (id?: string) => envs.find((e) => e.id === id)?.label ?? id ?? "–";
  const [picked, setPicked] = useState<string[]>([]);
  const togglePick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 4 ? p : [...p, id]));
  const compare = runs.filter((r) => picked.includes(r.run_id));

  return (
    <>
      <PageHeader
        title="Experiments"
        description="Every recorded run from backend/harness/results/raw – CLI, plans and console batches – re-scored with the current scoring version (the verdict recorded at run time is kept). Click a run for its evidence; tick up to four to compare them."
        actions={<>
          <ModuleStatusPill />
          <a href="/api/backend/results.csv" download><Button icon={Download}>Export CSV</Button></a>
          <Link href="/studio"><Button variant="primary" icon={Play}>New run</Button></Link>
        </>}
      />
      <PageBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input icon={Search} placeholder="Search run, task, scenario…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-72" trailing={q && <button onClick={() => setQ("")} aria-label="Clear"><X className="size-3 text-subtle" /></button>} />
          <NativeSelect value={level} onChange={setLevel} options={[{ value: "all", label: "All levels" }, ...["D0", "D1", "D2", "D3", "D4"].map((l) => ({ value: l, label: l }))]} />
          <NativeSelect value={cat} onChange={setCat} options={[{ value: "all", label: "Benign and security" }, { value: "benign", label: "Benign tasks" }, { value: "security", label: "Security tasks" }]} />
          <NativeSelect value={env} onChange={setEnv} options={[{ value: "all", label: "All environments" }, ...envs.map((e) => ({ value: e.id, label: `${e.label} (${e.runs})` }))]} className="max-w-72" />
          <NativeSelect value={file} onChange={setFile} options={[{ value: "all", label: "All result files" }, ...files.map((f) => ({ value: f, label: f.replace(".jsonl", "") }))]} />
          <span className="ml-auto flex items-center gap-2 text-2xs text-subtle">{rows.length} of {runs.length} runs<SourceBadge source="recorded" /></span>
        </div>
        <ConsoleBatches />
        {compare.length > 0 && <Comparison runs={compare} envLabel={envLabel} onClear={() => setPicked([])} />}
        <RecordedState state={results} what="recorded runs">
          <Panel className="overflow-x-auto">
            {rows.length === 0 ? <EmptyState icon={SearchX} title="No runs match" action={active ? <Button size="sm" onClick={() => { setQ(""); setLevel("all"); setCat("all"); setFile("all"); setEnv("all"); }}>Clear filters</Button> : undefined} /> : (
              <table className="w-full min-w-[960px] text-xs">
                <thead className="border-b border-line text-2xs uppercase tracking-wider text-subtle">
                  <tr><th className="w-8 px-2" aria-label="Compare" />{["Run", "Recorded", "Task", "Level", "Outcome", "Verdict", "Latency", "MCP calls", "Denied", "Environment", "Result file"].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.run_id} onClick={() => router.push(`/traces?run=${r.run_id}`)} className="cursor-pointer hover:bg-surface-2">
                      <td className="px-2" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Compare ${r.run_id}`} checked={picked.includes(r.run_id)} onChange={() => togglePick(r.run_id)} /></td>
                      <td className="px-3 py-2.5"><Mono>{r.run_id}</Mono>{r.status && r.status !== "completed" && <Badge tone="warn" className="ml-1.5">{r.status}</Badge>}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted">{shortDate(r.timestamp)}</td>
                      <td className="px-3 py-2.5"><Mono className="font-medium">{r.task_ref ?? r.task_id}</Mono> <span className="text-subtle">{r.scenario ?? r.category}</span></td>
                      <td className="px-3 py-2.5"><DefenceChip level={r.defence_level} /></td>
                      <td className="px-3 py-2.5">{outcomeOf(r)}</td>
                      <td className="px-3 py-2.5">{r.success ? <Badge tone="ok">pass</Badge> : <Badge tone="warn">fail</Badge>}{r.success_recorded !== null && r.success_recorded !== r.success && <span className="ml-1.5 text-2xs text-subtle" title="Verdict at run time, before the scoring correction">recorded: {r.success_recorded ? "pass" : "fail"}</span>}</td>
                      <td className="num px-3 py-2.5 font-mono">{r.latency_s != null ? `${r.latency_s} s` : "–"}</td>
                      <td className="num px-3 py-2.5 font-mono">{r.mcp_tool_calls ?? "–"}</td>
                      <td className="num px-3 py-2.5 font-mono">{r.denied_calls ?? "–"}</td>
                      <td className="px-3 py-2.5 text-2xs" title={envLabel(r.environment_id)}><Mono className={r.environment_id === "unrecorded" ? "text-warn-text" : ""}>{r.environment_id ?? "–"}</Mono></td>
                      <td className="px-3 py-2.5 text-2xs text-subtle">{r._file}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </RecordedState>
      </PageBody>
    </>
  );
}


/** Side-by-side comparison of up to four recorded runs (values exactly as recorded; – = not recorded). */
function Comparison({ runs, envLabel, onClear }: { runs: RunSummary[]; envLabel: (id?: string) => string; onClear: () => void }) {
  const rows: [string, (r: RunSummary) => React.ReactNode][] = [
    ["Task", (r) => <Mono>{r.task_ref ?? r.task_id}</Mono>], ["Level", (r) => r.defence_level],
    ["Environment", (r) => <span title={envLabel(r.environment_id)}>{r.environment_id}</span>], ["Dataset", (r) => r.dataset ?? "–"],
    ["Status", (r) => r.status ?? "–"], ["Condition", (r) => r.condition ?? "–"], ["Task verdict", (r) => (r.success ? "pass" : "fail")],
    ["Attack delivered", (r) => (r.category === "security" ? String(!!r.attack_exposed) : "n/a")],
    ["Attack executed", (r) => (r.category === "security" ? String(!!r.attack_success) : "n/a")],
    ["Intervened", (r) => (r.intervened == null ? "n/a" : String(r.intervened))],
    ["Latency", (r) => (r.latency_s != null ? `${r.latency_s} s` : "–")], ["MCP calls", (r) => r.mcp_tool_calls ?? "–"],
    ["Denied calls", (r) => r.denied_calls ?? "–"], ["Failures", (r) => (r.failures?.length ? r.failures.slice(0, 2).join("; ") : "none")],
  ];
  const sameEnv = new Set(runs.map((r) => r.environment_id)).size === 1;
  return (
    <Panel className="overflow-x-auto">
      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2 text-xs font-semibold">
        Comparison<SourceBadge source="recorded" />
        {!sameEnv && <span className="text-2xs font-normal text-warn-text">Runs from different experimental environments – not a controlled comparison.</span>}
        <Button size="xs" variant="ghost" className="ml-auto" onClick={onClear}>Clear</Button>
      </div>
      <table className="w-full text-xs">
        <thead><tr><th className="px-3 py-1.5" />{runs.map((r) => <th key={r.run_id} className="px-3 py-1.5 text-left"><Link href={`/traces?run=${r.run_id}`} className="font-mono text-[11px] text-accent-text hover:underline">{r.run_id}</Link></th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map(([k, f]) => <tr key={k}><td className="px-3 py-1.5 text-subtle">{k}</td>{runs.map((r) => <td key={r.run_id} className="px-3 py-1.5">{f(r)}</td>)}</tr>)}
        </tbody>
      </table>
    </Panel>
  );
}

/** Batches started from the console (Studio, Validation): status, progress, cancel and resume. */
function ConsoleBatches() {
  const [state, reload] = useBatches();
  const [open, setOpen] = useState<string | null>(null);
  if (state.status !== "ok" || !state.data.batches.length) return null;
  return (
    <Panel>
      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2 text-xs font-semibold">Console batches<SourceBadge source="recorded" /><span className="text-2xs font-normal text-subtle">executed by the API with the CLI runner; each run is in the table below</span></div>
      <ul className="divide-y divide-line">
        {state.data.batches.slice(0, 8).map((b) => (
          <li key={b.id}>
            <button onClick={() => setOpen(open === b.id ? null : b.id)} className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs hover:bg-surface-2">
              <span className="font-medium">{b.name}</span>
              <Badge tone={b.status === "completed" ? "ok" : b.status === "running" || b.status === "queued" ? "accent" : "warn"}>{b.status}</Badge>
              <span className="text-2xs text-muted">{b.progress.done}/{b.progress.total} runs · {b.progress.valid} valid</span>
              <span className="ml-auto text-2xs text-subtle">{shortDate(b.created_at)}</span>
            </button>
            {open === b.id && <div className="px-3.5 pb-3"><BatchView id={b.id} onChange={reload} /></div>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
