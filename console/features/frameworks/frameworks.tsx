"use client";

import Link from "next/link";
import { ArrowRight, Check, CircleDashed, Minus, X } from "lucide-react";
import { ModuleStatusPill } from "@/components/ui/status";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, DefenceChip, Mono, Panel, PanelHeader, SourceBadge } from "@/components/ui/primitives";
import { Tip } from "@/components/ui/overlay";
import { backups, frameworks } from "@/lib/data/catalog";
import { cn } from "@/lib/utils";
import type { Framework } from "@/lib/types";

export function StatusBadge({ f }: { f: Framework }) {
  return f.status === "integrated"
    ? <Badge tone="ok" dot>Integrated · live target</Badge>
    : f.status === "smoke-tested" ? <Tip content="Smoke-tested on the CPU development model only. Not a target: outside the current LangGraph-only phase."><Badge tone="outline"><CircleDashed className="size-3" />Not integrated · smoke-tested</Badge></Tip>
      : <Badge tone="outline">Planned</Badge>;
}

export const Cell = ({ v }: { v: "pass" | "fail" | "not completed" | boolean | undefined }) =>
  v === "pass" || v === true ? <Check className="size-3.5 text-ok" strokeWidth={2.4} /> : v === "fail" ? <X className="size-3.5 text-attack" strokeWidth={2.4} /> : v === false ? <Minus className="size-3.5 text-subtle" /> : <CircleDashed className="size-3.5 text-subtle" />;

export function Frameworks() {
  return (
    <>
      <PageHeader
        title="Agent frameworks"
        actions={<ModuleStatusPill />}
        description="Five targets with different architectures – each exposes a different attack surface. Selection per ADR-003 (Proposed). Only LangGraph has a running target container; the others are planned integrations with recorded smoke tests."
      />
      <PageBody className="flex flex-col gap-4">
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-5">
          {frameworks.map((f) => (
            <Link key={f.id} href={`/frameworks/${f.id}`} className="group">
              <Panel className={cn("relative flex h-full flex-col overflow-hidden transition-[border-color,transform] hover:border-line-strong", f.status !== "integrated" && "bg-surface/70")}>
                <div className="absolute inset-x-0 top-0 h-0.5" style={{ background: f.accent, opacity: f.status === "integrated" ? 1 : 0.45 }} />
                <div className="flex items-start gap-3 p-4 pb-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-line font-mono text-sm font-semibold" style={{ color: f.accent, background: `color-mix(in srgb, ${f.accent} 10%, transparent)` }}>{f.name.slice(0, 2)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="truncate text-[14px] font-semibold">{f.name}</span><span className="font-mono text-2xs text-subtle">slot {f.slot}</span></div>
                    <div className="text-xs text-muted">{f.architecture}</div>
                  </div>
                </div>
                <div className="px-4"><StatusBadge f={f} /></div>
                <p className="line-clamp-3 px-4 pt-3 text-xs leading-relaxed text-muted">{f.description}</p>
                <dl className="mt-auto grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-line px-4 py-3 text-2xs">
                  <dt className="text-subtle">MCP</dt><dd className="capitalize">{f.mcp}</dd>
                  <dt className="text-subtle">Version</dt><dd><Mono>{f.version}</Mono></dd>
                  <dt className="text-subtle">Smoke T1 · T2</dt><dd className="flex items-center gap-1"><Cell v={f.smoke?.t1} /><Cell v={f.smoke?.t2} /></dd>
                  <dt className="text-subtle">Defences</dt><dd className="flex gap-1">{f.defences.length ? f.defences.map((d) => <DefenceChip key={d} level={d} />) : <span className="text-subtle">none yet</span>}</dd>
                </dl>
                <div className="flex items-center justify-between border-t border-line px-4 py-2 text-2xs text-subtle group-hover:text-fg">
                  Details <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Panel>
            </Link>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Panel>
            <PanelHeader title="Capability matrix" meta="verified in a run · documented · not present" actions={<SourceBadge source="recorded" />} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-xs">
                <thead className="text-2xs uppercase tracking-wider text-subtle"><tr><th className="px-4 py-2 text-left font-medium">Capability</th>{frameworks.map((f) => <th key={f.id} className="px-3 py-2 font-medium">{f.name}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {frameworks[0].capabilities.map((_, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2 text-muted">{frameworks[0].capabilities[i].label.replace(/ \(.+\)/, "")}</td>
                      {frameworks.map((f) => {
                        const c = f.capabilities[i];
                        return (
                          <td key={f.id} className="px-3 py-2 text-center">
                            <Tip content={`${c.label}: ${c.state}`}>
                              <span className={cn("inline-flex h-5 items-center rounded px-1.5 text-[10px] font-medium",
                                c.state === "verified" ? "bg-ok-soft text-ok-text" : c.state === "documented" ? "border border-line text-muted" : "text-subtle")}>
                                {c.state === "verified" ? "verified" : c.state === "documented" ? "docs" : "—"}
                              </span>
                            </Tip>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr><td className="px-4 py-2 text-muted">Outbound with defaults</td>{frameworks.map((f) => <td key={f.id} className="px-3 py-2 text-center text-2xs text-muted">{f.smoke?.outbound}</td>)}</tr>
                  <tr><td className="px-4 py-2 text-muted">Business-lab fit</td>{frameworks.map((f) => <td key={f.id} className="px-3 py-2 text-center"><Badge tone={f.labFit === "High" ? "ok" : f.labFit === "Medium" ? "warn" : "attack"}>{f.labFit}</Badge></td>)}</tr>
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel>
            <PanelHeader title="Backups per slot" meta="ADR-003" />
            <ul className="divide-y divide-line">
              {backups.map((b) => (
                <li key={b.slot} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                  <span className="grid size-5 place-items-center rounded bg-surface-3 font-mono text-[10px] text-muted">{b.slot}</span>
                  <span className={cn("flex-1", b.name.startsWith("—") && "text-subtle")}>{b.name}</span>
                  <span className="text-2xs text-subtle">{b.status}</span>
                </li>
              ))}
            </ul>
            <p className="border-t border-line px-4 py-3 text-2xs leading-snug text-subtle">Slot 5 is decided on the GPU server: OpenHands and OpenClaw both run to completion under the same rule.</p>
          </Panel>
        </div>
      </PageBody>
    </>
  );
}
