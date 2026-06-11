/**
 * Opt-in integration test: a real anchor → verify round-trip on Algorand testnet.
 *
 * Skipped by default. To run it, fund a TESTNET wallet (dispenser:
 * https://bank.testnet.algorand.network) and export its 25-word mnemonic:
 *
 *   INTEGRATION_TEST_MNEMONIC="word1 … word25" npm run test:integration -w packages/js
 *
 * It anchors a unique string, polls the indexer until the txn is visible, asserts
 * verify() returns { valid: true }, then tampers the content and asserts the
 * verifier rejects it with `note-mismatch`. Uses only public Algonode endpoints.
 */
import { describe, it, expect } from 'vitest'
import algosdk from 'algosdk'
import { hashContent, anchor, verify } from '../src/index.js'

const MNEMONIC = process.env.INTEGRATION_TEST_MNEMONIC
const ALGOD = 'https://testnet-api.algonode.cloud'
const INDEXER = 'https://testnet-idx.algonode.cloud'
const NAMESPACE = 'tmm' // any reserved/test namespace; not written to mainnet

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe.skipIf(!MNEMONIC)('testnet round-trip', () => {
  it(
    'anchors content and verifies it; tampering yields note-mismatch',
    async () => {
      const account = algosdk.mnemonicToSecretKey(MNEMONIC as string)
      const addr = account.addr.toString() // algosdk v3 returns an Address object
      const algod = new algosdk.Algodv2('', ALGOD, 443)

      // Unique content so the test is idempotent across runs.
      const content = `proof-of-x integration test ${addr.slice(0, 8)} ${Date.now()}`
      const canonicalUrl = 'https://example.com/integration'
      const resourceId = 'integration-test'
      const hash = await hashContent({ content, canonicalUrl, resourceId })

      const signer = async (txns: Uint8Array[]) =>
        txns.map((t) => algosdk.signTransaction(algosdk.decodeUnsignedTransaction(t), account.sk).blob)

      const txId = await anchor({ namespace: NAMESPACE, hash, sender: addr, algod, signer })
      expect(txId).toMatch(/^[A-Z2-7]{52}$/)

      // Indexers lag confirmation by a few seconds — poll until the txn appears.
      let seen = false
      for (let i = 0; i < 30 && !seen; i++) {
        const r = await fetch(`${INDEXER}/v2/transactions/${txId}`)
        if (r.ok) seen = true
        else await sleep(2000)
      }
      expect(seen).toBe(true)

      const good = await verify({
        content,
        canonicalUrl,
        resourceId,
        namespace: NAMESPACE,
        expectedSender: addr,
        txId,
        indexerUrl: INDEXER,
      })
      expect(good).toEqual({
        valid: true,
        txn: expect.objectContaining({ sender: addr, note: `${NAMESPACE}-proof:sha256:${hash}` }),
      })

      // Tamper: a single changed character must break the proof.
      const bad = await verify({
        content: content + '!',
        canonicalUrl,
        resourceId,
        namespace: NAMESPACE,
        expectedSender: addr,
        txId,
        indexerUrl: INDEXER,
      })
      expect(bad).toEqual({ valid: false, reason: 'note-mismatch' })
    },
    120_000,
  )
})
