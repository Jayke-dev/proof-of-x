# Releasing

How to cut a release of the proof-of-x packages. Most steps are one-time setup; after that, releasing is a tag + a workflow run.

## One-time setup

### npm (`@kirkelabs/proof-of-x`, `@kirkelabs/proof-of-x-cli`)
1. Register the scope: log in as the Kirke Labs npm account, then `npm org create kirkelabs` (free for public packages).
2. Create an **automation** access token on npmjs.com.
3. Add it to GitHub repo secrets as **`NPM_TOKEN`** (Settings → Secrets and variables → Actions).

### PyPI (`proof-of-x`)
1. Create the project on PyPI (or use [Trusted Publishing](https://docs.pypi.org/trusted-publishers/) — recommended; no token needed).
2. If using a token, add it as **`PYPI_TOKEN`**. (A PyPI publish job can be added to `.github/workflows/publish.yml` once the project exists.)

## Cutting a release

1. Bump versions: `packages/js/package.json`, `packages/cli/package.json`, `packages/python/pyproject.toml` (+ `__version__` in `src/proof_of_x/__init__.py`). Keep them in lockstep unless a package genuinely diverges.
2. Update the relevant change logs (and `SPEC.md §11` if the spec changed — remember: wire-format changes are **v2**, never a patch).
3. Ensure CI is green on `main`.
4. **Dry run:** Actions → *Publish* → Run workflow with `dry_run: true`. This builds, tests, and `npm pack`s without publishing. Inspect the tarballs.
5. **Publish:** create a GitHub Release (tag e.g. `v0.1.0`). The *Publish* workflow runs on `release: published` and, if `NPM_TOKEN` is set, publishes both npm packages with [provenance](https://docs.npmjs.com/generating-provenance-statements). If `NPM_TOKEN` is absent it no-ops safely.

## Notes

- The npm packages ship only their build output: `@kirkelabs/proof-of-x` publishes `dist/` (built by `tsup`); the CLI publishes `bin/` + `lib/`. Verify with `npm pack --dry-run -w <pkg>`.
- The Python SDK builds with `hatchling`: `cd packages/python && python -m build` (needs `pip install build`).
- `SPEC.md` is CC0 and is not versioned via npm/PyPI; its version lives in the document header and §11 change log.
