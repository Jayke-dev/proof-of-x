/**
 * pox command implementations: hash, verify, anchor.
 *
 * Wraps @kirkelabs/proof-of-x. The SDK does the protocol work; this layer is
 * argv parsing, file reading, network presets, and human-readable output.
 *
 * Security: `pox anchor` reads its signing mnemonic ONLY from the POX_MNEMONIC
 * environment variable — never from an argument or a file path — so it cannot
 * land in shell history or a committed config. Use a dedicated, low-value wallet.
 */
import { readFileSync } from 'node:fs'
import {
  hashContent,
  isValidNamespace,
  verify,
  buildAnchorTxn,
  anchor as sdkAnchor,
} from '@kirkelabs/proof-of-x'
import { parseArgs } from './args.mjs'
import { resolveNetwork, explorerTxUrl, DEFAULT_NETWORK } from './networks.mjs'

const DEFAULT_NAMESPACE = 'acme'

function pkgVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    return pkg.version || '0.0.0'
  } catch {
    return '0.0.0'
  }
}

const USAGE = `pox — proof-of-x v1.0 toolkit (hash · anchor · verify)

Usage:
  pox hash   <file> [--url U] [--id ID] [--ns NS] [--media CID]
  pox verify <file> --sender ADDR --tx TXID [--ns NS] [--url U] [--id ID]
                    [--media CID] [--network mainnet|testnet] [--indexer URL]
  pox anchor <file> [--ns NS] [--url U] [--id ID] [--media CID]
                    [--network mainnet|testnet] [--algod URL] [--dry-run]

Commands:
  hash     Fingerprint a file (SPEC §3) and print the hash + on-chain note.
  verify   Re-hash a file and check it against an on-chain anchor (SPEC §4).
  anchor   Sign the hash onto Algorand as a 0-ALGO self-payment (SPEC §3.4).
           Signs with the wallet in $POX_MNEMONIC (use a dedicated wallet).
           --dry-run prints the hash + note and signs/sends nothing.

Global:
  --help, -h       Show this help (or per-command help).
  --version, -v    Print the CLI version.

Namespaces default to "${DEFAULT_NAMESPACE}". Pick your own (SPEC §3.3); reserved
ones are listed in SPEC §5. Docs: https://github.com/Jayke-dev/proof-of-x`

const HELP = {
  hash: `pox hash <file> [--url U] [--id ID] [--ns NS] [--media CID]

Reads <file>, computes the canonical proof-of-x SHA-256 (SPEC §3.1–§3.2), and
prints the 64-char hash and the note to anchor: <ns>-proof:sha256:<hash>.

  --url   canonical URL bound into the hash (default: empty)
  --id    stable resource id bound into the hash (default: empty)
  --ns    namespace (default: ${DEFAULT_NAMESPACE})
  --media optional media commitment (CID/hash)`,
  verify: `pox verify <file> --sender ADDR --tx TXID [options]

Re-hashes <file> and verifies it against the on-chain anchor TXID signed by
ADDR. Exit 0 if valid; exit 1 with a SPEC §4.1 reason code otherwise.

  --sender   expected anchoring wallet (required)
  --tx       transaction id of the claimed anchor (required)
  --ns       namespace (default: ${DEFAULT_NAMESPACE})
  --url      canonical URL used at hash time
  --id       resource id used at hash time
  --media    media commitment used at hash time
  --network  mainnet | testnet (default: ${DEFAULT_NETWORK})
  --indexer  override the indexer URL`,
  anchor: `pox anchor <file> [options]

Computes the hash and writes it on-chain as a 0-ALGO self-payment (SPEC §3.4).
Signs with the 25-word mnemonic in the POX_MNEMONIC environment variable — use
a DEDICATED, low-value wallet and never commit it.

  --ns       namespace (default: ${DEFAULT_NAMESPACE})
  --url      canonical URL to bind into the hash
  --id       resource id to bind into the hash
  --media    media commitment
  --network  mainnet | testnet (default: ${DEFAULT_NETWORK})
  --algod    override the algod URL
  --dry-run  print the hash + note and exit; sign and send nothing`,
}

function readContent(file) {
  if (!file) throw new Error('Missing <file>. See: pox <command> --help')
  return readFileSync(file, 'utf8')
}

function hashOpts(flags) {
  const namespace = flags.ns ?? DEFAULT_NAMESPACE
  if (!isValidNamespace(namespace)) {
    throw new Error(`Invalid namespace "${namespace}" — must match /^[a-z0-9][a-z0-9-]{0,15}$/ (SPEC §3.3).`)
  }
  return {
    namespace,
    canonicalUrl: flags.url ?? '',
    resourceId: flags.id ?? '',
    ...(flags.media !== undefined && { mediaCommitment: flags.media }),
  }
}

