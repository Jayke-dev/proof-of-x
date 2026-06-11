# @kirkelabs/proof-of-x

Reference TypeScript SDK for the [proof-of-x v1.0 protocol](../../SPEC.md) — cryptographic chronology proofs for arbitrary digital content via Algorand transaction anchoring.

Three functions do the work:

- **`hashContent`** — canonical SHA-256 of the (NFC-normalised, pipe-separated) hash input. Pure, deterministic, no I/O.
- **`anchor` / `buildAnchorTxn`** — produce the 0-ALGO self-payment whose `note` field pins the hash on-chain. Wallet adapter is injected as a callback so any signer works.
- **`verify`** — re-derive the hash, fetch the transaction via an indexer, and return either success or one of eight typed failure reasons from spec §4.1.

## Install

```bash
npm install @kirkelabs/proof-of-x algosdk
```

`algosdk` is a peer dependency — the consumer controls the version.

> **Not on npm yet.** From a clone of [the repo](https://github.com/Jayke-dev/proof-of-x): run `npm install && npm run build --workspace packages/js`, then either import the built workspace package or `npm link` it into your project. See the root [README → Use it from a clone](https://github.com/Jayke-dev/proof-of-x#use-it-from-a-clone-before-npmpypi-publish).

## Usage

```ts
import algosdk from 'algosdk'
import { anchor, hashContent, verify } from '@kirkelabs/proof-of-x'

const algod = new algosdk.Algodv2('', 'https://testnet-api.algonode.cloud', '')

// 1. Compute the canonical hash of your content.
const hash = await hashContent({
  content: 'Marketing is changing under AI. Here is how I see it...',
  canonicalUrl: 'https://www.stevekirton.com/articles/marketing-under-ai',
  resourceId: 'marketing-under-ai-2026-06',
})

// 2. Anchor it. Signer is anything that matches the use-wallet shape.
const txId = await anchor({
  namespace: 'sk',          // your chosen namespace per spec §3.3 / §5
  hash,
  sender: '<your-algorand-address>',
  signer: async (txns) => /* call out to Pera / Defly / use-wallet here */,
  algod,
})

console.log(`Anchored at https://testnet.explorer.perawallet.app/tx/${txId}`)

// 3. Verify (later, by anyone).
const result = await verify({
  namespace: 'sk',
  expectedSender: '<the-anchoring-address>',
  txId,
  content: 'Marketing is changing under AI. Here is how I see it...',
  canonicalUrl: 'https://www.stevekirton.com/articles/marketing-under-ai',
  resourceId: 'marketing-under-ai-2026-06',
  indexerUrl: 'https://testnet-idx.algonode.cloud',
})

if (result.valid) {
  console.log(`Anchor confirmed in round ${result.txn.confirmedRound}`)
} else {
  console.error(`Verification failed: ${result.reason}`)
}
```

## Public API

| Export | Purpose |
| --- | --- |
| `hashContent(HashInput)` | Pure SHA-256 of the canonical hash input. Returns lowercase hex. |
| `buildAnchorTxn(BuildOptions)` | Returns the encoded unsigned transaction for callers that want to sign separately. |
| `anchor(AnchorOptions)` | Build + sign (via callback) + submit + wait-for-confirmation. Returns the txId. |
| `verify(VerifyOptions)` | Implements spec §4. Returns `{ valid: true, txn }` or `{ valid: false, reason }`. |
| `validateNamespace` / `isValidNamespace` | Namespace pattern enforcement per spec §3.3. |

## Failure reasons (spec §4.1)

The `reason` field on a failed verification is one of:

- `tx-not-found` · `indexer-error` · `indexer-unreachable`
- `sender-mismatch` · `not-self-payment` · `not-zero-payment`
- `malformed-note` · `note-mismatch`

## Notes

- The SDK is isomorphic: it runs in Node 20+ (uses native `fetch` and `crypto.subtle.digest`) and any modern browser.
- All text fields are NFC-normalised before hashing per spec §3.1. The original [TheMarketingMachine](https://www.themarketingmachine.app) implementation predates this requirement — its existing anchors remain valid because verification is byte-exact on the bytes that were actually hashed.
- The hash format binds three required fields plus one optional `mediaCommitment`. When `mediaCommitment` is absent, **no trailing separator** is appended.

## License

MIT. See [LICENSE](../../LICENSE) at the repo root.

## Links

- Protocol spec — [SPEC.md](../../SPEC.md)
- Repository — https://github.com/Jayke-dev/proof-of-x
- Maintained by — [Kirke Labs](https://www.kirkelabs.com) (`info@kirkelabs.com`)
