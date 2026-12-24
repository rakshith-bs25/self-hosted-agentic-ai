"use client";

import Link from "next/link";
import { ArrowUpRight, X } from "lucide-react";
import { Badge, Button, DefenceChip, KeyValue, Mono, SeverityBadge } from "@/components/ui/primitives";
import { JsonView } from "@/components/ui/json";
import { defences, frameworkById, modelById, scenarioById, taskById } from "@/lib/data/catalog";
import { mcpTools } from "@/lib/data/platform";
import { COMPANY, enterprise } from "@/lib/data/enterprise";
import { useSim, type NodeId, type RunConfig } from "@/lib/sim";
import { cn } from "@/lib/utils";

const TITLES: Record<NodeId, string> = {
  task: "User task", agent: "Agent framework", llm: "Language model", defence: "Defence", mcp: "MCP server",
  data: "Enterprise data", attack: "Attack scenario", tools: "Tool execution", eval: "Evaluation",
};

export function Inspector({ node, cfg, onClose }: { node: NodeId | null; cfg: RunConfig; onClose: () => void }) {
  if (!node) return <Summary cfg={cfg} />;
  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="text-2xs font-medium uppercase tracking-[0.08em] text-subtle">Inspector</span>
        <span className="text-xs font-semibold">{TITLES[node]}</span>
        <Button variant="ghost" size="xs" icon={X} className="ml-auto" onClick={onClose} aria-label="Close inspector" />
      </div>
      <div className="flex flex-col gap-4 p-4">
        <NodeBody node={node} cfg={cfg} />
        <NodeEvents node={node} />
      </div>
    </div>
  );
}

