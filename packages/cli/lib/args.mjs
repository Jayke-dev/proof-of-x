/**
 * Tiny hand-rolled argv parser for the pox CLI.
 *
 * No dependencies by design. Supports:
 *   - value flags:   --url https://x   or   --url=https://x
 *   - boolean flags: --dry-run        (listed in `booleans`)
 *   - positionals:   anything not starting with "--"
 *   - terminator:    "--" forces every later token to be a positional
 *
 * Unknown flags are rejected so typos fail loudly rather than being silently
 * dropped. A value flag at the end of argv with no following token is an error.
 */

/**
 * @typedef {Object} ParseSpec
 * @property {string[]} [booleans]  Long flag names (without "--") that take no value.
 * @property {string[]} [values]    Long flag names (without "--") that take one value.
 * @property {string[]} [aliases]   Reserved for future short aliases; currently unused.
 */

/**
 * @typedef {Object} ParseResult
 * @property {string[]} positionals  Tokens that were not flags.
 * @property {Record<string, string|boolean>} flags  Parsed flag values.
 */

/**
 * Parse an argv slice (i.e. excluding `node` and the script path) against a spec.
 *
 * @param {string[]} argv
 * @param {ParseSpec} [spec]
 * @returns {ParseResult}
 */
export function parseArgs(argv, spec = {}) {
  const booleans = new Set(spec.booleans ?? [])
  const values = new Set(spec.values ?? [])
  const known = new Set([...booleans, ...values])

  /** @type {string[]} */
  const positionals = []
  /** @type {Record<string, string|boolean>} */
  const flags = {}
  let onlyPositionals = false

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]

    if (onlyPositionals) {
      positionals.push(token)
      continue
    }

    if (token === '--') {
      onlyPositionals = true
      continue
    }

    if (token.startsWith('--')) {
      const body = token.slice(2)
      const eq = body.indexOf('=')
      const name = eq === -1 ? body : body.slice(0, eq)
      const inlineValue = eq === -1 ? undefined : body.slice(eq + 1)

      if (!known.has(name)) {
        throw new Error(`Unknown flag "--${name}".`)
      }

      if (booleans.has(name)) {
        if (inlineValue !== undefined) {
          throw new Error(`Flag "--${name}" is a boolean and does not take a value.`)
        }
        flags[name] = true
        continue
      }

      // value flag
      if (inlineValue !== undefined) {
        flags[name] = inlineValue
        continue
      }
      const next = argv[i + 1]
      if (next === undefined || next === '--') {
        throw new Error(`Flag "--${name}" expects a value.`)
      }
      flags[name] = next
      i++
      continue
    }

    positionals.push(token)
  }

  return { positionals, flags }
}
