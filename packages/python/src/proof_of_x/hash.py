"""Canonical hash for proof-of-x v1.0 — SPEC §3.1–§3.2.

Hash input:
    utf8(NFC(content)) || 0x7C || utf8(NFC(canonical_url)) || 0x7C || utf8(NFC(resource_id))
    (|| 0x7C || utf8(NFC(media_commitment)))?

Output: SHA-256 digest as a 64-char lowercase hex string.

This is the Python reference implementation. It is byte-for-byte equivalent to
the TypeScript SDK in ``packages/js`` and is held to the same shared golden
vectors (SPEC §8): the same inputs MUST produce the same SHA-256 hex.
"""

from __future__ import annotations

import hashlib
import unicodedata
from typing import Optional

# ASCII "|" (0x7C) — the field separator. A single, non-printing-safe byte that
# is appended between fields (and only between fields that are present).
_SEP = b"\x7c"


def _nfc(value: str) -> bytes:
    """NFC-normalise ``value`` and encode it as UTF-8 bytes (SPEC §3.1)."""
    return unicodedata.normalize("NFC", value).encode("utf-8")


def hash_content(
    content: str,
    canonical_url: str,
    resource_id: str,
    media_commitment: Optional[str] = None,
) -> str:
    """Compute the canonical proof-of-x hash (SPEC §3.1–§3.2).

    Args:
        content: The content being attested (post body, article HTML, memo, ...).
        canonical_url: The canonical URL the content resolves at — may be "".
        resource_id: A stable identifier (post ID, slug, txn ID) — may be "".
        media_commitment: Optional commitment to attached media (CIDs,
            content-addressed hashes). When ``None``, NO trailing separator is
            appended — distinct from passing "".

    Returns:
        The SHA-256 digest as a 64-character lowercase hex string.
    """
    parts = [
        _nfc(content),
        _SEP,
        _nfc(canonical_url),
        _SEP,
        _nfc(resource_id),
    ]
    if media_commitment is not None:
        parts += [_SEP, _nfc(media_commitment)]
    return hashlib.sha256(b"".join(parts)).hexdigest()
