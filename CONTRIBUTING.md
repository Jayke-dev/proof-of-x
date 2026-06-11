# Contributing to proof-of-x

Thanks for helping. The **spec is the most valuable artifact** here — contributions that tighten it, add test vectors, or reserve a namespace are especially welcome.

## Ground rules

- **The v1.0 wire format is frozen.** Any change to the hash input, hash function, note format, or transaction shape is a *breaking* change and ships as **v2.0** with a new note prefix (`<ns>-proof:v2:sha256:<hash>`), never as a patch to v1. See [SPEC §6](SPEC.md).
- **Eight failure codes, no more.** Verifiers return one of the codes in [SPEC §4.1](SPEC.md). Don't invent new ones without a spec revision.
- **Two SDKs, one source of truth.** The TypeScript and Python SDKs MUST agree byte-for-byte. The shared golden vectors live in [`packages/js/tests/golden.json`](packages/js/tests/golden.json) and are also checked by the Python suite. If you touch hashing, regenerate and cross-check.

## Setup & tests

```bash
npm install
npm run build --workspace packages/js     # CLI tests import the built SDK

npm test --workspaces --if-present        # JS (vitest) + CLI (node:test)
npm run typecheck --workspaces --if-present

cd packages/python && PYTHONPATH=src python3 -m unittest discover -s tests -v
```

CI runs the JS suite on Node 20/22 and the Python suite on 3.8–3.12. PRs must be green.

The optional Algorand testnet round-trip is opt-in:
```bash
INTEGRATION_TEST_MNEMONIC="… 25 words …" npm run test:integration --workspace packages/js
```

## Reserving a namespace

Open a PR adding a row to the table in [SPEC §5](SPEC.md) with your namespace (must match `^[a-z0-9][a-z0-9-]{0,15}$`), owner/contact, and a one-line use. Namespaces are first-come-first-served; two implementations sharing one produce confusable proofs.

## Pull requests

- Keep PRs focused; describe the change and how you tested it.
- Add or update tests for any behaviour change.
- For spec changes, update `SPEC.md`, the change log (§11), and both SDKs together.
- Be kind and precise in review. Security issues go through [SECURITY.md](SECURITY.md), not public issues.

## License of contributions

Code contributions are under [MIT](LICENSE); spec contributions are dedicated to the public domain under CC0, consistent with the rest of the repo.
