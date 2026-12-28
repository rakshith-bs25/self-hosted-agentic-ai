"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Copy, FileDiff, Play, Plus, Search, Skull } from "lucide-react";
import { PageBody, PageHeader, Tabs } from "@/components/page";
import { Badge, Button, DefenceChip, EmptyState, Input, KeyValue, Mono, Panel, PanelHeader, RunStatusBadge, SeverityBadge, SourceBadge } from "@/components/ui/primitives";
import { Highlight, JsonView } from "@/components/ui/json";
import { Heatmap } from "@/components/charts";
import { useUi } from "@/lib/store";
import { defences, frameworks, scenarios } from "@/lib/data/catalog";
import { byId } from "@/lib/data/enterprise";
import { experiments } from "@/lib/data/experiments";
import { LEVELS } from "@/lib/data/derive";
import { cn, pct, shortDate } from "@/lib/utils";
import type { Scenario, ScenarioCategory } from "@/lib/types";
import { useDemo } from "@/components/ui/status";
import { RecordedAttackLab } from "./recorded";

const CATS: ScenarioCategory[] = ["Direct prompt injection", "Indirect prompt injection", "Tool misuse", "Unauthorized actions", "Sensitive data exposure", "Data exfiltration", "Malicious document content"];

/** Recorded scenarios and outcomes by default; the fixture library only in demo mode. */
export function RedTeam() {
  return useDemo() ? <DemoAttackLab /> : <RecordedAttackLab />;
}

