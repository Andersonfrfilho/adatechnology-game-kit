#!/usr/bin/env node
// @ts-check
// Tells .githooks/pre-push when a push brings nothing of the branch's own: only main came in (a rebase onto main, or main merged into the branch).
// Then the CPU checks are skipped and CI validates the result (owner, 2026-12-01: those pushes spent 30 min or more checking work that had already
// passed). CLAUDE.md section 9, specs/regras/09-gpu-e-ci.md.
//
// The branch's own change is its diff against main, from the merge base to the tip. A push is "main only" when, for every ref it updates, the own
// change of what goes up is the same as the own change of what the remote already has. The comparison ignores where in each file a hunk sits (main
// may have added lines above it) but keeps every added and removed line, every file, mode, creation and deletion, and binary content. So a conflict
// resolution that changes anything the branch did not have before (or drops something it had) is an own change and the checks run.
//
// Usage (the hook passes git's push lines on stdin): node tools/pre-push/rebase-only.mjs [--main <ref>] < push-lines
// Exit 0: main only, skip the checks. Exit 1: run them. Prints why on stderr either way.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

/** git's id for "no object" (a new or deleted ref). */
export const ZERO = /^0+$/

/** @typedef {{ localRef: string, localSha: string, remoteRef: string, remoteSha: string }} PushLine */

/** The lines git writes to the pre-push hook's stdin: `<local ref> <local sha> <remote ref> <remote sha>`. @param {string} text @returns {PushLine[]} */
export const parsePushLines = (text) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [localRef = '', localSha = '', remoteRef = '', remoteSha = ''] = line.split(/\s+/)
      return { localRef, localSha, remoteRef, remoteSha }
    })

/**
 * The branch's own change, independent of where main moved the lines around it: the diff (`git diff -U0 --no-renames --binary`) without the
 * `index` lines (blob ids change when main touched the same file) and with each hunk header reduced to its line counts (the positions shift when main
 * adds lines above). Files, modes, creations, deletions, every added and removed line and binary patches stay.
 * @param {string} diff
 * @returns {string}  a sha256 of what stays
 */
export const ownChangeId = (diff) => {
  const kept = []
  for (const line of diff.split('\n')) {
    if (line.startsWith('index ')) continue
    const hunk = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(line)
    kept.push(hunk ? `@@ ${hunk[1] ?? '1'} ${hunk[2] ?? '1'} @@` : line)
  }
  return createHash('sha256').update(kept.join('\n')).digest('hex')
}

/**
 * @typedef {{ skip: true, reason: string } | { skip: false, reason: string }} Verdict
 * @typedef {{
 *   exists: (sha: string) => boolean,
 *   mergeBase: (a: string, b: string) => string | null,
 *   diff: (from: string, to: string) => string,
 * }} Git
 */

/**
 * Whether one ref update brings only main.
 * @param {PushLine} line
 * @param {string} main  e.g. origin/main, already fetched
 * @param {Git} git
 * @returns {Verdict}
 */
export const judgeLine = (line, main, git) => {
  const ref = line.remoteRef || line.localRef
  if (ZERO.test(line.localSha)) return { skip: true, reason: `${ref}: deleted` }
  if (ZERO.test(line.remoteSha)) return { skip: false, reason: `${ref}: new on the remote, nothing to compare with` }
  if (line.localSha === line.remoteSha) return { skip: true, reason: `${ref}: unchanged` }
  if (!git.exists(line.remoteSha)) return { skip: false, reason: `${ref}: the remote's ${line.remoteSha.slice(0, 9)} is not here` }
  const oldBase = git.mergeBase(line.remoteSha, main)
  const newBase = git.mergeBase(line.localSha, main)
  if (!oldBase || !newBase) return { skip: false, reason: `${ref}: no common ancestor with ${main}` }
  if (ownChangeId(git.diff(oldBase, line.remoteSha)) !== ownChangeId(git.diff(newBase, line.localSha)))
    return { skip: false, reason: `${ref}: has changes of its own` }
  return {
    skip: true,
    reason: oldBase === newBase ? `${ref}: same change on the same ${main}` : `${ref}: same change, only ${main} came in`,
  }
}

/** A push brings only main when every ref it updates does (and it updates at least one). @param {readonly PushLine[]} lines @param {string} main @param {Git} git @returns {Verdict} */
export const judgePush = (lines, main, git) => {
  if (lines.length === 0) return { skip: false, reason: 'no push lines (pnpm verify:push)' }
  const verdicts = lines.map((line) => judgeLine(line, main, git))
  const run = verdicts.find((verdict) => !verdict.skip)
  return run ?? { skip: true, reason: verdicts.map((verdict) => verdict.reason).join('; ') }
}

/** The Git the hook uses, on the repository in `cwd`. @param {string} cwd @returns {Git} */
export const realGit = (cwd) => {
  /** @param {string[]} args */
  const run = (args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
  /** @param {string[]} args */
  const tryRun = (args) => {
    try {
      return run(args).trim()
    } catch {
      return null
    }
  }
  return {
    exists: (sha) => tryRun(['cat-file', '-e', `${sha}^{commit}`]) !== null,
    mergeBase: (a, b) => tryRun(['merge-base', a, b]) || null,
    diff: (from, to) => run(['diff', '-U0', '--no-renames', '--binary', '--no-color', '--no-ext-diff', '--no-textconv', from, to]),
  }
}

/** @param {readonly string[]} argv @returns {string} */
const mainRef = (argv) => {
  const at = argv.indexOf('--main')
  return at >= 0 && argv[at + 1] ? String(argv[at + 1]) : 'origin/main'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const main = mainRef(process.argv.slice(2))
  const verdict = judgePush(parsePushLines(Buffer.concat(chunks).toString('utf8')), main, realGit(process.cwd()))
  process.stderr.write(
    verdict.skip
      ? `pre-push: only ${main} came in, no change of the branch's own (${verdict.reason}): skipping the checks, CI validates the result\n`
      : `pre-push: running the checks (${verdict.reason})\n`,
  )
  process.exit(verdict.skip ? 0 : 1)
}
