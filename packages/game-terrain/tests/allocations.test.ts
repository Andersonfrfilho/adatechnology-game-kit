import { runInNewContext } from 'node:vm'
import { getHeapStatistics, setFlagsFromString } from 'node:v8'
import { describe, expect, it } from 'vitest'
import { createTerrain } from '../src'
import { createDebrisStore } from '../src/debris'

setFlagsFromString('--expose-gc')
const collect = runInNewContext('gc') as () => void
const used = (): number => getHeapStatistics().used_heap_size

/** Bytes the heap grows per call of `fn` once it is warm: the lowest of a few batches, so a batch a collection touched does not count (CLAUDE.md §15: no allocation per frame). */
function bytesPerCall(fn: () => void, calls = 200, batches = 9): number {
  for (let index = 0; index < 3000; index++) fn()
  collect()
  const reads: number[] = []
  for (let round = 0; round < 9; round++) {
    const before = used()
    reads.push(used() - before)
  }
  const cost = reads.sort((a, b) => a - b)[4]!
  let lowest = Infinity
  for (let batch = 0; batch < batches; batch++) {
    const before = used()
    for (let index = 0; index < calls; index++) fn()
    const grown = used() - before - cost
    if (grown >= 0) lowest = Math.min(lowest, grown / calls)
  }
  return lowest
}

describe('the terrain steps without allocating', () => {
  it('a debris store steps 100 pieces landing on the ground with no bytes allocated', () => {
    const store = createDebrisStore(() => 200)
    const world = { heightAt: () => 0, gravity: 9.81, settle: () => false }
    for (let index = 0; index < 100; index++) store.throwPiece({ material: 'dirt', kind: 'clods', radius: 0.1, position: [index, 0, 0], velocity: [1, -2, 1], spin: [1, 1, 1] })
    // every piece is put back in flight, under the ground, so that each step takes the landing: its speed and its bounce
    expect(bytesPerCall(() => {
      for (const piece of store.list) {
        piece.atRest = false
        piece.bounces = 0
        piece.position[1] = 0
        piece.velocity[1] = -2
      }
      store.update(1 / 60, world)
    })).toBe(0)
  })

  it('a weight on bare bars is spread over the cells under it with no allocation per cell', () => {
    const terrain = createTerrain({ bounds: [-10, -10, 10, 10], layout: { surface: 'concrete_slab' } })
    terrain.dug.fill(0.12)
    const loads = [{ x: 0, z: 0, radius: 0.5, newtons: 1 }]
    // a hundred cells are under the weight: with a call or a growing list for each, the bytes of a pass are in the kilobytes
    expect(bytesPerCall(() => terrain.bear(loads), 100)).toBe(0)
  })
})
