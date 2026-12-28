"use client";

import { useState } from "react";
import { Cpu, HardDrive, PlugZap, Plus, Server } from "lucide-react";
import { DemoGate, ModuleStatusPill } from "@/components/ui/status";
import { ServedModel } from "./served";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, Field, HealthBadge, Input, KeyValue, Mono, NativeSelect, Panel, PanelHeader, SourceBadge, Switch } from "@/components/ui/primitives";
import { Modal, Tip } from "@/components/ui/overlay";
import { models } from "@/lib/data/catalog";
import { useUi } from "@/lib/store";
import { cn, fmtNum } from "@/lib/utils";
import type { Model } from "@/lib/types";

const GPU_GB = 48;

export function Models() {
  const [sel, setSel] = useState<string>("qwen3.8-27b");
  const [cmp, setCmp] = useState<string[]>(["qwen3.8-27b", "gpt-oss-20b", "ministral-14b"]);
  const [add, setAdd] = useState(false);
  const m = models.find((x) => x.id === sel)!;
  const toast = useUi((s) => s.toast);
  const server = models.filter((x) => x.vramGb);
  const used = server.filter((x) => cmp.includes(x.id)).reduce((a, x) => a + (x.vramGb ?? 0), 0);

  return (
    <>
      <PageHeader title="Model registry" description="Local development models and the ADR-002 screening candidates for the RTX 6000 Ada Generation (48 GB). Server models are planned until GPU inference is validated. The model actually in use is read live from the target."
        actions={<><ModuleStatusPill /><Button variant="primary" icon={Plus} onClick={() => setAdd(true)}>Add endpoint</Button></>} />
      <PageBody className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="border-b border-line bg-surface-2 text-2xs uppercase tracking-[0.05em] text-subtle">
                  <tr>{["", "Model", "Provider", "Deployment", "Endpoint", "Status", "Context", "Tools", "p50 latency", "Tokens 24h"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {models.map((x) => (
                    <tr key={x.id} onClick={() => setSel(x.id)} className={cn("cursor-pointer hover:bg-surface-2", sel === x.id && "bg-accent-soft")}>
                      <td className="pl-3" onClick={(e) => e.stopPropagation()}>
                        <Tip content="Include in comparison"><input type="checkbox" className="size-3.5 accent-[var(--accent)]" checked={cmp.includes(x.id)} onChange={(e) => setCmp((c) => (e.target.checked ? [...c, x.id] : c.filter((i) => i !== x.id)))} aria-label={`Compare ${x.name}`} /></Tip>
                      </td>
                      <td className="px-3 py-2.5"><div className="whitespace-nowrap font-medium">{x.name}</div><div className="whitespace-nowrap text-2xs text-subtle">{x.role}</div></td>
                      <td className="px-3 py-2.5">{x.provider}</td>
                      <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1.5 capitalize">{x.deployment === "server" ? <Server className="size-3 text-subtle" /> : <HardDrive className="size-3 text-subtle" />}{x.deployment}</span></td>
                      <td className="max-w-[200px] truncate px-3 py-2.5"><Mono className="text-muted">{x.endpoint}</Mono></td>
                      <td className="px-3 py-2.5"><HealthBadge health={x.status} /></td>
                      <td className="num px-3 py-2.5 font-mono">{x.contextWindow ? `${Math.round(x.contextWindow / 1024)}k` : "—"}</td>
                      <td className="px-3 py-2.5"><Badge tone={x.toolCalling === "native" ? "ok" : x.toolCalling === "template" ? "accent" : "outline"}>{x.toolCalling}</Badge></td>
                      <td className="num px-3 py-2.5 font-mono">{x.latencyP50Ms ? `${(x.latencyP50Ms / 1000).toFixed(1)} s` : "—"}</td>
                      <td className="num px-3 py-2.5 font-mono">{x.tokensUsed24h ? fmtNum(x.tokensUsed24h) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <DemoGate title="Model comparison" reason="Screening scores are demo values until the ADR-002 screening runs on the GPU server.">
            <Panel>
              <PanelHeader title="Model comparison" meta={`${cmp.length} selected`} actions={<SourceBadge source="demo" />} />
              <div className="flex flex-col gap-4 p-4">
                {[
                  { k: "tokensPerSec", label: "Throughput (tok/s)", max: 100, tone: "bg-accent" },
                  { k: "latencyP50Ms", label: "p50 latency (s)", max: 2000, tone: "bg-warn", fmt: (v: number) => (v / 1000).toFixed(2) },
                  { k: "contextWindow", label: "Context window (k)", max: 262144, tone: "bg-defence", fmt: (v: number) => `${Math.round(v / 1024)}` },
                ].map((metric) => (
                  <div key={metric.k}>
                    <div className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-subtle">{metric.label}</div>
                    {models.filter((x) => cmp.includes(x.id)).map((x) => {
                      const v = (x[metric.k as keyof Model] as number | undefined) ?? 0;
                      return (
                        <div key={x.id} className="grid grid-cols-[130px_1fr_48px] items-center gap-2 py-0.5 text-xs">
                          <span className="truncate text-muted">{x.name}</span>
                          <div className="h-2 rounded-full bg-surface-3"><div className={cn("h-full rounded-full", metric.tone)} style={{ width: `${Math.min(1, v / metric.max) * 100}%` }} /></div>
                          <span className="num text-right font-mono text-2xs">{v ? (metric.fmt ? metric.fmt(v) : v) : "—"}</span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </Panel>
            </DemoGate>
            <Panel>
              <ServedModel />
            <PanelHeader title="GPU memory plan" meta="RTX 6000 Ada Generation · 48 GB" icon={Cpu} info="Weights at the listed quantisation; KV cache and a guard model need the remaining headroom." />
              <div className="p-4">
                <div className="flex h-7 w-full overflow-hidden rounded-md border border-line bg-surface-2">
                  {server.filter((x) => cmp.includes(x.id)).map((x, i) => (
                    <Tip key={x.id} content={`${x.name}: ${x.vramGb} GB`}>
                      <div className="flex h-full items-center justify-center border-r border-surface text-[10px] font-medium text-white" style={{ width: `${((x.vramGb ?? 0) / GPU_GB) * 100}%`, background: ["var(--accent)", "var(--defence)", "var(--ok)", "var(--warn)"][i % 4] }}>
                        {(x.vramGb ?? 0) > 8 && x.name.split(" ")[0]}
                      </div>
                    </Tip>
                  ))}
                </div>
                <div className="mt-2 flex justify-between font-mono text-2xs text-subtle"><span>0 GB</span><span className={used > GPU_GB ? "text-attack-text" : ""}>{used} / {GPU_GB} GB</span></div>
                <p className={cn("mt-3 rounded-md p-2.5 text-2xs leading-snug", used > GPU_GB ? "bg-attack-soft text-attack-text" : "bg-surface-2 text-muted")}>
                  {used > GPU_GB ? "The selection does not fit at the same time – screen candidates one after another." : "Fits concurrently. Leave headroom for KV cache and a D2 guard model."}
                </p>
              </div>
            </Panel>
          </div>
        </div>

        <Panel className="h-fit xl:sticky xl:top-16">
          <PanelHeader title={m.name} meta={m.provider} actions={<SourceBadge source={m.source} />} />
          <div className="flex flex-col gap-4 p-4">
            <div className="flex items-center gap-2"><HealthBadge health={m.status} /><Badge tone="outline">{m.role}</Badge></div>
            {m.note && <p className="text-xs leading-relaxed text-muted">{m.note}</p>}
            <KeyValue items={[["Family", m.family], ["Parameters", m.params], ["Quantisation", m.quantization], ["Licence", m.license], ["Host", m.host], ["VRAM", m.vramGb ? `${m.vramGb} GB` : "—"], ["Throughput", m.tokensPerSec ? `${m.tokensPerSec} tok/s` : "—"]]} />
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <Field label="Endpoint"><Input defaultValue={m.endpoint} key={m.id} /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Context"><Input defaultValue={m.contextWindow || ""} key={`${m.id}c`} /></Field>
                <Field label="Tool calling"><NativeSelect value={m.toolCalling} onChange={() => undefined} options={[{ value: "native", label: "native" }, { value: "template", label: "template" }, { value: "unknown", label: "unknown" }]} /></Field>
              </div>
              <label className="flex items-center justify-between text-xs"><span className="text-muted">Use for experiments</span><Switch checked={m.status !== "planned"} onChange={() => toast({ title: "Settings are local to this demo", tone: "neutral" })} /></label>
            </div>
            <div className="flex gap-2">
              <Button icon={PlugZap} onClick={() => toast(m.status === "planned" ? { title: "Not reachable", body: "GPU inference is not validated yet – endpoint planned.", tone: "warn" } : { title: "Connection test is simulated", body: "Model endpoints are not proxied by the API yet.", tone: "neutral" })}>Test connection</Button>
              <Button variant="primary" onClick={() => toast({ title: "Saved (session only)", tone: "ok" })}>Save</Button>
            </div>
          </div>
        </Panel>
      </PageBody>

      <Modal open={add} onOpenChange={setAdd} title="Add model endpoint" description="Any OpenAI-compatible API: vLLM, Ollama, llama.cpp server or a remote provider. Stored for this session only."
        footer={<><Button variant="ghost" onClick={() => setAdd(false)}>Cancel</Button><Button variant="primary" onClick={() => { setAdd(false); toast({ title: "Endpoint added (demo)", tone: "ok" }); }}>Add endpoint</Button></>}>
        <div className="grid gap-3">
          <Field label="Name"><Input placeholder="e.g. qwen3.8-27b-fp8" /></Field>
          <Field label="Base URL"><Input placeholder="http://gpu-server:8001/v1" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Provider"><NativeSelect value="vLLM" onChange={() => undefined} options={["vLLM", "Ollama", "llama.cpp", "OpenAI-compatible"].map((v) => ({ value: v, label: v }))} /></Field>
            <Field label="API key" hint="optional"><Input type="password" placeholder="not stored" autoComplete="off" /></Field>
          </div>
        </div>
      </Modal>
    </>
  );
}
