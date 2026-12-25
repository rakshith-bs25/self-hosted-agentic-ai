import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, eyebrow, children, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("border-b border-line bg-surface/60", className)}>
      <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-4 pb-4 pt-5 md:px-6 lg:flex-row lg:items-end lg:gap-6">
        <div className="min-w-0 flex-1">
          {eyebrow && <div className="mb-1.5 flex items-center gap-2 text-2xs font-medium uppercase tracking-[0.08em] text-subtle">{eyebrow}</div>}
          <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.022em]">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mx-auto max-w-[1680px] px-4 md:px-6">{children}</div>}
    </div>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1680px] px-4 py-5 md:px-6", className)}>{children}</div>;
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: number }[] }) {
  return (
    <div role="tablist" className="-mb-px flex gap-4 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cn("flex h-9 shrink-0 items-center gap-1.5 border-b-2 text-[12.5px] transition-colors",
            value === t.value ? "border-accent font-medium text-accent-text" : "border-transparent text-muted hover:border-line-strong hover:text-fg")}
        >
          {t.label}
          {t.count !== undefined && <span className={cn("num rounded px-1 font-mono text-[10px]", value === t.value ? "bg-accent-soft text-accent-text" : "bg-surface-3 text-subtle")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
