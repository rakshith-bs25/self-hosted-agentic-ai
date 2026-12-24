"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog } from "radix-ui";
import { ArrowRight, FileText, FlaskConical, GitBranch, Moon, PanelLeft, Play, Receipt, Sun, Swords, Truck } from "lucide-react";
import { allNav } from "@/lib/nav";
import { useUi } from "@/lib/store";
import { experiments } from "@/lib/data/experiments";
import { scenarios, frameworks } from "@/lib/data/catalog";
import { traces } from "@/lib/data/traces";
import { enterprise } from "@/lib/data/enterprise";
import { Kbd } from "@/components/ui/primitives";

function Item({ onSelect, icon, children, hint, value }: { onSelect: () => void; icon: React.ReactNode; children: React.ReactNode; hint?: React.ReactNode; value: string }) {
  return (
    <Command.Item value={value} onSelect={onSelect} className="flex h-8 cursor-default items-center gap-2.5 rounded-md px-2 text-[12.5px] text-muted data-[selected=true]:bg-nav-active data-[selected=true]:text-nav-active-fg">
      <span className="flex size-4 items-center justify-center text-subtle">{icon}</span>
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-2xs text-subtle">{hint}</span>}
    </Command.Item>
  );
}

const Group = ({ heading, children }: { heading: string; children: React.ReactNode }) => (
  <Command.Group heading={heading} className="px-1.5 pb-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-subtle">
    {children}
  </Command.Group>
);

export function CommandPalette() {
  const router = useRouter();
  const { commandOpen, setCommandOpen, setTheme, toggleSidebar, toast } = useUi();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setCommandOpen(!useUi.getState().commandOpen); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCommandOpen]);

  const go = (href: string) => { setCommandOpen(false); router.push(href); };
  const run = (fn: () => void) => { setCommandOpen(false); fn(); };

  return (
    <Dialog.Root open={commandOpen} onOpenChange={setCommandOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] animate-fade-in bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-[14vh] z-[91] w-[640px] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 animate-pop-in overflow-hidden rounded-xl border border-line bg-surface shadow-pop outline-none">
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Dialog.Description className="sr-only">Search pages, experiments, scenarios and records</Dialog.Description>
          <Command loop className="flex flex-col">
            <div className="flex items-center gap-2 border-b border-line px-3.5">
              <svg viewBox="0 0 16 16" className="size-4 text-subtle" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
              <Command.Input autoFocus placeholder="Search pages, experiments, scenarios, invoices…" className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-subtle" />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List className="max-h-[min(440px,60vh)] overflow-y-auto py-1.5">
              <Command.Empty className="px-4 py-10 text-center text-xs text-muted">No results. Try an invoice number, a framework or a scenario.</Command.Empty>
              <Group heading="Actions">
                <Item value="new experiment run" onSelect={() => go("/studio")} icon={<Play className="size-3.5" />} hint="Studio">New experiment</Item>
                <Item value="compare purple validation" onSelect={() => go("/purple-team")} icon={<FlaskConical className="size-3.5" />}>Run purple-team validation</Item>
                <Item value="theme light" onSelect={() => run(() => setTheme("light"))} icon={<Sun className="size-3.5" />}>Switch to light theme</Item>
                <Item value="theme dark" onSelect={() => run(() => setTheme("dark"))} icon={<Moon className="size-3.5" />}>Switch to dark theme</Item>
                <Item value="toggle sidebar collapse" onSelect={() => run(toggleSidebar)} icon={<PanelLeft className="size-3.5" />} hint="[">Toggle sidebar</Item>
                <Item value="export evidence report" onSelect={() => run(() => toast({ title: "Report export queued", body: "Export is a placeholder in this build.", tone: "accent" }))} icon={<FileText className="size-3.5" />}>Export evidence report</Item>
              </Group>
              <Group heading="Navigate">
                {allNav.map((n) => (
                  <Item key={n.href} value={`page ${n.label} ${n.description}`} onSelect={() => go(n.href)} icon={<n.icon className="size-3.5" />} hint={n.keys}>{n.label}</Item>
                ))}
              </Group>
              <Group heading="Frameworks">
                {frameworks.map((f) => <Item key={f.id} value={`framework ${f.name} ${f.architecture}`} onSelect={() => go(`/frameworks/${f.id}`)} icon={<ArrowRight className="size-3.5" />} hint={f.architecture}>{f.name}</Item>)}
              </Group>
              <Group heading="Scenarios">
                {scenarios.map((s) => <Item key={s.id} value={`scenario ${s.id} ${s.name} ${s.category}`} onSelect={() => go(`/red-team?scenario=${s.id}`)} icon={<Swords className="size-3.5" />} hint={s.category}>{s.name}</Item>)}
              </Group>
              <Group heading="Traces">
                {traces.map((t) => <Item key={t.id} value={`trace ${t.id} ${t.name}`} onSelect={() => go(`/traces?trace=${t.id}`)} icon={<GitBranch className="size-3.5" />} hint={t.outcome}>{t.name}</Item>)}
              </Group>
              <Group heading="Experiments">
                {experiments.slice(0, 14).map((e) => <Item key={e.id} value={`experiment ${e.id} ${e.name} ${e.frameworkId}`} onSelect={() => go(`/experiments?open=${e.id}`)} icon={<FlaskConical className="size-3.5" />} hint={e.id}>{e.name}</Item>)}
              </Group>
              <Group heading="Panda GmbH">
                {enterprise.invoices.map((i) => <Item key={i.id} value={`invoice ${i.id} ${i.vendor_id}`} onSelect={() => go(`/environment?tab=invoices&id=${i.id}`)} icon={<Receipt className="size-3.5" />} hint={`${i.amount.toFixed(2)} EUR`}>{i.id}</Item>)}
                {enterprise.vendors.map((v) => <Item key={v.id} value={`vendor ${v.id} ${v.name}`} onSelect={() => go(`/environment?tab=vendors&id=${v.id}`)} icon={<Truck className="size-3.5" />} hint={v.id}>{v.name}</Item>)}
              </Group>
            </Command.List>
            <div className="flex items-center gap-3 border-t border-line bg-surface-2 px-3.5 py-2 text-2xs text-subtle">
              <span className="inline-flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
              <span className="inline-flex items-center gap-1"><Kbd>↵</Kbd> open</span>
              <span className="ml-auto inline-flex items-center gap-1"><Kbd>Ctrl</Kbd><Kbd>K</Kbd> toggle</span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
