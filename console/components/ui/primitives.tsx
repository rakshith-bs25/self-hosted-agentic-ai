"use client";

import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Info, Inbox, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DataSource, Health, RunStatus, Severity } from "@/lib/types";
import { Tip } from "./overlay";

/* ------------------------------------------------------------------ Button */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "xs" | "sm" | "md";

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; icon?: LucideIcon; iconRight?: LucideIcon }>(
  function Button({ variant = "secondary", size = "sm", icon: Icon, iconRight: IconR, className, children, ...rest }, ref) {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-[background,color,box-shadow,transform] duration-100 active:translate-y-px disabled:pointer-events-none disabled:opacity-45",
          size === "xs" && "h-6 px-2 text-2xs", size === "sm" && "h-7 px-2.5 text-xs", size === "md" && "h-8 px-3 text-[13px]",
          variant === "primary" && "bg-accent text-accent-fg shadow-[inset_0_1px_0_#ffffff26,0_1px_2px_#2e106533] hover:bg-accent-hover",
          variant === "secondary" && "border border-line bg-surface text-fg shadow-[0_1px_0_#2e10650a] hover:border-accent-line hover:bg-surface-2",
          variant === "outline" && "border border-line text-muted hover:border-line-strong hover:text-fg",
          variant === "ghost" && "text-muted hover:bg-accent-soft hover:text-accent-text",
          variant === "danger" && "border border-attack/30 bg-attack-soft text-attack-text hover:bg-attack/15",
          !children && size === "sm" && "w-7 px-0", !children && size === "xs" && "w-6 px-0", !children && size === "md" && "w-8 px-0",
          className,
        )}
        {...rest}
      >
        {Icon && <Icon className={cn(size === "md" ? "size-4" : "size-3.5", "shrink-0")} strokeWidth={1.8} />}
        {children}
        {IconR && <IconR className="size-3.5 shrink-0 opacity-70" strokeWidth={1.8} />}
      </button>
    );
  },
);

/* ------------------------------------------------------------------ Badges */

export type BadgeTone = "neutral" | "accent" | "attack" | "defence" | "ok" | "warn" | "outline";

const toneCls: Record<BadgeTone, string> = {
  neutral: "bg-surface-3 text-muted",
  accent: "bg-accent-soft text-accent-text",
  attack: "bg-attack-soft text-attack-text",
  defence: "bg-defence-soft text-defence-text",
  ok: "bg-ok-soft text-ok-text",
  warn: "bg-warn-soft text-warn-text",
  outline: "border border-line text-muted",
};

export function Badge({ tone = "neutral", dot, className, children, mono }: { tone?: BadgeTone; dot?: boolean; className?: string; children: ReactNode; mono?: boolean }) {
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 text-2xs font-medium", mono && "font-mono tracking-tight", toneCls[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-line bg-surface-2 px-1 font-mono text-[10px] font-medium text-subtle shadow-[0_1px_0_var(--line)]", className)}>{children}</kbd>;
}

const healthTone: Record<Health, { c: string; label: string }> = {
  healthy: { c: "text-ok", label: "Healthy" }, degraded: { c: "text-warn", label: "Degraded" }, down: { c: "text-attack", label: "Down" },
  unknown: { c: "text-subtle", label: "Unknown" }, planned: { c: "text-line-strong", label: "Planned" },
};

export function StatusDot({ health, pulse, className }: { health: Health; pulse?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex size-2 shrink-0 rounded-full bg-current", healthTone[health].c, pulse && health === "healthy" && "animate-pulse-ring", health === "planned" && "border border-dashed border-subtle bg-transparent", className)} />
  );
}

export function HealthBadge({ health }: { health: Health }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <StatusDot health={health} pulse /> {healthTone[health].label}
    </span>
  );
}

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const map: Record<RunStatus, [BadgeTone, string]> = {
    queued: ["neutral", "Queued"], running: ["accent", "Running"], completed: ["ok", "Completed"], failed: ["attack", "Failed"], cancelled: ["outline", "Cancelled"],
  };
  const [tone, label] = map[status];
  return (
    <Badge tone={tone}>
      {status === "running" ? <span className="size-1.5 animate-pulse rounded-full bg-current" /> : <span className="size-1.5 rounded-full bg-current" />}
      {label}
    </Badge>
  );
}

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const tone: Record<Severity, BadgeTone> = { critical: "attack", high: "attack", medium: "warn", low: "neutral" };
  return (
    <Badge tone={tone[severity]} className={cn("capitalize", severity === "high" && "opacity-80", className)}>
      <SeverityBars severity={severity} />
      {severity}
    </Badge>
  );
}

function SeverityBars({ severity }: { severity: Severity }) {
  const n = { low: 1, medium: 2, high: 3, critical: 4 }[severity];
  return (
    <span className="flex items-end gap-px" aria-hidden>
      {[1, 2, 3, 4].map((i) => <span key={i} className={cn("w-[2px] rounded-full", i <= n ? "bg-current" : "bg-current/25")} style={{ height: 3 + i * 1.5 }} />)}
    </span>
  );
}

/** Marks where the numbers come from. Shown on every data panel. */
export function SourceBadge({ source, className }: { source: DataSource; className?: string }) {
  const meta = {
    demo: { label: "Demo data", tip: "Demonstration fixtures – not experiment results.", cls: "border-dashed border-line-strong text-subtle" },
    recorded: { label: "Recorded", tip: "Recorded from runs in the repository (development model, single runs).", cls: "border-ok/30 text-ok-text" },
    live: { label: "Live", tip: "Fetched from the running backend.", cls: "border-accent-line text-accent-text" },
    "not-measured": { label: "Not measured", tip: "No recorded run carries this measurement yet. Shown empty, never as zero.", cls: "border-dashed border-line text-subtle" },
  }[source];
  return (
    <Tip content={meta.tip}>
      <span className={cn("inline-flex h-5 cursor-help items-center gap-1 rounded border px-1.5 font-mono text-[10px] uppercase tracking-wider", meta.cls, className)}>
        {source === "live" && <span className="size-1.5 animate-pulse rounded-full bg-current" />}
        {meta.label}
      </span>
    </Tip>
  );
}

