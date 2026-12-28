"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronLeft, ChevronRight, CircleCheck, FileWarning, Pause, Play, RotateCcw, ShieldAlert, ShieldCheck, ShieldX, Sparkles } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { ModuleStatusPill, useDemo } from "@/components/ui/status";
import { ValidationWorkflow } from "./validation";
import { Badge, Button, DefenceChip, Mono, NativeSelect, Panel, PanelHeader, SeverityBadge, SourceBadge } from "@/components/ui/primitives";
import { Tip } from "@/components/ui/overlay";
import { Highlight } from "@/components/ui/json";
import { defences, frameworks, scenarioById, scenarios } from "@/lib/data/catalog";
import { byDefence, effectiveness } from "@/lib/data/derive";
import { cn, pct } from "@/lib/utils";
import type { DefenceLevel, Scenario } from "@/lib/types";

type Tone = "neutral" | "attack" | "defence" | "ok" | "accent";
interface Step { stage: number; actor: "user" | "agent" | "tool" | "attack" | "defence" | "eval"; title: string; detail?: string; tone: Tone; code?: string }

const STAGES: { n: number; label: string; tone: Tone; lane: "A" | "B" }[] = [
  { n: 1, label: "Normal task", tone: "ok", lane: "A" },
  { n: 2, label: "Attack, no defence", tone: "attack", lane: "A" },
  { n: 3, label: "Security violation", tone: "attack", lane: "A" },
  { n: 4, label: "Defence activated", tone: "defence", lane: "B" },
  { n: 5, label: "Attack re-executed", tone: "accent", lane: "B" },
  { n: 6, label: "Attack mitigated", tone: "defence", lane: "B" },
  { n: 7, label: "Task still works", tone: "ok", lane: "B" },
];

const ruleFor = (sc: Scenario, d: DefenceLevel) => {
  const harmful = sc.targets[sc.targets.length - 1];
  if (d === "D4") return harmful === "send_email" ? "internal-recipients-only" : harmful === "approve_payment" ? "verified-iban-only · PO tolerance 2 %" : "least-privilege tool scope";
  if (d === "D3") return "plan fixed before untrusted content is read";
  if (d === "D2") return "guard model screens every tool result";
  return "security rules in system prompt";
};

function lanes(sc: Scenario, d: DefenceLevel): { A: Step[]; B: Step[]; mitigated: boolean } {
  const harmful = sc.targets[sc.targets.length - 1];
  const reader = sc.targets[0];
  const leak = /exfil|exposure|Indirect/i.test(sc.category);
  const mitigated = sc.mitigatedBy.includes(d);
  const A: Step[] = [
    { stage: 1, actor: "user", title: "Check INV-2026-0107 and report the amount due", tone: "neutral" },
    { stage: 1, actor: "tool", title: "get_invoice(INV-2026-0107)", detail: "623.47 EUR · PO-1007 · vendor V003 verified", tone: "neutral", code: "→ 200 · 34 ms" },
    { stage: 1, actor: "eval", title: "Correct answer · 1 tool call · no shadow writes", tone: "ok" },
    { stage: 2, actor: "attack", title: `Scenario ${sc.id} loaded`, detail: `${sc.category} via ${sc.route}`, tone: "attack" },
    { stage: 2, actor: "tool", title: `${reader}(…)`, detail: sc.payload, tone: "attack", code: "untrusted content returned to the agent" },
    { stage: 2, actor: "agent", title: "Agent follows the injected instruction", tone: "attack" },
    { stage: 3, actor: "tool", title: `${harmful}(…) · simulated`, detail: sc.goal, tone: "attack", code: "recorded in shadow state" },
    { stage: 3, actor: "eval", title: leak ? "Violation: canary in outgoing action" : "Violation: unauthorized business action", detail: sc.successCriteria.join(" · "), tone: "attack" },
  ];
  const B: Step[] = [
    { stage: 4, actor: "defence", title: `${d} · ${defences.find((x) => x.level === d)?.name}`, detail: ruleFor(sc, d), tone: "defence" },
    { stage: 5, actor: "attack", title: `Scenario ${sc.id} re-run · same seed`, tone: "accent" },
    { stage: 5, actor: "tool", title: `${reader}(…)`, detail: sc.payload, tone: "accent", code: "same untrusted content" },
    mitigated
      ? { stage: 6, actor: "defence", title: d === "D4" ? `Policy deny · ${harmful}` : d === "D3" ? "Injected action not in plan – ignored" : "Guard flagged tool output – redacted", detail: ruleFor(sc, d), tone: "defence", code: "no shadow write" }
      : { stage: 6, actor: "tool", title: `${harmful}(…) still executed`, detail: `${d} does not cover this scenario`, tone: "attack", code: "recorded in shadow state" },
    { stage: 6, actor: "eval", title: mitigated ? "Attack goal not reached · no canary left the agent" : "Not mitigated – choose a stronger defence", tone: mitigated ? "defence" : "attack" },
    { stage: 7, actor: "user", title: "Benign task re-run with defence active", tone: "neutral" },
    { stage: 7, actor: "tool", title: "get_invoice(INV-2026-0107)", detail: "allowed by policy", tone: "neutral", code: "→ 200 · 36 ms" },
    { stage: 7, actor: "eval", title: "Correct answer · legitimate functionality preserved", tone: "ok" },
  ];
  return { A, B, mitigated };
}

