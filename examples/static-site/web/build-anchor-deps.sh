#!/usr/bin/env bash
# Builds web/vendor/anchor-deps.js — a self-contained, browser-ready ESM bundle of
# @perawallet/connect + algosdk (with Node polyfills) for web/anchor.html.
#
# Why a bundle? @perawallet/connect ships only a Node-style ESM build that pulls in
# WalletConnect v1 modules; there is no clean drop-in CDN/UMD build for the browser.
# Loading it from esm.sh / jsDelivr fails (missing re-exports, broken sub-imports).
# Bundling locally with esbuild + node polyfills is the reliable path. The resulting
# file is a build artifact (~1 MB, gitignored) — run this once per machine.
#
#   bash web/build-anchor-deps.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
cd "$TMP"
npm init -y >/dev/null
npm i --legacy-peer-deps esbuild@0.24.2 esbuild-plugin-polyfill-node@0.3.0 \
  @perawallet/connect@1.5.2 algosdk@3.3.1 >/dev/null
printf 'export * as algosdk from "algosdk";\nexport { PeraWalletConnect } from "@perawallet/connect";\n' > entry.mjs
node --input-type=module -e "
import { build } from 'esbuild';
import { polyfillNode } from 'esbuild-plugin-polyfill-node';
await build({ entryPoints:['entry.mjs'], bundle:true, format:'esm', outfile:'anchor-deps.js',
  platform:'browser', target:'es2020',
  define:{ global:'globalThis', 'process.env.NODE_ENV':'\"production\"' },
  plugins:[polyfillNode({ globals:{ buffer:true, process:true } })], minify:true, legalComments:'none' });
"
mkdir -p "$HERE/vendor"
cp anchor-deps.js "$HERE/vendor/anchor-deps.js"
echo "✓ Built $HERE/vendor/anchor-deps.js ($(du -h "$HERE/vendor/anchor-deps.js" | cut -f1))"
