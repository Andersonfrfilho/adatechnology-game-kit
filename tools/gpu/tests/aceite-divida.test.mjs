import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { conferir, descer } from '../../../examples/characters-test-area/aceite-divida.mjs'

/** @param {string} estado @param {Record<string, number>} [medidas] @param {string} [caso] */
const lido = (estado, medidas = {}, caso = 'soco') => ({ caso, estado, falhas: Object.keys(medidas), medidas })
const DIVIDA = { soco: { atravessaAlvo: 40, contato: 1 } }
/** @param {ReturnType<typeof lido>[]} lidos @param {import('../../../examples/characters-test-area/aceite-divida.mjs').Divida} [divida] @param {boolean} [inteira] */
const reprova = (lidos, divida = DIVIDA, inteira = false) => conferir(lidos, divida, inteira).reprova

test('a known debt passes, and is listed; a little noise of the measure too', () => {
  assert.deepEqual(reprova([lido('FALHOU', { atravessaAlvo: 44, contato: 1 })]), [])
  assert.equal(conferir([lido('FALHOU', { atravessaAlvo: 44, contato: 1 })], DIVIDA).divida.length, 2)
})
test('a debt that got worse, one more punch that misses, a new failure and a case that passed before fail the round', () => {
  assert.equal(reprova([lido('FALHOU', { atravessaAlvo: 46 })]).length, 1)
  assert.equal(reprova([lido('FALHOU', { contato: 2 })]).length, 1)
  assert.equal(reprova([lido('FALHOU', { regiao: 1 })]).length, 1)
  assert.equal(reprova([lido('FALHOU', { atravessaAlvo: 11 }, 'outro')]).length, 1)
})
test('a case not played as it says, or that broke, is never a pass; one not wired yet does not count', () => {
  assert.equal(reprova([lido('NAO VALE (roteiro)')]).length, 1)
  assert.equal(reprova([lido('ERRO')]).length, 1)
  assert.deepEqual(reprova([lido('AINDA NAO LIGADO', { contato: 1 })]), [])
})
test('the file only goes down: nothing comes in, nothing goes up, what is paid goes out', () => {
  assert.deepEqual(descer([lido('FALHOU', { atravessaAlvo: 30, regiao: 1 })], DIVIDA), { soco: { atravessaAlvo: 30 } })
  assert.deepEqual(descer([lido('FALHOU', { atravessaAlvo: 44, contato: 1 }), lido('FALHOU', { contato: 1 }, 'outro')], DIVIDA), DIVIDA)
  assert.deepEqual(descer([lido('PASSOU')], DIVIDA), {})
  assert.deepEqual(descer([lido('NAO VALE (roteiro)')], DIVIDA), DIVIDA)
})
test('a debt of a case the whole round does not have is an error', () => {
  assert.equal(reprova([lido('PASSOU', {}, 'outro')], DIVIDA, true).length, 1)
})
test('checked, the round without its page fails instead of being skipped', () => {
  // the scripts alone in an empty place: no page was built there
  const away = mkdtempSync(join(tmpdir(), 'aceite-'))
  try {
    const root = fileURLToPath(new URL('../../../', import.meta.url))
    mkdirSync(join(away, 'examples/characters-test-area'), { recursive: true })
    for (const path of ['examples/characters-test-area/aceite-golpes.mjs', 'examples/characters-test-area/aceite-divida.mjs', 'examples/characters-test-area/aceite-divida.json', 'examples/characters-test-area/aceite-medidas.mjs', 'tools/check-area']) cpSync(join(root, path), join(away, path), { recursive: true })
    /** @param {string} check */
    const code = (check) => {
      try {
        execFileSync(process.execPath, [join(away, 'examples/characters-test-area/aceite-golpes.mjs')], { env: { ...process.env, ACEITE_CHECK: check }, stdio: 'pipe' })
        return 0
      } catch (error) {
        return /** @type {{ status: number }} */ (error).status
      }
    }
    assert.equal(code('1'), 1)
    assert.equal(code(''), 0)
  } finally {
    rmSync(away, { recursive: true, force: true })
  }
})
test('the limits of the round stay where they are: the debt is counted, not allowed', () => {
  const round = readFileSync(new URL('../../../examples/characters-test-area/aceite-golpes.mjs', import.meta.url), 'utf8')
  assert.match(round, /const FUNDO_MAX = 10\n/)
  assert.match(round, /const PELE_MAX = 30\n/)
})
