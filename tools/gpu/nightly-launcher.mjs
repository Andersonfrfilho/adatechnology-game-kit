#!/usr/bin/env node
// @ts-check
// The launcher of the GPU daily run. The service runs THIS file, copied by install-nightly.sh to ~/.cache/adatechnology-game-kit/ (so it does not depend on
// the folder it was installed from, which can sit on an old checkout or be a bare repo): it fetches origin/main, checks the ref out in the nightly worktree and runs
// the nightly-gpu.mjs OF THAT COMMIT, so the list of steps is always the one on main. Keep it minimal and stable: no imports besides node's, no knowledge of the steps.
//   node nightly-launcher.mjs <repo>              sync the worktree to the ref and run its tools/gpu/nightly-gpu.mjs (NIGHTLY_REPO also gives <repo>)
//   node nightly-launcher.mjs <repo> --dry-run    only resolve the commit and print it with the script it would run: the worktree is not touched
//   NIGHTLY_REF=<ref>                             another ref (default origin/main), same variable as nightly-gpu.mjs; the child gets the resolved sha in it
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { constants, homedir } from 'node:os'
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
const NOT_RUN_BUSY = 75

/** @param {string[]} gitArgs @param {string} cwd */
const git = (gitArgs, cwd) => execFileSync('git', gitArgs, { cwd, encoding: 'utf8' }).trim()

// another launcher already in the worktree (a run in progress, or one started by hand): warn and leave it alone
if (!dryRun && !process.env.NIGHTLY_LAUNCH_LOCKED) {
  mkdirSync(cacheDir, { recursive: true })
  const self = process.argv[1] ?? ''
  const held = spawnSync('flock', ['-n', '-E', String(NOT_RUN_BUSY), join(cacheDir, 'nightly.lock'), process.execPath, self, ...args], {
    stdio: 'inherit',
    env: { ...process.env, NIGHTLY_LAUNCH_LOCKED: '1' },
  })
  if (held.status === NOT_RUN_BUSY) console.warn('nightly-launcher: another run holds nightly.lock; not running')
  process.exit(held.status === NOT_RUN_BUSY ? 0 : childCode(held))
}

/** @param {import('node:child_process').SpawnSyncReturns<Buffer>} r */
function childCode(r) {
  return r.signal ? 128 + (constants.signals[r.signal] ?? 0) : (r.status ?? 1)
}

/** @param {string} title @param {string} body */
const notify = (title, body) => {
  spawnSync('notify-send', ['--urgency=critical', '--app-name=game-kit', title, body], { stdio: 'ignore' })
}

// with no network the run goes on with the local origin/main, which is better than no run
let fetched = false
for (let attempt = 1; attempt <= 3 && !fetched; attempt++) {
  try {
    git(['fetch', '-q', 'origin', 'main'], repo)
    fetched = true
  } catch {
    if (attempt < 3) spawnSync('sleep', ['30'])
  }
}
if (!fetched) {
  console.warn(`nightly-launcher: fetch failed 3 times; going on with the local ${ref}`)
  notify('game-kit: GPU daily run without fetch', `no network: running the local ${ref}, which may be stale`)
}

/** @type {string} */
let sha
try {
  sha = git(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`], repo)
} catch {
  console.error(`nightly-launcher: ref not found: ${ref}`)
  process.exit(2)
}
const script = join(tree, 'tools/gpu/nightly-gpu.mjs')
console.log(`nightly-launcher: ${sha} (${ref}) -> ${script}`)
if (dryRun) {
  console.log(`dry run: would run in ${tree}: git ${existsSync(join(tree, '.git')) ? 'checkout --force --detach' : 'worktree add --force --detach'} ${sha}; git clean -fdq -e node_modules; node ${script}`)
  console.log(`steps of that commit (git show ${sha}:tools/gpu/nightly-gpu.mjs):`)
  const source = git(['show', `${sha}:tools/gpu/nightly-gpu.mjs`], repo)
  for (const m of source.matchAll(/name: '([\w-]+)', command: '(\w+)'/g)) console.log(`  ${m[1]}: ${m[2]}`)
  process.exit(0)
}
mkdirSync(cacheDir, { recursive: true })
if (!existsSync(join(tree, '.git'))) git(['worktree', 'add', '--force', '--detach', tree, sha], repo)
else {
  git(['checkout', '--force', '--detach', sha], tree)
  git(['clean', '-fdq', '-e', 'node_modules'], tree)
}
process.exit(childCode(spawnSync(process.execPath, [script], { stdio: 'inherit', env: { ...process.env, NIGHTLY_REF: sha } })))
