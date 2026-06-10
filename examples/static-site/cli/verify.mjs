#!/usr/bin/env node
/**
 * verify.mjs — confirm an anchor really attests a piece of content (SPEC §4).
 *
 *   node cli/verify.mjs <file> --sender <ADDR> --tx <TXID>
 *                              [--ns <namespace>] [--url U] [--id ID] [--media CID]
 *                              [--indexer <url>]
 *
 * Re-hashes the file, fetches the transaction from an Algorand indexer, and
 * checks the six spec steps (sender, self-payment, zero amount, note match…)
 * via the @kirkelabs/proof-of-x SDK. Prints `valid` or one of the eight typed
 * failure reasons.
 *
 * Every input here is PUBLIC — namespace, signer address, transaction ID, URL.
 * That is the point: anyone can run this against your published content and your
 * on-chain anchor, with no access to your wallet, and reach the same verdict.
 */
import { readFileSync } from 'node:fs';
import { verify } from '@kirkelabs/proof-of-x';

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) out[a.slice(2)] = argv[++i];
    else out._.push(a);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const file = args._[0];
if (!file || !args.sender || !args.tx) {
  console.error('Usage: node cli/verify.mjs <file> --sender <ADDR> --tx <TXID> [--ns NS] [--url U] [--id ID] [--indexer URL]');
  process.exit(1);
}

const indexerUrl = args.indexer ?? 'https://mainnet-idx.algonode.cloud';
const content = readFileSync(file, 'utf8');

const result = await verify({
  content,
  canonicalUrl: args.url ?? '',
  resourceId: args.id ?? '',
  ...(args.media !== undefined && { mediaCommitment: args.media }),
  namespace: args.ns ?? 'acme',
  expectedSender: args.sender,
  txId: args.tx,
  indexerUrl,
});

if (result.valid) {
  console.log(`\n✓ VALID — this exact text was signed on-chain by ${result.txn.sender}`);
  console.log(`  round ${result.txn.confirmedRound}`);
  console.log(`  note  ${result.txn.note}\n`);
  process.exit(0);
} else {
  console.log(`\n✗ NOT VALID — reason: ${result.reason}`);
  console.log(`  (the text, the signer, or the transaction does not match — see SPEC §4.1)\n`);
  process.exit(1);
}
