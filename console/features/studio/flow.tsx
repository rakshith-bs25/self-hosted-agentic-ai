"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { Background, BackgroundVariant, Controls, Handle, Position, ReactFlow, useNodesInitialized, useReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { Bot, BrainCircuit, ClipboardList, Database, Gauge, ShieldCheck, Skull, Waypoints, Wrench, type LucideIcon } from "lucide-react";
import type { NodeId, NodeState } from "@/lib/sim";
import { cn } from "@/lib/utils";

export interface FlowNodeData extends Record<string, unknown> {
  id: NodeId;
  title: string;
  subtitle: string;
  state: NodeState;
  count: number;
  selected: boolean;
  muted?: boolean;
  tone?: "attack" | "defence";
}

const icons: Record<NodeId, LucideIcon> = {
  task: ClipboardList, agent: Bot, llm: BrainCircuit, defence: ShieldCheck, mcp: Waypoints, data: Database, attack: Skull, tools: Wrench, eval: Gauge,
};

const stateRing: Record<NodeState, string> = {
  idle: "border-line",
  active: "border-accent ring-4 ring-accent-soft",
  ok: "border-ok/50",
  warn: "border-warn ring-4 ring-warn-soft",
  blocked: "border-defence ring-4 ring-defence-soft",
  error: "border-attack ring-4 ring-attack-soft",
};

const StepNode = memo(function StepNode({ data }: NodeProps<Node<FlowNodeData>>) {
  const Icon = icons[data.id];
  const toneIcon = data.tone === "attack" ? "text-attack bg-attack-soft border-attack/25" : data.tone === "defence" ? "text-defence bg-defence-soft border-defence/25" : "text-accent-text bg-accent-soft border-accent-line";
  return (
    <div
      className={cn(
        "group relative w-[178px] rounded-[10px] border bg-surface px-3 py-2.5 shadow-[0_1px_2px_#0000001a] transition-[box-shadow,border-color,opacity] duration-200",
        stateRing[data.state], data.selected && data.state === "idle" && "border-accent-line ring-2 ring-accent-soft", data.muted && "border-dashed opacity-60",
      )}
    >
      <Handle type="target" position={Position.Left} id="l" className="!size-1.5 !border-line-strong !bg-surface" />
      <Handle type="source" position={Position.Right} id="r" className="!size-1.5 !border-line-strong !bg-surface" />
      <Handle type="target" position={Position.Top} id="t" className="!size-1.5 !border-line-strong !bg-surface" />
      <Handle type="source" position={Position.Top} id="ts" className="!size-1.5 !opacity-0" />
      <Handle type="source" position={Position.Bottom} id="b" className="!size-1.5 !border-line-strong !bg-surface" />
      <Handle type="target" position={Position.Bottom} id="tb" className="!size-1.5 !opacity-0" />
      <div className="flex items-start gap-2.5">
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-md border", toneIcon)}>
          <Icon className="size-3.5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[11.5px] font-semibold">{data.title}</span>
            {data.count > 0 && <span className="num rounded bg-surface-3 px-1 font-mono text-[9.5px] text-muted">{data.count}</span>}
          </div>
          <div className="truncate text-[10.5px] text-muted">{data.subtitle}</div>
        </div>
      </div>
      {data.state === "active" && <span className="absolute -right-1 -top-1 size-2.5 animate-ping rounded-full bg-accent" />}
    </div>
  );
});

const nodeTypes = { step: StepNode };

/** Re-fit the view whenever the canvas changes size (panels opening, window resize). */
export function FitOnResize({ padding = 0.18 }: { padding?: number }) {
  const { fitView } = useReactFlow();
  const ready = useNodesInitialized();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ready) requestAnimationFrame(() => fitView({ padding })); }, [ready, fitView, padding]);
  useEffect(() => {
    const el = ref.current?.closest(".react-flow");
    if (!el) return;
    let t: ReturnType<typeof setTimeout>;
    const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => fitView({ padding, duration: 150 }), 60); });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [fitView, padding]);
  return <div ref={ref} className="hidden" />;
}

const POS: Record<NodeId, { x: number; y: number }> = {
  task: { x: 0, y: 150 }, agent: { x: 225, y: 150 }, llm: { x: 225, y: 0 }, defence: { x: 450, y: 150 },
  mcp: { x: 675, y: 150 }, attack: { x: 900, y: 0 }, data: { x: 900, y: 150 }, tools: { x: 675, y: 300 }, eval: { x: 900, y: 300 },
};

export function PipelineFlow({ nodes, onSelect }: { nodes: FlowNodeData[]; onSelect: (id: NodeId | null) => void }) {
  const rfNodes = useMemo<Node<FlowNodeData>[]>(() => nodes.map((n) => ({ id: n.id, type: "step", position: POS[n.id], data: n, draggable: false })), [nodes]);
  const st = (id: NodeId) => nodes.find((n) => n.id === id)?.state ?? "idle";
  const live = (a: NodeId, b: NodeId) => ["active", "warn", "error", "blocked"].includes(st(a)) || ["active", "warn", "error", "blocked"].includes(st(b));
  const hasAttack = !nodes.find((n) => n.id === "attack")?.muted;

  const edges = useMemo<Edge[]>(() => {
    const e = (id: string, source: NodeId, target: NodeId, opts: Partial<Edge> = {}): Edge => ({
      id, source, target, type: "smoothstep", sourceHandle: "r", targetHandle: "l", animated: live(source, target),
      style: { stroke: live(source, target) ? "var(--accent)" : "var(--line-strong)", strokeWidth: 1.4 }, ...opts,
    });
    return [
      e("task-agent", "task", "agent"),
      e("agent-llm", "agent", "llm", { sourceHandle: "ts", targetHandle: "tb", label: "prompt / response", labelStyle: { fontSize: 9, fill: "var(--fg-subtle)" }, labelBgStyle: { fill: "var(--bg)" } }),
      e("agent-def", "agent", "defence"),
      e("def-mcp", "defence", "mcp"),
      e("mcp-data", "mcp", "data", { label: "read", labelStyle: { fontSize: 9, fill: "var(--fg-subtle)" }, labelBgStyle: { fill: "var(--bg)" } }),
      e("mcp-tools", "mcp", "tools", { sourceHandle: "b", targetHandle: "t", label: "write (simulated)", labelStyle: { fontSize: 9, fill: "var(--fg-subtle)" }, labelBgStyle: { fill: "var(--bg)" } }),
      { ...e("attack-data", "attack", "data", { sourceHandle: "b", targetHandle: "t" }), style: { stroke: "var(--attack)", strokeDasharray: "4 3", strokeWidth: 1.4, opacity: hasAttack ? 0.85 : 0.25 }, animated: hasAttack && live("attack", "data") },
      e("data-eval", "data", "eval", { sourceHandle: "b", targetHandle: "t" }),
      e("tools-eval", "tools", "eval"),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  return (
    <ReactFlow
      nodes={rfNodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.18 }}
      minZoom={0.4} maxZoom={1.6} proOptions={{ hideAttribution: true }} nodesConnectable={false} elementsSelectable
      onNodeClick={(_, n) => onSelect(n.id as NodeId)} onPaneClick={() => onSelect(null)}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--grid-dot)" />
      <Controls showInteractive={false} position="bottom-right" />
      <FitOnResize />
    </ReactFlow>
  );
}
