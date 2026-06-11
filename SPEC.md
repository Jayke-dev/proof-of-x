<!--
  SPEC.md is dedicated to the public domain under CC0 1.0 Universal.
  https://creativecommons.org/publicdomain/zero/1.0/
  Implement freely. No attribution required, though appreciated.
-->

# proof-of-x — Protocol Specification v1.0

**Status:** Final (v1.0). The wire format is frozen, having completed the implementation-feedback cycle: two independent reference SDKs (TypeScript and Python) cross-validate against the §8 golden vectors. Breaking changes ship only as v2.0 (§6).

**Editor:** Kirke Labs (`info@kirkelabs.com`).

**Spec license:** CC0 1.0 Universal. The MIT license in the repository covers source code; this specification document is public domain.

---

## 1. Scope

This document specifies **proof-of-x v1.0**, a wire format and verification algorithm for cryptographic chronology proofs of arbitrary digital content using public-blockchain transaction anchoring.

A proof-of-x anchor binds three claims:

1. A specific piece of content (text, document, transaction record) existed in a specific form.
2. It was anchored by the holder of a specific public-key wallet.
3. It was anchored no later than the moment the anchoring transaction was confirmed by the chain.

The protocol does not address:

- Authorisation of the content (whether the wallet-holder had the right to write it).
- Authenticity of the wallet-holder's identity (any binding of a wallet to a real-world entity is out of band).
- Censorship or removal of anchors (public-chain anchors are permanent by design; off-chain mitigations are application-specific).

## 2. Conformance language

The key words **MUST**, **MUST NOT**, **REQUIRED**, **SHALL**, **SHALL NOT**, **SHOULD**, **SHOULD NOT**, **RECOMMENDED**, **MAY**, and **OPTIONAL** in this document are to be interpreted as described in [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) when, and only when, they appear in all capitals.

## 3. Wire format

### 3.1 Hash input

The hash input is the concatenation of three required fields and one optional field, separated by the ASCII byte `0x7C` (`|`):

```
hash_input = utf8(content)
          || 0x7C
          || utf8(canonical_url)
          || 0x7C
          || utf8(resource_id)
          (|| 0x7C || utf8(media_commitment))?
```

Where:

