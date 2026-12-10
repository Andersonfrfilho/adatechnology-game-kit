/**
 * The hands' path of a blow is solved with no allocation (specs/golpe-na-mira-design.md §11 R4, CLAUDE.md §15): the table is the caller's scratch, and the solver's own tuples are
 * made once. What a solve still touches on the heap is the doubles V8 boxes across calls it did not inline: measured alone, once tiered up (a test file of its own: the bisections of
 * other tests change what V8 inlines). One tuple a sample would be ~40 × 72 bytes a solve.
 */
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { createHandPath, solveHandPath } from '../src'
import { cases, inputOf } from './support/hand-path-body'

/** Heap a tiered-up solve may touch, bytes: a few boxed doubles (measured 40-70 on Node 22). */
const BYTES_PER_SOLVE = 192
/** Solves before the measure: V8 has tiered the solver up by then (2.3 KB a solve after 5 000). */
const WARM_SOLVES = 20_000
const MEASURED_SOLVES = 1000

describe('the hands\' path allocates nothing', () => {
  it('allocates nothing over 1000 solves: the table is the caller\'s, and the heap a solve touches is only the doubles V8 boxes', () => {
    setFlagsFromString('--expose-gc')
    const collect = runInNewContext('gc') as () => void
    const path = createHandPath()
    const samples = path.samples
    const tuples = samples.map((sample) => sample.grip)
    const inputs = cases.map((each) => inputOf(each, 0.5))
    // V8 boxes a double handed across a call it has not inlined yet: the solver is measured once it is tiered up (the room's alloc budget says the same of three.js)
    for (let i = 0; i < WARM_SOLVES; i++) solveHandPath(inputs[i % inputs.length]!, path)
    collect()
    const before = process.memoryUsage().heapUsed
    for (let i = 0; i < MEASURED_SOLVES; i++) solveHandPath(inputs[i % inputs.length]!, path)
    const perSolve = (process.memoryUsage().heapUsed - before) / MEASURED_SOLVES
    expect(path.samples).toBe(samples)
    expect(path.samples.every((sample, k) => sample.grip === tuples[k])).toBe(true)
    // one tuple a sample would be ~40 × 48 bytes a solve; a solve keeps under a tenth of that
    expect(perSolve, `${perSolve.toFixed(0)} bytes a solve`).toBeLessThan(BYTES_PER_SOLVE)
  })
})
