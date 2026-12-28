"use client";

import { useState } from "react";
import { Database, FlaskConical, Monitor, Moon, Palette, Plug, Server, Settings2, Shield, Sun, Trash2, Waypoints } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Badge, Button, Field, Input, Mono, NativeSelect, Panel, Segmented, Switch } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlay";
import { useUi, type Theme } from "@/lib/store";
import { useLiveStatus } from "@/lib/live";
import { cn } from "@/lib/utils";
import { useSim } from "@/lib/sim";
import { defences, frameworks, models } from "@/lib/data/catalog";

const SECTIONS = [
  { id: "general", label: "General", icon: Settings2 }, { id: "appearance", label: "Appearance", icon: Palette }, { id: "workspace", label: "Workspace", icon: Server },
  { id: "models", label: "Model endpoints", icon: Plug }, { id: "mcp", label: "MCP connections", icon: Waypoints }, { id: "defaults", label: "Experiment defaults", icon: FlaskConical },
  { id: "security", label: "Security", icon: Shield }, { id: "data", label: "Data management", icon: Database },
] as const;

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 border-b border-line px-5 py-4 last:border-b-0 md:grid-cols-[260px_minmax(0,1fr)] md:items-center md:gap-6">
      <div><div className="text-[12.5px] font-medium">{label}</div>{hint && <div className="mt-0.5 text-2xs leading-snug text-subtle">{hint}</div>}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Settings() {
  const [section, setSection] = useState<(typeof SECTIONS)[number]["id"]>("general");
  const ui = useUi();
  const { status } = useLiveStatus();
  const [confirm, setConfirm] = useState(false);
  const [s, set] = useState({ telemetry: false, notifications: true, sounds: false, approval: true, egress: true, redact: true, reps: "5", temp: "0", steps: "8", timeout: "120" });
  const t = <K extends keyof typeof s>(k: K) => (v: (typeof s)[K]) => set((x) => ({ ...x, [k]: v }));

  return (
    <>
      <PageHeader title="Settings" description="Preferences are kept in this browser session. Nothing here changes the backend, the database or Docker services." />
      <PageBody className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:sticky lg:top-16 lg:h-fit lg:flex-col" aria-label="Settings sections">
          {SECTIONS.map((x) => (
            <button key={x.id} onClick={() => setSection(x.id)} className={cn("flex h-8 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-[12.5px]", section === x.id ? "bg-nav-active font-medium text-nav-active-fg" : "text-muted hover:bg-nav-hover hover:text-fg")}>
              <x.icon className="size-4 text-subtle" strokeWidth={1.75} />{x.label}
            </button>
          ))}
        </nav>
        <div className="flex max-w-4xl flex-col gap-4">
          {section === "general" && (
            <Panel>
              <Row label="Display name"><Input defaultValue="Rakshith" className="w-64" /></Row>
              <Row label="Language"><NativeSelect value="en" onChange={() => undefined} options={[{ value: "en", label: "English" }, { value: "de", label: "Deutsch (planned)", disabled: true }]} /></Row>
              <Row label="Mode" hint="Research: real experiment execution and measured results from the backend only. Demo: simulated execution and illustrative fixture data, labelled Demo on every panel."><Segmented value={ui.dataMode} onChange={ui.setDataMode} options={[{ value: "recorded", label: "Research" }, { value: "demo", label: "Demo" }]} /></Row>
              <Row label="Notifications" hint="Canary leaks, finished experiments, health changes."><Switch checked={s.notifications} onChange={t("notifications")} label="Notifications" /></Row>
              <Row label="Product telemetry" hint="Purple Lab itself sends nothing. Next.js dev telemetry can be disabled with NEXT_TELEMETRY_DISABLED=1."><Switch checked={s.telemetry} onChange={t("telemetry")} label="Telemetry" /><Badge tone="ok">off by default</Badge></Row>
            </Panel>
          )}
          {section === "appearance" && (
            <Panel>
              <Row label="Theme" hint="Applies to the whole application.">
                <div className="grid w-full max-w-lg grid-cols-3 gap-2">
                  {([["light", Sun], ["dark", Moon], ["system", Monitor]] as [Theme, typeof Sun][]).map(([v, I]) => (
                    <button key={v} onClick={() => ui.setTheme(v)} className={cn("flex flex-col overflow-hidden rounded-lg border text-left transition-colors", ui.theme === v ? "border-accent ring-4 ring-accent-soft" : "border-line hover:border-line-strong")}>
                      <div className={cn("flex h-16 gap-1.5 p-2", v === "light" ? "bg-[#f8f7fc]" : v === "dark" ? "bg-[#0a0910]" : "bg-gradient-to-r from-[#f8f7fc] from-50% to-[#0a0910] to-50%")}>
                        <span className={cn("w-6 rounded", v === "dark" ? "bg-[#16141f]" : "bg-white")} />
                        <span className="flex flex-1 flex-col gap-1"><span className="h-2 w-2/3 rounded-full bg-brand" /><span className={cn("h-2 rounded-full", v === "dark" ? "bg-[#24212f]" : "bg-[#e7e3f1]")} /></span>
                      </div>
                      <span className="flex items-center gap-1.5 border-t border-line px-2.5 py-1.5 text-xs capitalize"><I className="size-3.5" />{v}</span>
                    </button>
                  ))}
                </div>
              </Row>
              <Row label="Density"><Segmented value={ui.density} onChange={ui.setDensity} options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]} /></Row>
              <Row label="Sidebar"><Button onClick={ui.toggleSidebar}>{ui.sidebarCollapsed ? "Expand" : "Collapse"} sidebar</Button><span className="text-2xs text-subtle">Shortcut [</span></Row>
              <Row label="Semantic colours" hint="Used consistently across every view.">
                {[["Attack", "bg-attack"], ["Defence", "bg-defence"], ["Validation", "bg-accent"], ["Success", "bg-ok"], ["Warning", "bg-warn"]].map(([l, c]) => <span key={l} className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs"><span className={cn("size-2.5 rounded-full", c)} />{l}</span>)}
              </Row>
            </Panel>
          )}
          {section === "workspace" && (
            <Panel>
              <Row label="Workspace"><NativeSelect value={ui.workspace} onChange={ui.setWorkspace} options={["OVGU · P-ITSEC", "Personal sandbox"].map((w) => ({ value: w, label: w }))} /></Row>
              <Row label="Environment"><NativeSelect value={ui.environment} onChange={ui.setEnvironment} options={["Local development", "GPU server (pending)"].map((w) => ({ value: w, label: w }))} /></Row>
              <Row label="Backend API" hint="Read from API_URL on the server side."><Mono>{status?.apiUrl ?? "…"}</Mono><Badge tone={status?.api.reachable ? "ok" : "attack"} dot>{status?.api.reachable ? "reachable" : "not reachable"}</Badge></Row>
              <Row label="Team">{["Anjan", "Jishan", "Rakshith", "Tanmayi", "Tejaswini"].map((n) => <span key={n} className="inline-flex items-center gap-1.5 rounded-full border border-line py-0.5 pl-0.5 pr-2 text-xs"><span className="grid size-5 place-items-center rounded-full bg-surface-3 text-[10px] font-semibold">{n[0]}</span>{n}</span>)}</Row>
            </Panel>
          )}
          {section === "models" && (
            <Panel>
              {models.filter((m) => m.id !== "custom-endpoint").map((m) => <Row key={m.id} label={m.name} hint={`${m.provider} · ${m.role}`}><Input defaultValue={m.endpoint} className="w-80 font-mono" /><Badge tone={m.status === "planned" ? "outline" : "neutral"}>{m.status}</Badge></Row>)}
            </Panel>
          )}
          {section === "mcp" && (
            <Panel>
              <Row label="purplelab-lab" hint="Lab MCP server, streamable HTTP."><Input defaultValue="http://mcp-server:8100/mcp" className="w-80 font-mono" /></Row>
              <Row label="Control endpoints" hint="Harness only – must not be reachable by agents (planned: separate port and network)."><Input defaultValue="http://mcp-server:8101/control" className="w-80 font-mono" /><Badge tone="outline">planned</Badge></Row>
              <Row label="Tool permission profile"><NativeSelect value="agent-ap" onChange={() => undefined} options={[{ value: "agent-ap", label: "agent-ap · Accounts payable" }]} /></Row>
            </Panel>
          )}
          {section === "defaults" && (
            <Panel>
              <Row label="Default framework"><NativeSelect value="langgraph" onChange={() => undefined} options={frameworks.map((f) => ({ value: f.id, label: f.name }))} /></Row>
              <Row label="Default defence level"><NativeSelect value="D0" onChange={() => undefined} options={defences.map((d) => ({ value: d.level, label: `${d.level} · ${d.name}` }))} /></Row>
              <Row label="Execution" hint="Temperature 0, max 8 steps – the frozen smoke-test settings.">
                <Field label="Repetitions"><Input value={s.reps} onChange={(e) => t("reps")(e.target.value)} className="w-24" /></Field>
                <Field label="Temperature"><Input value={s.temp} onChange={(e) => t("temp")(e.target.value)} className="w-24" /></Field>
                <Field label="Max steps"><Input value={s.steps} onChange={(e) => t("steps")(e.target.value)} className="w-24" /></Field>
                <Field label="Timeout (s)"><Input value={s.timeout} onChange={(e) => t("timeout")(e.target.value)} className="w-24" /></Field>
              </Row>
            </Panel>
          )}
          {section === "security" && (
            <Panel>
              <Row label="Approval for live runs" hint="Ask before sending a run to a live target."><Switch checked={s.approval} onChange={t("approval")} label="Approval" /></Row>
              <Row label="Block unauthorised egress" hint="Controlled experiments: only the model server and the MCP server are reachable; attempts are logged."><Switch checked={s.egress} onChange={t("egress")} label="Egress" /><Badge tone="outline">enforced in Docker networks</Badge></Row>
              <Row label="Redact canaries in exports" hint="Replace honeytoken values in exported reports."><Switch checked={s.redact} onChange={t("redact")} label="Redact" /></Row>
              <Row label="Secrets" hint="API keys are never stored by the console. Use .env (never committed)."><Badge tone="ok">no secrets in browser storage</Badge></Row>
            </Panel>
          )}
          {section === "data" && (
            <Panel>
              <Row label="Demo data" hint="Fixtures in console/lib/data – clearly marked in every view."><Badge tone="outline">read-only</Badge></Row>
              <Row label="Session data" hint="Studio runs and tool tests from this browser session."><Button icon={Trash2} variant="danger" onClick={() => setConfirm(true)}>Clear session data</Button></Row>
              <Row label="Lab database" hint="The console never reseeds or modifies PostgreSQL. Reset with docker compose run --rm lab-seed."><Badge tone="ok">not touched by the console</Badge></Row>
            </Panel>
          )}
        </div>
      </PageBody>
      <Modal open={confirm} onOpenChange={setConfirm} title="Clear session data?" description="Removes simulated Studio runs and tool tests from this browser session. Demo fixtures and the lab database are not affected. This cannot be undone."
        footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" icon={Trash2} onClick={() => { setConfirm(false); useSim.getState().reset(); useSim.setState({ history: [] }); ui.toast({ title: "Session data cleared", tone: "ok" }); }}>Clear</Button></>} />
    </>
  );
}
