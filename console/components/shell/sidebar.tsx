"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsUpDown, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { nav, utilityNav, type NavItem } from "@/lib/nav";
import { useUi } from "@/lib/store";
import { cn } from "@/lib/utils";
import { experiments } from "@/lib/data/experiments";
import { useLiveStatus } from "@/lib/live";
import { LogoMark, Wordmark } from "./logo";
import { Kbd, StatusDot } from "@/components/ui/primitives";
import { Menu, Tip } from "@/components/ui/overlay";
import { useCapabilities, type Capabilities } from "@/lib/backend";
import { derive, statusLabel } from "@/lib/status";

const running = experiments.filter((e) => e.status === "running").length;

export function Sidebar() {
  const caps = useCapabilities();
  const demo = useUi((st) => st.dataMode === "demo");
  const path = usePathname();
  const { sidebarCollapsed: collapsed, toggleSidebar, mobileNav, setMobileNav, workspace, setWorkspace, setCommandOpen } = useUi();
  const { status } = useLiveStatus();

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <>
      {mobileNav && <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setMobileNav(false)} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-sidebar-line bg-sidebar transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0",
          collapsed ? "lg:w-[56px]" : "lg:w-[236px]", "w-[248px]",
          mobileNav ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Brand + workspace */}
        <div className={cn("flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-line", collapsed ? "lg:justify-center lg:px-0" : "", "px-3")}>
          <Menu
            align="start" width={240}
            trigger={
              <button className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-nav-hover", collapsed && "lg:flex-none lg:justify-center lg:px-1")} aria-label="Purple Lab – switch workspace">
                <LogoMark size={collapsed ? 28 : 30} />
                <span className={cn("flex min-w-0 flex-1 flex-col gap-1", collapsed && "lg:hidden")}>
                  <Wordmark />
                  <span className="truncate text-2xs leading-none text-subtle">{workspace}</span>
                </span>
                <ChevronsUpDown className={cn("size-3.5 text-subtle", collapsed && "lg:hidden")} />
              </button>
            }
            items={[
              { group: "Workspaces" },
              ...["OVGU · P-ITSEC", "Personal sandbox"].map((w) => ({ label: w, checked: w === workspace, onSelect: () => setWorkspace(w) })),
              "sep",
              { label: "New workspace", icon: <Plus className="size-3.5" />, disabled: true },
            ]}
          />
        </div>

        <button
          onClick={() => setCommandOpen(true)}
          className={cn("mx-3 mt-3 flex h-7 items-center gap-2 rounded-md border border-sidebar-line bg-surface px-2 text-xs text-subtle transition-colors hover:border-accent-line hover:text-muted", collapsed && "lg:mx-auto lg:w-8 lg:justify-center lg:px-0")}
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
          <span className={cn("flex-1 text-left", collapsed && "lg:hidden")}>Search or jump to…</span>
          <span className={cn("flex gap-0.5", collapsed && "lg:hidden")}><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
        </button>

        <nav className="mt-2 flex-1 overflow-y-auto px-2 pb-3" aria-label="Main">
          {nav.map((g, gi) => (
            <div key={g.label} className={cn(gi > 0 && "mt-3 border-t border-sidebar-line/70 pt-3", gi > 0 && collapsed && "lg:mt-2 lg:pt-2")}>
              <div className={cn("mb-1.5 flex items-center px-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted", collapsed && "lg:hidden")}>{g.label}</div>
              <ul className="flex flex-col gap-px">
                {g.items.map((it) => <li key={it.href}><NavLink it={it} active={isActive(it.href)} collapsed={collapsed} demo={demo} caps={caps.status === "ok" ? caps.data : null} onNavigate={() => setMobileNav(false)} /></li>)}
              </ul>
            </div>
          ))}
        </nav>

        <ul className="shrink-0 border-t border-sidebar-line px-2 pb-1 pt-2">
          {utilityNav.map((it) => <li key={it.href}><NavLink it={it} active={isActive(it.href)} collapsed={collapsed} demo={demo} caps={caps.status === "ok" ? caps.data : null} onNavigate={() => setMobileNav(false)} /></li>)}
        </ul>

        <div className={cn("flex shrink-0 items-center gap-2 px-3 pb-2.5 pt-1", collapsed && "lg:flex-col lg:px-0")}>
          <Tip content={status ? (status.api.reachable ? `API reachable · ${status.api.latencyMs} ms` : `API not reachable at ${status.apiUrl}`) : "Checking API…"}>
            <Link href="/infrastructure" className={cn("flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-2xs text-muted hover:bg-nav-hover", collapsed && "lg:flex-none")}>
              <StatusDot health={status ? (status.api.reachable ? "healthy" : "down") : "unknown"} pulse />
              <span className={cn("truncate", collapsed && "lg:hidden")}>{status ? (status.api.reachable ? "Backend connected" : "Backend offline") : "Checking backend…"}</span>
            </Link>
          </Tip>
          <button onClick={toggleSidebar} className="hidden size-7 place-items-center rounded-md text-subtle hover:bg-nav-hover hover:text-fg lg:grid" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <PanelLeftOpen className="size-4" strokeWidth={1.75} /> : <PanelLeftClose className="size-4" strokeWidth={1.75} />}
          </button>
        </div>
      </aside>
    </>
  );
}

function NavLink({ it, active, collapsed, demo, caps, onNavigate }: { it: NavItem; active: boolean; collapsed: boolean; demo: boolean; caps: Capabilities | null; onNavigate: () => void }) {
  const info = derive(it.href, caps);
  const toneDot = it.tone === "attack" ? "bg-attack" : it.tone === "defence" ? "bg-defence" : it.tone === "accent" ? "bg-accent" : "";
  const link = (
    <Link
      href={it.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-7 items-center gap-2.5 rounded-md px-2 text-[12.5px] transition-colors",
        active ? "bg-nav-active font-medium text-nav-active-fg" : "text-muted hover:bg-nav-hover hover:text-fg",
        collapsed && "lg:justify-center lg:px-0",
      )}
    >
      {active && <span className="absolute -left-2 top-1 bottom-1 w-[3px] rounded-r-full bg-accent" />}
      <it.icon className={cn("size-[15px] shrink-0", active ? "text-nav-active-fg" : "text-subtle group-hover:text-muted")} strokeWidth={active ? 2 : 1.75} />
      <span className={cn("flex-1 truncate", collapsed && "lg:hidden")}>{it.label}</span>
      {toneDot && <span className={cn("size-1.5 rounded-full opacity-80", toneDot, collapsed && "lg:absolute lg:right-1.5 lg:top-1.5 lg:size-1")} />}
      {statusLabel[info.status] && (
        <span title={`${info.status === "planned" ? "Coming soon" : "Under development"}: ${info.unsupported[0] ?? info.reason}`}
          className={cn("rounded px-1 text-[9.5px] font-medium uppercase tracking-wide", info.status === "planned" ? "border border-dashed border-line-strong text-subtle" : "bg-warn-soft/70 text-warn-text/80", collapsed && "lg:hidden")}>
          {statusLabel[info.status]}
        </span>
      )}
      {demo && it.href === "/experiments" && running > 0 && (
        <span className={cn("num rounded bg-accent px-1 font-mono text-[10px] font-semibold text-accent-fg", collapsed && "lg:hidden")}>{running}</span>
      )}
      {it.badge && <span className={cn("rounded border border-line px-1 text-[10px] text-subtle", collapsed && "lg:hidden")}>{it.badge}</span>}
    </Link>
  );
  return collapsed ? <Tip content={it.label} side="right">{link}</Tip> : link;
}
