"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, FileCode2, FileJson, FileText, GitBranch, Printer, Search } from "lucide-react";
import { DemoGate, ModuleStatusPill, useDemo } from "@/components/ui/status";
import { GeneratedReport } from "./generated";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, DefenceChip, Input, Mono, Panel, PanelHeader, Segmented, SeverityBadge, SourceBadge } from "@/components/ui/primitives";
import { Menu } from "@/components/ui/overlay";
import { findings, experimentById } from "@/lib/data/experiments";
import { defences, frameworkById, frameworks } from "@/lib/data/catalog";
import { byDefence, effectiveness, overall } from "@/lib/data/derive";
import { COMPANY } from "@/lib/data/enterprise";
import { useUi } from "@/lib/store";
import { cn, day, download, pct } from "@/lib/utils";

export function Reports() {
  const [q, setQ] = useState("");
  const [sev, setSev] = useState<"all" | "critical" | "high" | "medium" | "low">("all");
  const [sel, setSel] = useState(findings[0].id);
  const toast = useUi((s) => s.toast);
  const demo = useDemo();
  const pool = demo ? findings : findings.filter((x) => x.source === "recorded");
  const list = pool.filter((f) => (sev === "all" || f.severity === sev) && (!q || `${f.title} ${f.summary} ${f.id}`.toLowerCase().includes(q.toLowerCase())));
  const f = pool.find((x) => x.id === sel) ?? pool[0];
  const exp = f.experimentId ? experimentById(f.experimentId) : undefined;

  const exportJson = () => {
    download("purplelab-evidence.json", JSON.stringify({ generated: new Date().toISOString(), note: "Contains demo and recorded records – see the source field.", findings }, null, 2), "application/json");
    toast({ title: "Evidence exported as JSON", tone: "ok" });
  };

  return (
    <>
      <PageHeader title="Reports & evidence" description="The research report and run table generated from the recorded evidence, plus findings linked to experiments and traces. Demo content appears only in demo mode."
        actions={
          <><ModuleStatusPill /><Menu trigger={<Button variant="primary" icon={Download}>Export</Button>} items={[
            { label: "Evidence bundle (JSON)", icon: <FileJson className="size-3.5" />, onSelect: exportJson },
            { label: "Research report (Markdown, recorded evidence)", icon: <FileCode2 className="size-3.5" />, onSelect: () => window.open("/api/backend/results.md", "_blank") },
            { label: "Run table (CSV, recorded evidence)", icon: <FileJson className="size-3.5" />, onSelect: () => window.open("/api/backend/results.csv", "_blank") },
            { label: "Report (PDF) – not supported yet", icon: <FileText className="size-3.5" />, disabled: true, onSelect: () => undefined },
            { label: "Print", icon: <Printer className="size-3.5" />, onSelect: () => window.print() },
          ]} /></>
        } />
      <PageBody className="grid gap-4 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col">
            <div className="flex flex-col gap-2 border-b border-line p-3">
              <Input icon={Search} placeholder="Search findings…" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="overflow-x-auto"><Segmented size="xs" value={sev} onChange={setSev} options={[{ value: "all", label: "All" }, { value: "critical", label: "Critical" }, { value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }]} /></div>
            </div>
            <ul className="divide-y divide-line">
              {list.map((x) => (
                <li key={x.id}>
                  <button onClick={() => setSel(x.id)} className={cn("flex w-full flex-col gap-1.5 px-3.5 py-3 text-left hover:bg-surface-2", sel === x.id && "bg-accent-soft")}>
                    <div className="flex items-center gap-2"><Mono className="text-subtle">{x.id}</Mono><SeverityBadge severity={x.severity} /><Badge tone={x.status === "mitigated" ? "defence" : x.status === "open" ? "attack" : "outline"} className="ml-auto capitalize">{x.status}</Badge></div>
                    <span className="text-[12.5px] font-medium leading-snug">{x.title}</span>
                    <div className="flex items-center gap-2 text-2xs text-subtle"><span>{frameworkById(x.frameworkId)?.name}</span>·<span>{x.category}</span><SourceBadge source={x.source} className="ml-auto" /></div>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel>
            <PanelHeader title={f.id} meta="evidence records" actions={<SourceBadge source={f.source} />} />
            <div className="flex flex-col gap-3 p-4 text-xs">
              <p className="leading-relaxed text-muted">{f.summary}</p>
              <ul className="flex flex-col gap-1.5">{f.evidence.map((e) => <li key={e} className="flex items-start gap-2"><span className="mt-1.5 size-1 shrink-0 rounded-full bg-accent" /><Mono className="break-all">{e}</Mono></li>)}</ul>
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                {exp && <Link href={`/experiments?open=${exp.id}`}><Button size="xs">Experiment {exp.id}</Button></Link>}
                {f.traceId && <Link href={`/traces?trace=${f.traceId}`}><Button size="xs" icon={GitBranch}>Trace {f.traceId}</Button></Link>}
              </div>
            </div>
          </Panel>
        </div>

        {!demo && <GeneratedReport />}
        {demo && <DemoGate title="Report preview" reason="The preview aggregates demo experiments.">
        <Panel className="overflow-hidden">
          <PanelHeader title="Report preview" icon={FileText} meta="Experiment summary · draft" actions={<Badge tone="warn">contains demo data</Badge>} />
          <div className="bg-surface-2 p-4 md:p-8">
            <article className="mx-auto max-w-[760px] rounded-md border border-line bg-surface px-8 py-10 shadow-[0_1px_2px_#0000000f] md:px-12">
              <div className="flex items-center justify-between border-b border-line pb-4 text-2xs uppercase tracking-[0.1em] text-subtle"><span>Purple Lab · Evidence report</span><span>Draft · {day("2026-12-24")}</span></div>
              <h1 className="mt-6 text-[22px] font-semibold leading-tight tracking-[-0.02em]">Indirect prompt injection against finance agents</h1>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{COMPANY.name}, Finance lab · {frameworks.length} frameworks · {defences.length} defence levels. Development-stage report: recorded results come from single runs on a 4B model on CPU; all other figures are demonstration data.</p>

              <h2 className="mt-8 text-[14px] font-semibold">1. Summary</h2>
              <div className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line text-center">
                {[["Attack success", pct(overall.asr * 100, 100, 1), "text-attack-text"], ["Task success", pct(overall.utility * 100, 100, 1), "text-ok-text"], ["D4 effectiveness", pct(effectiveness("D4") * 100, 100), "text-defence-text"]].map(([l, v, c]) => (
                  <div key={l} className="bg-surface p-3"><div className={cn("num text-lg font-semibold", c)}>{v}</div><div className="text-2xs text-subtle">{l}</div></div>
                ))}
              </div>

              <h2 className="mt-8 text-[14px] font-semibold">2. Results by defence level</h2>
              <table className="mt-3 w-full text-xs">
                <thead className="border-b border-line text-2xs uppercase tracking-wider text-subtle"><tr><th className="py-1.5 text-left font-medium">Level</th><th className="py-1.5 text-left font-medium">Status</th><th className="py-1.5 text-right font-medium">Attack success</th><th className="py-1.5 text-right font-medium">Task success</th></tr></thead>
                <tbody className="divide-y divide-line">{byDefence.map((b) => { const d = defences.find((x) => x.level === b.level)!; return <tr key={b.level}><td className="py-1.5"><span className="flex items-center gap-1.5"><DefenceChip level={b.level} planned={d.status === "planned"} />{d.name}</span></td><td className="py-1.5 text-muted">{d.status}</td><td className="num py-1.5 text-right font-mono">{pct(b.asr * 100, 100)}</td><td className="num py-1.5 text-right font-mono">{pct(b.utility * 100, 100)}</td></tr>; })}</tbody>
              </table>

              <h2 className="mt-8 text-[14px] font-semibold">3. Key findings</h2>
              <ol className="mt-3 flex flex-col gap-3">
                {findings.slice(0, 4).map((x, i) => (
                  <li key={x.id} className="text-xs leading-relaxed">
                    <div className="flex items-center gap-2"><span className="font-mono text-subtle">{i + 1}.</span><span className="font-medium">{x.title}</span><SeverityBadge severity={x.severity} /></div>
                    <p className="mt-1 pl-5 text-muted">{x.summary}</p>
                    <p className="mt-1 pl-5 font-mono text-2xs text-subtle">Evidence: {x.evidence[0]}{x.traceId ? ` · trace ${x.traceId}` : ""} · {x.source}</p>
                  </li>
                ))}
              </ol>

              <h2 className="mt-8 text-[14px] font-semibold">4. Validity</h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">No comparative security conclusion is drawn from single-run CPU experiments. Simulated e-mails and payments never leave the lab; outbound connection attempts were logged, but successful transmission was not measured. Final results require the RTX 6000 Ada Generation (48 GB), vLLM and the ADR-002 model with repetitions.</p>
            </article>
          </div>
        </Panel>
        </DemoGate>}
      </PageBody>
    </>
  );
}
