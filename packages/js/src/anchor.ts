/**
 * Build, sign, and submit a proof-of-x anchoring transaction per spec §3.4.
 *
 * The transaction is a 0-ALGO self-payment on Algorand with the note set to
 * `<namespace>-proof:sha256:<hex>`. Caller supplies the signer callback so any
 * wallet adapter (use-wallet, raw Pera, KMD, AlgoKit Account) works.
 */

import algosdk from 'algosdk'
import { validateNamespace } from './namespace.js'

const HASH_REGEX = /^[0-9a-f]{64}$/

export interface BuildOptions {
  /** Implementation-chosen namespace (§3.3 regex). */
  namespace: string
  /** 64-char lowercase hex SHA-256 digest from `hashContent`. */
  hash: string
  /** 58-char Algorand address that will sign the txn (sender == receiver). */
  sender: string
  /** Algod client for fetching suggested params. */
  algod: algosdk.Algodv2
}

export interface AnchorOptions extends BuildOptions {
  /**
   * Signer callback. Receives an array of encoded unsigned txns, returns the
   * signed bytes (or null per entry if signing was declined). Matches the
   * @txnlab/use-wallet signTransactions shape.
   */
  signer: (txns: Uint8Array[]) => Promise<(Uint8Array | null)[]>
}

function validateInputs(opts: BuildOptions): void {
  validateNamespace(opts.namespace)
  if (!HASH_REGEX.test(opts.hash)) {
    throw new Error(
      `Invalid hash "${opts.hash}": must be exactly 64 lowercase hex characters (SHA-256 output per spec §3.2)`,
    )
  }
}

/**
 * Build the encoded unsigned anchoring transaction. Useful when the caller
 * wants to inspect the txn or batch it with others before signing.
 */
export async function buildAnchorTxn(opts: BuildOptions): Promise<Uint8Array> {
  validateInputs(opts)
  const note = new TextEncoder().encode(`${opts.namespace}-proof:sha256:${opts.hash}`)
  const suggestedParams = await opts.algod.getTransactionParams().do()
  const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
    sender: opts.sender,
    receiver: opts.sender,
    amount: 0,
    note,
    suggestedParams,
  })
  return txn.toByte()
}

/**
 * End-to-end anchor: build → sign (via callback) → submit → wait-for-confirmation.
 * Returns the confirmed transaction ID.
 *
 * Throws if signing is declined, if submission fails, or if confirmation does
 * not arrive within 4 rounds (≈12 seconds).
 */
export async function anchor(opts: AnchorOptions): Promise<string> {
  const encoded = await buildAnchorTxn(opts)
  const signed = await opts.signer([encoded])
  const signedTxn = signed[0]
  if (!signedTxn) {
    throw new Error('Signing declined — signer returned null')
  }
  const { txid } = await opts.algod.sendRawTransaction(signedTxn).do()
  await algosdk.waitForConfirmation(opts.algod, txid, 4)
  return txid
}