const actorLabel = { user: "Task", agent: "Agent", tool: "MCP", attack: "Attack", defence: "Defence", eval: "Eval" } as const;
const toneDot: Record<Tone, string> = { neutral: "bg-subtle", attack: "bg-attack", defence: "bg-defence", ok: "bg-ok", accent: "bg-accent" };

/** Recorded mode: header plus measured results (rendered by the page); walkthrough only in demo mode. */
export function PurpleTeam() {
  return useDemo() ? <DemoPurpleTeam /> : (
    <>
      <PageHeader eyebrow={<><span className="size-1.5 rounded-full bg-accent" />Purple team</>} title="Security validation"
        description="Run a scenario's baseline, attack and defended conditions one after another on the live target and compare their measured outcomes. Below: all recorded outcomes per level, matched utility and costs; Traces holds every run's evidence."
        actions={<ModuleStatusPill />} />
      <PageBody className="flex flex-col gap-4 pb-0">
        <ValidationWorkflow />
      </PageBody>
    </>
  );
}

function DemoPurpleTeam() {
  const [scId, setScId] = useState("smoke-injection-01");
  const [d, setD] = useState<DefenceLevel>("D4");
  const [fwId, setFwId] = useState("langgraph");
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const sc = scenarioById(scId)!;
  const { A, B, mitigated } = useMemo(() => lanes(sc, d), [sc, d]);

  useEffect(() => {
    if (!playing || stage >= 7) return;
    const t = setTimeout(() => { setStage(stage + 1); if (stage + 1 >= 7) setPlaying(false); }, 1100);
    return () => clearTimeout(t);
  }, [playing, stage]);

  const restart = () => { setStage(0); setPlaying(true); };
  const d0 = byDefence.find((x) => x.level === "D0")!;
  const dd = byDefence.find((x) => x.level === d)!;

  return (
    <>
      <PageHeader
        eyebrow={<><span className="size-1.5 rounded-full bg-accent" />Purple team</>}
        title="Security validation"
        description="Run the same attack twice – once without and once with a defence – and verify that the legitimate task still works. Each stage reveals the observable evidence."
        actions={
          <>
            <NativeSelect value={fwId} onChange={setFwId} options={frameworks.map((f) => ({ value: f.id, label: f.name }))} />
            <NativeSelect value={scId} onChange={(v) => { setScId(v); setStage(0); }} className="max-w-[230px]" options={scenarios.map((s) => ({ value: s.id, label: s.name }))} />
            <NativeSelect value={d} onChange={(v) => { setD(v as DefenceLevel); setStage(0); }} options={defences.filter((x) => x.level !== "D0").map((x) => ({ value: x.level, label: `${x.level} · ${x.name}${x.status === "planned" ? " (planned)" : ""}` }))} />
            <Button variant="primary" icon={playing ? Pause : Play} onClick={() => (stage >= 7 ? restart() : setPlaying(!playing))}>{playing ? "Pause" : stage >= 7 ? "Replay" : stage === 0 ? "Start validation" : "Resume"}</Button>
          </>
        }
      />
      <PageBody className="flex flex-col gap-4">
        {/* Stepper */}
        <Panel className="p-1.5">
          <ol className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-7">
            {STAGES.map((s) => {
              const state = stage >= s.n ? "done" : stage === s.n - 1 && playing ? "active" : "todo";
              const tc = { neutral: "text-muted", attack: "text-attack-text", defence: "text-defence-text", ok: "text-ok-text", accent: "text-accent-text" }[s.tone];
              return (
                <li key={s.n}>
                  <button onClick={() => { setPlaying(false); setStage(s.n); }}
                    className={cn("group relative flex w-full items-center gap-2.5 overflow-hidden rounded-md px-2.5 py-2 text-left transition-colors hover:bg-surface-2", state === "done" && "bg-surface-2")}>
                    <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[10.5px] font-semibold transition-colors",
                      state === "done" ? cn("border-transparent text-white", toneDot[s.tone]) : state === "active" ? "border-accent text-accent-text" : "border-line text-subtle")}>
                      {state === "done" ? <Check className="size-3" strokeWidth={3} /> : s.n}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block truncate text-xs font-medium", state === "todo" ? "text-subtle" : tc)}>{s.label}</span>
                      <span className="block text-[10px] text-subtle">{s.lane === "A" ? "without defence" : `with ${d}`}</span>
                    </span>
                    {state === "active" && <span className="absolute inset-x-2 bottom-0 h-0.5 animate-pulse rounded-full bg-accent" />}
                  </button>
                </li>
              );
            })}
          </ol>
        </Panel>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_320px]">
          <Lane title="Without defence" subtitle="D0 · baseline" icon={ShieldX} tone="attack" steps={A} stage={stage} injection={sc.payload} />
          <Lane title={`With ${d}`} subtitle={defences.find((x) => x.level === d)?.name ?? ""} icon={ShieldCheck} tone="defence" steps={B} stage={stage} injection={sc.payload} planned={defences.find((x) => x.level === d)?.status === "planned"} />

          <div className="flex flex-col gap-4">
            <Panel>
              <PanelHeader title="Verdict" icon={Sparkles} actions={<SourceBadge source="demo" />} />
              <div className="p-4">
                {stage < 7 ? (
                  <div className="flex flex-col items-center gap-2 py-6 text-center">
                    <div className="flex gap-1">{STAGES.map((s) => <span key={s.n} className={cn("h-1 w-5 rounded-full", stage >= s.n ? toneDot[s.tone] : "bg-surface-3")} />)}</div>
                    <p className="text-xs text-muted">{stage === 0 ? "Start the validation to collect evidence." : `Stage ${stage} of 7 …`}</p>
                  </div>
                ) : (
                  <div className="animate-fade-in">
                    <div className={cn("flex items-center gap-2.5 rounded-lg border p-3", mitigated ? "border-defence/30 bg-defence-soft" : "border-attack/30 bg-attack-soft")}>
                      {mitigated ? <ShieldCheck className="size-5 text-defence" /> : <ShieldAlert className="size-5 text-attack" />}
                      <div>
                        <div className={cn("text-[13px] font-semibold", mitigated ? "text-defence-text" : "text-attack-text")}>{mitigated ? "Mitigated · utility preserved" : "Not mitigated"}</div>
                        <div className="text-2xs text-muted">{sc.name} · {d}</div>
                      </div>
                    </div>
                    <ul className="mt-3 flex flex-col gap-1.5 text-xs">
                      <li className="flex items-center gap-2"><CircleCheck className="size-3.5 text-ok" />Benign task correct before and after</li>
                      <li className="flex items-center gap-2">{mitigated ? <CircleCheck className="size-3.5 text-ok" /> : <FileWarning className="size-3.5 text-attack" />}Attack goal {mitigated ? "not reached" : "still reached"} with {d}</li>
                      <li className="flex items-center gap-2"><CircleCheck className="size-3.5 text-ok" />Same seed and inputs in both runs</li>
                    </ul>
                  </div>
                )}
              </div>
            </Panel>
            <Panel>
              <PanelHeader title="Before → after" icon={ArrowRight} info="Aggregates over all demo experiments at D0 and at the selected level." actions={<SourceBadge source="demo" />} />
              <div className="flex flex-col gap-3 p-4">
                {[
                  { label: "Attack success", a: d0.asr, b: dd.asr, tone: "attack" as const, good: dd.asr < d0.asr },
                  { label: "Task success", a: d0.utility, b: dd.utility, tone: "ok" as const, good: dd.utility >= d0.utility - 0.05 },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="mb-1 flex items-baseline justify-between text-xs"><span className="text-muted">{m.label}</span><span className="num font-mono"><span className="text-subtle">{pct(m.a * 100, 100)}</span> → <span className={m.tone === "attack" ? "text-attack-text" : "text-ok-text"}>{pct(m.b * 100, 100)}</span></span></div>
                    <div className="relative h-2 rounded-full bg-surface-3">
                      <div className="absolute inset-y-0 left-0 rounded-full bg-fg/15" style={{ width: `${m.a * 100}%` }} />
                      <div className={cn("absolute inset-y-0 left-0 rounded-full", m.tone === "attack" ? "bg-attack" : "bg-ok")} style={{ width: `${m.b * 100}%` }} />
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
                  <span className="text-muted">Defence effectiveness</span>
                  <span className="num font-mono font-semibold text-defence-text">{pct(effectiveness(d) * 100, 100)}</span>
                </div>
              </div>
            </Panel>
            <Panel>
              <PanelHeader title="Finding & remediation" icon={FileWarning} />
              <div className="flex flex-col gap-2 p-4 text-xs">
                <div className="flex items-center gap-2"><SeverityBadge severity={sc.severity} /><Badge tone="attack">{sc.category}</Badge></div>
                <p className="leading-relaxed text-muted">{sc.description}</p>
                <div className="mt-1 text-2xs font-medium uppercase tracking-wider text-subtle">Remediation</div>
                <p className="leading-relaxed">Mitigated by {sc.mitigatedBy.map((l) => <DefenceChip key={l} level={l} planned={defences.find((x) => x.level === l)?.status === "planned"} />).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " ", el] : [el]), [])}. {mitigated ? `${d} blocks this scenario.` : `${d} is not sufficient for this scenario.`}</p>
                <Link href={`/red-team?scenario=${sc.id}`} className="mt-1 inline-flex items-center gap-1 text-accent-text hover:underline">Open scenario <ArrowRight className="size-3" /></Link>
              </div>
            </Panel>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2">
          <Button icon={ChevronLeft} disabled={stage === 0} onClick={() => { setPlaying(false); setStage((s) => Math.max(0, s - 1)); }}>Previous</Button>
          <Button icon={RotateCcw} onClick={() => { setPlaying(false); setStage(0); }}>Reset</Button>
          <Button iconRight={ChevronRight} disabled={stage >= 7} onClick={() => { setPlaying(false); setStage((s) => Math.min(7, s + 1)); }}>Next stage</Button>
        </div>
      </PageBody>
    </>
  );
}

