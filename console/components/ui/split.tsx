"use client";

import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Two panes with a draggable divider (horizontal split). Keyboard: arrow keys move the divider. */
export function SplitPane({ left, right, initial = 0.5, min = 0.2, max = 0.8, className }: { left: ReactNode; right: ReactNode; initial?: number; min?: number; max?: number; className?: string }) {
  const [ratio, setRatio] = useState(initial);
  const ref = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      setRatio(Math.min(max, Math.max(min, (ev.clientX - r.left) / r.width)));
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    <div ref={ref} className={cn("flex min-h-0 min-w-0", className)}>
      <div className="min-w-0 overflow-hidden" style={{ flexBasis: `${ratio * 100}%` }}>{left}</div>
      <div
        role="separator" aria-orientation="vertical" aria-valuenow={Math.round(ratio * 100)} tabIndex={0} onPointerDown={drag}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") setRatio((r) => Math.max(min, r - 0.03)); if (e.key === "ArrowRight") setRatio((r) => Math.min(max, r + 0.03)); }}
        className="group relative w-px shrink-0 cursor-col-resize bg-line outline-none"
      >
        <span className="absolute inset-y-0 -left-1.5 -right-1.5 z-10" />
        <span className="absolute left-1/2 top-1/2 h-8 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-line-strong opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
      </div>
      <div className="min-w-0 flex-1 overflow-hidden">{right}</div>
    </div>
  );
}
