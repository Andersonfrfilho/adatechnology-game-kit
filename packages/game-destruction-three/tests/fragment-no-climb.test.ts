import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

/**
 * Two boxes in a row along -z, as the armchair stood beside the broken sofa in the room: a seat 0.47 m high from z = 0 to -0.5 and an arm 0.62 m high from -0.5 to -1. Their
 * near faces are what the sweep meets; their tops are what lies under a fragment over them.
 */
const SEAT = { from: 0, to: -0.5, top: 0.47 }
const ARM = { from: -0.5, to: -1, top: 0.62 }
const boxes = [SEAT, ARM]
const topAt = (z: number): number => boxes.find((b) => z <= b.from && z >= b.to)?.top ?? 0
const sweep: FragmentSystemOptions['sweep'] = (from, direction, distance) => {
  for (const b of boxes) {
    if (direction[2] >= 0 || from[2] <= b.from) continue
    const t = (b.from - from[2]) / direction[2]
    const y = from[1] + direction[1] * t
    if (t <= distance && y < b.top) return { point: [from[0] + direction[0] * t, y, b.from], normal: [0, 0, 1] }
  }
  return null
}
const surfaceAt = (_x: number, y: number, z: number): number => (topAt(z) <= y ? topAt(z) : 0)

/** Highest the scrap's middle went, and where it ended: a sheet of 16 x 14 x 2 cm torn off a sofa's back, flying along the blow at 6 m/s, turned 40 degrees about x. */
const slideIntoBoxes = (): { highest: number; end: THREE.Vector3 } => {
  const scene = new THREE.Scene()
  const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, surfaceAt, sweep, life: 0 } as unknown as FragmentSystemOptions)
  const look = system.materialFor('fabric', 0x445566, false)
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (40 * Math.PI) / 180)
  const scrap = { id: 'scrap', shape: 'scrap', center: [0, 0.5, 0.12], rotation: [q.x, q.y, q.z, q.w], velocity: [0, 0, -6], angularVelocity: [0, 0, 0], size: [0.16, 0.14, 0.02], material: 'fabric', mass: 0.02 }
  system.spawn(scrap as never, look, 'home', 30)
  let highest = 0.5
  const end = new THREE.Vector3()
  for (let frame = 0; frame < 240; frame++) {
    system.update(1 / 60)
    scene.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh) return
      highest = Math.max(highest, node.position.y)
      end.copy(node.position)
    })
  }
  return { highest, end }
}

describe('a fragment sliding into the side of something taller than its bottom', () => {
  it('meets its face and falls at its foot: what is under its middle is no step to be lifted onto', () => {
    const { highest, end } = slideIntoBoxes()
    // it never rose: what lifted it was the top of the seat read as its floor, then the arm's
    expect(highest).toBeLessThanOrEqual(0.5 + 1e-6)
    expect(end.z).toBeGreaterThan(SEAT.from)
    expect(end.y).toBeLessThan(0.1)
  })
})
