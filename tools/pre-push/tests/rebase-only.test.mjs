// @ts-check
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { judgePush, ownChangeId, parsePushLines, realGit } from '../rebase-only.mjs'

const script = resolve(dirname(fileURLToPath(import.meta.url)), '../rebase-only.mjs')
const ZERO_SHA = '0'.repeat(40)

test('parsePushLines reads the four fields of each line and skips blank ones', () => {
  assert.deepEqual(parsePushLines('refs/heads/a 111 refs/heads/a 222\n\n'), [
    { localRef: 'refs/heads/a', localSha: '111', remoteRef: 'refs/heads/a', remoteSha: '222' },
  ])
  assert.deepEqual(parsePushLines(''), [])
})

test('ownChangeId ignores blob ids and where a hunk sits, keeps every added and removed line', () => {
  const at = (/** @type {string} */ index, /** @type {number} */ line, /** @type {string} */ body) =>
    `diff --git a/f b/f\nindex ${index} 100644\n--- a/f\n+++ b/f\n@@ -${line},0 +${line + 1} @@ fn()\n${body}\n`
  assert.equal(ownChangeId(at('aaa..bbb', 3, '+x')), ownChangeId(at('ccc..ddd', 40, '+x')))
  assert.notEqual(ownChangeId(at('aaa..bbb', 3, '+x')), ownChangeId(at('aaa..bbb', 3, '+y')))
  assert.notEqual(ownChangeId(at('aaa..bbb', 3, '+x')), ownChangeId(`${at('aaa..bbb', 3, '+x')}diff --git a/g b/g\nnew file mode 100644\n`))
})

/** A fake Git where every diff is given by its two ends. @param {Record<string, string>} diffs @param {Record<string, string>} bases */
const fakeGit = (diffs, bases) => ({
  exists: (/** @type {string} */ sha) => sha !== 'gone',
  mergeBase: (/** @type {string} */ a) => bases[a] ?? null,
  diff: (/** @type {string} */ from, /** @type {string} */ to) => diffs[`${from}..${to}`] ?? '',
})

test('judgePush: new refs, missing objects and no lines run the checks; deletions and unchanged refs do not', () => {
  const git = fakeGit({}, {})
  const line = (/** @type {string} */ local, /** @type {string} */ remote) => ({ localRef: 'refs/heads/b', localSha: local, remoteRef: 'refs/heads/b', remoteSha: remote })
  assert.equal(judgePush([], 'main', git).skip, false)
  assert.equal(judgePush([line('abc', ZERO_SHA)], 'main', git).skip, false)
  assert.equal(judgePush([line('abc', 'gone')], 'main', git).skip, false)
  assert.equal(judgePush([line(ZERO_SHA, 'abc')], 'main', git).skip, true)
  assert.equal(judgePush([line('abc', 'abc')], 'main', git).skip, true)
  // one ref with its own change is enough to run
  const mixed = fakeGit({ 'o..old': '+a', 'n..new': '+b' }, { old: 'o', new: 'n' })
  assert.equal(judgePush([line('abc', 'abc'), line('new', 'old')], 'main', mixed).skip, false)
})

