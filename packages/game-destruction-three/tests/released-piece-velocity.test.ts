import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../src/pieces'
import { physicsOption } from './setup-physics'

const DT = 1 / 60
const G = 9.81

const speed = (v: readonly number[]): number => Math.hypot(v[0]!, v[1]!, v[2]!)

const carry = (system: PieceSystem, root: THREE.Object3D): void => {
  const held = system.get('can')!
  held.held = true
  held.sleeping = false
  for (let i = 1; i <= 40; i++) {
    root.position.set(0.05 * i, 1.2, 0)
    root.updateMatrixWorld(true)
    system.update(DT)
  }
}

const makeCan = (): { system: PieceSystem; root: THREE.Object3D } => {
  const system = new PieceSystem(THREE, { physics: physicsOption(), groundAt: () => 0, gravity: G, onHardLanding: () => undefined, scene: new THREE.Scene() })
  const root = new THREE.Object3D()
  root.position.set(0, 0.06, 0)
  system.create('can', root, [0.04, 0.06, 0.04], new THREE.Vector3(), 0.5)
  for (let i = 0; i < 400; i++) system.update(DT)
  return { system, root }
}

// the owner, 2026-12-05: a pan let go on the stove kept the hand's speed (tilted, flung); the release compared the kit's zero against the stale speed from before the pick-up
describe('a piece let go of does not keep the hand\'s speed', () => {
  it('put down (the kit says zero) it carries none of the 3 m/s the hand had', () => {
    const { system, root } = makeCan()
    carry(system, root)
    const held = system.get('can')!
    held.held = false
    held.velocity = [0, 0, 0]
    system.update(DT)
    expect(speed(held.velocity)).toBeLessThan(0.5)
  })

  it('thrown (the kit gives its own speed) it leaves at that speed, not the hand\'s', () => {
    const { system, root } = makeCan()
    carry(system, root)
    const held = system.get('can')!
    held.held = false
    held.velocity = [0, 0, -5]
    system.update(DT)
    expect(held.velocity[2]).toBeLessThan(-4.5)
    expect(Math.abs(held.velocity[0]!)).toBeLessThan(0.5)
  })
})
