#!/usr/bin/env node
/**
 * pox — command-line interface for the proof-of-x v1.0 protocol.
 *
 * Thin entry point: hand off to the dispatcher and translate thrown errors into
 * a clean stderr line + non-zero exit code. All real logic lives in lib/.
 */
import { run } from '../lib/commands.mjs'

run(process.argv.slice(2)).catch((err) => {
  console.error(`pox: ${err && err.message ? err.message : err}`)
  if (!process.exitCode) process.exitCode = 1
})
