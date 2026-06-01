import { describe, expect, it } from 'vitest'
import algosdk from 'algosdk'
import { buildAnchorTxn } from '../src/anchor.js'

// A fake algod client that returns canned suggested-params. Real network
// round-tripping is covered by the opt-in integration test.
function makeFakeAlgod(): algosdk.Algodv2 {
  return {
    getTransactionParams: () => ({
      do: async () => ({
        fee: 1000,
        firstValid: 1,
        lastValid: 1001,
        genesisID: 'testnet-v1.0',
        genesisHash: new Uint8Array(32),
        minFee: 1000,
      }),
    }),
  } as unknown as algosdk.Algodv2
}

const TEST_ADDR = algosdk.generateAccount().addr.toString()

describe('buildAnchorTxn', () => {
  it('produces a self-payment with amount 0', async () => {
    const encoded = await buildAnchorTxn({
      namespace: 'sk',
      hash: '0'.repeat(64),
      sender: TEST_ADDR,
      algod: makeFakeAlgod(),
    })
    const decoded = algosdk.decodeUnsignedTransaction(encoded)
    expect(decoded.sender.toString()).toBe(TEST_ADDR)
    expect(decoded.payment).toBeDefined()
    expect(decoded.payment!.receiver.toString()).toBe(TEST_ADDR)
    expect(Number(decoded.payment!.amount)).toBe(0)
  })

  it('note matches `<namespace>-proof:sha256:<hex>` exactly', async () => {
    const hash = 'a'.repeat(64)
    const encoded = await buildAnchorTxn({
      namespace: 'sk',
      hash,
      sender: TEST_ADDR,
      algod: makeFakeAlgod(),
    })
    const decoded = algosdk.decodeUnsignedTransaction(encoded)
    const noteString = new TextDecoder().decode(decoded.note!)
    expect(noteString).toBe(`sk-proof:sha256:${hash}`)
  })

  it('TheMarketingMachine namespace `tmm` reproduces the existing on-chain note prefix', async () => {
    // TMM's existing on-chain anchors use the literal prefix `tmm-proof:sha256:`.
    // Per spec §3.3 this means TMM's namespace is `tmm` (not `tmm-proof`), and
    // the `-proof` literal comes from the spec's note-format suffix.
    const hash = 'b'.repeat(64)
    const encoded = await buildAnchorTxn({
      namespace: 'tmm',
      hash,
      sender: TEST_ADDR,
      algod: makeFakeAlgod(),
    })
    const decoded = algosdk.decodeUnsignedTransaction(encoded)
    expect(new TextDecoder().decode(decoded.note!)).toBe(`tmm-proof:sha256:${hash}`)
  })

  it('rejects invalid namespace', async () => {
    await expect(
      buildAnchorTxn({
        namespace: 'UPPER',
        hash: '0'.repeat(64),
        sender: TEST_ADDR,
        algod: makeFakeAlgod(),
      }),
    ).rejects.toThrowError(/Invalid namespace/)
  })

  it('rejects hash with uppercase hex', async () => {
    await expect(
      buildAnchorTxn({
        namespace: 'sk',
        hash: 'A'.repeat(64),
        sender: TEST_ADDR,
        algod: makeFakeAlgod(),
      }),
    ).rejects.toThrowError(/Invalid hash/)
  })

  it('rejects hash of wrong length', async () => {
    await expect(
      buildAnchorTxn({
        namespace: 'sk',
        hash: 'a'.repeat(63),
        sender: TEST_ADDR,
        algod: makeFakeAlgod(),
      }),
    ).rejects.toThrowError(/Invalid hash/)
  })

  it('rejects hash with non-hex characters', async () => {
    await expect(
      buildAnchorTxn({
        namespace: 'sk',
        hash: 'g'.repeat(64),
        sender: TEST_ADDR,
        algod: makeFakeAlgod(),
      }),
    ).rejects.toThrowError(/Invalid hash/)
  })
})
