import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
/** Two panels that came to rest one on the other, the gap between them a fraction of a millimetre: the faces over and under a splinter 8 mm thick that was between them. */
const LOWER_TOP = 0.0905
const UPPER_BOTTOM = 0.0908
const SPLINTER = [0.108, 0.008, 0.024]
const SECONDS = 4

type Hit = { t: number; normal: number[] }

/** The face of a slab (infinite across, as the panels are for a splinter) that a ray meets coming from outside it; one that starts inside meets none, as the world's own. */
const rayPanel = (from: readonly number[], d: readonly number[], face: number, side: 1 | -1): Hit | null => {
  const dy = d[1] as number
  if (Math.abs(dy) < 1e-12) return null
  const t = (face - (from[1] as number)) / dy
  const outside = side === 1 ? (from[1] as number) >= face : (from[1] as number) <= face
  return t >= 0 && outside ? { t, normal: [0, side, 0] } : null
}

const sweep = (from: readonly [number, number, number], d: readonly [number, number, number], distance: number): { point: number[]; normal: number[] } | null => {
  const hits = [rayPanel(from, d, LOWER_TOP, 1), rayPanel(from, d, UPPER_BOTTOM, -1)].filter((hit): hit is Hit => hit !== null && hit.t <= distance)
  const best = hits.sort((a, b) => a.t - b.t)[0]
  return best ? { point: [from[0] + d[0] * best.t, from[1] + d[1] * best.t, from[2] + d[2] * best.t], normal: best.normal } : null
}

describe('a fragment left between two pieces that came to rest on one another', () => {
  it('is not left awake and held where it is for good: no room is left for it, it is crushed as under a piece', () => {
    const scene = new THREE.Scene()
    const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life: 0, surfaceAt: () => 0, sweep } as unknown as FragmentSystemOptions)
    const look = system.materialFor('wood', 0x8a6a40, false)
    const mesh = system.spawn({ id: 'splinter', shape: 'slab', center: [0, (LOWER_TOP + UPPER_BOTTOM) / 2, 0], rotation: [0, 0, 0, 1], velocity: [0.3, 0, 0.3], angularVelocity: [0, 0, 0], size: SPLINTER, material: 'wood', mass: 0.01 } as never, look, 'home', 100) as THREE.Mesh
    const size = mesh.scale.x
    for (let t = 0; t < SECONDS; t += STEP) system.update(STEP)
    expect(mesh.scale.x < size || mesh.parent === null).toBe(true)
  })
})
