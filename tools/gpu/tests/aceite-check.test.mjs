import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

/** @param {string} path */
const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')

test('the acceptance round of the blows fails the browser checks when a case fails', () => {
  // the round only answers with an error when it is asked to check: without it the daily run is green with the blows broken
  assert.match(read('examples/characters-test-area/aceite-golpes.mjs'), /ACEITE_CHECK === '1'/)
  const step = read('tools/gpu/browser-checks.mjs').split('\n').find((line) => line.includes('aceite-golpes.mjs'))
  assert.ok(step, 'the round is a step of the browser checks')
  assert.match(step, /env: \{ ACEITE_CHECK: '1' \}/)
})
