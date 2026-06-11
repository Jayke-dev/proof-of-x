import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from '../lib/args.mjs'
import { resolveNetwork, explorerTxUrl } from '../lib/networks.mjs'

test('parseArgs: value flags, = form, booleans, positionals', () => {
  const r = parseArgs(['hashme.txt', '--url', 'https://x', '--ns=acme', '--dry-run'], {
    values: ['url', 'ns'],
    booleans: ['dry-run'],
  })
  assert.deepEqual(r.positionals, ['hashme.txt'])
  assert.equal(r.flags.url, 'https://x')
  assert.equal(r.flags.ns, 'acme')
  assert.equal(r.flags['dry-run'], true)
})

test('parseArgs: unknown flag is rejected', () => {
  assert.throws(() => parseArgs(['--nope'], { values: ['url'] }), /Unknown flag "--nope"/)
})

test('parseArgs: value flag with no value throws', () => {
  assert.throws(() => parseArgs(['--url'], { values: ['url'] }), /expects a value/)
})

test('parseArgs: "--" terminator forces positionals', () => {
  const r = parseArgs(['--', '--url', 'x'], { values: ['url'] })
  assert.deepEqual(r.positionals, ['--url', 'x'])
})

test('resolveNetwork: presets + unknown', () => {
  assert.equal(resolveNetwork('mainnet').indexer, 'https://mainnet-idx.algonode.cloud')
  assert.equal(resolveNetwork('testnet').algod, 'https://testnet-api.algonode.cloud')
  assert.equal(resolveNetwork().name, 'mainnet')
  assert.throws(() => resolveNetwork('devnet'), /Unknown network/)
  assert.match(explorerTxUrl('mainnet', 'ABC'), /\/tx\/ABC$/)
})

test('pox hash <file> matches the SDK golden vector', () => {
  // Golden "typical-text-post" (SPEC §8.2). Requires the workspace to be linked
  // so the CLI can import @kirkelabs/proof-of-x; self-skips if it is not.
  const bin = fileURLToPath(new URL('../bin/pox.mjs', import.meta.url))
  const dir = mkdtempSync(join(tmpdir(), 'pox-'))
  const file = join(dir, 'post.txt')
  writeFileSync(file, 'Hello world.')
  let out
  try {
    out = execFileSync('node', [bin, 'hash', file, '--url', 'https://example.com/posts/1', '--id', 'post-1', '--ns', 'acme'], {
      encoding: 'utf8',
    })
  } catch (err) {
    const msg = `${err.stderr || ''}${err.message || ''}`
    if (/Cannot find package '@kirkelabs\/proof-of-x'/.test(msg)) {
      test.skip?.('workspace not linked yet — run npm install at repo root')
      return
    }
    throw err
  }
  assert.match(out, /934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c/)
  assert.match(out, /acme-proof:sha256:934b0a40/)
})
