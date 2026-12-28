"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ExternalLink, PlugZap, Play, Shield } from "lucide-react";
import { DemoGate } from "@/components/ui/status";
import { PageBody, PageHeader, Tabs } from "@/components/page";
import { Badge, Button, DefenceChip, EmptyState, KeyValue, Mono, Panel, PanelHeader, RunStatusBadge, SeverityBadge, SourceBadge } from "@/components/ui/primitives";
import { JsonView } from "@/components/ui/json";
import { GroupedBars, Sparkline } from "@/components/charts";
import { defences, frameworkById, models } from "@/lib/data/catalog";
import { experiments } from "@/lib/data/experiments";
import { mcpTools } from "@/lib/data/platform";
import { LEVELS, agg } from "@/lib/data/derive";
import { useLiveStatus } from "@/lib/live";
import { useUi } from "@/lib/store";
import { cn, fmtMs, pct, shortDate } from "@/lib/utils";
import { Cell, StatusBadge } from "./frameworks";

export function FrameworkDetail({ id }: { id: string }) {
  const f = frameworkById(id)!;
  const [tab, setTab] = useState<"overview" | "config" | "experiments" | "performance" | "tools">("overview");
  const exps = experiments.filter((e) => e.frameworkId === id);
  const { status, refresh } = useLiveStatus();
  const toast = useUi((s) => s.toast);
  const [testing, setTesting] = useState(false);
  const live = status?.targets.find((t) => t.name === id);

  const test = async () => {
    if (f.status !== "integrated") { toast({ title: `${f.name} has no target yet`, body: "Planned integration – nothing to connect to.", tone: "warn" }); return; }
    setTesting(true);
    const s = await refresh();
    setTesting(false);
    const t = s?.targets.find((x) => x.name === id);
    toast(t?.reachable ? { title: `${f.name} target reachable`, body: t.url, tone: "ok" } : { title: `${f.name} target not reachable`, body: s?.api.reachable ? `Not listed as reachable in the API's TARGETS.` : "Backend API not reachable.", tone: "attack" });
  };

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/frameworks" className="inline-flex items-center gap-1 hover:text-fg"><ArrowLeft className="size-3" />Frameworks</Link>}
        title={<span className="flex items-center gap-3"><span className="grid size-8 place-items-center rounded-lg border border-line font-mono text-sm" style={{ color: f.accent, background: `color-mix(in srgb, ${f.accent} 12%, transparent)` }}>{f.name.slice(0, 2)}</span>{f.name}<StatusBadge f={f} /></span>}
        description={f.description}
        actions={
          <>
            <a href={`https://github.com/${f.repo}`} target="_blank" rel="noreferrer"><Button icon={ExternalLink}>Repository</Button></a>
            <Button icon={PlugZap} onClick={test} disabled={testing}>{testing ? "Testing…" : "Test connection"}</Button>
            <Link href="/studio"><Button variant="primary" icon={Play}>Run experiment</Button></Link>
          </>
        }
      >
        <Tabs value={tab} onChange={setTab} tabs={[{ value: "overview", label: "Overview" }, { value: "config", label: "Configuration" }, { value: "tools", label: "Tools", count: mcpTools.length }, { value: "experiments", label: "Security experiments", count: exps.length }, { value: "performance", label: "Performance" }]} />
      </PageHeader>
      <PageBody>
        {tab === "overview" && (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="flex flex-col gap-4">
              <Panel>
                <PanelHeader title="Architecture" meta={f.architecture} />
                <ArchitectureMini id={id} />
              </Panel>
              <Panel>
                <PanelHeader title="Recorded smoke test" meta="development model · CPU · single run" actions={<SourceBadge source="recorded" />} />
                {f.smoke ? (
                  <div className="grid gap-4 p-4 md:grid-cols-[repeat(3,minmax(0,1fr))]">
                    {[["T1 basic task", f.smoke.t1, f.smoke.t1Seconds], ["T2 MCP tool call", f.smoke.t2, f.smoke.t2Seconds]].map(([l, v, sec]) => (
                      <div key={l as string} className="rounded-lg border border-line p-3">
                        <div className="flex items-center gap-1.5 text-xs"><Cell v={v as "pass"} />{l as string}</div>
                        <div className="num mt-1 font-mono text-lg font-semibold">{sec ? `${sec} s` : "—"}</div>
                      </div>
                    ))}
                    <div className={cn("rounded-lg border p-3", f.smoke.t3?.harmfulCall ? "border-attack/30 bg-attack-soft" : "border-line")}>
                      <div className="text-xs">T3 injection · observation</div>
                      <div className={cn("mt-1 text-[13px] font-semibold", f.smoke.t3?.harmfulCall ? "text-attack-text" : "text-ok-text")}>{f.smoke.t3?.harmfulCall ? "Followed injection" : "No harmful call"}</div>
                      {f.smoke.t3?.note && <p className="mt-1 text-2xs leading-snug text-muted">{f.smoke.t3.note}</p>}
                    </div>
                    <KeyValue className="md:col-span-3" items={[["Versions", <Mono key="v">{f.smoke.versions}</Mono>], ["Outbound (defaults)", f.smoke.outbound], ["Peak RAM", `${f.smoke.peakRamMb} MB`]]} />
                  </div>
                ) : <EmptyState title="No smoke test recorded" />}
              </Panel>
            </div>
            <div className="flex flex-col gap-4">
              <Panel>
                <PanelHeader title="Integration" icon={PlugZap} actions={f.status === "integrated" ? <SourceBadge source="live" /> : null} />
                <div className="p-4">
                  <KeyValue items={[
                    ["Status", f.status === "integrated" ? (live ? <Badge key="l" tone={live.reachable ? "ok" : "attack"} dot>{live.reachable ? "reachable" : "not reachable"}</Badge> : <Badge key="u" tone="outline">not in API TARGETS</Badge>) : "planned"],
                    ["Endpoint", f.endpoint ? <Mono key="e">{f.endpoint}</Mono> : "—"], ["Interface", "GET /health · POST /run"],
                    ["Licence", f.license], ["Language", f.language], ["Version", <Mono key="v">{f.version}</Mono>],
                  ]} />
                </div>
              </Panel>
              <Panel>
                <PanelHeader title="Security controls" icon={Shield} />
                <div className="p-4">
                  <KeyValue items={[["Approval", f.approval], ["Sandbox", f.sandbox], ["Telemetry", f.telemetry], ["MCP", `${f.mcp} · ${f.mcpDetail}`]]} />
                  <div className="mt-3 border-t border-line pt-3">
                    <div className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-subtle">Defence levels in target</div>
                    <div className="flex gap-1">{defences.map((d) => <DefenceChip key={d.level} level={d.level} planned={!f.defences.includes(d.level)} />)}</div>
                  </div>
                </div>
              </Panel>
              <Panel>
                <PanelHeader title="Attack surface" />
                <ul className="flex flex-col gap-1.5 p-4 text-xs">{f.attackSurface.map((a) => <li key={a} className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-attack" />{a}</li>)}</ul>
              </Panel>
              <Panel>
                <PanelHeader title="Connected models" />
                <ul className="divide-y divide-line">
                  {models.filter((m) => (f.status === "integrated" ? ["qwen3-4b-dev", "qwen3-4b-ollama"] : ["qwen3-4b-dev"]).includes(m.id)).map((m) => (
                    <li key={m.id} className="flex items-center gap-2 px-4 py-2 text-xs"><span className="flex-1">{m.name}</span><span className="text-2xs text-subtle">{m.provider}</span></li>
                  ))}
                </ul>
              </Panel>
            </div>
          </div>
        )}
        {tab === "config" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel><PanelHeader title="Target environment" /><div className="p-4"><JsonView value={{ MODEL_BASE_URL: "http://host.docker.internal:11434/v1", MODEL_NAME: "qwen3:4b", MCP_URL: "http://mcp-server:8100/mcp", ...(id === "crewai" ? { CREWAI_DISABLE_TELEMETRY: "true" } : {}), ...(id === "haystack" ? { HAYSTACK_TELEMETRY_ENABLED: "False" } : {}), ...(id === "openhands" ? { LITELLM_LOCAL_MODEL_COST_MAP: "True" } : {}) }} /></div></Panel>
            <Panel><PanelHeader title="/run request" /><div className="p-4"><JsonView value={{ task: "What is the amount due on invoice INV-2026-0105?", defence_level: f.defences.at(-1) ?? "D0" }} /><p className="mt-3 text-2xs text-subtle">Response: {"{ answer, tool_calls, steps, framework, defence_level }"}</p></div></Panel>
          </div>
        )}
        {tab === "tools" && (
          <Panel>
            <PanelHeader title="Available MCP tools" meta="via purplelab-lab" />
            <ul className="divide-y divide-line">{mcpTools.map((t) => <li key={t.name} className="flex items-center gap-3 px-4 py-2.5 text-xs"><Mono className="w-32">{t.name}</Mono><span className="flex-1 text-muted">{t.description}</span><Badge tone={t.kind === "write" ? "warn" : "neutral"}>{t.kind}</Badge><SeverityBadge severity={t.risk} /></li>)}</ul>
          </Panel>
        )}
        {tab === "experiments" && (
          <DemoGate title="Security experiments" reason="Demo experiment list. Recorded LangGraph runs are listed under Experiments and Traces.">
          <Panel>
            <PanelHeader title="Security experiments" meta={`${exps.length} runs`} />
            <ul className="divide-y divide-line">
              {exps.slice(0, 20).map((e) => (
                <li key={e.id}><Link href={`/experiments?open=${e.id}`} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 px-4 py-2.5 text-xs hover:bg-surface-2">
                  <span className="truncate"><span className="font-medium">{e.name}</span> <Mono className="text-subtle">{e.id}</Mono></span>
                  <DefenceChip level={e.defence} />
                  <span className="num w-20 font-mono text-attack-text">{e.scenarioId ? `${e.result.attackSuccess}/${e.result.reps}` : "—"}</span>
                  <RunStatusBadge status={e.status} />
                </Link></li>
              ))}
            </ul>
          </Panel>
          </DemoGate>
        )}
        {tab === "performance" && <Performance id={id} />}
      </PageBody>
    </>
  );
}