async function cmdHash(argv) {
  const { positionals, flags } = parseArgs(argv, { values: ['url', 'id', 'ns', 'media'], booleans: ['help'] })
  if (flags.help) return void console.log(HELP.hash)
  const content = readContent(positionals[0])
  const o = hashOpts(flags)
  const hash = await hashContent({ content, canonicalUrl: o.canonicalUrl, resourceId: o.resourceId, ...(o.mediaCommitment !== undefined && { mediaCommitment: o.mediaCommitment }) })
  console.log(hash)
  console.log(`${o.namespace}-proof:sha256:${hash}`)
}

async function cmdVerify(argv) {
  const { positionals, flags } = parseArgs(argv, {
    values: ['sender', 'tx', 'ns', 'url', 'id', 'media', 'network', 'indexer'],
    booleans: ['help'],
  })
  if (flags.help) return void console.log(HELP.verify)
  const content = readContent(positionals[0])
  if (!flags.sender || !flags.tx) throw new Error('verify requires --sender and --tx. See: pox verify --help')
  const o = hashOpts(flags)
  const net = resolveNetwork(flags.network ?? DEFAULT_NETWORK)
  const indexerUrl = flags.indexer ?? net.indexer

  const result = await verify({
    content,
    canonicalUrl: o.canonicalUrl,
    resourceId: o.resourceId,
    ...(o.mediaCommitment !== undefined && { mediaCommitment: o.mediaCommitment }),
    namespace: o.namespace,
    expectedSender: flags.sender,
    txId: flags.tx,
    indexerUrl,
  })

  if (result.valid) {
    console.log(`valid — signed by ${result.txn.sender} in round ${result.txn.confirmedRound}`)
    console.log(`note  ${result.txn.note}`)
  } else {
    console.error(`not valid — ${result.reason}`)
    process.exitCode = 1
  }
}

async function cmdAnchor(argv) {
  const { positionals, flags } = parseArgs(argv, {
    values: ['ns', 'url', 'id', 'media', 'network', 'algod'],
    booleans: ['dry-run', 'help'],
  })
  if (flags.help) return void console.log(HELP.anchor)
  const content = readContent(positionals[0])
  const o = hashOpts(flags)
  const net = resolveNetwork(flags.network ?? DEFAULT_NETWORK)
  const algodUrl = flags.algod ?? net.algod
  const hash = await hashContent({ content, canonicalUrl: o.canonicalUrl, resourceId: o.resourceId, ...(o.mediaCommitment !== undefined && { mediaCommitment: o.mediaCommitment }) })
  const note = `${o.namespace}-proof:sha256:${hash}`

  if (flags['dry-run']) {
    console.log(`network  ${net.name}`)
    console.log(`hash     ${hash}`)
    console.log(`note     ${note}`)
    console.log('dry run — no transaction was built, signed, or sent.')
    return
  }

  const mnemonic = process.env.POX_MNEMONIC
  if (!mnemonic) {
    throw new Error(
      'anchor needs a signing wallet. Set POX_MNEMONIC to a 25-word mnemonic for a ' +
        'DEDICATED, low-value wallet (never commit it), or use --dry-run.',
    )
  }

  // algosdk is only needed for the live signing path; import it lazily.
  const algosdk = (await import('algosdk')).default ?? (await import('algosdk'))
  const account = algosdk.mnemonicToSecretKey(mnemonic)
  const addr = account.addr.toString() // algosdk v3 returns an Address object
  const algod = new algosdk.Algodv2('', algodUrl, 443)
  const signer = async (txns) =>
    txns.map((t) => algosdk.signTransaction(algosdk.decodeUnsignedTransaction(t), account.sk).blob)

  console.log(`network  ${net.name}`)
  console.log(`signer   ${addr}`)
  console.log(`note     ${note}`)
  console.log('submitting…')
  const txId = await sdkAnchor({ namespace: o.namespace, hash, sender: addr, algod, signer })
  console.log(`anchored — ${txId}`)
  console.log(`explorer ${explorerTxUrl(net.name, txId)}`)
}

/**
 * Parse argv and run the matching command. Returns a promise.
 * @param {string[]} argv  process.argv.slice(2)
 */
export async function run(argv) {
  const [command, ...rest] = argv
  if (command === '--version' || command === '-v') return void console.log(pkgVersion())
  if (!command || command === '--help' || command === '-h') return void console.log(USAGE)
  const restWithHelp = rest.map((t) => (t === '-h' ? '--help' : t))

  switch (command) {
    case 'hash':
      return cmdHash(restWithHelp)
    case 'verify':
      return cmdVerify(restWithHelp)
    case 'anchor':
      return cmdAnchor(restWithHelp)
    default:
      throw new Error(`Unknown command "${command}". Run "pox --help".`)
  }
}
