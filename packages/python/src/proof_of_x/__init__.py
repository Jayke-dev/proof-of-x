"""proof-of-x — reference Python SDK for the proof-of-x v1.0 protocol.

Cryptographic chronology proofs for arbitrary digital content via Algorand
transaction anchoring. See SPEC.md at https://github.com/Jayke-dev/proof-of-x
for the wire-format and verification-algorithm spec.

Three pieces do the work:
  - ``hash_content``: pure, deterministic SHA-256 of the canonical hash input.
  - ``anchor`` / ``build_anchor_txn``: produce the 0-ALGO self-payment that pins
    the hash on-chain. The wallet adapter is injected as a signer callback.
  - ``verify``: re-derive the hash, fetch the transaction via an indexer, and
    return success or a typed failure reason.

This SDK is byte-for-byte equivalent to the TypeScript reference SDK in
``packages/js`` — the same inputs produce the same SHA-256 hex (SPEC §8).
"""

from __future__ import annotations

from .anchor import anchor, build_anchor_txn
from .hash import hash_content
from .namespace import is_valid_namespace, validate_namespace
from .verify import verify

__version__ = "0.1.0"

__all__ = [
    "hash_content",
    "is_valid_namespace",
    "validate_namespace",
    "verify",
    "build_anchor_txn",
    "anchor",
    "__version__",
]