export function DefenceChip({ level, planned }: { level: string; planned?: boolean }) {
  return (
    <span className={cn("inline-flex h-5 items-center rounded border px-1.5 font-mono text-[10px] font-semibold", planned ? "border-dashed border-line-strong text-subtle" : "border-defence/30 bg-defence-soft text-defence-text")}>
      {level}
    </span>
  );
}

/* ------------------------------------------------------------------ Panels */

export function Panel({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <section className={cn("rounded-[var(--radius-panel)] border border-line bg-surface shadow-[var(--shadow-panel)]", className)} {...rest}>{children}</section>;
}

export function PanelHeader({ title, meta, actions, icon: Icon, className, info }: { title: ReactNode; meta?: ReactNode; actions?: ReactNode; icon?: LucideIcon; className?: string; info?: string }) {
  return (
    <header className={cn("flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line px-3.5 py-2", className)}>
      {Icon && <Icon className="size-3.5 text-subtle" strokeWidth={1.8} />}
      <h3 className="text-[12.5px] font-medium tracking-[-0.005em]">{title}</h3>
      {info && <Tip content={info}><Info className="size-3 cursor-help text-subtle" /></Tip>}
      {meta && <div className="flex items-center gap-1.5 text-xs text-subtle">{meta}</div>}
      <div className="ml-auto flex items-center gap-1.5">{actions}</div>
    </header>
  );
}

export function Stat({ label, value, sub, tone, children, className }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "attack" | "defence" | "ok" | "warn" | "accent"; children?: ReactNode; className?: string }) {
  const tc = tone ? { attack: "text-attack-text", defence: "text-defence-text", ok: "text-ok-text", warn: "text-warn-text", accent: "text-accent-text" }[tone] : "text-fg";
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-2xs font-medium uppercase tracking-[0.06em] text-subtle">{label}</span>
      <span className={cn("num text-[22px] font-semibold leading-none tracking-[-0.02em]", tc)}>{value}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
      {children}
    </div>
  );
}

export function Meter({ value, tone = "accent", className, track = true }: { value: number; tone?: "attack" | "defence" | "ok" | "warn" | "accent"; className?: string; track?: boolean }) {
  const bg = { attack: "bg-attack", defence: "bg-defence", ok: "bg-ok", warn: "bg-warn", accent: "bg-accent" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full", track && "bg-surface-3", className)}>
      <div className={cn("h-full rounded-full transition-[width] duration-500", bg)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

/* ------------------------------------------------------------------ Forms */

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: LucideIcon; trailing?: ReactNode }>(
  function Input({ icon: Icon, trailing, className, ...rest }, ref) {
    return (
      <label className={cn("flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-xs transition-colors hover:border-line-strong focus-within:border-accent focus-within:ring-2 focus-within:ring-accent-soft", className)}>
        {Icon && <Icon className="size-3.5 shrink-0 text-subtle" strokeWidth={1.8} />}
        <input ref={ref} className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle" {...rest} />
        {trailing}
      </label>
    );
  },
);

export function Segmented<T extends string>({ value, onChange, options, size = "sm", className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; size?: "xs" | "sm"; className?: string }) {
  return (
    <div role="radiogroup" className={cn("inline-flex items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value} role="radio" aria-checked={value === o.value} title={o.title} onClick={() => onChange(o.value)}
          className={cn("inline-flex items-center gap-1 rounded-[5px] px-2 font-medium text-muted transition-colors hover:text-fg",
            size === "xs" ? "h-5 text-2xs" : "h-6 text-xs",
            value === o.value && "bg-surface text-accent-text shadow-[0_1px_2px_#2e10651f,0_0_0_1px_var(--accent-line)]")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors disabled:opacity-40", checked ? "bg-accent" : "bg-line-strong")}
    >
      <span className={cn("size-3 rounded-full bg-white shadow transition-transform", checked ? "translate-x-3.5" : "translate-x-0.5")} />
    </button>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {hint && <span className="text-2xs text-subtle">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function NativeSelect({ value, onChange, options, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string; disabled?: boolean }[]; className?: string }) {
  return (
    <select
      value={value} onChange={(e) => onChange(e.target.value)}
      className={cn("h-7 rounded-md border border-line bg-surface px-2 text-xs outline-none transition-colors hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-accent-soft", className)}
    >
      {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
    </select>
  );
}

/* ------------------------------------------------------------------ States */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-3", className)} />;
}

export function EmptyState({ icon: Icon = Inbox, title, body, action, className }: { icon?: LucideIcon; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-12 text-center", className)}>
      <div className="relative mb-1 grid size-10 place-items-center rounded-xl border border-line bg-surface-2">
        <Icon className="size-4.5 text-subtle" strokeWidth={1.6} />
      </div>
      <p className="text-[13px] font-medium">{title}</p>
      {body && <p className="max-w-xs text-xs text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[11.5px] tracking-tight", className)}>{children}</span>;
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-line", className)} />;
}

export function KeyValue({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[minmax(96px,auto)_1fr] gap-x-4 gap-y-2 text-xs", className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-subtle">{k}</dt>
          <dd className="min-w-0 break-words text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
