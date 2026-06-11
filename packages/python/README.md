# proof-of-x (Python)

Reference Python SDK for the [proof-of-x](../../SPEC.md) v1.0 protocol — cryptographic chronology proofs for digital content via Algorand transaction anchoring. Byte-for-byte equivalent to the [TypeScript SDK](../js): the same inputs produce the same SHA-256, enforced by [shared golden vectors](../js/tests/golden.json) (SPEC §8).

```bash
pip install proof-of-x            # hash + verify: pure standard library, zero deps
pip install "proof-of-x[anchor]"  # adds py-algorand-sdk for the on-chain anchor side
```

> **Not on PyPI yet.** From a clone of [the repo](https://github.com/Jayke-dev/proof-of-x): `pip install ./packages/python` (add `[anchor]` for the on-chain side), or run straight against the source with `PYTHONPATH=src` — see the [Tests](#tests) section below.

## Quickstart

```python
from proof_of_x import hash_content, verify

# 1. Fingerprint (SPEC §3)
h = hash_content(
    content="Hello world.",
    canonical_url="https://example.com/posts/1",
    resource_id="post-1",
)
# → "934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c"
note = f"acme-proof:sha256:{h}"   # write this to the txn note when anchoring

# 2. Verify an anchor (SPEC §4) — every input is public
result = verify(
    content="Hello world.",
    canonical_url="https://example.com/posts/1",
    resource_id="post-1",
    namespace="acme",
    expected_sender="<58-char Algorand address>",
    tx_id="<transaction id>",
    indexer_url="https://mainnet-idx.algonode.cloud",
)
# → {"valid": True, "txn": {"sender", "confirmed_round", "note"}}
#   or {"valid": False, "reason": "<one of 8 SPEC §4.1 codes>"}
```

## Anchoring

```python
from algosdk.v2client import algod
from proof_of_x import anchor

txid = anchor(
    namespace="acme",
    hash=h,
    sender="<your address>",
    algod=algod.AlgodClient("", "https://testnet-api.algonode.cloud"),
    signer=my_signer,   # (list[bytes]) -> list[bytes|None]
)
```

`anchor` / `build_anchor_txn` import `py-algorand-sdk` lazily — install the `[anchor]` extra. `hash_content`, `verify`, and `validate_namespace` use only the standard library.

## API

| Function | Spec |
| --- | --- |
| `hash_content(content, canonical_url, resource_id, media_commitment=None) -> str` | §3.1–§3.2 |
| `verify(*, content, …, namespace, expected_sender, tx_id, indexer_url, http_get=None) -> dict` | §4 |
| `build_anchor_txn(*, namespace, hash, sender, algod)` / `anchor(*, …, signer) -> str` | §3.4 |
| `is_valid_namespace(ns) -> bool` / `validate_namespace(ns)` | §3.3 |

`verify` accepts an optional `http_get(url) -> (status, json)` so it can be unit-tested without a network.

## Tests

```bash
cd packages/python
PYTHONPATH=src python3 -m unittest discover -s tests -v
```

The suite covers the §8 golden vectors (cross-checked against the JS SDK's `golden.json`), NFC normalisation, all eight verifier failure codes, and namespace validation — no network required.

## License
MIT. The protocol spec ([SPEC.md](../../SPEC.md)) is CC0.
