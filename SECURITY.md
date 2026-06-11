# Security Policy

## Reporting a vulnerability

Email **security@kirkelabs.com** (or `info@kirkelabs.com`) with details and, ideally, a reproduction. Please do **not** open a public issue for a vulnerability. We aim to acknowledge within 5 business days and to coordinate disclosure.

## Supported versions

The protocol wire format is **v1.0 (frozen)**. Reference SDKs are versioned `0.x` and we support the latest minor of each.

## Threat model in brief

A valid proof-of-x anchor proves that the holder of a specific wallet knew a specific byte-form of content at or before the moment a transaction confirmed. Full analysis is in [SPEC §9](SPEC.md); the load-bearing points:

- **Identity is out of band (§9.1).** The protocol binds content to a *wallet*, not to a person. Applications MUST make and validate any "this wallet is X" claim themselves — e.g. by publishing a signed allowlist of anchoring addresses (the [static-site example](examples/static-site) does this in `proof-identity.json`). A valid hash signed by an *unlisted* wallet is not you.
- **Anchor before you publish.** A timestamp is only meaningful if it precedes public availability.
- **Re-anchoring (§9.4).** Anyone can compute a public hash and anchor it from their own wallet. The verifier's `sender` check is what defeats impersonation — which is why identity pinning matters.
- **Content privacy (§9.3).** Only the hash is on-chain, but short or low-entropy content can be brute-forced from its hash. Salt low-entropy fields (`resource_id` / `media_commitment`) and keep the salt off-chain.
- **Collision resistance (§9.2).** SHA-256 is the tamper-detection boundary.

## Operational guidance

- Use a **dedicated, low-value anchoring wallet**; publish its address so verifiers can pin it.
- **Never commit** a mnemonic, seed phrase, or API key. The CLI reads its signing key only from the `POX_MNEMONIC` environment variable — never an argument or committed file. Browser anchoring (the example) signs in-wallet; no secret touches disk.
- Prefer testnet (`--network testnet`) while developing.