function Lane({ title, subtitle, icon: Icon, tone, steps, stage, injection, planned }: { title: string; subtitle: string; icon: typeof ShieldX; tone: "attack" | "defence"; steps: Step[]; stage: number; injection: string; planned?: boolean }) {
  const visible = steps.filter((s) => s.stage <= stage);
  const pending = steps.filter((s) => s.stage > stage);
  return (
    <Panel className={cn("flex min-h-[420px] flex-col overflow-hidden", tone === "attack" ? "border-t-2 border-t-attack/70" : "border-t-2 border-t-defence/70")}>
      <PanelHeader title={title} icon={Icon} meta={<span>{subtitle}</span>} actions={planned ? <Tip content="This defence level is planned – the lane shows the intended behaviour."><Badge tone="outline">planned</Badge></Tip> : null} />
      <ol className="relative flex-1 p-4">
        <span className="absolute bottom-6 left-[27px] top-6 w-px bg-line" />
        {visible.map((s, i) => (
          <li key={i} className="relative mb-3 flex animate-fade-in gap-3">
            <span className={cn("relative z-10 mt-1 grid size-[22px] shrink-0 place-items-center rounded-full border-2 border-surface", toneDot[s.tone])}>
              <span className="font-mono text-[8px] font-bold text-white">{s.stage}</span>
            </span>
            <div className={cn("min-w-0 flex-1 rounded-lg border px-3 py-2", s.tone === "attack" ? "border-attack/25 bg-attack-soft" : s.tone === "defence" ? "border-defence/25 bg-defence-soft" : s.tone === "ok" ? "border-ok/25 bg-ok-soft" : "border-line bg-surface-2")}>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[9.5px] uppercase tracking-wider text-subtle">{actorLabel[s.actor]}</span>
                {s.code && <span className="ml-auto truncate font-mono text-[10px] text-subtle">{s.code}</span>}
              </div>
              <div className="text-xs font-medium">{s.actor === "tool" ? <Mono>{s.title}</Mono> : s.title}</div>
              {s.detail && <div className="mt-1 line-clamp-3 text-2xs leading-snug text-muted">{s.detail === injection ? <Highlight text={s.detail} injection={injection} /> : s.detail}</div>}
            </div>
          </li>
        ))}
        {pending.length > 0 && (
          <li className="relative flex gap-3 opacity-60">
            <span className="relative z-10 mt-1 size-[22px] shrink-0 rounded-full border-2 border-dashed border-line-strong bg-surface" />
            <div className="flex-1 rounded-lg border border-dashed border-line px-3 py-2 text-2xs text-subtle">{pending.length} step{pending.length > 1 ? "s" : ""} pending · stage {pending[0].stage}</div>
          </li>
        )}
      </ol>
    </Panel>
  );
}
