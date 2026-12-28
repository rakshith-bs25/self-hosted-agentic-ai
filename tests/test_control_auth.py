"""MCP control endpoints are secure by default (no database needed)."""
import unittest

import _paths  # noqa: F401
from control_auth import check_control

TOKEN = "t" * 32


class ControlAuthTests(unittest.TestCase):
    def test_disabled_without_a_configured_token(self):
        self.assertEqual(check_control(f"Bearer {TOKEN}", "")[0], 503)

    def test_disabled_with_a_weak_token(self):
        self.assertEqual(check_control("Bearer short", "short")[0], 503)

    def test_missing_or_wrong_token_is_refused(self):
        for header in ("", "Bearer", "Bearer wrong", f"Basic {TOKEN}", TOKEN, f"Bearer {TOKEN}x"):
            with self.subTest(header=header):
                self.assertEqual(check_control(header, TOKEN)[0], 401)

    def test_correct_token_is_accepted(self):
        self.assertEqual(check_control(f"Bearer {TOKEN}", TOKEN)[0], 200)
        self.assertEqual(check_control(f"bearer {TOKEN}", TOKEN)[0], 200)


if __name__ == "__main__":
    unittest.main()