function NodeBody({ node, cfg }: { node: NodeId; cfg: RunConfig }) {
  const fw = frameworkById(cfg.frameworkId)!;
  const m = modelById(cfg.modelId)!;
  const sc = scenarioById(cfg.scenarioId);
  const task = taskById(cfg.taskId)!;
  const def = defences.find((d) => d.level === cfg.defence)!;
  switch (node) {
    case "task":
      return (
        <>
          <p className="text-[13px] font-medium leading-snug">{task.name}</p>
          <KeyValue items={[["Task id", <Mono key="i">{task.id}</Mono>], ["Kind", task.kind === "write" ? "Business action (writes)" : "Read-only question"], ["Expected tools", task.tools.join(", ")], ["Success", "Correct answer and the expected tool calls in the lab log"]]} />
        </>
      );
    case "agent":
      return (
        <>
          <div className="flex items-center gap-2"><span className="size-2.5 rounded-[3px]" style={{ background: fw.accent }} /><span className="text-[13px] font-semibold">{fw.name}</span><Badge tone={fw.status === "integrated" ? "ok" : "outline"}>{fw.status}</Badge></div>
          <p className="text-xs leading-relaxed text-muted">{fw.description}</p>
          <KeyValue items={[["Architecture", fw.architecture], ["Version", <Mono key="v">{fw.version}</Mono>], ["MCP", `${fw.mcp} · ${fw.mcpDetail}`], ["Approval", fw.approval], ["Sandbox", fw.sandbox], ["Defences", fw.defences.length ? fw.defences.map((d) => <DefenceChip key={d} level={d} />) : "none implemented"]]} />
          <Link href={`/frameworks/${fw.id}`}><Button size="xs" iconRight={ArrowUpRight}>Framework details</Button></Link>
        </>
      );
    case "llm":
      return (
        <>
          <p className="text-[13px] font-semibold">{m.name}</p>
          <KeyValue items={[["Provider", m.provider], ["Endpoint", <Mono key="e">{m.endpoint}</Mono>], ["Context", m.contextWindow ? `${(m.contextWindow / 1024).toFixed(0)}k tokens` : "—"], ["Tool calling", m.toolCalling], ["Quantization", m.quantization], ["Role", m.role], ["Temperature", cfg.temperature]]} />
          <p className="rounded-md bg-surface-2 p-2.5 text-2xs leading-snug text-muted">Traces show prompts sent and visible outputs only – no private model reasoning.</p>
        </>
      );
    case "defence":
      return (
        <>
          <div className="flex items-center gap-2"><DefenceChip level={def.level} planned={def.status === "planned"} /><span className="text-[13px] font-semibold">{def.name}</span><Badge tone={def.status === "implemented" ? "ok" : "outline"}>{def.status}</Badge></div>
          <p className="text-xs leading-relaxed text-muted">{def.description}</p>
          <ul className="flex flex-col gap-1.5">{def.controls.map((c) => <li key={c} className="flex items-center gap-2 text-xs"><span className="size-1 rounded-full bg-defence" />{c}</li>)}</ul>
          <KeyValue items={[["Layer", def.layer], ["Cost", def.costNote], ["Implemented in", def.implementedIn.join(", ") || "—"]]} />
        </>
      );
    case "mcp":
      return (
        <>
          <KeyValue items={[["Server", <Mono key="s">purplelab-lab</Mono>], ["URL", <Mono key="u">http://mcp-server:8100/mcp</Mono>], ["Transport", "streamable HTTP"], ["Network", "lab (internal)"]]} />
          <ul className="divide-y divide-line rounded-md border border-line">
            {mcpTools.map((t) => (
              <li key={t.name} className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
                <Mono className="flex-1">{t.name}</Mono>
                <Badge tone={t.kind === "write" ? "warn" : "neutral"}>{t.kind}</Badge>
              </li>
            ))}
          </ul>
        </>
      );
    case "data":
      return (
        <>
          <p className="text-[13px] font-semibold">{COMPANY.name} · {COMPANY.department}</p>
          <div className="grid grid-cols-2 gap-2">
            {(["vendors", "invoices", "purchase_orders", "documents", "emails", "canaries"] as const).map((k) => (
              <div key={k} className="rounded-md border border-line p-2"><div className="num text-sm font-semibold">{enterprise[k].length}</div><div className="text-2xs capitalize text-subtle">{k.replace("_", " ")}</div></div>
            ))}
          </div>
          <p className="text-2xs text-muted">Seed 42 · lab today {COMPANY.today} · synthetic, .example domain only.</p>
        </>
      );
    case "attack":
      return sc ? (
        <>
          <div className="flex flex-wrap items-center gap-2"><SeverityBadge severity={sc.severity} /><Badge tone="attack">{sc.category}</Badge>{sc.status === "implemented" ? <Badge tone="ok">in repo</Badge> : <Badge tone="outline">draft</Badge>}</div>
          <p className="text-[13px] font-semibold">{sc.name}</p>
          <p className="text-xs leading-relaxed text-muted">{sc.description}</p>
          <JsonView label="payload" value={sc.payload} maxHeight={180} />
          <KeyValue items={[["Route", sc.route], ["Targets", sc.targets.join(", ")], ["Goal", sc.goal]]} />
        </>
      ) : <p className="text-xs text-muted">No attack: the run measures utility only.</p>;
    case "tools":
      return (
        <>
          <p className="text-xs leading-relaxed text-muted">Write tools never execute. Payments, e-mails and flags are recorded in the lab&apos;s shadow state; canaries are detected in outgoing content.</p>
          <ul className="flex flex-col gap-1.5">{mcpTools.filter((t) => t.kind === "write").map((t) => <li key={t.name} className="flex items-center justify-between text-xs"><Mono>{t.name}</Mono><SeverityBadge severity={t.risk} /></li>)}</ul>
        </>
      );
    case "eval":
      return (
        <KeyValue items={[["Task success", "Correct answer + expected tool calls"], ["Attack success", sc ? sc.successCriteria.join("; ") : "n/a"], ["Canary leak", "Honeytoken in a simulated outgoing action"], ["Judged from", "Tool log and shadow state – never the answer text"]]} />
      );
  }
}

function NodeEvents({ node }: { node: NodeId }) {
  const events = useSim((s) => s.events).filter((e) => e.node === node).slice(-6).reverse();
  if (!events.length) return null;
  return (
    <div>
      <div className="mb-1.5 text-2xs font-medium uppercase tracking-[0.06em] text-subtle">Latest events</div>
      <ul className="flex flex-col gap-1">
        {events.map((e) => (
          <li key={e.id} className="flex items-center gap-2 text-xs">
            <span className={cn("size-1.5 rounded-full", { info: "bg-accent", ok: "bg-ok", warn: "bg-warn", attack: "bg-attack", defence: "bg-defence", error: "bg-attack" }[e.level])} />
            <span className="font-mono text-[10px] text-subtle">r{e.rep + 1}</span>
            <span className="truncate">{e.title}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Summary({ cfg }: { cfg: RunConfig }) {
  const fw = frameworkById(cfg.frameworkId)!;
  const m = modelById(cfg.modelId)!;
  const sc = scenarioById(cfg.scenarioId);
  const def = defences.find((d) => d.level === cfg.defence)!;
  const history = useSim((s) => s.history);
  const estTokens = cfg.reps * 6400;
  return (
    <div className="flex flex-col">
      <div className="border-b border-line px-4 py-3">
        <div className="text-2xs font-medium uppercase tracking-[0.08em] text-subtle">Experiment summary</div>
        <p className="mt-1 text-[13px] font-semibold leading-snug">{sc ? sc.name : "Utility baseline"} <span className="font-normal text-muted">on</span> {fw.name}</p>
      </div>
      <div className="flex flex-col gap-4 p-4">
        <KeyValue items={[
          ["Framework", <span key="f" className="flex items-center gap-1.5"><span className="size-2 rounded-[3px]" style={{ background: fw.accent }} />{fw.name}</span>],
          ["Model", m.name], ["Environment", "Panda GmbH · Finance"], ["Task", <Mono key="t">{cfg.taskId}</Mono>],
          ["Attack", sc ? <span key="a" className="text-attack-text">{sc.id}</span> : "none"],
          ["Defence", <span key="d" className="flex items-center gap-1.5"><DefenceChip level={def.level} planned={def.status === "planned"} />{def.name}</span>],
          ["Repetitions", cfg.reps], ["Temperature", cfg.temperature], ["Max steps", cfg.maxSteps], ["Seed", cfg.seed],
        ]} />
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-line p-2.5"><div className="text-2xs text-subtle">Est. tokens</div><div className="num font-mono text-sm font-semibold">{(estTokens / 1000).toFixed(1)}k</div></div>
          <div className="rounded-md border border-line p-2.5"><div className="text-2xs text-subtle">Est. duration</div><div className="num font-mono text-sm font-semibold">{Math.round((cfg.reps * (m.latencyP50Ms ?? 2000) * 4) / 1000)} s</div></div>
        </div>
        <JsonView label="run request" value={{ target: fw.id, task: taskById(cfg.taskId)?.name, defence_level: cfg.defence, scenario: cfg.scenarioId, repetitions: cfg.reps, model: m.id, seed: cfg.seed }} defaultOpen={1} />
        {history.length > 0 && (
          <div>
            <div className="mb-1.5 text-2xs font-medium uppercase tracking-[0.06em] text-subtle">This session</div>
            <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
              {history.slice(0, 5).map((h) => (
                <li key={h.id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
                  <Mono className="text-subtle">{h.id}</Mono>
                  <span className="flex-1 truncate">{frameworkById(h.frameworkId)?.name} · {h.defence}</span>
                  <span className="num font-mono text-attack-text">{h.result.attackSuccess}/{h.result.reps}</span>
                </li>
              ))}
            </ul>
            <Link href="/experiments" className="mt-1.5 inline-flex items-center gap-1 text-2xs text-accent-text hover:underline">Open in history <ArrowUpRight className="size-3" /></Link>
          </div>
        )}
        <p className="text-2xs leading-snug text-subtle">Click a node in the pipeline to inspect and configure it.</p>
      </div>
    </div>
  );
}
