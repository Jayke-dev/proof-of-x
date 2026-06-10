#!/usr/bin/env node
/**
 * hash.mjs — Step 1 of the static-site workflow: fingerprint a piece of content.
 *
 *   node cli/hash.mjs <file> [--url <canonical-url>] [--id <resource-id>]
 *                            [--ns <namespace>] [--media <commitment>]
 *
 * Reads the file, runs the canonical proof-of-x hash (SPEC §3) via the
 * @kirkelabs/proof-of-x SDK, and prints:
 *   - the 64-char SHA-256 fingerprint, and
 *   - the exact note to anchor on-chain: `<namespace>-proof:sha256:<hash>`.
 *
 * Copy the note (or just the hash) into web/anchor.html to sign it with a wallet.
 *
 * NOTE: the hash binds the EXACT bytes you pass. Decide your canonical form once
 * (trimmed? trailing newline?) and hash the identical bytes you publish + verify.
 */
import { readFileSync } from 'node:fs';
import { hashContent, isValidNamespace } from '@kirkelabs/proof-of-x';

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
if (!file) {
  console.error('Usage: node cli/hash.mjs <file> [--url U] [--id ID] [--ns NS] [--media CID]');
  process.exit(1);
}

const namespace = args.ns ?? 'acme'; // pick your own per SPEC §3.3; reserved ones are in SPEC §5
if (!isValidNamespace(namespace)) {
  console.error(`Invalid namespace "${namespace}" — must match /^[a-z0-9][a-z0-9-]{0,15}$/ (SPEC §3.3).`);
  process.exit(1);
}

const content = readFileSync(file, 'utf8');
const hash = await hashContent({
  content,
  canonicalUrl: args.url ?? '',
  resourceId: args.id ?? '',
  ...(args.media !== undefined && { mediaCommitment: args.media }),
});

const note = `${namespace}-proof:sha256:${hash}`;
console.log(`\nfile          ${file}  (${Buffer.byteLength(content, 'utf8')} bytes)`);
console.log(`canonical_url ${args.url ?? '(empty)'}`);
console.log(`resource_id   ${args.id ?? '(empty)'}`);
if (args.media !== undefined) console.log(`media         ${args.media}`);
console.log(`\nsha256        ${hash}`);
console.log(`note          ${note}`);
console.log(`\nNext: open web/anchor.html, paste the hash, sign with your wallet, then`);
console.log(`      run  node cli/verify.mjs ${file} --ns ${namespace} --sender <ADDR> --tx <TXID> \\`);
console.log(`             ${args.url ? `--url ${args.url} ` : ''}${args.id ? `--id ${args.id}` : ''}\n`);
