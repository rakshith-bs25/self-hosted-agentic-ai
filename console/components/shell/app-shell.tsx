"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Tooltip } from "radix-ui";
import { CheckCircle2, Info, ShieldAlert, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { hydrateUi, useUi } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command";
import { DemoBanner } from "@/components/ui/status";
import { GlobalShortcuts } from "./shortcuts";

function Toaster() {
  const { toasts, dismiss } = useUi();
  const icon = { neutral: Info, accent: Info, ok: CheckCircle2, attack: ShieldAlert, defence: ShieldCheck, warn: TriangleAlert };
  const color = { neutral: "text-muted", accent: "text-accent-text", ok: "text-ok", attack: "text-attack", defence: "text-defence", warn: "text-warn" };
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => {
        const I = icon[t.tone];
        return (
          <div key={t.id} className="pointer-events-auto flex animate-slide-in items-start gap-2.5 rounded-lg border border-line bg-surface p-3 shadow-pop">
            <I className={cn("mt-px size-4 shrink-0", color[t.tone])} strokeWidth={1.8} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium">{t.title}</div>
              {t.body && <div className="mt-0.5 text-2xs leading-snug text-muted">{t.body}</div>}
            </div>
            <button onClick={() => dismiss(t.id)} className="text-subtle hover:text-fg" aria-label="Dismiss"><X className="size-3.5" /></button>
          </div>
        );
      })}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  useEffect(() => { hydrateUi(); }, []);
  return (
    <Tooltip.Provider delayDuration={250} skipDelayDuration={120}>
      <div className="flex min-h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <DemoBanner />
          <main key={path} className="min-w-0 flex-1 animate-fade-in">{children}</main>
        </div>
      </div>
      <CommandPalette />
      <GlobalShortcuts />
      <Toaster />
    </Tooltip.Provider>
  );
}
