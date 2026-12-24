"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { allNav } from "@/lib/nav";
import { useUi } from "@/lib/store";
import { Modal } from "@/components/ui/overlay";
import { Button, Kbd } from "@/components/ui/primitives";

const extra = [["Ctrl K", "Command palette"], ["[", "Collapse sidebar"], ["?", "Keyboard shortcuts"], ["Esc", "Close panel or dialog"]];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const rows = [...extra, ...allNav.filter((n) => n.keys).map((n) => [n.keys!, `Go to ${n.label}`])];
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts" description="Sequences like G then O work anywhere outside text fields." width={420}
      footer={<Button onClick={() => onOpenChange(false)}>Close</Button>}>
      <ul className="grid gap-1.5">
        {rows.map(([k, label]) => (
          <li key={label} className="flex items-center justify-between text-xs">
            <span className="text-muted">{label}</span>
            <span className="flex gap-1">{k.split(" ").map((p) => <Kbd key={p}>{p}</Kbd>)}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Global "G then X" navigation, "[" sidebar toggle and "?" help. */
export function GlobalShortcuts() {
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const pending = useRef<number | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (pending.current) {
        const hit = allNav.find((n) => n.keys === `G ${k}`);
        window.clearTimeout(pending.current); pending.current = null;
        if (hit) { e.preventDefault(); router.push(hit.href); }
        return;
      }
      if (k === "G") { pending.current = window.setTimeout(() => { pending.current = null; }, 900); return; }
      if (e.key === "[") useUi.getState().toggleSidebar();
      if (e.key === "?") setHelp(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return <ShortcutsDialog open={help} onOpenChange={setHelp} />;
}
