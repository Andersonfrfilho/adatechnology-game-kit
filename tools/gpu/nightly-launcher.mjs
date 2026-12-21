#!/usr/bin/env node
// @ts-check
// The launcher of the GPU daily run. The service runs THIS file, copied by install-nightly.sh to ~/.cache/adatechnology-game-kit/ (so it does not depend on
// the folder it was installed from, which can sit on an old checkout or be a bare repo): it fetches origin/main, checks the ref out in the nightly worktree and runs
// the nightly-gpu.mjs OF THAT COMMIT, so the list of steps is always the one on main. Keep it minimal and stable: no imports besides node's, no knowledge of the steps.
//   node nightly-launcher.mjs <repo>              sync the worktree to the ref and run its tools/gpu/nightly-gpu.mjs (NIGHTLY_REPO also gives <repo>)
//   node nightly-launcher.mjs <repo> --dry-run    sync the worktree and print the commit and the script it would run, without running it
//   NIGHTLY_REF=<ref>                             another ref (default origin/main), same variable as nightly-gpu.mjs
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const repoArg = args.find((arg) => !arg.startsWith('--')) ?? process.env.NIGHTLY_REPO
if (!repoArg) (console.error('usage: nightly-launcher.mjs <repo> [--dry-run]'), process.exit(2))
const repo = resolve(repoArg)
const ref = process.env.NIGHTLY_REF ?? 'origin/main'
const cacheDir = join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'adatechnology-game-kit')
// the same worktree nightly-gpu.mjs keeps between runs (its `tree`)
const tree = join(cacheDir, 'nightly-worktree')

/** @param {string[]} gitArgs @param {string} cwd */
const git = (gitArgs, cwd) => execFileSync('git', gitArgs, { cwd, encoding: 'utf8' }).trim()

mkdirSync(cacheDir, { recursive: true })
git(['fetch', '-q', 'origin', 'main'], repo)
const sha = git(['rev-parse', ref], repo)
if (!existsSync(join(tree, '.git'))) git(['worktree', 'add', '--force', '--detach', tree, sha], repo)
else {
  git(['checkout', '--force', '--detach', sha], tree)
  git(['clean', '-fdq', '-e', 'node_modules'], tree)
}
const script = join(tree, 'tools/gpu/nightly-gpu.mjs')
console.log(`nightly-launcher: ${sha} (${ref}) -> ${script}`)
if (dryRun) process.exit(0)
process.exit(spawnSync(process.execPath, [script], { stdio: 'inherit' }).status ?? 1)
