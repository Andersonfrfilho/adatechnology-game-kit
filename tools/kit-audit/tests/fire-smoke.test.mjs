import assert from 'node:assert/strict'
import { test } from 'node:test'

import { checkFireSmoke, emitterHits, fireSmokeAudit } from '../fire-smoke.mjs'

test('fire-smoke: a sprite of fire or smoke, a routed puff and the 3D fire are found; a comment, a definition and a recipe of the Workshop are not', () => {
  const files = [
    { path: 'packages/game-a/src/a.ts', text: "vfx.burst('smoke', p, n, 3)\nvfx.spawn('fire', p, v)\n// vfx.burst('smoke', p, n, 3)\nsink.play({ effect: 'volumetric_fire' })" },
    { path: 'packages/game-b/src/b.ts', text: "const EFFECT = { smoke: 'particle_puff' }\nexport function addPuff(core) {}\naddPuff(core, random, {})\nengine.emit('k', 'add', 3, dt, f)" },
    { path: 'packages/game-vfx/src/effects/x.ts', text: "emit('wick', 'add', 40, {})" },
  ]
  const hits = emitterHits(files).map((hit) => `${hit.file}:${hit.line} ${hit.emitter}`)
  assert.deepEqual(hits, [
    'packages/game-a/src/a.ts:1 sprite:smoke',
    'packages/game-a/src/a.ts:2 sprite:fire',
    'packages/game-a/src/a.ts:4 3d:volumetric_fire',
    'packages/game-b/src/b.ts:1 routed:particle_puff',
    'packages/game-b/src/b.ts:3 core:addPuff',
    'packages/game-b/src/b.ts:4 workshop:add',
  ])
})

test('fire-smoke: an emitter not listed (or found more times than listed) fails, a count the code no longer reaches is stale, a defect needs a reason', () => {
  const hits = [
    { file: 'a.ts', line: 1, emitter: 'sprite:smoke', code: '' },
    { file: 'a.ts', line: 2, emitter: 'sprite:smoke', code: '' },
    { file: 'b.ts', line: 1, emitter: 'sprite:fire', code: '' },
  ]
  const result = checkFireSmoke(hits, {
    sites: [
      { file: 'a.ts', emitter: 'sprite:smoke', count: 1, class: 'defect', what: 'x', reason: 'y' },
      { file: 'c.ts', emitter: 'sprite:fire', count: 2, class: 'defect', what: 'z' },
    ],
  })
  assert.deepEqual(result.open.map((entry) => entry.key), ['a.ts|sprite:smoke', 'b.ts|sprite:fire'])
  assert.deepEqual(result.stale.map((entry) => entry.key), ['c.ts|sprite:fire'])
  assert.deepEqual(result.bad.map((entry) => entry.file), ['c.ts'])
})

test('fire-smoke: the repository matches the inventory', () => {
  const { result } = fireSmokeAudit()
  assert.deepEqual([...result.open.map((entry) => entry.key), ...result.stale.map((entry) => entry.key), ...result.bad.map((entry) => entry.file)], [])
  assert.ok(result.sites > 40)
})

test('fire-smoke: an emitter listed as missing that arrives is still open (it must move into sites), and is named as arrived', () => {
  const hits = [{ file: 'packages/game-weapons-three/src/missile.ts', line: 3, emitter: '3d:volumetric_smoke', code: '' }]
  const result = checkFireSmoke(hits, { sites: [], missing: [{ path: 'packages/game-weapons-three/', what: 'rastro', why: 'w' }] })
  assert.equal(result.open.length, 1)
  assert.deepEqual(result.arrived.map((entry) => entry.what), ['rastro'])
})