- `||` denotes byte-concatenation.
- `utf8(s)` denotes the UTF-8 encoding of the Unicode string `s`, after applying [Unicode Normalization Form C (NFC)](https://www.unicode.org/reports/tr15/) to `s`.
- The `media_commitment` field and its preceding separator are optional and **MUST** be omitted entirely (no trailing separator) when no media commitment is provided.
- `content`, `canonical_url`, and `resource_id` are **REQUIRED** but **MAY** be empty strings. Empty strings produce zero-length UTF-8 byte sequences; the separators are still present.

Implementations **MUST** apply NFC normalization to all text fields before concatenation. Failure to normalize produces non-interoperable hashes.

#### 3.1.1 Semantics of the fields

The protocol is content-agnostic and does not prescribe what each field represents. The reference convention for the major use cases:

| Use case | `content` | `canonical_url` | `resource_id` | `media_commitment` |
|---|---|---|---|---|
| Marketing post (TMM) | post body | platform URL | platform post ID | comma-joined CIDs of attached media, in order |
| Personal-blog article | article body or canonical HTML | full article URL | stable slug | comma-joined hashes of attached assets |
| Bank transaction (Atelier) | transaction note or memo | bank-account public reference URL | bank-issued transaction ID | salted hash of counterparty name |

Implementations choose their own conventions. The protocol commits only to the wire format.

### 3.2 Hash function

The hash function is **SHA-256** ([FIPS 180-4](https://csrc.nist.gov/publications/detail/fips/180/4/final)).

The hash output is the 32-byte SHA-256 digest of `hash_input`, encoded as a lowercase hexadecimal string of exactly 64 characters. Uppercase hex **MUST NOT** be produced; verifiers **MUST** treat uppercase input as invalid.

### 3.3 Transaction note format

The on-chain payload is a UTF-8-encoded ASCII string written to the `note` field of the anchoring transaction:

```
note = <namespace> || "-proof:sha256:" || <hash>
```

Where:

- `<namespace>` is an implementation-chosen identifier matching the regular expression `^[a-z0-9][a-z0-9-]{0,15}$` (1–16 characters, lowercase ASCII letters / digits / hyphen, **MUST NOT** start with a hyphen).
- `<hash>` is the 64-character lowercase hex SHA-256 output from §3.2.

The full note string is therefore between 78 and 93 bytes long, well within Algorand's 1024-byte note-field limit.

Implementations **MUST** write the note exactly as specified — no leading or trailing whitespace, no version markers (see §6 for breaking-change versioning), no surrounding quotes.

### 3.4 Anchoring transaction

The anchoring transaction is a standard Algorand payment transaction with:

- `sender` = anchoring wallet address.
- `receiver` = the same address as `sender` (i.e. a self-payment).
- `amount` = `0` µALGO.
- `note` = the byte-string defined in §3.3.
- `fee` = whatever the network suggests at the time (typically 1000 µALGO ≈ $0.0002 in 2026).
- Other fields (first-valid round, last-valid round, genesis hash) per standard Algorand transaction semantics.

Implementations **MUST NOT** anchor with `sender != receiver` or `amount != 0`. Such transactions, even if they contain a correctly-formatted note, **MUST** be rejected by verifiers per §4.

## 4. Verification algorithm

A verifier takes as input:

- The content fields (`content`, `canonical_url`, `resource_id`, optional `media_commitment`) — the claim being verified.
- The expected `namespace` (the implementation's chosen prefix from §3.3).
- The expected `sender` (the anchoring wallet address, as a 58-character Algorand-encoded public key).
- The `transaction_id` of the claimed anchor.
- A URL of an Algorand indexer it can query.

The verifier returns `{ valid: true }` on success or `{ valid: false, reason: <code> }` on failure.

The verifier **MUST** execute the following steps, in order, and **MUST** stop at the first failure:

1. **Recompute the hash.** Apply §3.1 and §3.2 to the input fields to produce a recomputed hash `H`.

2. **Fetch the transaction.** Issue `GET <indexer_url>/v2/transactions/<transaction_id>`. If the response is not 200, return `{ valid: false, reason: "tx-not-found" }` (404) or `{ valid: false, reason: "indexer-error" }` (any other non-200). On network failure, the verifier **MUST** distinguish "indexer-unreachable" from definitive verification failure and **SHOULD** surface this to the caller — it is not the same as an invalid proof.

3. **Validate sender.** From the response, extract the transaction's `sender`. If `sender != expected_sender`, return `{ valid: false, reason: "sender-mismatch" }`.

4. **Validate self-payment.** Extract the payment-transaction `receiver` and `amount`. If `receiver != sender` or `amount != 0`, return `{ valid: false, reason: "not-self-payment" }` or `{ valid: false, reason: "not-zero-payment" }` respectively.

5. **Decode the note.** Extract the `note` field (base64-encoded in the indexer response), decode to UTF-8. If decoding fails, return `{ valid: false, reason: "malformed-note" }`.

6. **Compare the note.** Construct the expected note `E = namespace + "-proof:sha256:" + H`. If the decoded note string is not exactly equal to `E` (byte-wise), return `{ valid: false, reason: "note-mismatch" }`.

7. **Return success.** Return `{ valid: true }`.

### 4.1 Failure reason codes

Verifiers **MUST** report one of the following reason codes on failure, and **SHOULD NOT** invent additional codes for situations covered by an existing one. New codes may be added in future spec revisions.

| Code | Meaning |
|---|---|
| `tx-not-found` | The transaction ID was not found on the chain. |
| `indexer-error` | The indexer returned a non-200, non-404 response. |
| `indexer-unreachable` | The verifier could not contact the indexer at all. |
| `sender-mismatch` | The transaction's sender did not match the expected wallet. |
| `not-self-payment` | The receiver did not match the sender. |
| `not-zero-payment` | The amount was non-zero. |
| `malformed-note` | The note field was not valid UTF-8 or was missing. |
| `note-mismatch` | The decoded note did not match the expected `namespace-proof:sha256:<hash>` string. |

## 5. Reserved namespaces

Namespaces are first-come-first-served via PR to this repository. The following are reserved as of v1.0:

Per §3.3, the on-chain note is `<namespace>-proof:sha256:<hex>`. The `-proof:sha256:` suffix is a literal part of the wire format; the namespace itself is just the short prefix. So TheMarketingMachine's existing on-chain notes (`tmm-proof:sha256:…`) correspond to namespace **`tmm`**, not `tmm-proof`.

| Namespace | On-chain note prefix | Owner | Application |
|---|---|---|---|
| `tmm` | `tmm-proof:sha256:` | Kirke Labs | [TheMarketingMachine](https://www.themarketingmachine.app) — marketing-post proofs. Predates this spec. |
| `sk` | `sk-proof:sha256:` | Steve Kirton | `stevekirton.com` — thought-leadership article anchors. |
| `atl` | `atl-proof:sha256:` | Kirke Labs | Atelier — bank-account transaction transparency (planned). |

To reserve a new namespace, open a PR adding a row to this table with the namespace, contact email or organisation, and a one-line description of the application. The namespace **MUST** comply with §3.3.

Two implementations choosing the same namespace will produce mutually-confusable proofs and is an error in the spec's social layer, not the technical layer.

## 6. Versioning

This document specifies v1.0 of the protocol. The v1.0 wire format **MUST NOT** be changed by any later revision claiming v1.x compatibility.

Any breaking change to the hash input, hash function, note format, or transaction shape **MUST** be published as a new major version (v2.0) with a different note prefix:

```
v2 note = <namespace> || "-proof:v2:sha256:" || <hash>
```

(or whatever marker the v2 spec chooses). This lets a single namespace span both v1 and v2 anchors without ambiguity, and lets verifiers route requests by parsing the note prefix.

The current spec is **v1.0** and its note prefix has **no** version marker. This preserves the wire format of existing `tmm-proof` anchors that predate the spec.

## 7. Chain independence

The wire format makes no assumptions about Algorand beyond:

- Wallets identified by a public key, with cryptographic signatures by the corresponding private key.
- Transactions with a configurable `note` field of at least 93 bytes.
- A public indexer that returns transaction details by transaction ID.
- Self-payment transactions (sender == receiver, amount == 0) are valid and well-defined.

Any blockchain satisfying these constraints can host a proof-of-x anchor. The verifier algorithm in §4 generalises by substituting the chain's transaction-fetch protocol for step 2.

This specification's reference SDKs target Algorand exclusively because of its cost profile (≈$0.0002 per anchor in 2026, sub-3-second finality). Implementations for other chains are welcome but are out of scope for the reference SDKs in v1.0.

## 8. Test vectors

All implementations **SHOULD** verify against these golden vectors. Hex output is lowercase.

### 8.1 Empty content

```
content        = ""
canonical_url  = ""
resource_id    = ""
media          = (omitted)

hash_input     = "" || 0x7C || "" || 0x7C || ""   →   bytes: [0x7C, 0x7C]   (two separators, no trailing)
SHA-256        = 565d240f5343e625ae579a4d45a770f1f02c6368b5ed4d06da4fbe6f47c28866
```

> **Validated.** This digest is emitted by the reference SDKs' golden-vector tests (`packages/js/tests/golden.json`) and cross-checked by both the TypeScript and Python implementations. Reproduce it directly with `printf '||' | sha256sum`. The bracketing structure (two separators, no trailing separator) is normative.

### 8.2 Typical text post

```
content        = "Hello world."
canonical_url  = "https://example.com/posts/1"
resource_id    = "post-1"
media          = (omitted)

hash_input bytes:
  "Hello world." || 0x7C || "https://example.com/posts/1" || 0x7C || "post-1"

SHA-256        = 934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c
```

### 8.3 Unicode requiring NFC

```
content        = "café"  (with combining acute: e + 0x0301)
canonical_url  = ""
resource_id    = ""
media          = (omitted)

After NFC normalization, "café" → single-codepoint U+00E9 (é).
hash_input bytes (UTF-8 of normalized form):
  0x63 0x61 0x66 0xC3 0xA9 || 0x7C || "" || 0x7C || ""

SHA-256        = 7cb6e9d6fe12de32b12ae80168b302cbd1eee830b9e718674b8aae07cf6e5b90
```

Verifiers that fail to apply NFC will hash differing byte-sequences for `"café"` typed two ways, producing non-interoperable proofs. This is the most common spec-conformance trap.

### 8.4 Text with media commitment

```
content        = "Photo of the launch."
canonical_url  = "https://example.com/p/42"
resource_id    = "42"
media          = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"

hash_input bytes:
  "Photo of the launch." || 0x7C || "https://example.com/p/42" || 0x7C || "42" || 0x7C
  || "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"

SHA-256        = caef82aef22304dd655f711b53043847b5591ed33903631b117f9afb3e651438
```

## 9. Security considerations

### 9.1 What proof-of-x proves and does not prove

A valid anchor proves that **the wallet holder knew the hashed content no later than the moment the transaction confirmed**. It does not prove:

- That the wallet holder authored the content (they may have received it from elsewhere and immediately anchored).
- That the content has not been modified since (it has not been on the side of the anchor; verifiers re-derive the hash, so any modification will produce `note-mismatch`).
- That the wallet holder is who they claim to be in the off-chain world.

Applications binding the anchor to an off-chain identity claim (e.g., "this wallet is Steve Kirton's") **MUST** make and validate that binding themselves.

### 9.2 Collision resistance

SHA-256 collision resistance is the security boundary for content tamper-detection. As of this spec's publication, SHA-256 is considered collision-resistant for the lifetime of any practical chronology claim.

### 9.3 Privacy of content

The protocol publishes only the hash on-chain, not the content. Content is recoverable only from the hash by brute-force preimage search, which is computationally infeasible for general-purpose content. **However:**

- Short, low-entropy content (e.g., a single digit transaction amount) may be guessable from the hash.
- Combined with a known structure (e.g., publicly-known canonical URL), even otherwise-private fields may be recoverable.
- Implementations needing strong content privacy **SHOULD** include a high-entropy salt in `resource_id` or `media_commitment` and store the salt off-chain. The verifier still works for parties who legitimately hold the salt.

### 9.4 Replayability

A correctly-formed proof can be referenced (the `transaction_id` is public). It cannot be replayed in the sense of producing a new anchor without the original wallet's private key. Anchors are not transferable.

### 9.5 Chain-level censorship and re-orgs

Algorand finality is deterministic and re-orgs after confirmation do not occur in the protocol. Verifiers nonetheless **SHOULD** wait for the indexer to confirm at least 1 round of finality before treating an anchor as final (the reference SDKs use `waitForConfirmation(client, txid, 4)`).

## 10. Acknowledgements

Proof-of-x derives from the existing production proof-of-post implementation in [TheMarketingMachine](https://github.com/Casalotto-Org/TheMarketingMachine), running since 2026 with namespace `tmm-proof`. This spec generalises that mechanism into a chain-of-content–independent protocol so other applications can adopt it without copying code.

## 11. Change log

- **v1.0** — Wire format frozen. The §8 test vectors are populated with validated digests and cross-checked by two reference SDKs (`@kirkelabs/proof-of-x` for TypeScript and `proof-of-x` for Python). No normative change from v1.0-draft — only the placeholder digests were resolved and the spec promoted from Draft to Final.
- **v1.0-draft** — Initial draft. Pending implementation feedback from reference SDKs and one cycle of test-vector validation.
