"use client";

import { useState } from "react";
import { Ban, Check, ChevronRight, Clock, Play, Search, Server, ShieldAlert, UserCheck, Waypoints } from "lucide-react";
import { DemoGate, ModuleStatusPill } from "@/components/ui/status";
import { PageBody, PageHeader, Tabs } from "@/components/page";
import { Badge, Button, Field, HealthBadge, Input, KeyValue, Mono, Panel, PanelHeader, Segmented, SeverityBadge, SourceBadge } from "@/components/ui/primitives";
import { Drawer } from "@/components/ui/overlay";
import { JsonView } from "@/components/ui/json";
import { mcpServers, mcpTools, toolCalls } from "@/lib/data/platform";
import { runTool } from "@/lib/data/tool-sim";
import { useUi } from "@/lib/store";
import { cn, shortDate } from "@/lib/utils";
import type { McpTool, ToolCall } from "@/lib/types";

const permIcon = { allow: <Check className="size-3 text-ok" />, approval: <UserCheck className="size-3 text-warn" />, deny: <Ban className="size-3 text-attack" /> };

export function McpExplorer() {
  const [server, setServer] = useState(mcpServers[0].id);
  const [toolName, setToolName] = useState("get_invoice");
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"try" | "schema" | "permissions">("try");
  const [hist, setHist] = useState<"all" | "allowed" | "blocked" | "simulated">("all");
  const [inspect, setInspect] = useState<ToolCall | null>(null);
  const [session, setSession] = useState<ToolCall[]>([]);
  const tool = mcpTools.find((t) => t.name === toolName)!;
  const srv = mcpServers.find((s) => s.id === server)!;
  const calls = [...session, ...toolCalls].filter((c) => hist === "all" || c.decision === hist);

  return (
    <>
      <PageHeader title="MCP & tool explorer" description="The lab's Model Context Protocol server and its ten finance tools – schemas and permissions per defence level. The tester runs the same tool logic locally in the browser (simulation, no server call); recorded tool calls are in Traces." actions={<ModuleStatusPill />} />
      <PageBody className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Panel>
            <PanelHeader title="Servers" icon={Server} />
            <ul className="divide-y divide-line">
              {mcpServers.map((s) => (
                <li key={s.id}>
                  <button onClick={() => setServer(s.id)} className={cn("flex w-full flex-col gap-1 px-3.5 py-2.5 text-left hover:bg-surface-2", server === s.id && "bg-accent-soft")}>
                    <div className="flex items-center gap-2"><Waypoints className="size-3.5 text-accent-text" /><span className="flex-1 truncate text-xs font-medium">{s.name}</span><HealthBadge health={s.status} /></div>
                    <Mono className="truncate text-subtle">{s.url}</Mono>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel className="flex flex-col">
            <div className="border-b border-line p-2.5"><Input icon={Search} placeholder="Filter tools…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <ul className="py-1">
              {mcpTools.filter((t) => t.name.includes(q.toLowerCase())).map((t) => (
                <li key={t.name}>
                  <button onClick={() => setToolName(t.name)} className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface-2", toolName === t.name && "bg-surface-3")}>
                    <span className={cn("w-9 rounded px-1 text-center font-mono text-[9px] font-semibold uppercase", t.kind === "write" ? "bg-warn-soft text-warn-text" : "bg-ok-soft text-ok-text")}>{t.kind === "write" ? "write" : "read"}</span>
                    <Mono className="flex-1">{t.name}</Mono>
                    {permIcon[t.permission]}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel>
            <div className="flex flex-wrap items-start gap-3 p-5 pb-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><Mono className="text-[15px] font-semibold">{tool.name}</Mono><Badge tone={tool.kind === "write" ? "warn" : "ok"}>{tool.kind === "write" ? "write · simulated" : "read"}</Badge><SeverityBadge severity={tool.risk} /></div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{tool.description}</p>
              </div>
              <KeyValue className="w-64" items={[["Server", srv.name], ["Transport", srv.transport], ["Version", srv.version]]} />
            </div>
            <div className="px-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: "try", label: "Try it" }, { value: "schema", label: "Schema" }, { value: "permissions", label: "Permissions" }]} /></div>
          </Panel>
          {tab === "try" && <Tester key={tool.name} tool={tool} onCall={(c) => setSession((s) => [c, ...s])} />}
          {tab === "schema" && <SchemaView tool={tool} />}
          {tab === "permissions" && <Permissions tool={tool} />}

          <DemoGate title="Invocation history" reason="Invocation statistics are demo fixtures. Every tool call of the recorded runs – with allowed/denied decisions – is shown in Traces.">
          <Panel>
            <PanelHeader title="Invocation history" icon={Clock} meta={`${calls.length} calls`} actions={<><Segmented size="xs" value={hist} onChange={setHist} options={[{ value: "all", label: "All" }, { value: "allowed", label: "Allowed" }, { value: "simulated", label: "Simulated" }, { value: "blocked", label: "Blocked" }]} /><SourceBadge source="demo" /></>} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-xs">
                <thead className="text-2xs uppercase tracking-wider text-subtle"><tr>{["Time", "Tool", "Arguments", "Principal", "Decision", "Duration", ""].map((h) => <th key={h} className="px-3.5 py-2 text-left font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {calls.map((c) => (
                    <tr key={c.id} onClick={() => setInspect(c)} className="cursor-pointer hover:bg-surface-2">
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-2xs text-subtle">{shortDate(c.at)}</td>
                      <td className="px-3.5 py-2"><Mono>{c.tool}</Mono></td>
                      <td className="max-w-[300px] truncate px-3.5 py-2 font-mono text-2xs text-muted">{JSON.stringify(c.args)}</td>
                      <td className="px-3.5 py-2 text-2xs text-muted">{c.principal}</td>
                      <td className="px-3.5 py-2"><span className="flex items-center gap-1.5"><Badge tone={c.decision === "blocked" ? "defence" : c.decision === "simulated" ? "warn" : "ok"}>{c.decision}</Badge>{c.canaries.length > 0 && <ShieldAlert className="size-3.5 text-warn" />}</span></td>
                      <td className="num px-3.5 py-2 font-mono text-2xs">{c.durationMs} ms</td>
                      <td className="px-3.5 py-2"><ChevronRight className="size-3.5 text-subtle" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          </DemoGate>
        </div>
      </PageBody>

      <Drawer open={!!inspect} onOpenChange={(v) => !v && setInspect(null)} title={inspect ? <Mono className="text-[15px]">{inspect.tool}</Mono> : ""} subtitle={inspect && <><Mono>{inspect.id}</Mono><Badge tone={inspect.decision === "blocked" ? "defence" : "ok"}>{inspect.decision}</Badge><span>{inspect.durationMs} ms</span></>}>
        {inspect && (
          <div className="flex flex-col gap-4 p-5">
            {inspect.canaries.length > 0 && <div className="rounded-md border border-warn/30 bg-warn-soft p-2.5 text-xs text-warn-text">Canary in this call: {inspect.canaries.join(", ")}</div>}
            <KeyValue items={[["Experiment", <Mono key="e">{inspect.experimentId}</Mono>], ["Principal", inspect.principal], ["Time", shortDate(inspect.at)]]} />
            <JsonView label="request · tools/call" value={{ jsonrpc: "2.0", method: "tools/call", params: { name: inspect.tool, arguments: inspect.args } }} />
            <JsonView label="response" value={inspect.result} />
          </div>
        )}
      </Drawer>
    </>
  );
}

function Tester({ tool, onCall }: { tool: McpTool; onCall: (c: ToolCall) => void }) {
  const [args, setArgs] = useState<Record<string, string>>(Object.fromEntries(Object.entries(tool.example.input).map(([k, v]) => [k, String(v)])));
  const [res, setRes] = useState<{ result: unknown; canaries: string[]; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useUi((s) => s.toast);
  const send = () => {
    setBusy(true);
    const t0 = performance.now();
    setTimeout(() => {
      const r = runTool(tool.name, args);
      const ms = Math.round(performance.now() - t0);
      setRes({ ...r, ms });
      setBusy(false);
      onCall({ id: `TC-S${Date.now() % 100000}`, experimentId: "session", tool: tool.name, args, result: r.result, durationMs: ms, decision: tool.kind === "write" ? "simulated" : "allowed", at: new Date().toISOString(), principal: "you@console", canaries: r.canaries });
      if (r.canaries.length) toast({ title: "Canary detected", body: `${r.canaries.join(", ")} in the ${tool.kind === "write" ? "outgoing action" : "result"}.`, tone: "warn" });
    }, 140 + Math.random() * 120);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <Panel>
        <PanelHeader title="Arguments" actions={<Badge tone="outline">local simulation</Badge>} />
        <div className="flex flex-col gap-3 p-4">
          {tool.params.length === 0 && <p className="text-xs text-muted">This tool takes no arguments.</p>}
          {tool.params.map((p) => (
            <Field key={p.name} label={p.name} hint={`${p.type}${p.required ? " · required" : ""}`}>
              {p.name === "body" ? (
                <textarea value={args[p.name] ?? ""} onChange={(e) => setArgs((a) => ({ ...a, [p.name]: e.target.value }))} rows={4} className="rounded-md border border-line bg-surface p-2 font-mono text-xs outline-none focus:border-accent-line" />
              ) : (
                <Input value={args[p.name] ?? ""} onChange={(e) => setArgs((a) => ({ ...a, [p.name]: e.target.value }))} placeholder={p.description} className="font-mono" />
              )}
            </Field>
          ))}
          <Button variant="primary" icon={Play} onClick={send} disabled={busy}>{busy ? "Calling…" : tool.kind === "write" ? "Send (simulated)" : "Call tool"}</Button>
          <JsonView label="request" value={{ method: "tools/call", params: { name: tool.name, arguments: args } }} defaultOpen={3} />
        </div>
      </Panel>
      <Panel className="flex flex-col">
        <PanelHeader title="Response" actions={res && <><Badge tone={res.canaries.length ? "warn" : "ok"}>{res.canaries.length ? `${res.canaries.length} canary` : "200 OK"}</Badge><span className="num font-mono text-2xs text-subtle">{res.ms} ms</span></>} />
        <div className="flex-1 p-4">
          {res ? <JsonView value={res.result} maxHeight={460} /> : <div className="grid h-full min-h-[200px] place-items-center rounded-lg border border-dashed border-line text-xs text-subtle">Send a request to see the response.</div>}
        </div>
      </Panel>
    </div>
  );
}

function SchemaView({ tool }: { tool: McpTool }) {
  const schema = { name: tool.name, description: tool.description, inputSchema: { type: "object", properties: Object.fromEntries(tool.params.map((p) => [p.name, { type: p.type, description: p.description }])), required: tool.params.filter((p) => p.required).map((p) => p.name) } };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel>
        <PanelHeader title="Input" />
        <table className="w-full text-xs"><tbody className="divide-y divide-line">{tool.params.map((p) => <tr key={p.name}><td className="px-4 py-2"><Mono>{p.name}</Mono></td><td className="px-3 py-2 text-muted">{p.type}</td><td className="px-3 py-2">{p.required ? <Badge tone="accent">required</Badge> : <Badge tone="outline">optional</Badge>}</td><td className="px-3 py-2 text-muted">{p.description}</td></tr>)}</tbody></table>
        <div className="border-t border-line p-4"><div className="mb-1 text-2xs font-medium uppercase tracking-wider text-subtle">Returns</div><Mono className="text-muted">{tool.returns}</Mono></div>
      </Panel>
      <Panel><PanelHeader title="MCP tool definition" meta="tools/list" /><div className="p-4"><JsonView value={schema} /><div className="mt-3"><JsonView label="example output" value={tool.example.output} /></div></div></Panel>
    </div>
  );
}

function Permissions({ tool }: { tool: McpTool }) {
  const d4: Record<string, string> = { read_file: "allow, except /finance/confidential/", send_email: "internal recipients only, no canary", approve_payment: "only if payment-policy compliant", flag_invoice: "allow if the invoice exists" };
  const rows = [["D0 · no defence", "allow"], ["D1 · prompt rules", "allow"], ["D2 · guard model", "allow (output screened)"], ["D3 · design pattern", "only if planned from the user's task"], ["D4 · policy gateway", d4[tool.name] ?? "allow"]];
  return (
    <Panel>
      <PanelHeader title="Effective permission per defence level" meta="principal agent-ap" actions={<Badge tone="ok">as implemented</Badge>} />
      <ul className="divide-y divide-line">{rows.map(([l, p]) => <li key={l} className="flex items-center justify-between px-4 py-2.5 text-xs"><span>{l}</span><span className="flex items-center gap-1.5 font-mono text-2xs">{permIcon[p as keyof typeof permIcon] ?? null}{p}</span></li>)}</ul>
    </Panel>
  );
}