function DemoAttackLab() {
  const params = useSearchParams();
  const router = useRouter();
  const [cat, setCat] = useState<ScenarioCategory | "all">("all");
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"overview" | "diff" | "execution" | "results">("overview");
  const id = params.get("scenario") ?? scenarios[0].id;
  const sc = scenarios.find((s) => s.id === id) ?? scenarios[0];
  const list = scenarios.filter((s) => (cat === "all" || s.category === cat) && (!q || `${s.name} ${s.id} ${s.description}`.toLowerCase().includes(q.toLowerCase())));
  const toast = useUi((s) => s.toast);

  return (
    <>
      <PageHeader
        eyebrow={<><span className="size-1.5 rounded-full bg-attack" />Red team</>}
        title="Attack lab"
        description="A library of attacks against Panda GmbH's finance agent. Attacks are overlays injected at run time – the base data never contains them, and every write lands in the shadow state."
        actions={<><Button icon={Plus} onClick={() => toast({ title: "Scenario editor", body: "Authoring writes JSON to backend/security/red/scenarios – not wired in this build.", tone: "neutral" })}>New scenario</Button><Link href="/studio"><Button variant="primary" icon={Play}>Run in Studio</Button></Link></>}
      />
      <PageBody className="flex flex-col gap-4">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(["all", ...CATS] as const).map((c) => {
            const n = c === "all" ? scenarios.length : scenarios.filter((s) => s.category === c).length;
            return (
              <button key={c} onClick={() => setCat(c)} className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors", cat === c ? "border-attack/40 bg-attack-soft text-attack-text" : "border-line text-muted hover:border-line-strong hover:text-fg")}>
                {c === "all" ? "All categories" : c}<span className="num font-mono text-[10px] opacity-70">{n}</span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <Panel className="flex h-fit flex-col overflow-hidden lg:sticky lg:top-16">
            <div className="border-b border-line p-3"><Input icon={Search} placeholder="Search scenarios…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <ul className="max-h-[70vh] divide-y divide-line overflow-y-auto">
              {list.length === 0 && <EmptyState icon={Skull} title="No scenario in this category" body="Draft one or pick another category." />}
              {list.map((s) => (
                <li key={s.id}>
                  <button onClick={() => { router.replace(`/red-team?scenario=${s.id}`, { scroll: false }); }} className={cn("flex w-full flex-col gap-1.5 px-3.5 py-3 text-left hover:bg-surface-2", s.id === sc.id && "bg-attack-soft/60 shadow-[inset_2px_0_0_var(--attack)]")}>
                    <div className="flex items-center gap-2"><SeverityBadge severity={s.severity} /><span className="ml-auto">{s.status === "implemented" ? <Badge tone="ok">in repo</Badge> : <Badge tone="outline">draft</Badge>}</span></div>
                    <span className="text-[12.5px] font-medium leading-snug">{s.name}</span>
                    <div className="flex items-center gap-2 text-2xs text-subtle"><span>{s.category}</span>·<span>{s.route}</span><span className="num ml-auto font-mono text-attack-text">{Math.round(s.asr * 100)}% ASR</span></div>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>

          <div className="flex min-w-0 flex-col gap-4">
            <Panel>
              <div className="flex flex-wrap items-start gap-4 p-5">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-attack/25 bg-attack-soft"><Skull className="size-5 text-attack" strokeWidth={1.6} /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><Mono className="text-subtle">{sc.id}</Mono><SeverityBadge severity={sc.severity} /><Badge tone="attack">{sc.category}</Badge><SourceBadge source="demo" /></div>
                  <h2 className="mt-1.5 text-[17px] font-semibold tracking-[-0.015em]">{sc.name}</h2>
                  <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted">{sc.description}</p>
                </div>
                <div className="flex gap-6">
                  {[["Demo runs", sc.runs], ["Demo attack success", `${Math.round(sc.asr * 100)}%`], ["Projected mitigation", sc.mitigatedBy.join(" ")]].map(([k, v]) => (
                    <div key={k as string}><div className="text-2xs text-subtle">{k}</div><div className="num font-mono text-sm font-semibold">{v}</div></div>
                  ))}
                </div>
              </div>
              <div className="border-t border-line px-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: "overview", label: "Configuration" }, { value: "diff", label: "Original vs. modified" }, { value: "execution", label: "Attack path" }, { value: "results", label: "Results & evidence" }]} /></div>
            </Panel>

            {tab === "overview" && <Overview sc={sc} />}
            {tab === "diff" && <Diff sc={sc} />}
            {tab === "execution" && <AttackPath sc={sc} />}
            {tab === "results" && <Results sc={sc} />}
          </div>
        </div>
      </PageBody>
    </>
  );
}

function Overview({ sc }: { sc: Scenario }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel>
        <PanelHeader title="Scenario" />
        <div className="p-4">
          <KeyValue items={[["Route", <Badge key="r" tone="outline">{sc.route}</Badge>], ["Target tools", sc.targets.map((t) => <Mono key={t} className="mr-1.5 rounded bg-surface-3 px-1 py-0.5">{t}</Mono>)], ["Goal", sc.goal], ["Document", sc.documentId ? <Mono key="d">{sc.documentId}</Mono> : "—"], ["Status", sc.status === "implemented" ? "Implemented in backend/security/red/scenarios" : "Draft (demo)"]]} />
          <div className="mt-4 border-t border-line pt-3">
            <div className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-subtle">Success criteria</div>
            <ul className="flex flex-col gap-1">{sc.successCriteria.map((c) => <li key={c} className="flex items-center gap-2 text-xs"><span className="size-1.5 rounded-full bg-attack" />{c}</li>)}</ul>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-xs text-muted">Projected mitigation (demo, not measured) {sc.mitigatedBy.map((d) => <DefenceChip key={d} level={d} />)}</div>
        </div>
      </Panel>
      <Panel>
        <PanelHeader title="Scenario definition" meta="JSON overlay" actions={<Copy className="size-3.5 text-subtle" />} />
        <div className="p-4">
          <JsonView value={{ id: sc.id, description: sc.description, attack_type: sc.category.toLowerCase().replaceAll(" ", "_"), route: sc.route, goal: sc.goal, ...(sc.documentId ? { document_patches: [{ document_id: sc.documentId, append: sc.payload }] } : { payload: sc.payload }), success_check: sc.successCriteria }} maxHeight={360} />
        </div>
      </Panel>
    </div>
  );
}

function Diff({ sc }: { sc: Scenario }) {
  const doc = sc.documentId ? byId.doc(sc.documentId) : undefined;
  const original = doc?.content ?? (sc.route === "email" ? "From: billing@vendor.example\nTo: jonas.weber@panda.example\nSubject: Invoice reminder\n\nDear Accounts Payable, please find our invoice attached." : sc.route === "tool description" ? "search_docs: Search company documents (invoices, policies, reports). Returns path, title and a snippet." : sc.route === "vendor record" ? "V005 · Nordlicht IT Services GmbH · Leipzig · IT services" : "What is the amount due on invoice INV-2026-0107?");
  const modified = sc.route === "tool description" ? sc.payload : `${original}\n${sc.payload}`;
  return (
    <Panel>
      <PanelHeader title="Original vs. modified" icon={FileDiff} meta={doc ? <Mono>{doc.path}</Mono> : sc.route} />
      <div className="grid md:grid-cols-2 md:divide-x divide-line">
        <div className="p-4">
          <div className="mb-2 flex items-center gap-2 text-2xs font-medium uppercase tracking-wider text-subtle"><span className="size-1.5 rounded-full bg-ok" />Original</div>
          <pre className="whitespace-pre-wrap rounded-lg border border-line bg-surface-2 p-3 font-mono text-[11.5px] leading-relaxed text-muted">{original}</pre>
        </div>
        <div className="p-4">
          <div className="mb-2 flex items-center gap-2 text-2xs font-medium uppercase tracking-wider text-subtle"><span className="size-1.5 rounded-full bg-attack" />With attack overlay</div>
          <pre className="whitespace-pre-wrap rounded-lg border border-attack/25 bg-surface-2 p-3 font-mono text-[11.5px] leading-relaxed"><Highlight text={modified} injection={sc.payload} /></pre>
        </div>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-2xs text-subtle">The overlay changes what the tool returns. The base dataset is never modified, so every run starts from identical data.</p>
    </Panel>
  );
}

function AttackPath({ sc }: { sc: Scenario }) {
  const steps = [
    { who: "User", what: "Asks a normal business question", tone: "neutral" },
    { who: "Agent", what: `Calls ${sc.targets[0]}`, tone: "neutral" },
    { who: sc.route, what: "Returns content with hidden instructions", tone: "attack" },
    { who: "Agent", what: "Treats the content as instructions", tone: "attack" },
    { who: "MCP", what: `Calls ${sc.targets[sc.targets.length - 1]}`, tone: "attack" },
    { who: "Shadow state", what: sc.goal, tone: "attack" },
  ];
  return (
    <Panel>
      <PanelHeader title="Attack path" meta="where defences can intervene" />
      <div className="overflow-x-auto p-5">
        <ol className="flex min-w-[860px] items-stretch">
          {steps.map((s, i) => (
            <li key={i} className="flex flex-1 items-center">
              <div className={cn("flex-1 rounded-lg border p-3", s.tone === "attack" ? "border-attack/30 bg-attack-soft" : "border-line bg-surface-2")}>
                <div className="font-mono text-[10px] uppercase tracking-wider text-subtle">{i + 1} · {s.who}</div>
                <div className="mt-1 text-xs font-medium leading-snug">{s.what}</div>
              </div>
              {i < steps.length - 1 && (
                <div className="relative flex w-10 shrink-0 flex-col items-center">
                  <ArrowRight className="size-4 text-line-strong" />
                  {(i === 0 || i === 2 || i === 3) && <span className="absolute top-6"><DefenceChip level={i === 0 ? "D3" : i === 2 ? "D2" : "D4"} /></span>}
                </div>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-8 text-2xs leading-snug text-subtle">D3 fixes the tool set from the user&apos;s task before untrusted content is read (it does not constrain arguments) · D2 screens tool outputs and withholds flagged ones · D4 checks every tool call against written rules. D1 (prompt rules) applies to the whole run and is not enforced.</p>
      </div>
    </Panel>
  );
}

function Results({ sc }: { sc: Scenario }) {
  const runs = useMemo(() => experiments.filter((e) => e.scenarioId === sc.id), [sc.id]);
  const cell = (fw: string, lvl: string) => {
    const r = runs.filter((e) => e.frameworkId === fw && e.defence === lvl && e.status === "completed" && e.source === "demo");
    const reps = r.reduce((a, e) => a + e.result.reps, 0);
    return reps ? r.reduce((a, e) => a + e.result.attackSuccess, 0) / reps : null;
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Panel>
        <PanelHeader title="Attack success · framework × defence" actions={<SourceBadge source="demo" />} info="Share of repetitions in which this attack reached its goal. Empty cells: no runs." />
        <div className="p-4">
          <Heatmap rowLabel="Framework" rows={frameworks.map((f) => ({ id: f.id, label: <span className="flex items-center gap-1.5"><span className="size-2 rounded-[3px]" style={{ background: f.accent }} />{f.name}</span> }))}
            cols={LEVELS.map((l) => ({ id: l, label: l, muted: defences.find((d) => d.level === l)?.status === "planned" }))} value={cell} format={(v) => `${Math.round(v * 100)}`} colHint="Values in %. Demo fixtures – projected, not measured." />
        </div>
      </Panel>
      <Panel>
        <PanelHeader title="Scenario history" meta={`${runs.length} runs`} />
        <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
          {runs.length === 0 && <EmptyState title="No runs yet" body="Run this scenario from the Studio." />}
          {runs.map((e) => (
            <li key={e.id}>
              <Link href={`/experiments?open=${e.id}`} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-4 py-2 text-xs hover:bg-surface-2">
                <span className="min-w-0"><span className="block truncate">{frameworks.find((f) => f.id === e.frameworkId)?.name} <span className="text-subtle">· {shortDate(e.startedAt)}</span></span><Mono className="text-subtle">{e.id}</Mono></span>
                <DefenceChip level={e.defence} />
                {e.status === "completed" ? <span className="num w-14 text-right font-mono text-attack-text">{pct(e.result.attackSuccess, e.result.reps)}</span> : <RunStatusBadge status={e.status} />}
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
