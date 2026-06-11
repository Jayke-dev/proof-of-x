"""Namespace validation for proof-of-x v1.0 — SPEC §3.3.

A namespace is an implementation-chosen prefix matching the regular expression
``^[a-z0-9][a-z0-9-]{0,15}$`` (1–16 characters, lowercase ASCII letters /
digits / hyphen, MUST NOT start with a hyphen).
"""

from __future__ import annotations

import re

# SPEC §3.3 regex. Anchored at both ends so the whole string must match.
_NAMESPACE_REGEX = re.compile(r"^[a-z0-9][a-z0-9-]{0,15}$")


def is_valid_namespace(namespace: str) -> bool:
    """Return ``True`` iff ``namespace`` matches the SPEC §3.3 regex."""
    return bool(_NAMESPACE_REGEX.match(namespace))


def validate_namespace(namespace: str) -> None:
    """Raise ``ValueError`` if ``namespace`` is invalid (SPEC §3.3).

    The message mirrors the TypeScript SDK exactly so cross-language callers see
    identical diagnostics.
    """
    if not is_valid_namespace(namespace):
        raise ValueError(
            f'Invalid namespace "{namespace}": must match '
            "/^[a-z0-9][a-z0-9-]{0,15}$/ (1-16 chars, lowercase ASCII "
            "letters / digits / hyphen, no leading hyphen)"
        )
