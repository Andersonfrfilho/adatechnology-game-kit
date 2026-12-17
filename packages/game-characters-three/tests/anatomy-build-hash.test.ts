import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import * as THREE from 'three'
import { afterAll, describe, expect, it } from 'vitest'

import type { AnatomyMeshInfo } from '../src/mannequin'
import { anatomyMeshes, mannequinAt } from './helpers/anatomy'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The muscle and organ layers each body of the room builds, byte for byte: the rest positions, normals, triangles and colours of the layer's one mesh, hashed. The hashes were recorded
 * before the build was made faster (the flush-sheet parting and the settling under the skin, separate.ts and settle.ts): a speed-up that changes one bit of one body fails here.
 * `UPDATE_ANATOMY_HASH=1` writes them again (only for a change that means to move the layers, listed in the PR).
 */

const FIXTURE = join(process.cwd(), 'tests/fixtures/anatomy-build-hash.json')
const recorded = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, Record<string, string>>
const written: Record<string, Record<string, string>> = {}

const bytesOf = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null | undefined): Uint8Array => {
  if (!attribute) return new Uint8Array(0)
  const array = attribute.array as ArrayLike<number> & { buffer: ArrayBuffer; byteOffset: number; byteLength: number }
  return new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
}
const hashOf = (mesh: THREE.Mesh): string => {
  const hash = createHash('sha256')
  const geometry = mesh.geometry
  for (const part of [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.getAttribute('color'), geometry.index]) hash.update(bytesOf(part))
  hash.update(JSON.stringify((mesh.userData.anatomy as AnatomyMeshInfo).pieces))
  return hash.digest('hex')
}

describe('anatomy: the layers each body builds are the recorded ones, byte for byte', () => {
  // one case per body (a body's layers take seconds; together they would hold the vitest worker)
  it.each(MANNEQUIN_ROW.map((body) => body.id))('%s', async (id) => {
    const { mannequin } = await mannequinAt(id, 'combined')
    const hashes: Record<string, string> = {}
    for (const mesh of anatomyMeshes(mannequin.root)) {
      const layer = (mesh.userData.anatomy as AnatomyMeshInfo).layer
      if (layer === 'muscle' || layer === 'organ') hashes[layer] = hashOf(mesh)
    }
    mannequin.dispose()
    written[id] = hashes
    expect(Object.keys(hashes).sort(), id).toEqual(['muscle', 'organ'])
    if (process.env.UPDATE_ANATOMY_HASH !== '1') expect(hashes, id).toEqual(recorded[id])
  })

  afterAll(() => {
    if (process.env.UPDATE_ANATOMY_HASH === '1') writeFileSync(FIXTURE, `${JSON.stringify({ ...recorded, ...written }, null, 2)}\n`)
  })
})