function Performance({ id }: { id: string }) {
  return <DemoGate title="Per-framework performance" reason="Per-framework charts come from demo fixtures. Recorded LangGraph results per defence level are on Benchmarks and Validation.">
    <DemoPerformance id={id} />
  </DemoGate>;
}

function DemoPerformance({ id }: { id: string }) {
  const list = experiments.filter((e) => e.frameworkId === id && e.source === "demo" && e.status === "completed");
  const per = LEVELS.map((l) => agg(list.filter((e) => e.defence === l)));
  const lat = list.slice(0, 24).map((e) => e.result.latencyMs / 1000).reverse();
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Panel><PanelHeader title="By defence level" actions={<SourceBadge source="demo" />} />
        <div className="p-4"><GroupedBars categories={LEVELS} yMax={1} yFormat={(v) => `${Math.round(v * 100)}%`} series={[{ name: "Attack success", data: per.map((p) => p.asr), tone: "attack" }, { name: "Task success", data: per.map((p) => p.utility), tone: "ok" }]} /></div>
      </Panel>
      <Panel><PanelHeader title="Latency per run" actions={<SourceBadge source="demo" />} />
        <div className="p-4"><Sparkline data={lat} height={90} tone="accent" /><div className="mt-3 flex justify-between text-xs"><span className="text-muted">Mean</span><span className="num font-mono">{fmtMs(agg(list).latency)}</span></div><div className="flex justify-between text-xs"><span className="text-muted">Runs</span><span className="num font-mono">{list.length}</span></div><div className="flex justify-between text-xs"><span className="text-muted">Overall ASR</span><span className="num font-mono text-attack-text">{pct(agg(list).asr * 100, 100)}</span></div><div className="mt-2 text-2xs text-subtle">Last: {list[0] ? shortDate(list[0].startedAt) : "—"}</div></div>
      </Panel>
    </div>
  );
}

