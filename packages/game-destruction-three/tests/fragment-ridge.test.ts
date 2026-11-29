import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

/** A book standing on the floor seen from above: its top a strip 2 cm across (x) and 20 cm deep (z), 0.5 m up. */
const RIDGE_HALF_WIDTH = 0.01
const RIDGE_HALF_DEPTH = 0.1
const RIDGE_TOP = 0.5
const SETTLE_FRAMES = 300

const surfaceAt = (x: number, y: number, z: number): number => (Math.abs(x) <= RIDGE_HALF_WIDTH && Math.abs(z) <= RIDGE_HALF_DEPTH && y >= RIDGE_TOP ? RIDGE_TOP : 0)

const sheet = (center: number[], size: number[]) => ({
  id: 'sheet', shape: 'slab', center, rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angularVelocity: [0, 0, 0], size, material: 'paper', mass: 0.005,
})

function dropOnRidge(size: number[]): THREE.Box3 {
  const scene = new THREE.Scene()
  const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, surfaceAt, life: 0 } as unknown as FragmentSystemOptions)
  const mesh = system.spawn(sheet([0, 0.6, 0], size) as never, system.materialFor('paper', 0xffffff, false), 'home', 30)
  for (let frame = 0; frame < SETTLE_FRAMES; frame++) system.update(1 / 60)
  return new THREE.Box3().setFromObject(mesh as THREE.Object3D)
}

describe('a fragment come down with its centre on an edge narrower than itself', () => {
  it('a sheet on the top of a standing book goes over and ends on the floor, not balanced in the air', () => {
    expect(dropOnRidge([0.15, 0.002, 0.2]).min.y).toBeLessThan(0.01)
  })

  it('a chip narrower than the top it lands on stays on it', () => {
    expect(dropOnRidge([0.015, 0.01, 0.015]).min.y).toBeGreaterThan(RIDGE_TOP - 0.01)
  })
})
