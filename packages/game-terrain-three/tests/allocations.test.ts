import { runInNewContext } from 'node:vm'
import { getHeapStatistics, setFlagsFromString } from 'node:v8'
import * as THREE from 'three'
import type { Terrain, TerrainDebris } from '@adatechnology/game-terrain'
import { describe, expect, it } from 'vitest'
import { createDebrisLayer } from '../src/layers'

setFlagsFromString('--expose-gc')
const collect = runInNewContext('gc') as () => void
const used = (): number => getHeapStatistics().used_heap_size

/** Bytes the heap grows per call of `fn` once it is warm: the lowest of a few batches, so a batch a collection touched does not count (CLAUDE.md §15: no allocation per frame). */
function bytesPerCall(fn: () => void, calls = 200, batches = 9): number {
  for (let index = 0; index < 4000; index++) fn()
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

describe('the terrain layers draw a frame without allocating', () => {
  it('the debris layer rewrites 120 moving pieces with no bytes allocated', () => {
    const pieces: TerrainDebris[] = Array.from({ length: 120 }, (_, id) => ({
      id, material: id % 2 ? 'dirt' : 'concrete', kind: 'clods', radius: 0.1 + (id % 5) * 0.02, position: [id * 0.1, 0.3, id * 0.05], velocity: [1, 1, 1], spin: [1, 2, 3], atRest: false, bounces: 0, born: id,
    }))
    let version = 0
    const dirt = { id: 'dirt', color: [0.4, 0.3, 0.2] }
    const concrete = { id: 'concrete', color: [0.6, 0.6, 0.6] }
    const terrain = {
      budget: { maxDebris: 200 },
      debris: () => pieces,
      get debrisVersion() {
        return version
      },
      material: (id: string) => (id === 'dirt' ? dirt : concrete),
    } as unknown as Terrain
    const layer = createDebrisLayer(THREE, terrain)
    expect(bytesPerCall(() => {
      version++
      layer.sync()
    })).toBe(0)
    expect(layer.mesh.count).toBe(120)
    layer.dispose()
  })
})
