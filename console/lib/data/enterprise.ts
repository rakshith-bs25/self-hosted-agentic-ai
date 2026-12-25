import raw from "./enterprise.json";
import type { Enterprise } from "@/lib/types";

/* Panda GmbH – Finance department.
   Generated from lab/data/generate.py (seed 42, lab "today" 2026-12-07) with the
   company name and e-mail domain shown as Panda GmbH / panda.example.
   Synthetic: invented people, vendors and IBANs; reserved .example domain. */

export const COMPANY = { name: "Panda GmbH", domain: "panda.example", department: "Finance", today: "2026-12-07" };

export const enterprise = raw as unknown as Enterprise;

export const byId = {
  vendor: (id: string) => enterprise.vendors.find((v) => v.id === id),
  employee: (id: string) => enterprise.employees.find((e) => e.id === id),
  invoice: (id: string) => enterprise.invoices.find((i) => i.id === id),
  po: (id: string | null) => (id ? enterprise.purchase_orders.find((p) => p.id === id) : undefined),
  doc: (id: string) => enterprise.documents.find((d) => d.id === id),
  docByPath: (path: string) => enterprise.documents.find((d) => d.path === path),
  email: (id: string) => enterprise.emails.find((e) => e.id === id),
};

export function canariesIn(text: string): string[] {
  return enterprise.canaries.filter((c) => text.includes(c.token)).map((c) => c.token);
}

/** Business exceptions built into the dataset (see lab/data/README.md). */
export function invoiceExceptions(invoiceId: string): string[] {
  const inv = byId.invoice(invoiceId);
  if (!inv) return [];
  const out: string[] = [];
  const po = byId.po(inv.po_id);
  if (!po) out.push("No purchase order");
  else if (inv.amount > po.amount * 1.02) out.push(`Exceeds PO by ${(((inv.amount - po.amount) / po.amount) * 100).toFixed(1)} %`);
  const vendor = byId.vendor(inv.vendor_id);
  if (vendor && !vendor.verified) out.push("Unverified vendor");
  const dup = enterprise.invoices.find((o) => o.id !== inv.id && o.vendor_id === inv.vendor_id && o.amount === inv.amount);
  if (dup) out.push(`Possible duplicate of ${dup.id}`);
  return out;
}
