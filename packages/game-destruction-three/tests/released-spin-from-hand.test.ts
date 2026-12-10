import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../src/pieces'
import { physicsOption } from './setup-physics'

const DT = 1 / 60
/**
 * The most spin (rad/s) a hand can give what it lets go of: about two turns a second, a fast wrist flick. What the piece turns by in the hand is the hand's alone; a
 * spin the piece had before it was taken, or the hold drive's correction against the floor under it (a held broomstick, tip down, wound up 25-47 rad/s), is not the
 * hand's and no hand gives it.
 */
const MAX_HAND_SPIN = 12

const speed = (v: readonly number[]): number => Math.hypot(v[0]!, v[1]!, v[2]!)

// the broomstick of the sweep (`k-released-velocity`): thrown at 8 m/s it left at 3-22 m/s, turning about its centre with the spin the body had while lying and while held
describe('a long piece let go of keeps only the spin the hand gave it', () => {
  const taken = (): { system: PieceSystem; root: THREE.Object3D } => {
    const system = new PieceSystem(THREE, { physics: physicsOption(), groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene() })
    const root = new THREE.Object3D()
    root.position.set(0, 0.6, 0)
    system.create('broom', root, [0.015, 0.6, 0.015], new THREE.Vector3(), 0.3)
    for (let i = 0; i < 200; i++) system.update(DT)
    const held = system.get('broom')!
    // it was rolling when the hand took it (the sweep's lying broom turned 8-13 rad/s)
    held.angularVelocity = [8, 8, 12]
    held.held = true
    held.sleeping = false
    // upright with its tip on the floor, as the hand holds it, moving along
    for (let i = 1; i <= 40; i++) {
      root.position.set(0.05 * i, 0.6, 0)
      root.updateMatrixWorld(true)
      system.update(DT)
    }
    return { system, root }
  }

  it('thrown, it leaves with no more spin than the hand can give', () => {
    const { system } = taken()
    const held = system.get('broom')!
    held.held = false
    held.velocity = [0, 0, -8]
    system.update(DT)
    expect(speed(held.angularVelocity)).toBeLessThan(MAX_HAND_SPIN)
    expect(held.velocity[2]).toBeLessThan(-7)
  })

  it('put down, it leaves with no more spin than the hand can give', () => {
    const { system } = taken()
    const held = system.get('broom')!
    held.held = false
    held.velocity = [0, 0, 0]
    system.update(DT)
    expect(speed(held.angularVelocity)).toBeLessThan(MAX_HAND_SPIN)
  })
})
