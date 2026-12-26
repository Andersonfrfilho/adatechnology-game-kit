import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { countFlush, GAP, MAX_LOSS, separateFlush } from '../src/separate.ts'
import { volumeOf } from '../src/math.ts'
import { foldsOf, unpleat } from '../src/unpleat.ts'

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

/** A closed slab `size` wide and `thick` deep, its upper face at height `top`, each face a grid of `n` by `n` squares. */
const slab = (top: number, thick: number, size = 0.06, n = 6) => {
  const positions: number[] = []
  const indices: number[] = []
  const side = n + 1
  for (const z of [top, top - thick]) for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) positions.push((i / n) * size, (j / n) * size, z)
  const low = side * side
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [i * side + j, (i + 1) * side + j, (i + 1) * side + j + 1, i * side + j + 1]
      indices.push(a, b, c, a, c, d, low + a, low + c, low + b, low + a, low + d, low + c)
    }
  const rim = [...Array.from({ length: n }, (_, i) => i * side), ...Array.from({ length: n }, (_, j) => n * side + j), ...Array.from({ length: n }, (_, i) => (n - i) * side + n), ...Array.from({ length: n }, (_, j) => n - j)]
  rim.forEach((a, k) => {
    const b = rim[(k + 1) % rim.length]!
    indices.push(a, low + a, low + b, a, low + b, b)
  })
  return { positions: Float64Array.from(positions), indices: Uint32Array.from(indices) }
}

test('separateFlush: a sheet thinner than the push goes in whole, it neither turns inside out nor loses its volume', () => {
  // 1.5 mm thick under a belly it lies flush with on its outer face, and again on its inner one
  const sheet = slab(0, 0.0015)
  const pieces = [slab(0.0005, 0.02), sheet, slab(-0.001, 0.0005)]
  const before = pieces.map((mesh) => volumeOf(mesh.positions, mesh.indices))
  assert.ok(countFlush(pieces) > 0)
  separateFlush(pieces)
  assert.equal(countFlush(pieces), 0)
  pieces.forEach((mesh, k) => {
    const kept = volumeOf(mesh.positions, mesh.indices) / before[k]!
    assert.ok(kept > 1 - MAX_LOSS - 0.002, `piece ${k} kept ${(kept * 100).toFixed(1)} % of its volume`)
  })
})

test('separateFlush: with the way into the body given, two inner faces part inward, never toward the skin', () => {
  // the lower face of a sheet lies flush behind the lower face of the one under it: the skin is up (+z)
  const over = slab(0.008, 0.008)
  const under = slab(0.0035, 0.0039)
  const top = Math.max(...over.positions.filter((_, i) => i % 3 === 2))
  separateFlush([over, under], undefined, () => [0, 0, -1])
  assert.equal(countFlush([over, under]), 0)
  assert.ok(Math.max(...over.positions.filter((_, i) => i % 3 === 2)) <= top + 1e-6)
})

test('unpleat: merges away the vertex a sheet is folded flat about, and leaves a sheet with no pleat as it is', () => {
  const flat = slab(0, 0.02)
  assert.equal(unpleat(flat), flat)
  // the middle vertex of the upper face taken across the edges facing it
  const pleated = slab(0, 0.02)
  const middle = 3 * 7 + 3
  pleated.positions[middle * 3] = pleated.positions[middle * 3]! + 0.016
  pleated.positions[middle * 3 + 2] = 0.0003
  assert.ok(foldsOf(pleated).length > 0)
  const undone = unpleat(pleated)
  assert.equal(foldsOf(undone).length, 0)
  assert.ok(Math.abs(volumeOf(undone.positions, undone.indices) / volumeOf(flat.positions, flat.indices) - 1) < 0.02)
})
