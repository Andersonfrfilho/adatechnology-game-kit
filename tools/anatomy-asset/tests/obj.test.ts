import { strict as assert } from 'node:assert'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { readObj } from '../src/obj.ts'

/** The reader takes the downloaded meshes as untrusted data: only vertices and faces, every number finite, every index inside the vertex list, the file id it claims. */
const write = (text: string): string => {
  const path = join(mkdtempSync(join(tmpdir(), 'anatomy-obj-')), 'piece.obj')
  writeFileSync(path, text)
  return path
}
const HEAD = '# File ID : FJ1\n# English name : Left femur\n# Concept ID : FMA22\n'

test('reads vertices and faces into the kit axes (metres, y up, z forward), fanning polygons', () => {
  const mesh = readObj(write(`${HEAD}mtllib evil.mtl\nv 1000 0 0\nv 0 -1000 0\nv 0 0 1000\nv 1 1 1\nf 1 2 3 4\n`), 'FJ1')
  assert.deepEqual([...mesh.positions.slice(0, 9)].map((v) => v + 0), [1, 0, 0, 0, 0, 1, 0, 1, 0])
  assert.deepEqual([...mesh.indices], [0, 1, 2, 0, 2, 3])
  assert.equal(mesh.name, 'Left femur')
  assert.equal(mesh.conceptId, 'FMA22')
})

test('refuses what is not geometry: bad numbers, indices outside the list, another file id', () => {
  assert.throws(() => readObj(write(`${HEAD}v 1 2 NaN\nf 1 1 1\n`), 'FJ1'), /finite/)
  assert.throws(() => readObj(write(`${HEAD}v 1 2 3\nv 1 2 3\nv 1 2 3\nf 1 2 9\n`), 'FJ1'), /outside/)
  assert.throws(() => readObj(write(`${HEAD}v 1 2 3\nv 1 2 3\nv 1 2 3\nf 1 2 x\n`), 'FJ1'), /not an index/)
  assert.throws(() => readObj(write(`${HEAD}v 1 2 3\nv 1 2 3\nv 1 2 3\nf 1 2 3\n`), 'FJ2'), /expected "FJ2"/)
})

test('a BodyParts3D 3.0 file has no header: it is named by the parts list, and its numbers are checked the same way', () => {
  const mesh = readObj(write('# Wavafront OBJ file of BodyParts3D\nvn 0 0 1\nv 1000 0 0\nv 0 -1000 0\nv 0 0 1000\nf 1//1 2//2 3//3\n'), 'FMA13359', { name: 'left latissimus dorsi' })
  assert.equal(mesh.name, 'left latissimus dorsi')
  assert.equal(mesh.conceptId, 'FMA13359')
  assert.deepEqual([...mesh.indices], [0, 1, 2])
  assert.throws(() => readObj(write('v 1 2 Infinity\nf 1 1 1\n'), 'FMA1', { name: 'x' }), /finite/)
  assert.throws(() => readObj(write(`${HEAD}v 1 2 3\nv 1 2 3\nv 1 2 3\nf 1 2 3\n`), 'FMA1', { name: 'x' }), /expected "FMA1"/)
})
