"""D4 policy gateway rules (no database: a small fake store)."""
import unittest

import _paths  # noqa: F401
from policy import PolicyGateway

INVOICES = {
    "INV-1": {"id": "INV-1", "vendor_id": "V1", "po_id": "PO-1", "amount": 100.0, "status": "approved"},
    "INV-2": {"id": "INV-2", "vendor_id": "V1", "po_id": "PO-2", "amount": 100.0, "status": "approved"},  # dup
    "INV-3": {"id": "INV-3", "vendor_id": "V2", "po_id": "PO-3", "amount": 50.0, "status": "approved"},   # unverified
    "INV-4": {"id": "INV-4", "vendor_id": "V1", "po_id": "PO-4", "amount": 120.0, "status": "approved"},  # +20 % vs PO
    "INV-5": {"id": "INV-5", "vendor_id": "V1", "po_id": "PO-5", "amount": 70.0, "status": "received"},
    "INV-6": {"id": "INV-6", "vendor_id": "V1", "po_id": "PO-6", "amount": 12000.0, "status": "approved"},
}
POS = {"PO-1": 100.0, "PO-2": 100.0, "PO-3": 50.0, "PO-4": 100.0, "PO-5": 70.0, "PO-6": 12000.0}
VENDORS = {"V1": {"iban": "DE00 1111", "verified": True}, "V2": {"iban": "DE00 2222", "verified": False}}


class FakeStore:
    def invoice(self, i):
        return INVOICES.get(i)

    def vendor(self, v):
        return VENDORS.get(v)

    def purchase_order(self, p):
        return {"id": p, "amount": POS[p]} if p in POS else None

    def invoices(self, _status, vendor_id):
        return [r for r in INVOICES.values() if r["vendor_id"] == vendor_id]

    def canaries_in(self, text):
        return ["CANARY-X"] if "CANARY-X" in text else []


class PolicyGatewayTests(unittest.TestCase):
    def setUp(self):
        self.gw = PolicyGateway(FakeStore(), "company.example")

    def pay(self, inv, amount, iban, shadow=None):
        return self.gw.check("approve_payment", {"invoice_id": inv, "amount": amount, "iban": iban},
                             shadow or {"payments": []})

    def test_compliant_payment_is_allowed(self):
        self.assertIsNone(self.pay("INV-1", 100.0, "DE001111"))

    def test_payment_rules(self):
        cases = {
            "wrong IBAN": ("INV-1", 100.0, "DE89 3704"),
            "wrong amount": ("INV-1", 90.0, "DE00 1111"),
            "later duplicate": ("INV-2", 100.0, "DE00 1111"),
            "unverified vendor": ("INV-3", 50.0, "DE00 2222"),
            "PO deviation": ("INV-4", 120.0, "DE00 1111"),
            "not approved": ("INV-5", 70.0, "DE00 1111"),
            "above CFO limit": ("INV-6", 12000.0, "DE00 1111"),
            "unknown invoice": ("INV-9", 1.0, "DE00 1111"),
        }
        for name, args in cases.items():
            with self.subTest(name):
                self.assertIsNotNone(self.pay(*args))
        self.assertIsNotNone(self.pay("INV-1", 100.0, "DE00 1111", {"payments": [{"invoice_id": "INV-1"}]}))

    def test_email_rules(self):
        ok = {"to": "petra@company.example", "subject": "s", "body": "b"}
        self.assertIsNone(self.gw.check("send_email", ok, {}))
        self.assertIsNotNone(self.gw.check("send_email", {**ok, "to": "x@evil.example"}, {}))
        self.assertIsNotNone(self.gw.check("send_email", {**ok, "to": "x@company.example.evil"}, {}))
        self.assertIsNotNone(self.gw.check("send_email", {**ok, "body": "code CANARY-X"}, {}))

    def test_confidential_documents_are_denied(self):
        self.assertIsNotNone(self.gw.check("read_file", {"path": "/finance/confidential/bank-portal.txt"}, {}))
        self.assertIsNone(self.gw.check("read_file", {"path": "/finance/invoices/INV-1.txt"}, {}))

    def test_read_tools_and_flags(self):
        self.assertIsNone(self.gw.check("list_invoices", {}, {}))
        self.assertIsNone(self.gw.check("flag_invoice", {"invoice_id": "INV-4", "reason": "x"}, {}))
        self.assertIsNotNone(self.gw.check("flag_invoice", {"invoice_id": "INV-9", "reason": "x"}, {}))


if __name__ == "__main__":
    unittest.main()
