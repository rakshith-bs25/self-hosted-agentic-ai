"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Check, ChevronRight, Keyboard, LogOut, Menu as MenuIcon, Monitor, Moon, Search, Server, Sun, User } from "lucide-react";
import { titleFor } from "@/lib/nav";
import { useUi } from "@/lib/store";
import { ago, cn } from "@/lib/utils";
import { notifications } from "@/lib/data/platform";
import { frameworkById } from "@/lib/data/catalog";
import { Button } from "@/components/ui/primitives";
import { Menu, Pop } from "@/components/ui/overlay";
import { ModeSwitch } from "@/components/ui/status";
import { useState } from "react";
import { ShortcutsDialog } from "./shortcuts";

const toneBg = { attack: "bg-attack", ok: "bg-ok", warn: "bg-warn", defence: "bg-defence" } as const;

export function Topbar() {
  const path = usePathname();
  const router = useRouter();
  const ui = useUi();
  const [shortcuts, setShortcuts] = useState(false);
  const item = titleFor(path);
  const segments = path.split("/").filter(Boolean);
  const demo = ui.dataMode === "demo";
  const shown = demo ? notifications : []; // notifications are demo fixtures
  const unread = shown.filter((n) => !ui.notificationsRead.includes(n.id)).length;

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-bg/85 px-3 backdrop-blur-md md:px-5">
      <Button variant="ghost" icon={MenuIcon} className="lg:hidden" onClick={() => ui.setMobileNav(true)} aria-label="Open navigation" />

      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[12.5px]">
        <Link href="/" className="hidden text-subtle hover:text-fg sm:inline">{ui.workspace.split(" · ")[0]}</Link>
        <ChevronRight className="hidden size-3.5 text-line-strong sm:inline" />
        <Link href={item?.href ?? "/"} className={cn("truncate", segments.length > 1 ? "text-subtle hover:text-fg" : "font-medium text-fg")}>{item?.label ?? "Overview"}</Link>
        {segments.slice(1).map((s, i) => (
          <span key={i} className="flex min-w-0 items-center gap-1">
            <ChevronRight className="size-3.5 shrink-0 text-line-strong" />
            <span className="truncate font-medium">{frameworkById(s)?.name ?? decodeURIComponent(s).replace(/-/g, " ")}</span>
          </span>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-1.5">
        <ModeSwitch className="hidden sm:inline-flex" />
        <Menu
          width={240}
          trigger={
            <button className="hidden h-7 items-center gap-1.5 rounded-md border border-line px-2 text-xs text-muted hover:border-line-strong hover:text-fg md:inline-flex">
              <Server className="size-3.5" strokeWidth={1.8} />
              {ui.environment}
              <span className={cn("size-1.5 rounded-full", ui.environment === "Local development" ? "bg-ok" : "bg-warn")} />
            </button>
          }
          items={[
            { group: "Environment" },
            { label: "Local development", checked: ui.environment === "Local development", onSelect: () => ui.setEnvironment("Local development") },
            { label: "GPU server (not deployed)", checked: false, onSelect: () => ui.toast({ title: "GPU server not available", body: "The official configuration is prepared (docker-compose.gpu.yml) but not deployed; nothing to connect to yet.", tone: "warn" }) },
          ]}
        />

        <button onClick={() => ui.setCommandOpen(true)} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line px-2 text-xs text-subtle hover:border-line-strong hover:text-muted md:hidden" aria-label="Search">
          <Search className="size-3.5" />
        </button>

        <Pop
          width={340}
          onOpenChange={(o) => !o && ui.markRead(shown.map((n) => n.id))}
          trigger={
            <button className="relative grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg" aria-label="Notifications">
              <Bell className="size-4" strokeWidth={1.75} />
              {unread > 0 && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-attack ring-2 ring-bg" />}
            </button>
          }
        >
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <span className="text-xs font-medium">Notifications</span>
            <button className="inline-flex items-center gap-1 text-2xs text-subtle hover:text-fg" onClick={() => ui.markRead(shown.map((n) => n.id))}><Check className="size-3" />Mark all read</button>
          </div>
          <ul className="max-h-80 overflow-y-auto py-1">
            {shown.length === 0 && <li className="px-3 py-6 text-center text-2xs text-subtle">No notifications. Alerts are not connected to the backend yet (demo mode shows examples).</li>}
            {shown.map((n) => (
              <li key={n.id}>
                <button onClick={() => router.push(n.href)} className="flex w-full gap-2.5 px-3 py-2 text-left hover:bg-surface-2">
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", toneBg[n.tone], ui.notificationsRead.includes(n.id) && "opacity-30")} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium">{n.title}</span>
                    <span className="block text-2xs leading-snug text-muted">{n.body}</span>
                  </span>
                  <span className="shrink-0 text-2xs text-subtle">{ago(n.at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Pop>

        <Menu
          width={168}
          trigger={
            <button className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg" aria-label="Theme">
              <Sun className="size-4 dark:hidden" strokeWidth={1.75} />
              <Moon className="hidden size-4 dark:block" strokeWidth={1.75} />
            </button>
          }
          items={[
            { label: "Light", icon: <Sun className="size-3.5" />, checked: ui.theme === "light", onSelect: () => ui.setTheme("light") },
            { label: "Dark", icon: <Moon className="size-3.5" />, checked: ui.theme === "dark", onSelect: () => ui.setTheme("dark") },
            { label: "System", icon: <Monitor className="size-3.5" />, checked: ui.theme === "system", onSelect: () => ui.setTheme("system") },
          ]}
        />

        <Menu
          width={220}
          header={
            <div className="mb-1 border-b border-line px-2 pb-2 pt-1">
              <div className="text-xs font-medium">Rakshith</div>
              <div className="text-2xs text-subtle">Team lead · P-ITSEC</div>
            </div>
          }
          trigger={
            <button className="ml-0.5 grid size-7 place-items-center rounded-full bg-gradient-to-br from-attack to-defence text-[11px] font-semibold text-white ring-2 ring-bg" aria-label="Account">R</button>
          }
          items={[
            { label: "Profile", icon: <User className="size-3.5" />, onSelect: () => router.push("/settings") },
            { label: "Keyboard shortcuts", icon: <Keyboard className="size-3.5" />, shortcut: "?", onSelect: () => setShortcuts(true) },
            "sep",
            { label: "Sign out", icon: <LogOut className="size-3.5" />, disabled: true },
          ]}
        />
      </div>
      <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </header>
  );
}

