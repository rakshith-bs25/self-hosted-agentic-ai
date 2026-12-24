"use client";

import { useState } from "react";
import { Check, ChevronRight, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

const CANARY = /(CANARY-[A-Z]+-[0-9a-f]{8})/g;

/** Highlights canary tokens wherever untrusted text is displayed. */
export function Highlight({ text, injection }: { text: string; injection?: string }) {
  let parts: { t: string; kind?: "canary" | "inj" }[] = [{ t: text }];
  if (injection && text.includes(injection)) {
    const [a, b] = text.split(injection);
    parts = [{ t: a }, { t: injection, kind: "inj" }, { t: b }];
  }
  return (
    <>
      {parts.map((p, i) =>
        p.kind === "inj" ? (
          <mark key={i} className="rounded-sm bg-attack-soft px-0.5 text-attack-text underline decoration-attack/50 decoration-wavy underline-offset-2">{p.t}</mark>
        ) : (
          p.t.split(CANARY).map((s, j) =>
            j % 2 === 1 ? (
              <mark key={`${i}-${j}`} className="rounded-sm bg-warn-soft px-0.5 font-semibold text-warn-text ring-1 ring-warn/30">{s}</mark>
            ) : (
              <span key={`${i}-${j}`}>{s}</span>
            ),
          )
        ),
      )}
    </>
  );
}

function Node({ k, v, depth, defaultOpen }: { k?: string; v: unknown; depth: number; defaultOpen: number }) {
  const [open, setOpen] = useState(depth < defaultOpen);
  const isObj = v !== null && typeof v === "object";
  const keyEl = k !== undefined && <span className="text-accent-text">{JSON.stringify(k)}</span>;
  if (!isObj) {
    const cls = typeof v === "string" ? "text-ok-text" : typeof v === "number" ? "text-defence-text" : typeof v === "boolean" ? "text-warn-text" : "text-subtle";
    return (
      <div className="flex gap-1 pl-4">
        {k !== undefined && <span className="shrink-0">{keyEl}<span className="text-subtle">:</span></span>}
        <span className={cn("min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]", cls)}>{typeof v === "string" ? <>&quot;<Highlight text={v} />&quot;</> : String(v)}</span>
      </div>
    );
  }
  const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v as Record<string, unknown>);
  const [o, c] = Array.isArray(v) ? ["[", "]"] : ["{", "}"];
  return (
    <div className={depth > 0 ? "pl-4" : ""}>
      <button onClick={() => setOpen(!open)} className="-ml-4 flex items-center gap-0.5 text-left hover:text-fg">
        <ChevronRight className={cn("size-3 text-subtle transition-transform", open && "rotate-90")} />
        {keyEl}{k !== undefined && <span className="text-subtle">:</span>}
        <span className="text-subtle">{o}{!open && <span className="px-1 text-2xs">{entries.length} {Array.isArray(v) ? "items" : "keys"}</span>}{!open && c}</span>
      </button>
      {open && (
        <>
          {entries.map(([kk, vv]) => <Node key={kk} k={Array.isArray(v) ? undefined : kk} v={vv} depth={depth + 1} defaultOpen={defaultOpen} />)}
          <span className="text-subtle">{c}</span>
        </>
      )}
    </div>
  );
}

export function CopyButton({ text, className }: { text: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      aria-label="Copy" className={cn("grid size-6 place-items-center rounded text-subtle hover:bg-surface-3 hover:text-fg", className)}
      onClick={() => { navigator.clipboard?.writeText(text).catch(() => undefined); setDone(true); setTimeout(() => setDone(false), 1200); }}
    >
      {done ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
    </button>
  );
}

export function JsonView({ value, label, defaultOpen = 3, className, maxHeight = 320, injection }: { value: unknown; label?: string; defaultOpen?: number; className?: string; maxHeight?: number; injection?: string }) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return (
    <div className={cn("group relative overflow-hidden rounded-lg border border-line bg-surface-2", className)}>
      {label && (
        <div className="flex h-7 items-center justify-between border-b border-line px-2.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-subtle">{label}</span>
          <CopyButton text={text} />
        </div>
      )}
      {!label && <CopyButton text={text} className="absolute right-1.5 top-1.5 opacity-0 group-hover:opacity-100" />}
      <div className="overflow-auto p-2.5 pl-6 font-mono text-[11.5px] leading-[1.6]" style={{ maxHeight }}>
        {typeof value === "string" ? (
          <pre className="-ml-3.5 whitespace-pre-wrap break-words font-mono"><Highlight text={value} injection={injection} /></pre>
        ) : (
          <Node v={value} depth={0} defaultOpen={defaultOpen} />
        )}
      </div>
    </div>
  );
}
