import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { GAP, separateFlush } from '../src/separate.ts'

/** A square of two triangles at height `z`, facing up (+z). */
const square = (z: number, size = 0.02) => ({
  positions: Float64Array.from([0, 0, z, size, 0, z, size, size, z, 0, size, z]),
  indices: Uint32Array.from([0, 1, 2, 0, 2, 3]),
})

test('separateFlush: pushes the face behind of two flush faces facing the same way GAP in, and leaves the front one', () => {
  const front = square(0.0003)
  const back = square(0)
  assert.ok(separateFlush([front, back]) > 0)
  for (let v = 0; v < 4; v++) {
    assert.ok(Math.abs(front.positions[v * 3 + 2]! - 0.0003) < 1e-9)
    assert.ok(Math.abs(back.positions[v * 3 + 2]! + GAP) < 1e-9)
  }
})

test('separateFlush: leaves faces apart, faces facing each other and faces side by side', () => {
  const apart = [square(0), square(0.005)]
  const facing = [square(0), { ...square(0.0003), indices: Uint32Array.from([0, 2, 1, 0, 3, 2]) }]
  const beside = [square(0), { positions: Float64Array.from([0.05, 0, 0, 0.07, 0, 0, 0.07, 0.02, 0, 0.05, 0.02, 0]), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) }]
  for (const meshes of [apart, facing, beside]) assert.equal(separateFlush(meshes), 0)
})
