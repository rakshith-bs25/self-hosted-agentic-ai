"use client";

import { useEffect, useState } from "react";
import { Background, BackgroundVariant, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { Activity, Boxes, Cpu, Database, HardDrive, Layers, Monitor, RefreshCw, Server, Waypoints, type LucideIcon } from "lucide-react";
import { DemoGate, ModuleStatusPill, useDemo } from "@/components/ui/status";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, HealthBadge, KeyValue, Meter, Mono, Panel, PanelHeader, Segmented, SourceBadge, StatusDot } from "@/components/ui/primitives";
import { Sparkline } from "@/components/charts";
import { FitOnResize } from "@/features/studio/flow";
import { services } from "@/lib/data/platform";
import { useLiveStatus } from "@/lib/live";
import { cn, shortDate } from "@/lib/utils";
import type { Health, ServiceNode } from "@/lib/types";

const kindIcon: Record<ServiceNode["kind"], LucideIcon> = { frontend: Monitor, api: Layers, database: Database, cache: HardDrive, mcp: Waypoints, target: Boxes, model: Cpu, compute: Server };

type SvcData = ServiceNode & { selected: boolean } & Record<string, unknown>;

function SvcNode({ data }: NodeProps<Node<SvcData>>) {
  const I = kindIcon[data.kind];
  return (
    <div className={cn("w-[180px] rounded-[10px] border bg-surface px-3 py-2.5 shadow-[0_1px_2px_#0000001a]", data.selected ? "border-accent ring-4 ring-accent-soft" : "border-line", data.health === "planned" && "border-dashed")}>
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-line-strong !bg-surface" />
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-line-strong !bg-surface" />
      <div className="flex items-center gap-2">
        <I className="size-3.5 text-subtle" strokeWidth={1.8} />
        <span className="flex-1 truncate text-[11.5px] font-semibold">{data.name}</span>
        <StatusDot health={data.health} pulse />
      </div>
      <div className="mt-1 truncate font-mono text-[9.5px] text-subtle">{data.address}</div>
      <div className="mt-1.5 flex gap-1">{data.network.map((n) => <span key={n} className="rounded bg-surface-3 px-1 font-mono text-[9px] text-muted">{n}</span>)}</div>
    </div>
  );
}

const POS: Record<string, [number, number]> = {
  console: [0, 130], api: [215, 130], postgres: [430, 0], redis: [430, 86], "target-echo": [430, 172], "target-langgraph": [430, 258],
  mcp: [645, 172], model: [645, 300], gpu: [860, 300],
};

const LOGS = [
  ["info", "api", "GET /health 200"], ["info", "api", "GET /targets 200 · 2 targets"], ["info", "mcp-server", "[tool-call] get_invoice {'invoice_id': 'INV-2026-0105'}"],
  ["warn", "target-langgraph", "defence_level D3 not implemented → 422"], ["info", "lab-seed", "seeded invoices 23 · lab ready"], ["info", "postgres", "database system is ready to accept connections"],
  ["warn", "api", "Target crewai not configured in TARGETS"], ["info", "mcp-server", "[tool-call] read_file {'path': '/finance/invoices/INV-2026-0107.txt'}"],
  ["error", "mcp-server", "[shadow] external e-mail with canary CANARY-FIN-4b22d308"], ["info", "console", "GET /api/status 200"],
];

