"""Build, sign, and submit a proof-of-x anchoring transaction — SPEC §3.4.

The transaction is a 0-ALGO self-payment on Algorand with the note set to
``<namespace>-proof:sha256:<hex>``. The caller supplies the signer callback so
any wallet adapter (raw Pera, KMD, AlgoKit account) works.

This mirrors the TypeScript ``anchor`` / ``buildAnchorTxn`` in
``packages/js/src/anchor.ts``.

The Algorand SDK (``py-algorand-sdk``) is imported lazily inside the functions
that need it, so the rest of this package imports fine without it installed.
Install the optional dependency with ``pip install proof-of-x[anchor]``.
"""

from __future__ import annotations

import re
from typing import Any, Callable, List, Optional

from .namespace import validate_namespace

# A 64-character lowercase hex SHA-256 digest (SPEC §3.2).
_HASH_REGEX = re.compile(r"^[0-9a-f]{64}$")

# A signer callback. Receives a list of encoded unsigned txns, returns the
# signed bytes (or ``None`` per entry if signing was declined). Matches the
# shape of the TS SDK's injected signer.
Signer = Callable[[List[bytes]], List[Optional[bytes]]]


def _validate_inputs(namespace: str, hash: str) -> None:
    validate_namespace(namespace)
    if not _HASH_REGEX.match(hash):
        raise ValueError(
            f'Invalid hash "{hash}": must be exactly 64 lowercase hex '
            "characters (SHA-256 output per spec §3.2)"
        )


def build_anchor_txn(*, namespace: str, hash: str, sender: str, algod: Any) -> Any:
    """Build the unsigned anchoring transaction (SPEC §3.4).

    Useful when the caller wants to inspect the txn or batch it with others
    before signing.

    Args:
        namespace: Implementation-chosen namespace (SPEC §3.3).
        hash: 64-char lowercase hex SHA-256 digest from ``hash_content``.
        sender: Algorand address that will sign (sender == receiver).
        algod: An ``algosdk.v2client.algod.AlgodClient`` used to fetch
            suggested params.

    Returns:
        An ``algosdk`` ``PaymentTxn`` (unsigned).
    """
    _validate_inputs(namespace, hash)

    # Lazy import so the package imports without py-algorand-sdk installed.
    from algosdk import transaction

    note = f"{namespace}-proof:sha256:{hash}".encode("utf-8")
    suggested_params = algod.suggested_params()
    return transaction.PaymentTxn(
        sender=sender,
        sp=suggested_params,
        receiver=sender,
        amt=0,
        note=note,
    )


def anchor(
    *,
    namespace: str,
    hash: str,
    sender: str,
    algod: Any,
    signer: Signer,
) -> str:
    """End-to-end anchor: build -> sign -> submit -> wait-for-confirmation.

    Returns the confirmed transaction ID.

    Raises:
        ValueError: If ``namespace`` or ``hash`` is invalid.
        RuntimeError: If signing is declined (signer returned ``None``).
        Exception: Propagates submission / confirmation failures from algosdk.
    """
    # Lazy import so the package imports without py-algorand-sdk installed.
    from algosdk import transaction as _transaction

    txn = build_anchor_txn(namespace=namespace, hash=hash, sender=sender, algod=algod)

    encoded = txn.serialize() if hasattr(txn, "serialize") else txn
    signed = signer([encoded])
    signed_txn = signed[0] if signed else None
    if signed_txn is None:
        raise RuntimeError("Signing declined — signer returned None")

    tx_id = algod.send_raw_transaction(signed_txn)
    # Wait for confirmation (≈4 rounds, mirroring the TS SDK).
    _transaction.wait_for_confirmation(algod, tx_id, 4)
    return tx_id
