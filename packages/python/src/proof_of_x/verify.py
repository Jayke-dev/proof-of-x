"""Verify a proof-of-x anchor — SPEC §4.

The verifier is a near-pure function with one external I/O: an HTTP GET to the
Algorand indexer's ``/v2/transactions/{tx_id}`` endpoint. It runs the spec steps
in order and stops at the first failure, returning either a success dict or a
typed failure reason (SPEC §4.1).

This mirrors the TypeScript ``verify`` in ``packages/js/src/verify.ts`` exactly.
"""

from __future__ import annotations

import base64
import json
import urllib.error
import urllib.request
from typing import Any, Callable, Dict, Optional, Tuple

from .hash import hash_content
from .namespace import validate_namespace

# The eight failure reason codes from SPEC §4.1. Do not invent others.
#   tx-not-found, indexer-error, indexer-unreachable, sender-mismatch,
#   not-self-payment, not-zero-payment, malformed-note, note-mismatch

# An injectable HTTP getter: ``http_get(url) -> (status, json_or_none)``.
HttpGet = Callable[[str], Tuple[int, Optional[Dict[str, Any]]]]


def _default_http_get(url: str) -> Tuple[int, Optional[Dict[str, Any]]]:
    """Default stdlib indexer fetch.

    Returns ``(status, parsed_json | None)``. Network/transport failures are
    raised so the caller maps them to ``indexer-unreachable``; an HTTP error
    response (e.g. 404, 500) is returned as ``(status, body_or_none)`` rather
    than raised, matching the ``fetch``-based TS semantics.
    """
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req) as resp:  # noqa: S310 — caller-supplied URL
            status = resp.getcode()
            raw = resp.read()
    except urllib.error.HTTPError as err:
        # An HTTP error status (4xx/5xx) is a reachable indexer, not a transport
        # failure. Surface the status (and any body) like fetch's Response.
        body = None
        try:
            body = json.loads(err.read().decode("utf-8"))
        except Exception:
            body = None
        return err.code, body
    # urllib.error.URLError and any other transport exception propagate to the
    # caller, which maps them to ``indexer-unreachable``.

    try:
        return status, json.loads(raw.decode("utf-8"))
    except Exception:
        # Body present but unparseable — return status with no body so the
        # caller maps it to ``indexer-error``.
        return status, None


def verify(
    *,
    content: str,
    canonical_url: str,
    resource_id: str,
    media_commitment: Optional[str] = None,
    namespace: str,
    expected_sender: str,
    tx_id: str,
    indexer_url: str,
    http_get: Optional[HttpGet] = None,
) -> Dict[str, Any]:
    """Verify a proof-of-x anchor against an indexer (SPEC §4).

    Returns:
        On success: ``{"valid": True, "txn": {"sender", "confirmed_round",
        "note"}}``. On failure: ``{"valid": False, "reason": "<code>"}`` where
        ``<code>`` is one of the eight SPEC §4.1 reason codes.

    Raises:
        ValueError: If ``namespace`` is invalid (SPEC §3.3) — raised before any
            I/O, mirroring the TS verifier.
    """
    # Step 1: validate the namespace (SPEC §3.3) before any I/O.
    validate_namespace(namespace)

    # Step 2: recompute the hash (SPEC §3.1–§3.2).
    recomputed = hash_content(
        content,
        canonical_url,
        resource_id,
        media_commitment,
    )

    # Step 3: fetch the transaction from the indexer.
    getter = http_get if http_get is not None else _default_http_get
    base = indexer_url.rstrip("/")
    url = f"{base}/v2/transactions/{tx_id}"
    try:
        status, body = getter(url)
    except Exception:
        return {"valid": False, "reason": "indexer-unreachable"}

    if status == 404:
        return {"valid": False, "reason": "tx-not-found"}
    if not (200 <= status < 300):
        return {"valid": False, "reason": "indexer-error"}
    if not isinstance(body, dict):
        # JSON parse failure (None) or a non-object body.
        return {"valid": False, "reason": "indexer-error"}

    # Step 4: extract the transaction; missing or sender-less => tx-not-found.
    txn = body.get("transaction")
    if not isinstance(txn, dict) or not txn.get("sender"):
        return {"valid": False, "reason": "tx-not-found"}

    # Step 5: validate sender.
    sender = txn["sender"]
    if sender != expected_sender:
        return {"valid": False, "reason": "sender-mismatch"}

    # Step 6: validate self-payment with zero amount.
    pay = txn.get("payment-transaction")
    if not isinstance(pay, dict) or pay.get("receiver") != sender:
        return {"valid": False, "reason": "not-self-payment"}
    if int(pay.get("amount", 0)) != 0:
        return {"valid": False, "reason": "not-zero-payment"}

    # Step 7: decode the note. base64-decode then UTF-8 decode strictly.
    try:
        note_bytes = base64.b64decode(txn.get("note", ""))
        decoded_note = note_bytes.decode("utf-8", errors="strict")
    except Exception:
        return {"valid": False, "reason": "malformed-note"}

    # Step 8: compare the note against the expected wire-format string.
    expected = f"{namespace}-proof:sha256:{recomputed}"
    if decoded_note != expected:
        return {"valid": False, "reason": "note-mismatch"}

    # Step 9: success.
    return {
        "valid": True,
        "txn": {
            "sender": sender,
            "confirmed_round": txn.get("confirmed-round", 0),
            "note": decoded_note,
        },
    }
