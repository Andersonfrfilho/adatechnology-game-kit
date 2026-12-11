// @ts-check
// When CI may skip the build and the test matrix (tools/ci/docs-only.mjs): only for paths that are clearly documentation, and never on doubt.
import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { docsOnly } from '../docs-only.mjs'

test('documentation paths are docs-only', () => {
  assert.equal(docsOnly(['specs/027-corpo/spec.md']), true)
  assert.equal(docsOnly(['docs/criterios-fisica-objetos.md', 'docs/img/mapa.png', 'specs/001-x/evidence/print.webp']), true)
  assert.equal(docsOnly(['README.md', 'CONTRIBUTING.md', 'CLAUDE.md', 'notes/ideas.mdx']), true)
})

test('fail safe: an empty list, blank lines or a path outside the repository is not docs-only', () => {
  assert.equal(docsOnly([]), false)
  assert.equal(docsOnly(['', '  ']), false)
  assert.equal(docsOnly(['../outside.md']), false)
  assert.equal(docsOnly(['/etc/x.md']), false)
})

test('a single path that is not documentation turns the whole answer to false', () => {
  assert.equal(docsOnly(['docs/a.md', 'packages/game-audio/src/index.ts']), false)
})

test('one case per rule: everything that can change what CI proves is not documentation', () => {
  for (const path of [
    '.github/workflows/ci.yml',
    '.github/pull_request_template.md',
    '.changeset/brave-owls-fly.md',
    'package.json',
    'packages/game-audio/package.json',
    'pnpm-lock.yaml',
    'tsconfig.base.json',
    'eslint.config.mjs',
    'packages/game-audio/src/index.ts',
    'packages/game-audio/tests/data.test.ts',
    'packages/game-audio/README.md',
    'packages/game-audio/assets/sfx/CREDITOS.md',
    'examples/test-room/page.mjs',
    'examples/test-room/README.md',
    'tools/ci/docs-only.mjs',
    'tools/kit-audit/README.md',
    '.claude/skills/game-kit/SKILL.md',
    'specs/001-migracao-entregas-dos-times/sources/veiculos.js',
    'specs/001-migracao-entregas-dos-times/game-slice/characters/people.json',
    'specs/001-migracao-entregas-dos-times/artefatos/x.html',
    'docs/pecas.json',
    'docs/script.mjs',
  ]) assert.equal(docsOnly([path]), false, path)
})

test('a rename out of code lists both names, and the old one decides', () => {
  assert.equal(docsOnly(['docs/moved.md', 'packages/game-audio/src/old.md.ts']), false)
})

test('the command prints docsOnly=false for a missing file and reads one path per line', () => {
  const run = (/** @type {string} */ file) => spawnSync(process.execPath, [new URL('../docs-only.mjs', import.meta.url).pathname, file], { encoding: 'utf8' }).stdout.trim()
  const dir = mkdtempSync(join(tmpdir(), 'docs-only-'))
  writeFileSync(join(dir, 'docs.txt'), 'docs/a.md\nspecs/b/c.md\n')
  writeFileSync(join(dir, 'code.txt'), 'docs/a.md\nsrc/x.ts\n')
  writeFileSync(join(dir, 'empty.txt'), '')
  assert.equal(run(join(dir, 'docs.txt')), 'docsOnly=true')
  assert.equal(run(join(dir, 'code.txt')), 'docsOnly=false')
  assert.equal(run(join(dir, 'empty.txt')), 'docsOnly=false')
  assert.equal(run(join(dir, 'missing.txt')), 'docsOnly=false')
})
