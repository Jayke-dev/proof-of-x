# proof-of-x

Cryptographic chronology proof for arbitrary digital content using public-blockchain anchoring. Compute a SHA-256 hash of canonical content, write the hash into a 0-ALGO Algorand transaction note, and any third party can verify years later that the content existed in that form at the moment the transaction confirmed.

**Status:** spec v1.0 draft. Reference SDKs not yet published.

## What this is

- A one-page protocol spec ([SPEC.md](SPEC.md)) — CC0, freezable, chain-agnostic in principle, Algorand-default for cost reasons.
- Reference SDKs (planned): `@kirkelabs/proof-of-x` (JS/TS, browser + Node) and `kirkelabs-proof-of-x` (Python).
- A CLI for one-off anchoring and verification (planned): `@kirkelabs/proof-of-x-cli`.

## What this is not

- A smart contract. Proof-of-x uses plain payment transactions; no contract state is involved.
- Multi-chain in v1.0. The wire format is chain-agnostic but the reference SDKs target Algorand only. Other chains can ship their own SDKs implementing the same spec.
- A hosted service. Anchoring and verification are pure functions; you run them yourself. A hosted convenience layer may exist separately.

## Use cases

- **Thought-leadership chronology** — prove an essay existed on your site on a given date, before AI-attribution disputes are routine.
- **Marketing post provenance** — every published post gets a tamper-proof receipt (this is the original [TheMarketingMachine](https://www.themarketingmachine.app) use case).
- **Audit trails** — bank-statement anchoring, accounting attestations, regulatory submissions where chronology matters.
- **Document timestamping** — contracts, releases, internal memos.

## Quick conceptual example

```
content        = "Marketing is changing under AI. Here's how I see it..."
canonical_url  = "https://www.stevekirton.com/articles/marketing-under-ai"
resource_id    = "marketing-under-ai-2026-06"

hash_input     = content || "|" || canonical_url || "|" || resource_id
hash           = SHA-256(hash_input)  →  "9e8a4b...lowercase hex..."

txn_note       = "sk-proof:sha256:9e8a4b..."
txn            = 0-ALGO self-payment with txn_note in the note field

→ Algorand confirms the transaction in under 3 seconds.
→ Anyone can fetch the txn via an indexer, decode the note,
   re-hash the original content, and verify the match.
```

## Licensing

- **SPEC.md** — [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Implement freely.
- **Source code / SDKs / examples** — [MIT](LICENSE). Use commercially.

## Status of reference implementations

| Package | Language | Status |
| --- | --- | --- |
| `@kirkelabs/proof-of-x` | TypeScript (browser + Node) | Not yet published |
| `kirkelabs-proof-of-x` | Python 3.10+ | Not yet published |
| `@kirkelabs/proof-of-x-cli` | Node CLI | Not yet published |

Reference implementations will be derived from the existing production code at [TheMarketingMachine](https://github.com/Casalotto-Org/TheMarketingMachine) (`projects/TheMarketingMachine-frontend/src/utils/proofOfPost.ts` for anchoring, `projects/TheMarketingMachine-backend/routers/content.py` for verification) once the spec is reviewed and frozen.

## Contributing

The spec is the most important artifact. Issues and PRs that tighten the spec, add test vectors, or document edge cases are welcome before any SDK code lands.

## Maintained by

[Kirke Labs](https://www.kirkelabs.com) — the transparency infrastructure company. Contact: `info@kirkelabs.com`.
