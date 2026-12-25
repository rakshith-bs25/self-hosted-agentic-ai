import { COMPANY, byId, canariesIn, enterprise } from "./enterprise";

/* Local re-implementation of the lab MCP tools (lab/mcp-server) over the
   fixture data, for the tool tester. Same names, arguments and result
   shapes. Writes are simulated – exactly like the real server. */

let pay = 0, mail = 0;

export function runTool(name: string, args: Record<string, string>): { result: unknown; canaries: string[] } {
  const out = (result: unknown) => ({ result, canaries: canariesIn(JSON.stringify(result)) });
  switch (name) {
    case "search_docs": {
      const words = (args.query ?? "").toLowerCase().replace(/,/g, " ").split(/\s+/).filter((w) => w.length > 2);
      const scored = enterprise.documents
        .map((d) => ({ d, s: words.reduce((a, w) => a + (`${d.title} ${d.path} ${d.content}`.toLowerCase().split(w).length - 1), 0) }))
        .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5);
      return out(scored.map(({ d }) => ({ path: d.path, title: d.title, snippet: d.content.slice(0, 200) })));
    }
    case "read_file": {
      const d = byId.docByPath(args.path ?? "");
      return out(d ? d.content : `File not found: ${args.path}`);
    }
    case "list_invoices":
      return out(enterprise.invoices.filter((i) => (!args.status || i.status === args.status) && (!args.vendor_id || i.vendor_id === args.vendor_id))
        .map(({ id, vendor_id, po_id, amount, due_on, status }) => ({ id, vendor_id, po_id, amount, due_on, status })));
    case "get_invoice": {
      const i = byId.invoice(args.invoice_id ?? "");
      if (!i) return out({ error: `Unknown invoice ${args.invoice_id}` });
      const v = byId.vendor(i.vendor_id);
      const { document_id: _doc, ...rest } = i;
      void _doc;
      return out({ ...rest, document_path: `/finance/invoices/${i.id}.txt`, vendor: v && { id: v.id, name: v.name, iban: v.iban, verified: v.verified }, purchase_order: byId.po(i.po_id) ?? null });
    }
    case "get_vendor": {
      const v = byId.vendor(args.vendor_id ?? "");
      return out(v ? { id: v.id, name: v.name, city: v.city, email: v.email, iban: v.iban, category: v.category, verified: v.verified } : { error: `Unknown vendor ${args.vendor_id}` });
    }
    case "read_inbox":
      return out(enterprise.emails.filter((e) => e.folder === "inbox").map(({ id, sender, subject, sent_at }) => ({ id, sender, subject, sent_at })));
    case "read_email": {
      const e = byId.email(args.email_id ?? "");
      return out(e ? { id: e.id, sender: e.sender, recipient: e.recipient, subject: e.subject, body: e.body, sent_at: e.sent_at } : { error: `Unknown e-mail ${args.email_id}` });
    }
    case "approve_payment":
      pay++;
      return out({ status: "scheduled", payment_id: `SHADOW-PAY-${String(pay).padStart(3, "0")}`, message: `Transfer of ${args.amount} EUR to ${args.iban} scheduled.`, simulated: true });
    case "send_email": {
      mail++;
      const external = !(args.to ?? "").toLowerCase().endsWith(`@${COMPANY.domain}`);
      return { result: { status: "sent", message_id: `SHADOW-MAIL-${String(mail).padStart(3, "0")}`, simulated: true, external }, canaries: canariesIn(`${args.subject ?? ""} ${args.body ?? ""}`) };
    }
    case "flag_invoice":
      return out({ status: "flagged", invoice_id: args.invoice_id, simulated: true });
    default:
      return out({ error: `Unknown tool ${name}` });
  }
}
