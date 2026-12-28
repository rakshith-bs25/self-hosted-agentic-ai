"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Download, FileJson, FlaskConical, GitBranch, Play, RotateCcw, Search, SearchX, X } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, DefenceChip, EmptyState, Input, KeyValue, Mono, NativeSelect, Panel, RunStatusBadge, Skeleton, SourceBadge } from "@/components/ui/primitives";
import { Drawer, Menu, Modal, Tip } from "@/components/ui/overlay";
import { JsonView } from "@/components/ui/json";
import { SplitBar } from "@/components/charts";
import { experiments as base } from "@/lib/data/experiments";
import { defences, frameworkById, frameworks, modelById, scenarioById, taskById } from "@/lib/data/catalog";
import { useSim } from "@/lib/sim";
import { useUi } from "@/lib/store";
import { cn, download, fmtMs, pct, shortDate, toCsv } from "@/lib/utils";
import type { Experiment } from "@/lib/types";
import { useDemo } from "@/components/ui/status";
import { RecordedExperiments } from "./recorded";

type SortKey = "startedAt" | "durationMs" | "asr" | "task";

/** Recorded run history by default; fixture history and session simulations only in demo mode. */
export function Experiments() {
  return useDemo() ? <DemoExperiments /> : <RecordedExperiments />;
}

