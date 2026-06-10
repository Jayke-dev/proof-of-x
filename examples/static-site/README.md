# proof-of-x — static-site example

A complete, working reference for taking the [`@kirkelabs/proof-of-x`](../../packages/js)
SDK and shipping **content provenance on a plain static website** — no framework, no
backend, no database.

It demonstrates the whole loop, the way a real site does it:

```
  ┌─────────────┐   ┌──────────────┐   ┌──────────────┐   ┌────────────┐
  │ 1. FINGERPRINT│ → │  2. ANCHOR   │ → │  3. EMBED     │ → │ 4. VERIFY  │
  │  cli/hash.mjs │   │ web/anchor   │   │ proof island  │   │ anyone, in │
  │  (SDK hash)   │   │ .html (Pera) │   │ on your page  │   │ the browser│
  └─────────────┘   └──────────────┘   └──────────────┘   └────────────┘
```

The result: every page carries a SHA-256 fingerprint signed onto Algorand **before**
publication, and anyone can re-hash the text and confirm — against the chain, not against
your server — that *this exact text was published first, by your wallet, and is unchanged.*

## What's in here

```
examples/static-site/
├── cli/
│   ├── hash.mjs            # Step 1 — fingerprint a file  (uses the SDK)
│   └── verify.mjs          # Step 4 — verify an anchor    (uses the SDK)
└── web/                    # the deployable static site
    ├── anchor.html         # Step 2 — sign a hash with Pera, in the browser
    ├── build-anchor-deps.sh#          one-time: bundle Pera + algosdk for the browser
    ├── example-post.html   # Step 3 — a page carrying a "proof island" + provenance panel
    ├── verify.js           # Step 4 — client-side verifier (inline, zero-dep)
    ├── verify.html         #          a standalone /verify/ page
    ├── proof-identity.json #          your published signer allowlist (SPEC §9.1)
    └── styles.css          #          minimal neutral styling — swap in your own
```

**Node side uses the SDK; browser side inlines the same algorithm.** The CLI imports
`@kirkelabs/proof-of-x` directly. The browser files re-implement the identical SPEC §3–§4
hash/verify inline, because a static site has no build step — there's nothing to `npm i`
into a plain HTML page. Both produce byte-identical results (the same golden vectors).

## Prerequisites

```bash
# from the repo root — build the SDK once so the example can import it
npm install
npm run build --workspace packages/js
```

Node 20+ (for global `fetch` / WebCrypto). The `acme` namespace used throughout is a
placeholder — pick your own per [SPEC §3.3](../../SPEC.md) (reserved ones are in §5).

---

## Step 1 — Fingerprint

Hash the exact bytes you intend to publish. The hash binds `content`, the canonical URL,
and a stable resource id (SPEC §3):

```bash
cd examples/static-site
echo -n "Hello world." > /tmp/post.txt
npm run hash -- /tmp/post.txt --url https://example.com/posts/1 --id post-1 --ns acme
```

```
sha256        934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c
note          acme-proof:sha256:934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c
```

> **Decide your canonical form once.** Trailing newline? Trimmed? Whatever you hash, you
> must publish and verify the *identical* bytes. A single character changes the hash.

## Step 2 — Anchor (in the browser, with Pera)

