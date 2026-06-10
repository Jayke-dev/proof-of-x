# AGENTS.md — handover for fresh Claude Code sessions

This document brings a new agent (or human) up to speed on `proof-of-x` in 5 minutes. Read it before grepping the codebase or asking the user what's going on.

---

## What this repo is

`proof-of-x` is a public-domain protocol (CC0) and MIT-licensed reference SDKs for **cryptographic chronology proofs of digital content** via Algorand transaction anchoring. You hash content with a canonical algorithm, write the hash into the `note` field of a 0-ALGO self-payment, and any third party can re-derive the hash and verify the on-chain anchor years later.

Maintained by [Kirke Labs](https://www.kirkelabs.com). Lives at https://github.com/Jayke-dev/proof-of-x (note: pushes go via the `Jayke-dev` account, NOT `casalotto-team`).

The protocol generalises an existing production system at [TheMarketingMachine](https://github.com/Casalotto-Org/TheMarketingMachine) (namespace `tmm`), making it reusable for personal blogs (`stevekirton.com`, planned), bank-account transparency (Atelier, planned), and arbitrary third-party adopters.

---

## Status today

**Shipped:**

| What | Where | Commit |
| --- | --- | --- |
| SPEC.md v1.0-draft (11 sections, CC0) | `SPEC.md` | `2ea2fa9` |
| README + LICENSE | `README.md`, `LICENSE` | `2ea2fa9` |
| `@kirkelabs/proof-of-x@0.1.0` JS SDK | `packages/js/` | `0825c73` |
| 52 tests passing (5 files) | `packages/js/tests/` | `0825c73` |
| Golden vectors emitted | `packages/js/tests/golden.json` | `0825c73` |
| SPEC §5 namespace-table fix (was `tmm-proof`, now `tmm`) | `SPEC.md` | `0825c73` |
| This handover doc | `AGENTS.md`, `CLAUDE.md` | (this commit) |
| `examples/static-site/` — end-to-end workflow (hash → browser-anchor → embed → verify) | `examples/static-site/` | (PR `examples/static-site-workflow`) |

**Not yet shipped:**

- Python SDK (`packages/python/`) — design committed in the original plan, not built.
- CLI package (`packages/cli/`) — wraps the JS SDK; deferred.
- GitHub Actions (`.github/workflows/test.yml`, `publish.yml`) — deferred until first external PR or first publish.
- npm publish under `@kirkelabs` scope — scope not registered yet.
- SPEC §8 with real digests — placeholders still in place; the real digests live in `packages/js/tests/golden.json` and need to be transcribed in a 5-min commit.
- Integration test against Algorand testnet (round-trip anchor → verify) — opt-in via `INTEGRATION_TEST_MNEMONIC`, not wired up yet.

---

## Architectural decisions locked in

Each of these has a reason — don't re-litigate without surfacing the trade-off.

- **No smart contract.** Proof-of-x uses plain 0-ALGO self-payments. The placeholder `marketmaker` contract in TheMarketingMachine is unrelated and is NOT called by the proof mechanism. Confirmed during recon.
- **Hash-input format:** `utf8(NFC(content)) || 0x7C || utf8(NFC(canonical_url)) || 0x7C || utf8(NFC(resource_id)) (|| 0x7C || utf8(NFC(media_commitment)))?`. NFC normalisation is REQUIRED for all text fields. The optional `media_commitment` field carries no trailing separator when absent. Lock-in: `SPEC.md §3.1`.
- **Transaction-note format:** `<namespace>-proof:sha256:<hex>`. The `-proof:sha256:` literal is part of the wire format; namespaces are short prefixes like `tmm`, `sk`, `atl`. Spec `§3.3`.
- **Namespace regex:** `^[a-z0-9][a-z0-9-]{0,15}$`. 1–16 chars, lowercase ASCII/digits/hyphen, no leading hyphen. Spec `§3.3`.
- **Verifier returns one of eight typed reason codes** (spec `§4.1`): `tx-not-found`, `indexer-error`, `indexer-unreachable`, `sender-mismatch`, `not-self-payment`, `not-zero-payment`, `malformed-note`, `note-mismatch`. Never invent new codes — add a spec revision instead.
- **Workspace layout:** npm workspaces (`"workspaces": ["packages/*"]`), not pnpm/yarn. Matches user's existing TheMarketingMachine setup.
- **Test framework:** Vitest (not Jest). Modern ESM-first.
- **Bundler:** tsup, emitting ESM (`dist/index.js`) + CJS (`dist/index.cjs`) + dual `.d.ts` / `.d.cts`. Target `es2022`.
- **TypeScript:** strict mode, `noUncheckedIndexedAccess: true`, `target: ES2022`, `moduleResolution: Bundler`.
- **algosdk as peer dependency** with range `^3.0.0`. Consumers pick the version; we don't bundle it. Matches what TheMarketingMachine uses.
- **No re-export from `packages/js/src` outside of `index.ts`** — the barrel file is the only public surface. Internal modules use `.js` extensions in imports (required for ESM TS).
- **Versioning policy:** v1.0 wire format frozen; any breaking change to hash format / note format / txn shape ships as v2.0 with a different note marker (`<ns>-proof:v2:sha256:<hex>`). Spec `§6`.

---

## File layout

```
proof-of-x/
├── SPEC.md                          ← CC0 protocol spec (authoritative wire format)
├── README.md                        ← Repo-level overview, SDK roadmap
├── LICENSE                          ← MIT for code; CC0 declared for SPEC.md
├── CLAUDE.md                        ← Points new Claude sessions to AGENTS.md
├── AGENTS.md                        ← This file
├── package.json                     ← Workspace root
├── tsconfig.base.json               ← Strict TS config inherited by packages
├── .gitignore
└── packages/
    └── js/                          ← @kirkelabs/proof-of-x v0.1.0 (TypeScript)
        ├── src/
        │   ├── index.ts             ← Public API barrel
        │   ├── hash.ts              ← hashContent() — pure SHA-256 of canonical input
        │   ├── anchor.ts            ← buildAnchorTxn() + anchor() — signs & submits
        │   ├── verify.ts            ← verify() — indexer-based, 8 failure codes
        │   └── namespace.ts         ← validateNamespace() / isValidNamespace()
        ├── tests/
        │   ├── hash.test.ts         ← 8 unit tests
        │   ├── namespace.test.ts    ← 22 unit tests
        │   ├── anchor.test.ts       ← 7 build-side tests with stub algod
        │   ├── verify.test.ts       ← 14 tests covering all 8 failure modes
        │   ├── golden.test.ts       ← Snapshot test for spec §8 vectors
        │   └── golden.json          ← Canonical digests (commit, don't hand-edit)
        ├── package.json
        ├── tsconfig.json
        ├── tsup.config.ts
        ├── vitest.config.ts
        └── README.md                ← Consumer-facing package doc
```

---

## The protocol in 30 seconds

For details see [SPEC.md](./SPEC.md). For a quick mental model:

1. **Hash:** the publisher computes `H = SHA-256(NFC(content) || "|" || NFC(canonical_url) || "|" || NFC(resource_id) || ("|" || NFC(media_commitment))?)`. Output is lowercase hex.
2. **Anchor:** the publisher's Algorand wallet signs a 0-ALGO self-payment with `note = "<namespace>-proof:sha256:<H>"`. The network confirms in ~3 seconds.
3. **Verify:** anyone with the claimed content, the wallet address, the txn ID, and an indexer URL can re-derive `H`, fetch the txn, decode the note, and compare. Equal → valid; anything else → one of eight specific failure reasons.

Three claims are bound: (a) someone holding that wallet's private key knew the content, (b) at a specific moment, (c) in that specific byte-form.

---

## Reserved namespaces

Per spec `§5`:

| Namespace | On-chain prefix | Owner | Application |
| --- | --- | --- | --- |
| `tmm` | `tmm-proof:sha256:` | Kirke Labs | TheMarketingMachine — marketing-post proofs (predates the spec) |
| `sk` | `sk-proof:sha256:` | Steve Kirton | `stevekirton.com` — thought-leadership article anchors (planned) |
| `atl` | `atl-proof:sha256:` | Kirke Labs | Atelier — bank-account transaction transparency (planned) |

**Note:** an earlier draft of SPEC §5 listed these as `tmm-proof`/`sk-proof`/`atl-proof`, which contradicted the §3.3 note format (would have produced double-`-proof` notes). Fixed in commit `0825c73`. If you're updating §5 in future, do NOT revert this.

---

## How to verify the repo still works

Run these from the repo root. Expected outcomes are documented so you know what "working" looks like.

```bash
npm install
# → "added N packages, audited N packages in Ns"
# (some vulnerabilities are likely in transitive deps; ignore unless you're auditing)

npm test
# → 52 tests pass across 5 files (hash:8, namespace:22, anchor:7, verify:14, golden:1)
# → exit code 0

npm run build --workspace packages/js
# → emits packages/js/dist/index.js (ESM, ~5 KB), index.cjs (~5.3 KB), .d.ts / .d.cts
# → exit code 0

npm run golden:emit --workspace packages/js
# → regenerates packages/js/tests/golden.json
# → re-running produces an identical file (deterministic — no git diff)

cd packages/js && node --input-type=module -e "
  import('./dist/index.js').then(async m => {
    const h = await m.hashContent({ content: 'test', canonicalUrl: '', resourceId: '' });
    console.log(h.length === 64 ? 'SDK OK' : 'SDK BROKEN');
  });
"
# → "SDK OK"
```

If `npm test` fails, the issue is one of: (1) node version too old (<20), (2) a transitive dep break, (3) someone changed `src/hash.ts` and didn't re-run `npm run golden:emit`. In case (3), inspect the diff before regenerating — a hash change is a wire-format change and is breaking.

Golden digests for spec §8 (these came from `npm run golden:emit` on `0825c73`):

| Case | SHA-256 |
| --- | --- |
| `empty-all-fields` | `565d240f5343e625ae579a4d45a770f1f02c6368b5ed4d06da4fbe6f47c28866` |
| `typical-text-post` | `934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c` |
| `unicode-nfc-cafe` | `7cb6e9d6fe12de32b12ae80168b302cbd1eee830b9e718674b8aae07cf6e5b90` |
| `with-media-commitment` | `caef82aef22304dd655f711b53043847b5591ed33903631b117f9afb3e651438` |

Verified independently: `echo -n '||' | sha256sum` produces `565d240f…` (the empty-all-fields case).

---

## Outstanding TODOs

Ordered by leverage; pick from the top if the user hasn't directed you elsewhere.

1. **SPEC §8: replace placeholder digests with real values** (~5 min). The four `(placeholder — see §8.1 NOTE)` lines in `SPEC.md §8.1–§8.4` need the hashes from `packages/js/tests/golden.json`. This is the highest-leverage doc improvement: it freezes the wire format and gives third-party implementers golden vectors to test against.
2. **Python SDK** (`packages/python/`). Port `hashContent` and `verify` to Python. Use the same golden.json as the JS SDK so the two implementations are guaranteed-equivalent. Sources to mirror:
   - `packages/js/src/hash.ts` → `proof_of_x/hash.py`
   - `packages/js/src/verify.ts` → `proof_of_x/verify.py`
   - Anchor side (`anchor.py`) uses `py-algorand-sdk` to build the txn.
3. **CLI package** (`packages/cli/`). Thin wrapper. `pox hash <file>`, `pox anchor <file> --network testnet`, `pox verify <file> <tx_id> --sender <addr> --network testnet`.
4. **GitHub Actions:** `.github/workflows/test.yml` (run `npm install && npm test --workspaces` on PR). Add `publish.yml` only after the npm scope is registered and the first version is ready.
5. **npm scope registration.** `@kirkelabs` must be created on npmjs.com before `npm publish`. Free for OSS — `npm login` as the Kirke Labs npm account, then `npm org create kirkelabs`.
6. **Integration test against Algorand testnet** (opt-in). Test wallet mnemonic in `INTEGRATION_TEST_MNEMONIC` env. Test: anchor a known string, poll indexer until visible, verify, assert `{valid: true}`. Then tamper, re-verify, assert `note-mismatch`. Skip by default.
7. ~~**Examples directory.**~~ ✅ Shipped in `examples/static-site/` (PR `examples/static-site-workflow`). Built as a **plain static site, not Astro** as the original note suggested — deliberate: the example demonstrates content provenance with zero framework/build, which matches the SDK's dependency-light ethos and makes the browser anchor/verify tools copy-pasteable into any site. The Node CLI imports the SDK; the browser tools (`anchor.html`, `verify.js`) inline the identical SPEC §3–§4 algorithm because a static page has no build step. Includes the solved WalletConnect-v1 browser-bundling gotcha (`build-anchor-deps.sh`) and identity-pinning (`proof-identity.json`, §9.1). The live consumer is `stevekirton.com` (namespace `sk`, now anchoring on mainnet).

---

## Open spec questions (revisit before v1.0 freeze)

These are deliberate ambiguities in the current draft that may need to be resolved before v1.0 is locked.

- **Chain identifier in the wire format.** Today the wire format is implicitly Algorand (verifier uses an Algorand indexer URL). Should the note include a chain identifier so a single namespace can span multiple chains? Argument for: future-proofing. Against: complicates v1, and the verification spec assumes one chain anyway.
- **Convention vs. requirement: should namespaces end in `-proof`?** SPEC §3.3 says the `-proof:sha256:` suffix is part of the wire format, so namespaces themselves don't need to. But every reserved namespace in §5 implicitly produces notes ending in `…-proof:sha256:…` because the suffix duplicates the convention. Either:
  - (a) leave as-is — `-proof` is a wire-format genre marker, not a namespace requirement;
  - (b) require namespaces to NOT end in `-proof` to prevent confusing `xxx-proof-proof:` if someone misreads §3.3.
- **Replay-protection / nonce inside the hash input?** Currently the same content + URL + ID produces the same hash, so anyone could re-anchor someone else's hash from their own wallet. The verifier catches it via the `sender-mismatch` check, but a stricter spec could require a nonce in the hash input. Today the answer is "applications add a nonce in `resource_id` if they care."
- **Maximum content size.** Algorand's note field is 1024 bytes; the note string is at most 93 bytes; the content itself can be arbitrary because it's hashed off-chain. No spec limit needed, but maybe a SHOULD-recommendation about IPFS-CID for very large content.

---

## Identity / related repos / git push routing

- **Kirke Labs** — operating entity. `info@kirkelabs.com`, `steve@kirkelabs.com`.
- **Steve Kirton** — Founder & CEO, Kirke Labs. LinkedIn: `https://www.linkedin.com/in/stevekirton-kirkelabs/`.
- **Soleman El Gelawi** — CTO, Kirke Labs. LinkedIn: `https://www.linkedin.com/in/soleman-gelawi/`. GitHub: `https://github.com/sgelawi`.
- **`github.com/Casalotto-Org/TheMarketingMachine`** — the original `tmm` namespace's home. Push there via the `casalotto-team` GitHub account, NOT Jayke-dev.
- **`github.com/Jayke-dev/proof-of-x`** — THIS repo. Push here via the `Jayke-dev` account. The Kirke Labs OSS / personal-side repos live under Jayke-dev; the Casalotto-Org repos live separately.
- **`@kirkelabs` npm scope** — not yet registered. Register before first publish.
- **`stevekirton.com`** — Steve's planned personal site, will be the second consumer of this SDK (Phase 2 of the original three-phase plan).

---

## What a fresh Claude session should do first

1. Read `SPEC.md` (the wire format is short — 11 sections, ~400 lines) and this `AGENTS.md`. That's the full mental model.
2. Run `npm install && npm test` to confirm the toolchain works on this machine. If tests fail, see the troubleshooting note in "How to verify".
3. Run `git log --oneline -5` to see the most recent commits — they'll tell you what landed since this doc was last updated.
4. Ask the user what they're picking up. The most likely options, in order of expected priority: (a) SPEC §8 digest fix-up (5 min); (b) Python SDK; (c) CLI package; (d) Phase 2 — start building `stevekirton.com`; (e) integration test; (f) something else not in this doc.

If the user gives an instruction that contradicts something in this file, follow them — but flag the contradiction so this doc gets updated.

---

## Updating this doc

Treat `AGENTS.md` as the canonical handover state. When you:

- Ship a meaningful new thing → add it to "Status today" with the commit SHA.
- Resolve an architectural question → move it from "Open spec questions" to "Architectural decisions locked in" with the rationale.
- Knock out a TODO → strike it from the list.
- Discover a new ambiguity → add it to "Open spec questions".

Don't let this doc go stale — it's the first thing the next agent reads.
