import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { fuseShells, shellOfVertices } from '../src/fuse.ts'
import { volumeOf } from '../src/math.ts'

/** A closed box from `min` to `max`. */
const box = (min: readonly [number, number, number], max: readonly [number, number, number], first = 0) => ({
  positions: Array.from({ length: 8 }, (_, k) => [k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]]).flat(),
  indices: [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5].map((v) => v + first),
})
const together = (...boxes: readonly ReturnType<typeof box>[]) => ({ positions: Float64Array.from(boxes.flatMap((b) => b.positions)), indices: Uint32Array.from(boxes.flatMap((b) => b.indices)) })

test('fuseShells: shells lying on each other become one solid of their joint volume, facing outward', () => {
  // two sheets 5 mm thick a millimetre apart, and a third a millimetre into the second
  const stack = together(box([0, 0, 0], [0.04, 0.04, 0.005]), box([0, 0, 0.006], [0.04, 0.04, 0.011], 8), box([0, 0, 0.01], [0.04, 0.04, 0.015], 16))
  const solid = fuseShells(stack)
  assert.equal(new Set(shellOfVertices(solid.positions.length / 3, solid.indices)).size, 1)
  const volume = volumeOf(solid.positions, solid.indices)
  assert.ok(Math.abs(volume / (0.04 * 0.04 * 0.015) - 1) < 0.03, `${(volume * 1e6).toFixed(2)} cm3`)
})

test('fuseShells: shells further apart than a cleft of the stack stay apart', () => {
  const solid = fuseShells(together(box([0, 0, 0], [0.03, 0.03, 0.01]), box([0, 0, 0.02], [0.03, 0.03, 0.03], 8)))
  assert.equal(new Set(shellOfVertices(solid.positions.length / 3, solid.indices)).size, 2)
})
