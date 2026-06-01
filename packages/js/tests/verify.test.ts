import { describe, expect, it } from 'vitest'
import { hashContent } from '../src/hash.js'
import { verify, type VerifyOptions } from '../src/verify.js'

const SENDER = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' // 58 chars
const TX_ID = 'TESTTESTTESTTESTTESTTESTTESTTESTTESTTESTTESTTEST5252' // 52 chars

const BASE_CONTENT: Pick<VerifyOptions, 'content' | 'canonicalUrl' | 'resourceId'> = {
  content: 'Hello world.',
  canonicalUrl: 'https://example.com/posts/1',
  resourceId: 'post-1',
}

function base64Encode(s: string): string {
  // Node + browser compatible
  if (typeof Buffer !== 'undefined') return Buffer.from(s, 'utf-8').toString('base64')
  return btoa(unescape(encodeURIComponent(s)))
}

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })) as unknown as typeof fetch
}

function unreachableFetch(): typeof fetch {
  return (async () => {
    throw new TypeError('fetch failed')
  }) as unknown as typeof fetch
}

async function happyPathTxn() {
  const hash = await hashContent(BASE_CONTENT)
  const noteString = `sk-proof:sha256:${hash}`
  return {
    transaction: {
      sender: SENDER,
      note: base64Encode(noteString),
      'confirmed-round': 12345,
      'payment-transaction': {
        receiver: SENDER,
        amount: 0,
      },
    },
  }
}

const BASE_OPTS = {
  namespace: 'sk',
  expectedSender: SENDER,
  txId: TX_ID,
  indexerUrl: 'https://testnet-idx.algonode.cloud',
  ...BASE_CONTENT,
} as const

describe('verify — happy path', () => {
  it('returns valid: true with txn details when everything matches', async () => {
    const txn = await happyPathTxn()
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(200, txn) })
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.txn.sender).toBe(SENDER)
      expect(result.txn.confirmedRound).toBe(12345)
      expect(result.txn.note).toMatch(/^sk-proof:sha256:[0-9a-f]{64}$/)
    }
  })
})

describe('verify — failure modes (spec §4.1)', () => {
  it('tx-not-found on 404', async () => {
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(404, {}) })
    expect(result).toEqual({ valid: false, reason: 'tx-not-found' })
  })

  it('indexer-error on 500', async () => {
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(500, {}) })
    expect(result).toEqual({ valid: false, reason: 'indexer-error' })
  })

  it('indexer-unreachable when fetch throws', async () => {
    const result = await verify({ ...BASE_OPTS, fetchImpl: unreachableFetch() })
    expect(result).toEqual({ valid: false, reason: 'indexer-unreachable' })
  })

  it('tx-not-found when response body has no transaction', async () => {
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(200, {}) })
    expect(result).toEqual({ valid: false, reason: 'tx-not-found' })
  })

  it('sender-mismatch when txn sender differs', async () => {
    const txn = await happyPathTxn()
    txn.transaction.sender = 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB'
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(200, txn) })
    expect(result).toEqual({ valid: false, reason: 'sender-mismatch' })
  })

  it('not-self-payment when receiver differs from sender', async () => {
    const txn = await happyPathTxn()
    txn.transaction['payment-transaction']!.receiver = 'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC'
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(200, txn) })
    expect(result).toEqual({ valid: false, reason: 'not-self-payment' })
  })

  it('not-self-payment when no payment-transaction at all', async () => {
    const txn = await happyPathTxn()
    delete (txn.transaction as Record<string, unknown>)['payment-transaction']
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(200, txn) })
    expect(result).toEqual({ valid: false, reason: 'not-self-payment' })
  })

  it('not-zero-payment when amount > 0', async () => {
    const txn = await happyPathTxn()
    txn.transaction['payment-transaction']!.amount = 1
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(200, txn) })
    expect(result).toEqual({ valid: false, reason: 'not-zero-payment' })
  })

  it('malformed-note when note is not valid UTF-8 base64', async () => {
    const txn = await happyPathTxn()
    // 0xFF 0xFE in base64 = "//4=" — invalid UTF-8 start byte
    txn.transaction.note = '//4='
    const result = await verify({ ...BASE_OPTS, fetchImpl: fakeFetch(200, txn) })
    expect(result).toEqual({ valid: false, reason: 'malformed-note' })
  })

  it('note-mismatch when content is tampered (recomputed hash differs)', async () => {
    const txn = await happyPathTxn()
    const result = await verify({
      ...BASE_OPTS,
      content: 'Hello world!', // tampered (! instead of .)
      fetchImpl: fakeFetch(200, txn),
    })
    expect(result).toEqual({ valid: false, reason: 'note-mismatch' })
  })

  it('note-mismatch when namespace differs from on-chain note', async () => {
    const txn = await happyPathTxn()
    const result = await verify({
      ...BASE_OPTS,
      namespace: 'tmm', // on-chain note used `sk`
      fetchImpl: fakeFetch(200, txn),
    })
    expect(result).toEqual({ valid: false, reason: 'note-mismatch' })
  })
})

describe('verify — input validation', () => {
  it('rejects invalid namespace before any I/O', async () => {
    await expect(
      verify({ ...BASE_OPTS, namespace: 'BAD', fetchImpl: unreachableFetch() }),
    ).rejects.toThrowError(/Invalid namespace/)
  })
})

describe('verify — URL handling', () => {
  it('strips trailing slash from indexerUrl', async () => {
    const txn = await happyPathTxn()
    let calledUrl = ''
    const fetchImpl: typeof fetch = (async (url: string) => {
      calledUrl = url
      return { ok: true, status: 200, json: async () => txn }
    }) as unknown as typeof fetch
    await verify({ ...BASE_OPTS, indexerUrl: 'https://idx.example.com/', fetchImpl })
    expect(calledUrl).toBe(`https://idx.example.com/v2/transactions/${TX_ID}`)
  })
})
