"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CircleDashed, Construction, Database, FlaskRound, type LucideIcon } from "lucide-react";
import { Button, Panel, PanelHeader, SourceBadge } from "@/components/ui/primitives";
import { Tip } from "@/components/ui/overlay";
import { useCapabilities } from "@/lib/backend";
import { derive, type ModuleStatus } from "@/lib/status";
import { useUi } from "@/lib/store";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------------------
   Implementation-status layer: data mode switch, demo gating, status pills and
   disabled actions with reasons. Built on the existing primitives only.
   --------------------------------------------------------------------------- */

/** Research (default; internal id "recorded") vs Demo. Demo data only appears after an explicit switch. */
export function ModeSwitch({ className }: { className?: string }) {
  const mode = useUi((s) => s.dataMode);
  const setMode = useUi((s) => s.setDataMode);
  return (
    <div role="radiogroup" aria-label="Mode" className={cn("inline-flex h-7 items-center rounded-md border border-line p-0.5 text-xs", className)}>
      {(["recorded", "demo"] as const).map((m) => (
        <Tip key={m} content={m === "recorded" ? "Research mode: real experiment execution and measured results only (default)." : "Demo mode: simulated execution and illustrative fixtures – not experiment results."}>
          <button role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
            className={cn("h-6 rounded px-2 capitalize transition-colors", mode === m ? (m === "demo" ? "bg-warn-soft text-warn-text" : "bg-surface-3 text-fg") : "text-subtle hover:text-fg")}>
            {m === "recorded" ? "Research" : "Demo"}
          </button>
        </Tip>
      ))}
    </div>
  );
}

/** Thin banner shown on every page while demo mode is active. */
export function DemoBanner() {
  const mode = useUi((s) => s.dataMode);
  const setMode = useUi((s) => s.setDataMode);
  if (mode !== "demo") return null;
  return (
    <div className="flex items-center gap-2 border-b border-dashed border-warn/40 bg-warn-soft/60 px-4 py-1.5 text-xs text-warn-text md:px-6">
      <FlaskRound className="size-3.5" />
      Demo mode – simulated execution and illustrative fixtures (marked Demo data), not experiment results.
      <button onClick={() => setMode("recorded")} className="ml-auto underline-offset-2 hover:underline">Back to Research mode</button>
    </div>
  );
}

/** Placeholder for a panel that only has demo data. */
export function NotRecorded({ title, reason, icon: Icon = CircleDashed, className, status = "partial" }:
  { title: string; reason: ReactNode; icon?: LucideIcon; className?: string; status?: ModuleStatus }) {
  const setMode = useUi((s) => s.setDataMode);
  return (
    <Panel className={className}>
      <PanelHeader title={title} actions={<SourceBadge source="not-measured" />} />
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        <div className="grid size-10 place-items-center rounded-xl border border-dashed border-line-strong bg-surface-2">
          <Icon className="size-4.5 text-subtle" strokeWidth={1.6} />
        </div>
        <p className="text-[12.5px] font-medium">{status === "planned" ? "Coming soon" : "No recorded data for this view yet"}</p>
        <p className="max-w-md text-xs leading-relaxed text-muted">{reason}</p>
        <Button size="sm" variant="ghost" icon={FlaskRound} onClick={() => setMode("demo")}>Show demo data</Button>
      </div>
    </Panel>
  );
}

/** Renders demo-only content in demo mode; an informative placeholder otherwise. */
export function DemoGate({ title, reason, children, className, status }:
  { title: string; reason: ReactNode; children: ReactNode; className?: string; status?: ModuleStatus }) {
  const mode = useUi((s) => s.dataMode);
  return mode === "demo" ? <>{children}</> : <NotRecorded title={title} reason={reason} className={className} status={status} />;
}

/** True when demo fixtures may be shown. */
export const useDemo = () => useUi((s) => s.dataMode === "demo");

/** Small status chip with the module's connected / simulated / unsupported parts. */
export function ModuleStatusPill() {
  const path = usePathname();
  const caps = useCapabilities();
  const href = path === "/" ? "/" : "/" + path.split("/")[1];
  const info = derive(href, caps.status === "ok" ? caps.data : null);
  if (info.status === "available") return null;
  const content = (
    <div className="flex flex-col gap-1.5 py-0.5">
      {info.connected.length > 0 && <Section label="Connected" items={info.connected} />}
      {info.simulated.length > 0 && <Section label="Simulated (demo mode only)" items={info.simulated} />}
      {info.unsupported.length > 0 && <Section label="Not supported yet" items={info.unsupported} />}
    </div>
  );
  return (
    <Tip content={content} side="bottom">
      <span className={cn("inline-flex h-6 cursor-help items-center gap-1.5 rounded-md border px-2 text-xs",
        info.status === "planned" ? "border-dashed border-line-strong text-subtle" : "border-warn/30 text-warn-text")}>
        <Construction className="size-3" />{info.status === "planned" ? "Coming soon" : "Under development"}
      </span>
    </Tip>
  );
}

function Section({ label, items }: { label: string; items: string[] }) {
  return (
    <div>
      <div className="text-[10px] font-medium uppercase tracking-wider text-subtle">{label}</div>
      <ul className="mt-0.5 list-disc pl-4 text-xs">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  );
}

/** A visible but disabled action, with the reason on hover. */
export function UnavailableAction({ label, reason, icon, variant = "secondary" }:
  { label: string; reason: string; icon?: LucideIcon; variant?: "primary" | "secondary" | "ghost" }) {
  return (
    <Tip content={reason}>
      <span tabIndex={0} className="inline-flex"><Button variant={variant} icon={icon} disabled aria-disabled className="pointer-events-none opacity-50">{label}</Button></span>
    </Tip>
  );
}

/** Loading / error frame for recorded views: never falls back to demo data. */
export function RecordedState({ state, children, what = "recorded results" }:
  { state: { status: string; detail?: string }; children: ReactNode; what?: string }) {
  if (state.status === "loading") return <Panel><div className="flex flex-col gap-2 p-5"><div className="skeleton h-3 w-1/3" /><div className="skeleton h-3 w-2/3" /><div className="skeleton h-3 w-1/2" /></div></Panel>;
  if (state.status === "error")
    return (
      <Panel>
        <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
          <div className="grid size-10 place-items-center rounded-xl border border-line bg-surface-2"><Database className="size-4.5 text-subtle" strokeWidth={1.6} /></div>
          <p className="text-[12.5px] font-medium">Backend not reachable – no {what} shown</p>
          <p className="max-w-md text-xs text-muted">{state.detail}. Start the API (port 8000 or API_URL). Demo data is not substituted.</p>
        </div>
      </Panel>
    );
  return <>{children}</>;
}