Anchoring is a 0-ALGO self-payment whose note is the string above (SPEC §3.4). This example
signs it **in the browser with [Pera](https://perawallet.app)** so your key never touches
disk — the SDK's `anchor()` does the same with any injected signer.

```bash
# one-time: build the wallet bundle (≈1 MB, gitignored)
bash web/build-anchor-deps.sh
# serve the folder over http (Pera needs a real origin; file:// won't connect)
npx serve web        # or: python3 -m http.server -d web 5050
```

Open `anchor.html`, paste the hash, scan the QR with Pera, approve — done. Copy the
**transaction ID** it prints.

> ### Why the build step? (the WalletConnect-v1 gotcha)
> `@perawallet/connect` ships only a Node-style ESM build that pulls in WalletConnect v1
> modules. There is **no clean drop-in CDN/UMD build** — loading it from esm.sh or jsDelivr
> fails on missing re-exports and broken sub-imports. `build-anchor-deps.sh` bundles it with
> esbuild + node polyfills into one browser-ready file. `anchor.html` also sets three small
> globals (`global`, `process`, `Buffer`) that WalletConnect v1 expects. This is the part
> that costs everyone an afternoon; it's solved here.

> **Test on testnet first.** Change the Algod URL in `anchor.html` to
> `https://testnet-api.algonode.cloud` and use a testnet wallet + the testnet indexer in
> `verify.js` / `cli/verify.mjs`. Mainnet costs ~0.001 ALGO per anchor.

## Step 3 — Embed the proof on your page

Each published page carries a **proof island** — a `<script type="application/proof-of-x+json">`
that is the single source of truth the verifier reads. See [`web/example-post.html`](web/example-post.html):

```html
<script type="application/proof-of-x+json" id="proof-of-x">
{
  "namespace": "acme",
  "title": "Provenance beats plausibility",
  "canonicalUrl": "https://example.com/posts/provenance-beats-plausibility",
  "resourceId": "provenance-beats-plausibility",
  "status": "anchored",
  "txId": "YOUR_TRANSACTION_ID",
  "content": "…the exact text you hashed…"
}
</script>
```

`content` is the **exact string you hashed in Step 1**, not the rendered HTML around it.
The example ships as `status:"pending"`; after anchoring, set `status:"anchored"` and paste
your `txId` — the in-page **“Verify on this page”** button then turns green.

## Step 4 — Verify (anyone, no trust required)

Every verification input is **public** — namespace, signer address, transaction id, URL.
That's the point: a reader, a journalist, or a court can reach the same verdict without your
wallet and without your server.

**From the command line** (uses the SDK):

```bash
npm run verify -- /tmp/post.txt \
  --ns acme --sender <YOUR_ADDRESS> --tx <YOUR_TXID> \
  --url https://example.com/posts/1 --id post-1
# → ✓ VALID — this exact text was signed on-chain by …  (round N)
```

**In the browser** — `verify.html` fetches a page, reads its proof island, re-hashes the
text, and checks the chain. It reports one of:

| Verdict | Meaning |
| --- | --- |
| ✓ **Authentic & unaltered — signed by the verified wallet** | hash matches the note **and** the signer is on your published list |
| ✓ Content matches the on-chain note *(identity pin pending)* | hash matches, but no signer list is published yet |
| ⚠ **Unrecognised signer** | anchored on-chain, but by a wallet **not** on your list — possible copy |
| ✗ Not confirmed — `note-mismatch` / `tx-not-found` / … | one of the eight [SPEC §4.1](../../SPEC.md) failure reasons |

## Identity pinning — why the signer list matters

A hash anyone can compute can be re-anchored by anyone from *their* wallet. So the verifier
trusts only the wallets you publish in [`web/proof-identity.json`](web/proof-identity.json)
(SPEC §9.1). Host it at a stable, public URL. A proof signed by an unlisted wallet is flagged
⚠ **unrecognised** even if the hash is internally consistent — that's the difference between
“some wallet signed this text” and “*you* signed this text.”

```json
{ "namespace": "acme", "owner": "Acme Publishing", "anchorAddresses": ["<YOUR_58_CHAR_ADDR>"] }
```

## Security checklist

- **Anchor _before_ you publish.** The proof is only meaningful if the timestamp precedes
  public availability.
- **Use a dedicated anchoring wallet** and publish its address in `proof-identity.json`.
  Keep it funded with a few ALGO; nothing else needs to touch it.
- **Never commit a seed phrase, mnemonic, or API key.** Pera signs on your phone; no secret
  belongs in this repo. `web/vendor/` is a build artifact and is gitignored.
- **Pin identity** so a re-anchored copy can't impersonate you.

## How this maps to the SDK

| This example | `@kirkelabs/proof-of-x` |
| --- | --- |
| `cli/hash.mjs` | `hashContent()` |
| `web/anchor.html` (inline txn build + Pera) | `buildAnchorTxn()` + `anchor(signer)` |
| `cli/verify.mjs`, `web/verify.js` | `verify()` |
| namespace check | `isValidNamespace()` / `validateNamespace()` |

A live deployment of this exact pattern (namespace `sk`) runs at
**[stevekirton.com/verify](https://www.stevekirton.com/verify/)** — paste any of its ideas to
watch a real mainnet proof verify green.

## License

MIT, same as the rest of the repo. The protocol itself ([SPEC.md](../../SPEC.md)) is CC0 —
reimplement it anywhere.
