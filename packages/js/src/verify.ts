/**
 * Verify a proof-of-x anchor per spec §4.
 *
 * The verifier is a pure function with one external I/O: an HTTP GET to the
 * Algorand indexer's /v2/transactions/{txId} endpoint. It runs the 6 spec
 * steps in order and stops at the first failure.
 */

import { hashContent, type HashInput } from './hash.js'
import { validateNamespace } from './namespace.js'

export type VerifyFailureReason =
  | 'tx-not-found'
  | 'indexer-error'
  | 'indexer-unreachable'
  | 'sender-mismatch'
  | 'not-self-payment'
  | 'not-zero-payment'
  | 'malformed-note'
  | 'note-mismatch'

export type VerifyResult =
  | {
      valid: true
      txn: {
        sender: string
        confirmedRound: number
        note: string
      }
    }
  | {
      valid: false
      reason: VerifyFailureReason
    }

export interface VerifyOptions extends HashInput {
  /** Expected namespace (validated against §3.3 regex). */
  namespace: string
  /** Expected anchoring wallet address (58-char Algorand address). */
  expectedSender: string
  /** Transaction ID of the claimed anchor. */
  txId: string
  /** Indexer base URL, e.g. 'https://testnet-idx.algonode.cloud'. Trailing slash optional. */
  indexerUrl: string
  /** Override the fetch implementation. Defaults to global fetch (Node 20+ / browsers). */
  fetchImpl?: typeof fetch
}

interface IndexerTxn {
  sender?: string
  note?: string
  'confirmed-round'?: number
  'payment-transaction'?: {
    receiver?: string
    amount?: number | bigint
  }
}

function base64Decode(b64: string): Uint8Array {
  if (typeof globalThis.Buffer !== 'undefined') {
    return new Uint8Array(globalThis.Buffer.from(b64, 'base64'))
  }
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export async function verify(opts: VerifyOptions): Promise<VerifyResult> {
  validateNamespace(opts.namespace)

  // Step 1 (§4): recompute the hash
  const recomputed = await hashContent({
    content: opts.content,
    canonicalUrl: opts.canonicalUrl,
    resourceId: opts.resourceId,
    ...(opts.mediaCommitment !== undefined && { mediaCommitment: opts.mediaCommitment }),
  })

  // Step 2: fetch the transaction
  const fetcher = opts.fetchImpl ?? fetch
  const base = opts.indexerUrl.replace(/\/+$/, '')
  const url = `${base}/v2/transactions/${opts.txId}`
  let response: Response
  try {
    response = await fetcher(url)
  } catch {
    return { valid: false, reason: 'indexer-unreachable' }
  }
  if (response.status === 404) return { valid: false, reason: 'tx-not-found' }
  if (!response.ok) return { valid: false, reason: 'indexer-error' }

  let body: { transaction?: IndexerTxn }
  try {
    body = (await response.json()) as { transaction?: IndexerTxn }
  } catch {
    return { valid: false, reason: 'indexer-error' }
  }
  const txn = body.transaction
  if (!txn || !txn.sender) return { valid: false, reason: 'tx-not-found' }

  // Step 3: validate sender
  if (txn.sender !== opts.expectedSender) {
    return { valid: false, reason: 'sender-mismatch' }
  }

  // Step 4: validate self-payment
  const payment = txn['payment-transaction']
  if (!payment || payment.receiver !== txn.sender) {
    return { valid: false, reason: 'not-self-payment' }
  }
  // algosdk indexer returns amount as number; defensively coerce BigInt.
  const amount = typeof payment.amount === 'bigint' ? Number(payment.amount) : (payment.amount ?? 0)
  if (amount !== 0) {
    return { valid: false, reason: 'not-zero-payment' }
  }

  // Step 5: decode the note
  let decodedNote: string
  try {
    const noteB64 = txn.note ?? ''
    const noteBytes = base64Decode(noteB64)
    decodedNote = new TextDecoder('utf-8', { fatal: true }).decode(noteBytes)
  } catch {
    return { valid: false, reason: 'malformed-note' }
  }

  // Step 6: compare the note
  const expected = `${opts.namespace}-proof:sha256:${recomputed}`
  if (decodedNote !== expected) {
    return { valid: false, reason: 'note-mismatch' }
  }

  return {
    valid: true,
    txn: {
      sender: txn.sender,
      confirmedRound: txn['confirmed-round'] ?? 0,
      note: decodedNote,
    },
  }
}
