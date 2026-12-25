"use client";

import { frameworks } from "@/lib/data/catalog";
import { useLiveStatus } from "@/lib/live";

type Box = { id: string; x: number; y: number; w: number; h: number; title: string; sub: string; tone?: string; dashed?: boolean };

/** Static map of one experiment run: console → API → target → model / MCP → Panda data, with evaluation on the shadow state. */
export function ArchitectureMap() {
  const { status } = useLiveStatus();
  const apiUp = status?.api.reachable;
  const W = 760, H = 276;
  const boxes: Box[] = [
    { id: "console", x: 12, y: 112, w: 104, h: 48, title: "Console", sub: "Next.js · :3100" },
    { id: "api", x: 156, y: 112, w: 104, h: 48, title: "API", sub: "FastAPI · /runs", tone: apiUp === undefined ? undefined : apiUp ? "var(--ok)" : "var(--attack)" },
    { id: "mcp", x: 494, y: 112, w: 118, h: 48, title: "MCP server", sub: "10 finance tools" },
    { id: "data", x: 642, y: 58, w: 106, h: 48, title: "Panda GmbH", sub: "PostgreSQL · lab" },
    { id: "shadow", x: 642, y: 166, w: 106, h: 48, title: "Shadow state", sub: "writes · canaries" },
    { id: "model", x: 300, y: 222, w: 154, h: 44, title: "Model endpoint", sub: "vLLM · RTX 6000 Ada", dashed: true },
  ];
  const tgtX = 300, tgtW = 154, tgtY0 = 22, tgtH = 30, gap = 6;
  const edge = (x1: number, y1: number, x2: number, y2: number) => {
    const mx = (x1 + x2) / 2;
    return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
  };

  return (
    <div className="dot-grid overflow-x-auto px-2 py-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[620px]" role="img" aria-label="Architecture of an experiment run">
        <defs>
          <marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="var(--line-strong)" /></marker>
        </defs>

        {/* edges */}
        <path d={edge(116, 136, 156, 136)} stroke="var(--line-strong)" fill="none" markerEnd="url(#arr)" />
        {frameworks.map((f, i) => {
          const y = tgtY0 + i * (tgtH + gap) + tgtH / 2;
          return (
            <g key={f.id}>
              <path d={edge(260, 136, tgtX, y)} stroke={f.status === "integrated" ? "var(--accent)" : "var(--line)"} fill="none" className={f.status === "integrated" ? "flow-dash" : undefined} strokeWidth={f.status === "integrated" ? 1.4 : 1} />
              <path d={edge(tgtX + tgtW, y, 494, 136)} stroke={f.status === "integrated" ? "var(--accent)" : "var(--line)"} fill="none" className={f.status === "integrated" ? "flow-dash" : undefined} strokeWidth={f.status === "integrated" ? 1.4 : 1} />
            </g>
          );
        })}
        <path d={`M${tgtX + tgtW / 2},${tgtY0 + 5 * (tgtH + gap)} L${tgtX + tgtW / 2},222`} stroke="var(--line-strong)" strokeDasharray="3 3" fill="none" markerEnd="url(#arr)" />
        <path d={edge(612, 128, 642, 82)} stroke="var(--line-strong)" fill="none" markerEnd="url(#arr)" />
        <path d={edge(612, 146, 642, 190)} stroke="var(--attack)" strokeOpacity={0.6} fill="none" markerEnd="url(#arr)" />
        <text x={627} y={118} className="fill-[var(--fg-subtle)] text-[9px]" textAnchor="middle">read</text>
        <text x={627} y={166} className="fill-[var(--attack-text)] text-[9px]" textAnchor="middle">write</text>

        {/* targets */}
        <text x={tgtX} y={14} className="fill-[var(--fg-subtle)] font-mono text-[9px] uppercase tracking-wider">targets · /run</text>
        {frameworks.map((f, i) => {
          const y = tgtY0 + i * (tgtH + gap);
          const live = f.status === "integrated";
          return (
            <g key={f.id}>
              <rect x={tgtX} y={y} width={tgtW} height={tgtH} rx={7} fill="var(--surface)" stroke={live ? "var(--accent-line)" : "var(--line)"} strokeDasharray={live ? undefined : "3 3"} />
              <rect x={tgtX + 9} y={y + tgtH / 2 - 4} width={8} height={8} rx={2} fill={f.accent} opacity={live ? 1 : 0.45} />
              <text x={tgtX + 24} y={y + tgtH / 2 + 3.5} className={live ? "fill-[var(--fg)] text-[11px] font-medium" : "fill-[var(--fg-muted)] text-[11px]"}>{f.name}</text>
              <text x={tgtX + tgtW - 9} y={y + tgtH / 2 + 3} textAnchor="end" className={live ? "fill-[var(--accent-text)] font-mono text-[8.5px]" : "fill-[var(--fg-subtle)] font-mono text-[8.5px]"}>{live ? "LIVE" : "PLANNED"}</text>
            </g>
          );
        })}

        {boxes.map((b) => (
          <g key={b.id}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill="var(--surface)" stroke={b.id === "shadow" ? "var(--attack)" : "var(--line-strong)"} strokeOpacity={b.id === "shadow" ? 0.5 : 1} strokeDasharray={b.dashed ? "3 3" : undefined} />
            {b.tone && <circle cx={b.x + b.w - 10} cy={b.y + 10} r={3} fill={b.tone} />}
            <text x={b.x + 10} y={b.y + 20} className="fill-[var(--fg)] text-[11.5px] font-medium">{b.title}</text>
            <text x={b.x + 10} y={b.y + 35} className="fill-[var(--fg-subtle)] font-mono text-[9px]">{b.sub}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
