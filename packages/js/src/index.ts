/**
 * @kirkelabs/proof-of-x — reference TypeScript SDK for the proof-of-x v1.0 protocol.
 *
 * See SPEC.md at https://github.com/Jayke-dev/proof-of-x for the wire-format
 * and verification-algorithm spec.
 *
 * Three exports do the work:
 *   - hashContent: pure, deterministic SHA-256 of the canonical hash input.
 *   - anchor / buildAnchorTxn: produce the 0-ALGO self-payment that pins the
 *     hash on-chain. Wallet adapter is injected as a signer callback.
 *   - verify: re-derive the hash, fetch the transaction via an indexer,
 *     return success or a typed failure reason.
 */

export { hashContent, type HashInput } from './hash.js'
export {
  anchor,
  buildAnchorTxn,
  type AnchorOptions,
  type BuildOptions,
} from './anchor.js'
export {
  verify,
  type VerifyOptions,
  type VerifyResult,
  type VerifyFailureReason,
} from './verify.js'
export { isValidNamespace, validateNamespace } from './namespace.js'
