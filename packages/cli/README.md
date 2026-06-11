# @kirkelabs/proof-of-x-cli

`pox` — hash, anchor, and verify [proof-of-x](../../SPEC.md) v1.0 chronology proofs from your terminal. A thin wrapper over [`@kirkelabs/proof-of-x`](../js).

```bash
npx @kirkelabs/proof-of-x-cli hash ./post.md --url https://example.com/p/1 --id p1
# or install globally
npm i -g @kirkelabs/proof-of-x-cli
```

> **Not on npm yet.** From a clone of [the repo](https://github.com/Jayke-dev/proof-of-x): run `npm install && npm run build --workspace packages/js` once, then either `cd packages/cli && npm link` for a global `pox`, or run it directly with `node packages/cli/bin/pox.mjs …`. See the root [README → Use it from a clone](https://github.com/Jayke-dev/proof-of-x#use-it-from-a-clone-before-npmpypi-publish).

## Commands

### `pox hash <file>`
Fingerprint a file (SPEC §3) and print the hash + the note to anchor.

```bash
pox hash ./post.md --url https://example.com/posts/1 --id post-1 --ns acme
# 934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c
# acme-proof:sha256:934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c
```

`--url`, `--id`, `--media` are bound into the hash; `--ns` sets the namespace (default `acme`).

### `pox verify <file>`
Re-hash a file and check it against an on-chain anchor. Exit `0` if valid, `1` with a [SPEC §4.1](../../SPEC.md) reason code otherwise.

```bash
pox verify ./post.md --sender <ADDR> --tx <TXID> \
  --url https://example.com/posts/1 --id post-1 --ns acme --network mainnet
# valid — signed by <ADDR> in round 12345678
```

`--network mainnet|testnet` selects the indexer; `--indexer URL` overrides it.

### `pox anchor <file>`
Write the hash on-chain as a 0-ALGO self-payment (SPEC §3.4).

```bash
pox anchor ./post.md --ns acme --network testnet --dry-run   # prints hash + note, sends nothing
export POX_MNEMONIC="word1 word2 … word25"                    # a DEDICATED, low-value wallet
pox anchor ./post.md --ns acme --network testnet              # signs + submits
```

> **Security.** `pox anchor` reads the signing mnemonic **only** from `$POX_MNEMONIC` — never from an argument or file — so it can't end up in shell history or a commit. Use a dedicated wallet funded with a few ALGO and nothing else. Start with `--dry-run` and `--network testnet`.

## Flags
| Flag | Commands | Meaning |
| --- | --- | --- |
| `--url` / `--id` / `--media` | all | fields bound into the hash (SPEC §3.1) |
| `--ns` | all | namespace (default `acme`; SPEC §3.3) |
| `--sender` / `--tx` | verify | expected signer + transaction id |
| `--network` | verify, anchor | `mainnet` (default) or `testnet` |
| `--indexer` / `--algod` | verify / anchor | override the endpoint |
| `--dry-run` | anchor | compute + print only; sign/send nothing |
| `--help`, `--version` | global | usage / version |

## License
MIT. The protocol spec ([SPEC.md](../../SPEC.md)) is CC0.
