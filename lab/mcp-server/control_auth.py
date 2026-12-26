"""Authorisation for the MCP control endpoints – secure by default.

No token configured (or one shorter than MIN_TOKEN_LENGTH) means the control
endpoints are disabled (503), so a forgotten setting can never leave them open.
"""

from __future__ import annotations

import hmac

MIN_TOKEN_LENGTH = 16


def check_control(authorization: str, configured_token: str) -> tuple[int, str]:
    """Return (HTTP status, message): 200 allowed, 401 missing/wrong token, 503 control disabled."""
    if len(configured_token or "") < MIN_TOKEN_LENGTH:
        return 503, f"control endpoints disabled: set CONTROL_TOKEN (at least {MIN_TOKEN_LENGTH} characters)"
    scheme, _, given = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not hmac.compare_digest(given.strip().encode(), configured_token.encode()):
        return 401, "unauthorised"
    return 200, "ok"