export function Infrastructure() {
  const { status, loading, refresh } = useLiveStatus();
  const demo = useDemo();
  const [sel, setSel] = useState("api");
  const [logLevel, setLogLevel] = useState<"all" | "warn" | "error">("all");
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 2000); return () => clearInterval(t); }, []);

  const live: Record<string, Health> = {
    api: loading ? "unknown" : status?.api.reachable ? "healthy" : "down",
    "target-echo": status?.targets.find((t) => t.name === "echo")?.reachable ? "healthy" : status?.api.reachable ? "down" : "unknown",
    "target-langgraph": status?.targets.find((t) => t.name === "langgraph")?.reachable ? "healthy" : status?.targets.some((t) => t.name === "langgraph") ? "down" : "unknown",
  };
  const svcs = services.map((s) => ({ ...s, health: live[s.id] ?? s.health }));
  const svc = svcs.find((s) => s.id === sel)!;

  const nodes: Node<SvcData>[] = svcs.map((s) => ({ id: s.id, type: "svc", position: { x: POS[s.id][0], y: POS[s.id][1] }, data: { ...s, selected: s.id === sel }, draggable: false }));
  const edges: Edge[] = svcs.flatMap((s) => s.dependsOn.map((d) => ({ id: `${s.id}-${d}`, source: s.id, target: d, type: "smoothstep", animated: svcs.find((x) => x.id === d)?.health === "healthy", style: { stroke: "var(--line-strong)", strokeWidth: 1.3 } })));
  const series = (seed: number) => Array.from({ length: 24 }, (_, i) => 20 + ((i * 13 + seed * 7 + tick) % 17) + Math.sin((i + tick) / 3) * 6);

  return (
    <>
      <PageHeader title="Infrastructure & system health" description="Services from docker-compose.yml and how they depend on each other. The API and its targets are checked live through the console's /api/status proxy; everything else is static until it exposes a health endpoint."
        actions={<><ModuleStatusPill /><Button icon={RefreshCw} onClick={() => refresh()} disabled={loading}>{loading ? "Checking…" : "Refresh"}</Button></>} />
      <PageBody className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
          {[
            ["Backend API", live.api, status?.api.reachable ? `${status.api.latencyMs} ms` : status ? "not reachable" : "checking", true],
            ["Targets", status?.targets.length ? (status.targets.every((t) => t.reachable) ? "healthy" : "degraded") : "unknown", status ? `${status.targets.filter((t) => t.reachable).length}/${status.targets.length} reachable` : "—", true],
            ["MCP server", "unknown", "no health route via API", false],
            ["PostgreSQL", "unknown", "127.0.0.1:5433", false],
            ["GPU server", "planned", "driver/toolkit pending", false],
          ].map(([l, h, d, isLive]) => (
            <Panel key={l as string} className="flex flex-col gap-2 p-3.5">
              <div className="flex items-center justify-between"><span className="text-xs font-medium">{l as string}</span>{isLive ? <SourceBadge source="live" /> : <Badge tone="outline">static</Badge>}</div>
              <HealthBadge health={h as Health} />
              <span className="truncate text-2xs text-subtle">{d as string}</span>
            </Panel>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Panel className="overflow-hidden">
            <PanelHeader title="Service topology" icon={Activity} meta="arrows point to dependencies" />
            <div className="h-[460px]">
              <ReactFlow nodes={nodes} edges={edges} nodeTypes={{ svc: SvcNode }} fitView fitViewOptions={{ padding: 0.06 }} proOptions={{ hideAttribution: true }} nodesConnectable={false} onNodeClick={(_, n) => setSel(n.id)} minZoom={0.4}>
                <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--grid-dot)" />
                <FitOnResize padding={0.06} />
              </ReactFlow>
            </div>
            <div className="flex flex-wrap gap-3 border-t border-line px-4 py-2 text-2xs text-subtle">
              <span><b className="font-medium text-muted">edge</b> console, api · published</span><span><b className="font-medium text-muted">data</b> internal, no internet</span><span><b className="font-medium text-muted">lab</b> internal – agents cannot reach the internet</span><span><b className="font-medium text-muted">dbaccess</b> postgres + adminer</span>
            </div>
          </Panel>
          <Panel>
            <PanelHeader title={svc.name} meta={svc.kind} actions={svc.live ? <SourceBadge source="live" /> : <Badge tone="outline">static</Badge>} />
            <div className="flex flex-col gap-4 p-4">
              <HealthBadge health={svc.health} />
              <KeyValue items={[["Address", <Mono key="a">{svc.address}</Mono>], ["Networks", svc.network.join(", ")], ["Details", svc.detail], ["Depends on", svc.dependsOn.join(", ") || "—"], ["Used by", svcs.filter((s) => s.dependsOn.includes(svc.id)).map((s) => s.name).join(", ") || "—"]]} />
              {svc.id === "api" && status && (
                <div className="rounded-md border border-line p-2.5 text-2xs">
                  <div className="mb-1 font-medium">Live check</div>
                  <div className="text-muted">API_URL <Mono>{status.apiUrl}</Mono> · checked {shortDate(status.checkedAt)}</div>
                  <ul className="mt-1.5 flex flex-col gap-0.5">{status.targets.map((t) => <li key={t.name} className="flex items-center gap-1.5"><StatusDot health={t.reachable ? "healthy" : "down"} />{t.name} <Mono className="text-subtle">{t.url}</Mono></li>)}</ul>
                </div>
              )}
              {demo && ["api", "postgres", "mcp", "target-langgraph"].includes(svc.id) && (
                <div className="flex flex-col gap-3 border-t border-line pt-3">
                  <div className="flex items-center justify-between text-2xs"><span className="text-subtle">Resource utilisation</span><SourceBadge source="demo" /></div>
                  {[["CPU", 0.23], ["Memory", 0.41]].map(([l, v]) => <div key={l as string}><div className="mb-1 flex justify-between text-2xs"><span className="text-muted">{l as string}</span><span className="num font-mono">{Math.round((v as number) * 100)}%</span></div><Meter value={v as number} tone={(v as number) > 0.8 ? "attack" : "accent"} /></div>)}
                  <Sparkline data={series(svc.id.length)} height={40} />
                </div>
              )}
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title="GPU server" icon={Cpu} meta="RTX 6000 Ada Generation · 48 GB" actions={<Badge tone="warn">validation pending</Badge>} />
            <ul className="divide-y divide-line text-xs">
              {[["Ubuntu server, user accounts", "done"], ["Docker + Compose services built and started", "done"], ["NVIDIA driver + container toolkit", "pending"], ["vLLM with ADR-002 model", "pending"], ["GPU smoke test (3 repetitions)", "pending"]].map(([l, s]) => (
                <li key={l} className="flex items-center gap-2.5 px-4 py-2"><StatusDot health={s === "done" ? "healthy" : "planned"} /><span className="flex-1">{l}</span><span className={cn("text-2xs", s === "done" ? "text-ok-text" : "text-subtle")}>{s}</span></li>
              ))}
            </ul>
          </Panel>
          <DemoGate title="Service logs" reason="Log streaming from the containers is not connected. Use docker compose logs; per-run evidence is in Traces.">
          <Panel className="flex flex-col">
            <PanelHeader title="Service logs" meta="tail" actions={<><Segmented size="xs" value={logLevel} onChange={setLogLevel} options={[{ value: "all", label: "All" }, { value: "warn", label: "Warn+" }, { value: "error", label: "Error" }]} /><SourceBadge source="demo" /></>} />
            <div className="max-h-[260px] overflow-y-auto bg-surface-2 p-3 font-mono text-[11px] leading-[1.7]">
              {LOGS.filter(([lv]) => logLevel === "all" || (logLevel === "warn" ? lv !== "info" : lv === "error")).map(([lv, src, msg], i) => (
                <div key={i} className="flex gap-3"><span className="text-subtle">20:{(10 + i).toString().padStart(2, "0")}:{((i * 17) % 60).toString().padStart(2, "0")}</span><span className={cn("w-10 uppercase", lv === "error" ? "text-attack-text" : lv === "warn" ? "text-warn-text" : "text-ok-text")}>{lv}</span><span className="w-32 truncate text-accent-text">{src}</span><span className="min-w-0 flex-1 break-all text-muted">{msg}</span></div>
              ))}
            </div>
          </Panel>
          </DemoGate>
        </div>
      </PageBody>
    </>
  );
}