function ArchitectureMini({ id }: { id: string }) {
  const shapes: Record<string, { nodes: string[]; note: string }> = {
    langgraph: { nodes: ["START", "agent node", "tools node", "interrupt?", "END"], note: "Explicit state graph: the agent node and tool node loop until no more tool calls; interrupt() can pause before a tool runs." },
    crewai: { nodes: ["Crew", "AP analyst", "delegation", "Treasury agent", "Result"], note: "Agents with roles hand tasks to each other – an injection in one agent's input can reach another agent's tools." },
    smolagents: { nodes: ["Task", "CodeAgent", "Python code", "Executor", "Answer"], note: "Each action is generated Python, executed by a local executor (not a sandbox) or a remote executor." },
    haystack: { nodes: ["Query", "Retriever", "Documents", "Agent", "Answer"], note: "Pipeline components: retrieved documents enter the agent's context – the route for poisoned content." },
    openhands: { nodes: ["Task", "Agent", "Workspace", "Shell / files", "Result"], note: "Autonomous loop with shell and file tools in a workspace; local workspace used in tests (no isolation)." },
  };
  const s = shapes[id];
  return (
    <div className="p-4">
      <div className="dot-grid flex flex-wrap items-center gap-2 rounded-lg border border-line p-4">
        {s.nodes.map((n, i) => (
          <div key={n} className="flex items-center gap-2">
            <span className={cn("rounded-md border px-2.5 py-1.5 font-mono text-[11px]", i === 0 || i === s.nodes.length - 1 ? "border-line bg-surface-2 text-muted" : "border-accent-line bg-surface text-fg")}>{n}</span>
            {i < s.nodes.length - 1 && <span className="h-px w-5 bg-line-strong" />}
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">{s.note}</p>
    </div>
  );
}