// End to end on a real repository: main, a branch with its own change pushed once, then main moves and the branch is pushed again.
const config = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main']
/** @param {string} dir @param {string[]} args */
const git = (dir, args) =>
  execFileSync('git', [...config, ...args], {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()

/** @param {string} dir @param {Record<string, string>} files @param {string} message */
const commit = (dir, files, message) => {
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  git(dir, ['add', '-A'])
  git(dir, ['commit', '-q', '-m', message])
  return git(dir, ['rev-parse', 'HEAD'])
}

const lines = (/** @type {number} */ n, /** @type {string} */ tag) => Array.from({ length: n }, (_, i) => `${tag}${i}`).join('\n') + '\n'

/** A repository whose main has a.txt and b.txt, and a branch `feat` that changed the end of a.txt, as last pushed (`pushed`). */
const setup = () => {
  const dir = mkdtempSync(join(tmpdir(), 'rebase-only-'))
  git(dir, ['init', '-q'])
  commit(dir, { 'a.txt': lines(30, 'a'), 'b.txt': lines(5, 'b') }, 'base')
  git(dir, ['checkout', '-q', '-b', 'feat'])
  const pushed = commit(dir, { 'a.txt': lines(30, 'a').replace('a29\n', 'mine\n') }, 'feat')
  git(dir, ['checkout', '-q', 'main'])
  commit(dir, { 'a.txt': 'top\n' + lines(30, 'a'), 'b.txt': lines(5, 'b') + 'more\n' }, 'main moves')
  git(dir, ['checkout', '-q', 'feat'])
  return { dir, pushed, done: () => rmSync(dir, { recursive: true, force: true }) }
}

/** Runs the script as the hook does, for `feat` going from `remote` to HEAD. @param {string} dir @param {string} remote */
const hook = (dir, remote) => {
  const local = git(dir, ['rev-parse', 'HEAD'])
  const result = spawnSync(process.execPath, [script, '--main', 'main'], {
    cwd: dir,
    input: `refs/heads/feat ${local} refs/heads/feat ${remote}\n`,
    encoding: 'utf8',
  })
  return { skip: result.status === 0, said: result.stderr }
}

test('a rebase onto main, even with main editing the same file above the change, skips the checks', () => {
  const { dir, pushed, done } = setup()
  try {
    git(dir, ['rebase', '-q', 'main'])
    const { skip, said } = hook(dir, pushed)
    assert.equal(skip, true, said)
    assert.match(said, /only main came in/)
  } finally {
    done()
  }
})

test('merging main into the branch skips the checks', () => {
  const { dir, pushed, done } = setup()
  try {
    git(dir, ['merge', '-q', '--no-edit', 'main'])
    assert.equal(hook(dir, pushed).skip, true)
  } finally {
    done()
  }
})

test('a rebase plus a commit of its own runs the checks', () => {
  const { dir, pushed, done } = setup()
  try {
    git(dir, ['rebase', '-q', 'main'])
    commit(dir, { 'c.txt': 'new\n' }, 'more work')
    const { skip, said } = hook(dir, pushed)
    assert.equal(skip, false, said)
    assert.match(said, /has changes of its own/)
  } finally {
    done()
  }
})

test('a merge whose resolution changes a file outside what came from main runs the checks', () => {
  const { dir, pushed, done } = setup()
  try {
    git(dir, ['merge', '-q', '--no-commit', '--no-ff', 'main'])
    writeFileSync(join(dir, 'b.txt'), lines(5, 'b') + 'more\nfixed while merging\n')
    git(dir, ['add', '-A'])
    git(dir, ['commit', '-q', '--no-edit'])
    assert.equal(hook(dir, pushed).skip, false)
  } finally {
    done()
  }
})

test('a conflict on the lines the branch changed runs the checks, whichever side the resolution keeps', () => {
  // the own change was -two +mine; against the new main it is -theirs +mine (or something else): what the branch does to main changed
  for (const resolution of ['mine\n', 'mine and theirs\n']) {
    const dir = mkdtempSync(join(tmpdir(), 'rebase-only-'))
    try {
      git(dir, ['init', '-q'])
      commit(dir, { 'a.txt': 'one\ntwo\n' }, 'base')
      git(dir, ['checkout', '-q', '-b', 'feat'])
      const pushed = commit(dir, { 'a.txt': 'one\nmine\n' }, 'feat')
      git(dir, ['checkout', '-q', 'main'])
      commit(dir, { 'a.txt': 'one\ntheirs\n' }, 'main')
      git(dir, ['checkout', '-q', 'feat'])
      // the merge stops on the conflict (exit 1); the identity must come with it, or a machine without one (CI) refuses before merging
      const merge = spawnSync('git', [...config, 'merge', '--no-edit', 'main'], { cwd: dir, stdio: 'ignore' })
      assert.equal(merge.status, 1)
      writeFileSync(join(dir, 'a.txt'), `one\n${resolution}`)
      git(dir, ['add', '-A'])
      git(dir, ['commit', '-q', '--no-edit'])
      assert.equal(hook(dir, pushed).skip, false, resolution)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

test('realGit answers null for a merge base that does not exist', () => {
  const { dir, done } = setup()
  try {
    assert.equal(realGit(dir).mergeBase('main', '0123456789012345678901234567890123456789'), null)
    assert.equal(realGit(dir).exists('0123456789012345678901234567890123456789'), false)
  } finally {
    done()
  }
})