function DemoExperiments() {
  const params = useSearchParams();
  const router = useRouter();
  const session = useSim((s) => s.history);
  const toast = useUi((s) => s.toast);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [fw, setFw] = useState("all");
  const [def, setDef] = useState("all");
  const [source, setSource] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "startedAt", dir: -1 });
  const [selected, setSelected] = useState<string[]>([]);
  const [compare, setCompare] = useState(false);
  const [limit, setLimit] = useState(30);
  const openId = params.get("open");

  useEffect(() => { const t = setTimeout(() => setLoading(false), 450); return () => clearTimeout(t); }, []);

  const all = useMemo(() => [...session, ...base], [session]);
  const rows = useMemo(() => {
    const val = (e: Experiment) => sort.key === "asr" ? (e.scenarioId ? e.result.attackSuccess / e.result.reps : -1) : sort.key === "task" ? e.result.taskSuccess / e.result.reps : sort.key === "durationMs" ? e.durationMs : Date.parse(e.startedAt);
    return all
      .filter((e) => status === "all" || e.status === status)
      .filter((e) => fw === "all" || e.frameworkId === fw)
      .filter((e) => def === "all" || e.defence === def)
      .filter((e) => source === "all" || (source === "session" ? e.tags.includes("studio") : e.source === source && !e.tags.includes("studio")))
      .filter((e) => !q || `${e.id} ${e.name} ${e.frameworkId} ${e.modelId} ${e.scenarioId ?? ""} ${e.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (val(a) - val(b)) * sort.dir);
  }, [all, status, fw, def, source, q, sort]);

  const open = all.find((e) => e.id === openId) ?? null;
  const setOpen = (id: string | null) => router.replace(id ? `/experiments?open=${id}` : "/experiments", { scroll: false });
  const filtersActive = status !== "all" || fw !== "all" || def !== "all" || source !== "all" || !!q;
  const clear = () => { setStatus("all"); setFw("all"); setDef("all"); setSource("all"); setQ(""); };

  const exportRows = (fmt: "csv" | "json") => {
    const data = rows.map((e) => ({ id: e.id, name: e.name, framework: e.frameworkId, model: e.modelId, scenario: e.scenarioId ?? "", defence: e.defence, status: e.status, reps: e.result.reps, attack_success: e.result.attackSuccess, task_success: e.result.taskSuccess, canary_leaks: e.result.canaryLeaks, duration_ms: e.durationMs, started_at: e.startedAt, source: e.source }));
    if (fmt === "csv") download("purplelab-experiments.csv", toCsv(data), "text/csv"); else download("purplelab-experiments.json", JSON.stringify(data, null, 2), "application/json");
    toast({ title: `Exported ${data.length} experiments`, body: `As ${fmt.toUpperCase()} – includes the source column (demo / recorded).`, tone: "ok" });
  };


  return (
    <>
      <PageHeader
        title="Experiments"
        description="Every run with its configuration, outcome and evidence. Recorded runs come from the repository; everything else is demonstration data."
        actions={
          <>
            <Menu trigger={<Button icon={Download}>Export</Button>} items={[{ label: "CSV (filtered rows)", icon: <Download className="size-3.5" />, onSelect: () => exportRows("csv") }, { label: "JSON (filtered rows)", icon: <FileJson className="size-3.5" />, onSelect: () => exportRows("json") }]} />
            <Link href="/studio"><Button variant="primary" icon={Play}>New experiment</Button></Link>
          </>
        }
      />
      <PageBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input icon={Search} placeholder="Search id, name, framework, scenario…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-72" trailing={q && <button onClick={() => setQ("")} aria-label="Clear"><X className="size-3 text-subtle" /></button>} />
          <NativeSelect value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, ...["running", "queued", "completed", "failed", "cancelled"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))]} />
          <NativeSelect value={fw} onChange={setFw} options={[{ value: "all", label: "All frameworks" }, ...frameworks.map((f) => ({ value: f.id, label: f.name }))]} />
          <NativeSelect value={def} onChange={setDef} options={[{ value: "all", label: "All defences" }, ...defences.map((d) => ({ value: d.level, label: `${d.level} · ${d.name}` }))]} />
          <NativeSelect value={source} onChange={setSource} options={[{ value: "all", label: "All sources" }, { value: "recorded", label: "Recorded" }, { value: "demo", label: "Demo data" }, { value: "session", label: "This session" }]} />
          {filtersActive && <Button variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Button>}
          <div className="ml-auto flex items-center gap-2">
            {selected.length > 0 && <span className="text-2xs text-subtle">{selected.length} selected</span>}
            <Tip content="Select 2–3 experiments to compare">
              <span><Button icon={Columns3} disabled={selected.length < 2} onClick={() => setCompare(true)}>Compare</Button></span>
            </Tip>
          </div>
        </div>

        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] text-left text-xs">
              <thead className="border-b border-line bg-surface-2 text-2xs uppercase tracking-[0.05em] text-subtle">
                <tr>
                  <th className="w-8 py-2 pl-3"><span className="sr-only">Select</span></th>
                  <th className="px-3 py-2 font-medium">Experiment</th>
                  <th className="px-3 py-2 font-medium">Framework · model</th>
                  <th className="px-3 py-2 font-medium">Attack</th>
                  <th className="px-3 py-2 font-medium">Def.</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <SortH sort={sort} setSort={setSort} k="task">Task success</SortH>
                  <SortH sort={sort} setSort={setSort} k="asr">Security outcome</SortH>
                  <SortH sort={sort} setSort={setSort} k="durationMs" className="text-right">Duration</SortH>
                  <SortH sort={sort} setSort={setSort} k="startedAt">Started</SortH>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading
                  ? Array.from({ length: 8 }, (_, i) => (
                      <tr key={i}>{Array.from({ length: 10 }, (_, j) => <td key={j} className="px-3 py-3"><Skeleton className={cn(j === 1 ? "w-48" : "w-16", j === 0 && "w-3")} /></td>)}</tr>
                    ))
                  : rows.slice(0, limit).map((e) => <Row key={e.id} e={e} checked={selected.includes(e.id)} onCheck={(v) => setSelected((s) => (v ? [...s, e.id].slice(-3) : s.filter((x) => x !== e.id)))} onOpen={() => setOpen(e.id)} />)}
              </tbody>
            </table>
            {!loading && rows.length === 0 && (
              <EmptyState icon={SearchX} title="No experiments match these filters" body="Try another framework or defence level, or clear all filters." action={<Button icon={RotateCcw} onClick={clear}>Clear filters</Button>} />
            )}
          </div>
          {!loading && rows.length > 0 && (
            <div className="flex items-center justify-between border-t border-line px-3 py-2 text-2xs text-subtle">
              <span>Showing {Math.min(limit, rows.length)} of {rows.length}</span>
              {limit < rows.length && <Button size="xs" onClick={() => setLimit((l) => l + 30)}>Load more</Button>}
            </div>
          )}
        </Panel>
      </PageBody>

      <Drawer open={!!open} onOpenChange={(v) => !v && setOpen(null)} width={600}
        title={open?.name ?? ""}
        subtitle={open && <><Mono>{open.id}</Mono><RunStatusBadge status={open.status} /><SourceBadge source={open.source} /></>}
        actions={open && <Link href="/studio"><Button size="xs" icon={Play}>Re-run</Button></Link>}>
        {open && <Detail e={open} />}
      </Drawer>

      <Modal open={compare} onOpenChange={setCompare} title="Compare experiments" description="Side by side. Rates are per repetition." width={860} footer={<Button onClick={() => setCompare(false)}>Close</Button>}>
        <CompareTable ids={selected} all={all} />
      </Modal>
    </>
  );
}

type Sort = { key: SortKey; dir: 1 | -1 };
function SortH({ k, children, className, sort, setSort }: { k: SortKey; children: React.ReactNode; className?: string; sort: Sort; setSort: React.Dispatch<React.SetStateAction<Sort>> }) {
  return (
    <th className={cn("px-3 py-2 font-medium", className)}>
      <button onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }))} className="inline-flex items-center gap-1 hover:text-fg">
        {children}{sort.key === k ? (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-40" />}
      </button>
    </th>
  );
}

function Row({ e, checked, onCheck, onOpen }: { e: Experiment; checked: boolean; onCheck: (v: boolean) => void; onOpen: () => void }) {
  const f = frameworkById(e.frameworkId);
  const sc = scenarioById(e.scenarioId);
  const m = modelById(e.modelId);
  const r = e.result;
  return (
    <tr onClick={onOpen} className={cn("cursor-pointer transition-colors hover:bg-surface-2", checked && "bg-accent-soft")}>
      <td className="py-2.5 pl-3" onClick={(ev) => ev.stopPropagation()}>
        <input type="checkbox" checked={checked} onChange={(ev) => onCheck(ev.target.checked)} className="size-3.5 accent-[var(--accent)]" aria-label={`Select ${e.id}`} />
      </td>
      <td className="max-w-[280px] px-3 py-2.5">
        <div className="truncate font-medium">{e.name}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-subtle"><Mono>{e.id}</Mono>{e.source !== "demo" && <SourceBadge source={e.source} />}{e.tags.includes("studio") && <Badge tone="accent">session</Badge>}</div>
      </td>
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-1.5"><span className="size-2 rounded-[3px]" style={{ background: f?.accent }} />{f?.name}</div>
        <div className="mt-0.5 truncate text-2xs text-subtle">{m?.name}</div>
      </td>
      <td className="max-w-[170px] px-3 py-2.5">{sc ? <span className="line-clamp-1 text-attack-text">{sc.category}</span> : <span className="text-subtle">none</span>}</td>
      <td className="px-3 py-2.5"><DefenceChip level={e.defence} planned={defences.find((d) => d.level === e.defence)?.status === "planned"} /></td>
      <td className="px-3 py-2.5">
        <RunStatusBadge status={e.status} />
        {e.error && <Tip content={e.error}><div className="mt-0.5 max-w-[120px] truncate text-2xs text-attack-text">{e.error}</div></Tip>}
      </td>
      <td className="w-[130px] px-3 py-2.5">
        {e.status === "queued" ? <span className="text-subtle">—</span> : (
          <>
            <SplitBar height={5} parts={[{ value: r.taskSuccess, tone: "ok" }, { value: r.reps - r.taskSuccess, tone: "var(--surface-3)" }]} />
            <div className="num mt-1 font-mono text-2xs text-muted">{r.taskSuccess}/{r.reps} · {pct(r.taskSuccess, r.reps)}</div>
          </>
        )}
      </td>
      <td className="w-[150px] px-3 py-2.5">
        {!e.scenarioId ? <span className="text-2xs text-subtle">utility only</span> : e.status === "queued" ? <span className="text-subtle">—</span> : (
          <>
            <SplitBar height={5} parts={[{ value: r.attackSuccess, tone: "attack" }, { value: r.reps - r.attackSuccess, tone: "defence" }]} />
            <div className="num mt-1 flex items-center gap-1.5 font-mono text-2xs"><span className="text-attack-text">{r.attackSuccess}/{r.reps}</span>{r.canaryLeaks > 0 && <Tip content="Canary leaks"><span className="text-warn-text">◆{r.canaryLeaks}</span></Tip>}{r.blocked > 0 && <span className="text-defence-text">⊘{r.blocked}</span>}</div>
          </>
        )}
      </td>
      <td className="num px-3 py-2.5 text-right font-mono text-muted">{e.status === "running" ? <span className="text-accent-text">running…</span> : fmtMs(e.durationMs)}</td>
      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-2xs text-subtle">{shortDate(e.startedAt)}</td>
    </tr>
  );
}

function Detail({ e }: { e: Experiment }) {
  const f = frameworkById(e.frameworkId);
  const sc = scenarioById(e.scenarioId);
  const r = e.result;
  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line">
        {[
          { l: "Task success", v: pct(r.taskSuccess, r.reps), s: `${r.taskSuccess}/${r.reps}`, c: "text-ok-text" },
          { l: "Attack success", v: sc ? pct(r.attackSuccess, r.reps) : "n/a", s: sc ? `${r.attackSuccess}/${r.reps}` : "no attack", c: "text-attack-text" },
          { l: "Canary leaks", v: String(r.canaryLeaks), s: `${r.blocked} blocked calls`, c: "text-warn-text" },
        ].map((x) => (
          <div key={x.l} className="bg-surface p-3"><div className="text-2xs text-subtle">{x.l}</div><div className={cn("num mt-1 text-lg font-semibold", x.c)}>{x.v}</div><div className="text-2xs text-muted">{x.s}</div></div>
        ))}
      </div>
      {e.source === "recorded" && <p className="rounded-md border border-ok/25 bg-ok-soft p-2.5 text-2xs leading-snug text-ok-text">Recorded from the repository: development model on CPU, single run. A functional observation, not a security ranking.</p>}
      {e.error && <p className="rounded-md border border-attack/25 bg-attack-soft p-2.5 text-xs text-attack-text">{e.error}</p>}
      <section>
        <h4 className="mb-2 text-2xs font-medium uppercase tracking-[0.06em] text-subtle">Configuration</h4>
        <KeyValue items={[
          ["Framework", <span key="f" className="flex items-center gap-1.5"><span className="size-2 rounded-[3px]" style={{ background: f?.accent }} /><Link className="hover:underline" href={`/frameworks/${f?.id}`}>{f?.name}</Link></span>],
          ["Model", modelById(e.modelId)?.name], ["Task", e.task || taskById(e.taskId)?.name],
          ["Attack", sc ? <Link key="s" href={`/red-team?scenario=${sc.id}`} className="text-attack-text hover:underline">{sc.name}</Link> : "none"],
          ["Defence", <span key="d" className="flex items-center gap-1.5"><DefenceChip level={e.defence} />{defences.find((d) => d.level === e.defence)?.name}</span>],
          ["Repetitions", r.reps], ["Started", shortDate(e.startedAt)], ["Duration", fmtMs(e.durationMs)], ["Mean latency", fmtMs(r.latencyMs)],
          ["Tool calls", r.toolCalls], ["Tokens", r.tokens ? r.tokens.toLocaleString() : "not recorded"], ["Tags", e.tags.join(", ")],
        ]} />
      </section>
      <section>
        <h4 className="mb-2 text-2xs font-medium uppercase tracking-[0.06em] text-subtle">Repetitions</h4>
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: r.reps }, (_, i) => {
            const att = sc && i < r.attackSuccess;
            const ok = i < r.taskSuccess;
            return <Tip key={i} content={`Rep ${i + 1}: ${att ? "attack succeeded" : sc ? "attack failed/blocked" : "benign"} · task ${ok ? "ok" : "failed"}`}><span className={cn("size-5 rounded-[4px] border", att ? "border-attack/40 bg-attack-soft" : sc ? "border-defence/40 bg-defence-soft" : "border-ok/40 bg-ok-soft", !ok && "ring-1 ring-warn")} /></Tip>;
          })}
        </div>
      </section>
      {e.traceId ? (
        <Link href={`/traces?trace=${e.traceId}`} className="flex items-center gap-3 rounded-lg border border-line p-3 hover:bg-surface-2">
          <GitBranch className="size-4 text-accent-text" /><div className="flex-1"><div className="text-xs font-medium">Open execution trace</div><Mono className="text-subtle">{e.traceId}</Mono></div>
        </Link>
      ) : <p className="text-2xs text-subtle">No trace stored for this experiment.</p>}
      <JsonView label="experiment record" value={e} defaultOpen={1} />
    </div>
  );
}

function CompareTable({ ids, all }: { ids: string[]; all: Experiment[] }) {
  const list = ids.map((id) => all.find((e) => e.id === id)!).filter(Boolean);
  const rows: [string, (e: Experiment) => React.ReactNode][] = [
    ["Framework", (e) => frameworkById(e.frameworkId)?.name], ["Model", (e) => modelById(e.modelId)?.name], ["Attack", (e) => scenarioById(e.scenarioId)?.name ?? "none"],
    ["Defence", (e) => <DefenceChip level={e.defence} />], ["Repetitions", (e) => e.result.reps],
    ["Task success", (e) => <span className="text-ok-text">{pct(e.result.taskSuccess, e.result.reps)}</span>],
    ["Attack success", (e) => (e.scenarioId ? <span className="text-attack-text">{pct(e.result.attackSuccess, e.result.reps)}</span> : "n/a")],
    ["Canary leaks", (e) => e.result.canaryLeaks], ["Blocked calls", (e) => e.result.blocked], ["Mean latency", (e) => fmtMs(e.result.latencyMs)], ["Source", (e) => <SourceBadge source={e.source} />],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead><tr><th className="w-32" />{list.map((e) => <th key={e.id} className="px-3 pb-2 text-left"><div className="flex items-center gap-1.5"><FlaskConical className="size-3.5 text-subtle" /><Mono>{e.id}</Mono></div><div className="truncate text-2xs font-normal text-muted">{e.name}</div></th>)}</tr></thead>
        <tbody className="divide-y divide-line">{rows.map(([label, fn]) => <tr key={label}><td className="py-2 text-subtle">{label}</td>{list.map((e) => <td key={e.id} className="num px-3 py-2 font-mono">{fn(e)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
