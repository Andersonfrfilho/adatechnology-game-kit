import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createFleshMorsels } from '../src/wounds/flesh-morsels'

/** Where a piece let go of at 1.5 m, thrown forward, is after `seconds`, in frames of 1/fps. */
const placeAfter = (seconds: number, fps: number): THREE.Vector3 => {
  const scene = new THREE.Scene()
  const morsels = createFleshMorsels(THREE, scene)
  let isHeld = true
  morsels.tear({ at: () => (isHeld ? [0, 1.5, 0] : null), holds: 10, size: 0.08, thrown: [0, 0.5, 1.2] })
  morsels.update(1 / 60)
  isHeld = false
  morsels.update(0)
  for (let k = 0; k < Math.round(seconds * fps); k++) morsels.update(1 / fps)
  const matrix = new THREE.Matrix4()
  const mesh = scene.children[0] as THREE.InstancedMesh
  mesh.getMatrixAt(0, matrix)
  const place = new THREE.Vector3().setFromMatrixPosition(matrix)
  morsels.dispose()
  return place
}

describe('a piece of flesh let go of', () => {
  it('is at the same place whatever the frame rate, in the air and down', () => {
    for (const seconds of [0.3, 0.5, 2]) expect(placeAfter(seconds, 30).distanceTo(placeAfter(seconds, 120))).toBeLessThan(1e-6)
  })
  it('falls as things fall, lands on the floor and stays there', () => {
    const early = placeAfter(0.3, 60)
    expect(early.y).toBeGreaterThan(1)
    const down = placeAfter(2, 60)
    expect(down.y).toBeGreaterThanOrEqual(0)
    expect(down.y).toBeLessThan(0.08)
    expect(placeAfter(2.8, 60).z).toBeCloseTo(down.z, 1)
  })
})
