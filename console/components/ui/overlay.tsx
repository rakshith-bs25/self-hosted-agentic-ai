"use client";

import type { ReactNode } from "react";
import { Dialog, DropdownMenu, Popover, Tooltip } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ Tooltip */

export function Tip({ content, children, side = "top", delay = 250 }: { content: ReactNode; children: ReactNode; side?: "top" | "bottom" | "left" | "right"; delay?: number }) {
  if (!content) return <>{children}</>;
  return (
    <Tooltip.Root delayDuration={delay}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={side} sideOffset={6} className="z-[80] max-w-xs animate-pop-in rounded-md border border-line bg-surface px-2 py-1.5 text-xs leading-snug text-fg shadow-pop">
          {content}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/* ------------------------------------------------------------------ Menu */

export interface MenuItem {
  label: ReactNode;
  icon?: ReactNode;
  shortcut?: string;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
}

export function Menu({ trigger, items, align = "end", width = 220, header }: { trigger: ReactNode; items: (MenuItem | "sep" | { group: string })[]; align?: "start" | "end" | "center"; width?: number; header?: ReactNode }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={6} style={{ width }} className="z-[70] animate-pop-in rounded-lg border border-line bg-surface p-1 shadow-pop">
          {header}
          {items.map((it, i) =>
            it === "sep" ? (
              <DropdownMenu.Separator key={i} className="my-1 h-px bg-line" />
            ) : "group" in it ? (
              <DropdownMenu.Label key={i} className="px-2 pb-1 pt-1.5 text-2xs font-medium uppercase tracking-wider text-subtle">{it.group}</DropdownMenu.Label>
            ) : (
              <DropdownMenu.Item
                key={i} disabled={it.disabled} onSelect={it.onSelect}
                className={cn("flex h-7 cursor-default items-center gap-2 rounded-md px-2 text-xs outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-nav-hover",
                  it.danger ? "text-attack-text" : "text-fg")}
              >
                <span className="flex size-4 items-center justify-center text-muted">{it.icon}</span>
                <span className="flex-1 truncate">{it.label}</span>
                {it.checked && <span className="size-1.5 rounded-full bg-accent" />}
                {it.shortcut && <span className="font-mono text-[10px] text-subtle">{it.shortcut}</span>}
              </DropdownMenu.Item>
            ),
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/* ------------------------------------------------------------------ Popover */

export function Pop({ trigger, children, align = "end", width = 360, open, onOpenChange }: { trigger: ReactNode; children: ReactNode; align?: "start" | "end" | "center"; width?: number; open?: boolean; onOpenChange?: (v: boolean) => void }) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align={align} sideOffset={6} style={{ width }} className="z-[70] animate-pop-in overflow-hidden rounded-lg border border-line bg-surface shadow-pop outline-none">
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/* ------------------------------------------------------------------ Dialog */

export function Modal({ open, onOpenChange, title, description, children, footer, width = 460 }: { open: boolean; onOpenChange: (v: boolean) => void; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; width?: number }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] animate-fade-in bg-black/40 backdrop-blur-[1px]" />
        <Dialog.Content style={{ width }} className="fixed left-1/2 top-[18vh] z-[91] max-w-[calc(100vw-2rem)] -translate-x-1/2 animate-pop-in rounded-xl border border-line bg-surface shadow-pop outline-none">
          <div className="px-5 pb-4 pt-5">
            <Dialog.Title className="text-[15px] font-semibold tracking-[-0.01em]">{title}</Dialog.Title>
            {description ? <Dialog.Description className="mt-1.5 text-xs leading-relaxed text-muted">{description}</Dialog.Description> : <Dialog.Description className="sr-only">Dialog</Dialog.Description>}
            {children && <div className="mt-4">{children}</div>}
          </div>
          {footer && <div className="flex items-center justify-end gap-2 rounded-b-xl border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ Drawer */

export function Drawer({ open, onOpenChange, title, subtitle, children, actions, width = 560 }: { open: boolean; onOpenChange: (v: boolean) => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; actions?: ReactNode; width?: number }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] animate-fade-in bg-black/25" />
        <Dialog.Content style={{ width }} className="fixed inset-y-2 right-2 z-[61] flex max-w-[calc(100vw-1rem)] animate-slide-in flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop outline-none">
          <div className="flex items-start gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="truncate text-[15px] font-semibold tracking-[-0.01em]">{title}</Dialog.Title>
              <Dialog.Description asChild><div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">{subtitle}</div></Dialog.Description>
            </div>
            <div className="flex items-center gap-1.5">{actions}</div>
            <Dialog.Close className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close">
              <X className="size-4" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
