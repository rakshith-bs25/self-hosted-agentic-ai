"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ChartTone = "accent" | "attack" | "defence" | "ok" | "warn" | "muted" | string;

export const toneVar = (t: ChartTone) =>
  ({ accent: "var(--accent)", attack: "var(--attack)", defence: "var(--defence)", ok: "var(--ok)", warn: "var(--warn)", muted: "var(--fg-subtle)" } as Record<string, string>)[t] ?? t;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v) ?? v;
};

/* ------------------------------------------------------------------ Sparkline */

export function Sparkline({ data, tone = "accent", height = 28, fill = true, className }: { data: number[]; tone?: ChartTone; height?: number; fill?: boolean; className?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const max = Math.max(...data, 1), min = Math.min(...data, 0);
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, height - 2 - ((v - min) / (max - min || 1)) * (height - 4)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const id = useId().replace(/:/g, "");
  return (
    <div ref={ref} className={cn("w-full", className)} style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} className="overflow-visible">
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={toneVar(tone)} stopOpacity={0.22} /><stop offset="1" stopColor={toneVar(tone)} stopOpacity={0} /></linearGradient></defs>
          {fill && <path d={`${d}L${w},${height}L0,${height}Z`} fill={`url(#${id})`} />}
          <path d={d} fill="none" stroke={toneVar(tone)} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
          {pts.length > 0 && <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.2} fill={toneVar(tone)} />}
        </svg>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Area / line */

export interface Series { name: string; data: number[]; tone: ChartTone; dashed?: boolean; area?: boolean }

export function LineChart({ series, labels, height = 200, yFormat = (v: number) => `${v}`, yMax, className, legend = true }: { series: Series[]; labels: string[]; height?: number; yFormat?: (v: number) => string; yMax?: number; className?: string; legend?: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 36, padR = 8, padT = 10, padB = 22;
  const max = yMax ?? niceMax(Math.max(...series.flatMap((s) => s.data), 0));
  const n = labels.length;
  const x = (i: number) => padL + (i / Math.max(1, n - 1)) * (w - padL - padR);
  const y = (v: number) => padT + (1 - v / max) * (height - padT - padB);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const base = useId().replace(/:/g, "");
  const ids = series.map((_, k) => `${base}${k}`);
  return (
    <div className={cn("w-full", className)}>
      {legend && (
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5 text-2xs text-muted">
              <span className="h-0.5 w-3 rounded-full" style={{ background: toneVar(s.tone), opacity: s.dashed ? 0.7 : 1 }} />{s.name}
            </span>
          ))}
        </div>
      )}
      <div ref={ref} className="relative" style={{ height }} onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((e.clientX - r.left - padL) / (w - padL - padR)) * (n - 1));
          setHover(i >= 0 && i < n ? i : null);
        }}>
        {w > 0 && (
          <svg width={w} height={height}>
            <defs>{series.map((s, k) => <linearGradient key={k} id={ids[k]} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={toneVar(s.tone)} stopOpacity={0.16} /><stop offset="1" stopColor={toneVar(s.tone)} stopOpacity={0} /></linearGradient>)}</defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" />
                <text x={padL - 6} y={y(t) + 3} textAnchor="end" className="fill-[var(--fg-subtle)] font-mono text-[9.5px]">{yFormat(t)}</text>
              </g>
            ))}
            {labels.map((l, i) => (i % Math.ceil(n / 7) === 0 || i === n - 1) && (
              <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className="fill-[var(--fg-subtle)] font-mono text-[9.5px]">{l}</text>
            ))}
            {series.map((s, k) => {
              const d = s.data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
              return (
                <g key={s.name}>
                  {s.area !== false && !s.dashed && <path d={`${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={`url(#${ids[k]})`} />}
                  <path d={d} fill="none" stroke={toneVar(s.tone)} strokeWidth={1.6} strokeDasharray={s.dashed ? "3 3" : undefined} strokeLinejoin="round" />
                </g>
              );
            })}
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={padT} y2={height - padB} stroke="var(--line-strong)" />
                {series.map((s) => <circle key={s.name} cx={x(hover)} cy={y(s.data[hover])} r={3} fill="var(--surface)" stroke={toneVar(s.tone)} strokeWidth={1.6} />)}
              </g>
            )}
          </svg>
        )}
        {hover !== null && w > 0 && (
          <div className="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-surface px-2 py-1.5 text-2xs shadow-pop" style={{ left: Math.min(x(hover) + 10, w - 150) }}>
            <div className="mb-1 font-mono text-subtle">{labels[hover]}</div>
            {series.map((s) => (
              <div key={s.name} className="flex items-center gap-2">
                <span className="size-1.5 rounded-full" style={{ background: toneVar(s.tone) }} />
                <span className="text-muted">{s.name}</span>
                <span className="num ml-auto pl-3 font-medium">{yFormat(s.data[hover])}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Grouped bars */

export function GroupedBars({ categories, series, height = 220, yFormat = (v: number) => `${v}`, yMax, className }: { categories: string[]; series: Series[]; height?: number; yFormat?: (v: number) => string; yMax?: number; className?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ c: number; s: number } | null>(null);
  const padL = 36, padB = 26, padT = 8;
  const max = yMax ?? niceMax(Math.max(...series.flatMap((s) => s.data), 0));
  const band = (w - padL) / categories.length;
  const bw = Math.min(16, (band * 0.7) / series.length);
  const y = (v: number) => padT + (1 - v / max) * (height - padT - padB);
  return (
    <div className={cn("w-full", className)}>
      <div className="mb-2 flex flex-wrap gap-3">
        {series.map((s) => <span key={s.name} className="inline-flex items-center gap-1.5 text-2xs text-muted"><span className="size-2 rounded-[2px]" style={{ background: toneVar(s.tone) }} />{s.name}</span>)}
      </div>
      <div ref={ref} className="relative" style={{ height }}>
        {w > 0 && (
          <svg width={w} height={height}>
            {[0, 0.5, 1].map((t) => (
              <g key={t}>
                <line x1={padL} x2={w} y1={y(t * max)} y2={y(t * max)} stroke="var(--chart-grid)" />
                <text x={padL - 6} y={y(t * max) + 3} textAnchor="end" className="fill-[var(--fg-subtle)] font-mono text-[9.5px]">{yFormat(t * max)}</text>
              </g>
            ))}
            {categories.map((c, ci) => {
              const gx = padL + ci * band + (band - bw * series.length - 2 * (series.length - 1)) / 2;
              return (
                <g key={c}>
                  {series.map((s, si) => {
                    const v = s.data[ci];
                    const active = hover?.c === ci && hover.s === si;
                    return (
                      <rect key={s.name} x={gx + si * (bw + 2)} y={y(v)} width={bw} height={Math.max(1, y(0) - y(v))} rx={2}
                        fill={toneVar(s.tone)} opacity={hover && !active ? 0.45 : 0.92} className="transition-opacity"
                        onMouseEnter={() => setHover({ c: ci, s: si })} onMouseLeave={() => setHover(null)} />
                    );
                  })}
                  <text x={padL + ci * band + band / 2} y={height - 8} textAnchor="middle" className="fill-[var(--fg-muted)] text-[10.5px]">{c}</text>
                </g>
              );
            })}
          </svg>
        )}
        {hover && (
          <div className="pointer-events-none absolute top-0 rounded-md border border-line bg-surface px-2 py-1 text-2xs shadow-pop" style={{ left: Math.min(padL + hover.c * band + band / 2, w - 140) }}>
            <span className="text-muted">{categories[hover.c]} · {series[hover.s].name}</span> <span className="num ml-1 font-semibold">{yFormat(series[hover.s].data[hover.c])}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Heatmap */

export function Heatmap({ rows, cols, value, format = (v: number) => `${Math.round(v * 100)}`, tone = "attack", onCell, colHint, rowLabel }: {
  rows: { id: string; label: ReactNode }[]; cols: { id: string; label: ReactNode; muted?: boolean }[];
  value: (r: string, c: string) => number | null; format?: (v: number) => string; tone?: ChartTone; onCell?: (r: string, c: string) => void; colHint?: ReactNode; rowLabel?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-[3px] text-xs">
        <thead>
          <tr>
            <th className="w-36 pb-1 text-left text-2xs font-medium uppercase tracking-wider text-subtle">{rowLabel}</th>
            {cols.map((c) => <th key={c.id} className={cn("pb-1 text-center font-mono text-2xs font-medium", c.muted ? "text-subtle" : "text-muted")}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="pr-2 text-muted">{r.label}</td>
              {cols.map((c) => {
                const v = value(r.id, c.id);
                return (
                  <td key={c.id} className="p-0">
                    <button
                      onClick={() => v !== null && onCell?.(r.id, c.id)}
                      className={cn("num relative h-8 w-full min-w-11 rounded-[4px] font-mono text-[11px] transition-transform hover:z-10 hover:scale-[1.06]", v === null && "cursor-default border border-dashed border-line text-subtle hover:scale-100")}
                      style={v === null ? undefined : {
                        background: `color-mix(in srgb, ${toneVar(tone)} ${Math.round(8 + v * 80)}%, var(--surface-2))`,
                        color: v > 0.5 ? "#fff" : "var(--fg)",
                      }}
                    >
                      {v === null ? "—" : format(v)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {colHint && <div className="mt-2 text-2xs text-subtle">{colHint}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ Radar */

export function Radar({ axes, series, size = 260 }: { axes: string[]; series: { name: string; values: number[]; tone: ChartTone }[]; size?: number }) {
  const [hover, setHover] = useState<string | null>(null);
  const c = size / 2, r = size / 2 - 34;
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v];
  };
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="max-w-full">
        {[0.25, 0.5, 0.75, 1].map((lv) => (
          <polygon key={lv} points={axes.map((_, i) => pt(i, lv).join(",")).join(" ")} fill="none" stroke="var(--chart-grid)" strokeWidth={1} />
        ))}
        {axes.map((a, i) => {
          const [x, y] = pt(i, 1);
          const [lx, ly] = pt(i, 1.17);
          return (
            <g key={a}>
              <line x1={c} y1={c} x2={x} y2={y} stroke="var(--chart-grid)" />
              <text x={lx} y={ly + 3} textAnchor="middle" className="fill-[var(--fg-muted)] text-[10px]">{a}</text>
            </g>
          );
        })}
        {series.map((s) => (
          <polygon key={s.name} points={s.values.map((v, i) => pt(i, v).join(",")).join(" ")}
            fill={toneVar(s.tone)} fillOpacity={hover === null ? 0.1 : hover === s.name ? 0.22 : 0.03}
            stroke={toneVar(s.tone)} strokeOpacity={hover === null || hover === s.name ? 1 : 0.25} strokeWidth={1.5} className="transition-all" />
        ))}
      </svg>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        {series.map((s) => (
          <button key={s.name} onMouseEnter={() => setHover(s.name)} onMouseLeave={() => setHover(null)} className="inline-flex items-center gap-1.5 text-2xs text-muted hover:text-fg">
            <span className="size-2 rounded-full" style={{ background: toneVar(s.tone) }} />{s.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Ring */

export function Ring({ value, tone = "accent", size = 64, stroke = 6, children }: { value: number; tone?: ChartTone; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={toneVar(tone)} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - Math.max(0, Math.min(1, value)))} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ Strip / distribution */

export function Distribution({ groups, max, format = (v: number) => `${v}`, height = 26 }: { groups: { label: ReactNode; values: number[]; tone: ChartTone }[]; max: number; format?: (v: number) => string; height?: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      {groups.map((g, gi) => {
        const sorted = [...g.values].sort((a, b) => a - b);
        const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
        const q1 = sorted[Math.floor(sorted.length * 0.25)] ?? 0, q3 = sorted[Math.floor(sorted.length * 0.75)] ?? 0;
        return (
          <div key={gi} className="grid grid-cols-[110px_1fr_56px] items-center gap-3">
            <div className="truncate text-xs text-muted">{g.label}</div>
            <div className="relative rounded bg-surface-2" style={{ height }}>
              <div className="absolute inset-y-1.5 rounded-sm opacity-25" style={{ left: `${(q1 / max) * 100}%`, width: `${((q3 - q1) / max) * 100}%`, background: toneVar(g.tone) }} />
              {g.values.map((v, i) => (
                <span key={i} className="absolute size-1.5 -translate-x-1/2 rounded-full" style={{ left: `${(v / max) * 100}%`, top: `${20 + ((i * 37) % 60)}%`, background: toneVar(g.tone), opacity: 0.75 }} />
              ))}
              <span className="absolute inset-y-0.5 w-0.5 rounded-full bg-fg" style={{ left: `${(med / max) * 100}%` }} />
            </div>
            <div className="num text-right font-mono text-2xs text-muted">{format(med)}</div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Split bar */

export function SplitBar({ parts, height = 8, className }: { parts: { value: number; tone: ChartTone; label?: string }[]; height?: number; className?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className={cn("flex w-full gap-px overflow-hidden rounded-full", className)} style={{ height }}>
      {parts.map((p, i) => p.value > 0 && <div key={i} title={p.label} style={{ width: `${(p.value / total) * 100}%`, background: toneVar(p.tone) }} />)}
    </div>
  );
}
