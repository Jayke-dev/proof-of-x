/**
 * Network presets for the pox CLI.
 *
 * Each preset bundles a public Algonode algod endpoint, a public Algonode
 * indexer endpoint, and a Pera explorer base for building transaction links.
 * Algonode is rate-limited but token-free, which suits a zero-config CLI.
 * Callers may override either endpoint with --algod / --indexer.
 */

export const NETWORKS = Object.freeze({
  mainnet: {
    algod: 'https://mainnet-api.algonode.cloud',
    indexer: 'https://mainnet-idx.algonode.cloud',
    explorerTxBase: 'https://explorer.perawallet.app/tx',
  },
  testnet: {
    algod: 'https://testnet-api.algonode.cloud',
    indexer: 'https://testnet-idx.algonode.cloud',
    explorerTxBase: 'https://testnet.explorer.perawallet.app/tx',
  },
})

export const DEFAULT_NETWORK = 'mainnet'

/**
 * Resolve a network name to its preset, throwing a clear usage error for any
 * value that is not a known network.
 *
 * @param {string} [name]
 * @returns {{ name: string, algod: string, indexer: string, explorerTxBase: string }}
 */
export function resolveNetwork(name = DEFAULT_NETWORK) {
  const preset = NETWORKS[name]
  if (!preset) {
    const known = Object.keys(NETWORKS).join(', ')
    throw new Error(`Unknown network "${name}". Expected one of: ${known}.`)
  }
  return { name, ...preset }
}

/**
 * Build a transaction explorer URL for a given network and txId.
 *
 * @param {string} networkName
 * @param {string} txId
 * @returns {string}
 */
export function explorerTxUrl(networkName, txId) {
  const preset = NETWORKS[networkName] ?? NETWORKS[DEFAULT_NETWORK]
  return `${preset.explorerTxBase}/${txId}`
}
