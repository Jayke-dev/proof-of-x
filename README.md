# proof-of-x

[![CI](https://github.com/Jayke-dev/proof-of-x/actions/workflows/ci.yml/badge.svg)](https://github.com/Jayke-dev/proof-of-x/actions/workflows/ci.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Spec: CC0](https://img.shields.io/badge/spec-CC0-lightgrey.svg)](SPEC.md)
[![Spec: v1.0](https://img.shields.io/badge/spec-v1.0%20final-success.svg)](SPEC.md)

**Cryptographic chronology proofs for digital content, anchored on Algorand.**

Hash your content with a canonical algorithm, write the hash into the note of a 0-ALGO self-payment, and anyone can prove — years later, without trusting you or your server — that *this exact content existed, signed by this wallet, no later than the moment that transaction confirmed.*

It's three small functions: **hash → anchor → verify**. No smart contract, no backend, no token.

```
SHA-256(NFC(content) | NFC(url) | NFC(id))  →  note "ns-proof:sha256:<hash>"  →  0-ALGO self-payment
                                                                                        ↓
            anyone re-hashes the content, fetches the txn, compares the note  ←  Algorand (≈3s, ≈$0.0002)
```

## Packages

| Package | What | Status |
| --- | --- | --- |
| [`@kirkelabs/proof-of-x`](packages/js) | TypeScript SDK (browser + Node) — `hashContent` / `anchor` / `verify` | v0.1.0 · 52 tests |
| [`proof-of-x`](packages/python) (Python) | Python SDK — stdlib-only hash + verify; optional algosdk for anchoring | v0.1.0 · 22 tests |
| [`@kirkelabs/proof-of-x-cli`](packages/cli) | `pox` CLI — hash, anchor, and verify from the terminal | v0.1.0 |
| [examples/static-site](examples/static-site) | End-to-end reference: fingerprint → browser-anchor (Pera) → verify | working |

Both SDKs are cross-validated against the **same golden vectors** ([SPEC §8](SPEC.md)): identical inputs produce identical SHA-256 across TypeScript and Python. The wire format is **frozen at v1.0**.

> npm/PyPI publication is pending registration of the `@kirkelabs` scope (see [RELEASING.md](RELEASING.md)). Until then, use the packages from this repo.

## Quickstart

**TypeScript**
```ts
import { hashContent, verify } from '@kirkelabs/proof-of-x'
const hash = await hashContent({ content, canonicalUrl, resourceId })  // 64-char hex
const result = await verify({ content, canonicalUrl, resourceId, namespace,
  expectedSender, txId, indexerUrl })   // { valid: true } | { valid: false, reason }
```

**Python**
```python
from proof_of_x import hash_content, verify
h = hash_content(content="Hello world.", canonical_url="https://example.com/p/1", resource_id="p1")
```

**CLI**
```bash
pox hash ./post.md --url https://example.com/p/1 --id p1            # fingerprint
pox anchor ./post.md --network testnet --dry-run                    # preview the anchor
pox verify ./post.md --sender <ADDR> --tx <TXID> --network mainnet  # verify
```

## In production

| Namespace | Adopter | Use |
| --- | --- | --- |
| `tmm` | [TheMarketingMachine](https://www.themarketingmachine.app) | Tamper-proof receipts for published marketing posts (predates the spec). |
| `sk` | [stevekirton.com](https://www.stevekirton.com/verify/) | Thought-leadership articles anchored on **Algorand mainnet** — verify any of them live. |

Reserve a namespace by PR to [SPEC §5](SPEC.md). Anyone can adopt the protocol — it's CC0.

## What it proves — and doesn't

A valid anchor proves the wallet holder knew the hashed content at or before a specific block, in that exact byte-form. It does **not** assert real-world identity (bind that yourself — see [§9.1](SPEC.md)), authorship, or originality of ideas. Full threat model in [SECURITY.md](SECURITY.md) and SPEC §9.

## Repository layout

```
proof-of-x/
├── SPEC.md                  # the protocol (CC0, v1.0 final) — the authoritative artifact
├── packages/
│   ├── js/                  # @kirkelabs/proof-of-x      (TypeScript)
│   ├── python/              # proof-of-x                 (Python)
│   └── cli/                 # @kirkelabs/proof-of-x-cli  (pox)
├── examples/static-site/    # end-to-end provenance for a plain static site
└── .github/workflows/       # CI (test matrix) + gated publish
```

## Contributing

The spec is the most important artifact — issues/PRs that tighten it, add test vectors, or reserve a namespace are especially welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities per [SECURITY.md](SECURITY.md).

## Licensing

- **[SPEC.md](SPEC.md)** — [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Reimplement freely, no attribution required.
- **Code / SDKs / examples** — [MIT](LICENSE). Use commercially.

## Maintained by

[Kirke Labs](https://www.kirkelabs.com) — transparency infrastructure. `info@kirkelabs.com`.
