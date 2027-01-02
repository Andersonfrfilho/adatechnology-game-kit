// @ts-check
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { OUTSIDE, SYSTEM_GROUPS, phaseSummariesOf, phaseTableOf, freshPathOf, invalidReasonsOf, percentileOf, roundOrderOf, summaryOf, traceSliceOf } from '../stress-scene.mjs'

const LIMITS = { startLoad: 3, endLoad: 4, anyGpu: false }
const INTEL = { renderer: 'ANGLE (Intel, Mesa Intel(R) Graphics (ARL), OpenGL 4.6)', tier: 'integrated' }

test('a round counts only on a quiet machine, the integrated GPU and an isolated page', () => {
  assert.deepEqual(invalidReasonsOf({ loadStart: 1.2, loadEnd: 3.9, gpu: INTEL, isolated: true, errors: [] }, LIMITS), [])
  assert.equal(invalidReasonsOf({ loadStart: 3, loadEnd: 1, gpu: INTEL, isolated: true, errors: [] }, LIMITS).length, 1)
  assert.equal(invalidReasonsOf({ loadStart: 1, loadEnd: 4, gpu: INTEL, isolated: true, errors: [] }, LIMITS).length, 1)
  assert.match(invalidReasonsOf({ loadStart: 1, loadEnd: 1, gpu: { renderer: 'NVIDIA GeForce RTX', tier: 'discrete' }, isolated: true, errors: [] }, LIMITS)[0] ?? '', /integrada/)
  assert.deepEqual(invalidReasonsOf({ loadStart: 1, loadEnd: 1, gpu: { renderer: 'NVIDIA GeForce RTX', tier: 'discrete' }, isolated: true, errors: [] }, { ...LIMITS, anyGpu: true }), [])
  assert.match(invalidReasonsOf({ loadStart: 1, loadEnd: 1, gpu: { renderer: 'SwiftShader', tier: 'integrated' }, isolated: false, errors: ['x'] }, { ...LIMITS, anyGpu: true }).join(';'), /software.*isolamento.*erro/)
})

test('a round with any frame out of the budget deadline mode is invalid', () => {
  const round = { loadStart: 1, loadEnd: 1, gpu: INTEL, isolated: true, errors: [] }
  assert.deepEqual(invalidReasonsOf({ ...round, frames: [{ mode: 'deadline' }, { mode: 'deadline' }] }, LIMITS), [])
  assert.match(invalidReasonsOf({ ...round, frames: [{ mode: 'deadline' }, { mode: 'quota' }] }, LIMITS).join(';'), /1 quadro\(s\) fora do modo deadline/)
})

/** @param {number} frame @param {number} ms @param {Record<string, number>} [systems] @param {string[]} [actions] @returns {import('../stress-scene.mjs').StressFrame} */
const frameOf = (frame, ms, systems = {}, actions = []) => ({ frame, t: frame / 30, ms, systems, queues: /** @type {Record<string, number>} */ (frame === 2 ? { 'queue:destruction.tubes': 3 } : {}), substeps: 2, droppedSeconds: 0, calls: 100 + frame, triangles: 1000, particles: frame, pieces: 0, fragments: 0, decals: 0, bodies: 10, activeBodies: 1, zombies: 2000, alive: true, px: 0, pz: 0, actions })

test('the summary reads the worst frame, p99, the frames over 33 and 100 ms and each group at the worst frame', () => {
  const frames = [frameOf(0, 20, { desenho: 8 }), frameOf(1, 30, { desenho: 9 }), frameOf(2, 140, { desenho: 10, destruicao: 120 }, ['rpg7-poste']), frameOf(3, 40, { desenho: 9 })]
  const summary = summaryOf(frames, 33)
  assert.equal(summary.worst, 140)
  assert.equal(summary.p99, 140)
  assert.equal(summary.over33, 2)
  assert.equal(summary.over100, 1)
  assert.equal(summary.systems.destruicao?.atWorst, 120)
  assert.equal(summary.queues['queue:destruction.tubes']?.atWorst, 3)
  assert.deepEqual(summary.worstFrame?.actionsNear, ['rpg7-poste'])
  assert.equal(summary.peaks.calls, 103)
  assert.deepEqual(Object.keys(summary.systems), [...SYSTEM_GROUPS, OUTSIDE])
  assert.equal(summary.systems[OUTSIDE]?.atWorst, 140 - 130 - 3)
})

test('percentiles take the nearest rank', () => {
  const sorted = Array.from({ length: 100 }, (_, index) => index + 1)
  assert.equal(percentileOf(sorted, 0.99), 99)
  assert.equal(percentileOf(sorted, 0.5), 50)
  assert.equal(percentileOf([], 0.99), 0)
})

test('the trace slice of a long frame runs from its start to its mark, with the metadata', () => {
  const trace = { traceEvents: [{ name: 'process_name', ph: 'M' }, { name: 'a', ph: 'X', ts: 1_000 }, { name: 'b', ph: 'X', ts: 900_000 }, { name: 'stress-long:7:120.0', ph: 'R', ts: 1_000_000 }, { name: 'c', ph: 'X', ts: 2_000_000 }] }
  const slice = traceSliceOf(trace, 'stress-long:7:120.0')
  assert.deepEqual(slice?.traceEvents.map((event) => /** @type {{ name: string }} */ (event).name), ['process_name', 'b', 'stress-long:7:120.0'])
  assert.equal(traceSliceOf(trace, 'stress-long:8:150.0'), null)
})

test('a report never writes over another, and the rounds alternate the pages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stress-'))
  try {
    assert.equal(freshPathOf(dir, 'round-1.json'), join(dir, 'round-1.json'))
    writeFileSync(join(dir, 'round-1.json'), '{}')
    assert.equal(freshPathOf(dir, 'round-1.json'), join(dir, 'round-1-2.json'))
  } finally {
    rmSync(dir, { recursive: true })
  }
  assert.deepEqual(roundOrderOf(['a', 'b'], 2).map((entry) => entry.page), ['a', 'b', 'b', 'a'])
})

test('each phase is told apart: the frames whose second falls in it', () => {
  const frames = [frameOf(15, 20), frameOf(30, 25), frameOf(45, 200, { destruicao: 190 }), frameOf(60, 30)]
  const phases = phaseSummariesOf(frames, [{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 2 }], 33)
  assert.deepEqual(phases.map((phase) => [phase.id, phase.frames, phase.worst, phase.over100]), [['a', 2, 25, 0], ['b', 2, 200, 1]])
  assert.match(phaseTableOf(phases), /\| b \| 2 \| .* \| 200\.0 \| 1 \| 1 \| destruicao 190\.0/)
})
