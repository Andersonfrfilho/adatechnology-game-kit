import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { HOLD_NEWTONS, holdDrive, holdForceOf, turnBetween } from '../src/engine-hold'
import { PieceSystem } from '../src/pieces'
import { physicsOption } from './setup-physics'

const DT = 1 / 60
const G = 9.81

const box = (system: PieceSystem, id: string, at: [number, number, number], half: [number, number, number], mass: number): THREE.Object3D => {
  const root = new THREE.Object3D()
  root.position.set(...at)
  system.create(id, root, half, new THREE.Vector3(), mass)
  return root
}

const speed = (v: readonly number[]): number => Math.hypot(v[0]!, v[1]!, v[2]!)

// the owner, 2026-11-29: a can taken from an open pantry threw the 50 kg pantry, and a chair taken from under a heavy piece sent that piece flying: the hand moved what it
// held as if nothing could stop it (a kinematic body), and the solver threw whatever was in the way
describe('a piece in the hand pushes with the hand\'s strength, not more', () => {
  it('a 1.2 kg can carried by the hand into a 50 kg cabinet at 1.5 m/s stops at it: the cabinet stays where it stands', () => {
    const system = new PieceSystem(THREE, { physics: physicsOption(), groundAt: () => 0, gravity: G, onHardLanding: () => undefined, scene: new THREE.Scene() })
    const cabinet = box(system, 'cabinet', [0, 0.5, 0], [0.4, 0.5, 0.25], 50)
    const can = box(system, 'can', [0, 0.6, 0.32], [0.04, 0.06, 0.04], 1.2)
    for (let i = 0; i < 30; i++) system.update(DT)
    const held = system.get('can')!
    held.held = true
    held.sleeping = false
    let fastest = 0
    // the hand goes on toward the back of the cabinet, 1.5 m/s, for 0.6 s
    for (let i = 1; i <= 36; i++) {
      can.position.set(0, 0.6, 0.32 - 1.5 * i * DT)
      can.updateMatrixWorld(true)
      system.update(DT)
      fastest = Math.max(fastest, speed(system.get('cabinet')!.velocity))
    }
    expect(fastest).toBeLessThan(0.05)
    expect(Math.abs(cabinet.position.z)).toBeLessThan(0.01)
  })

  it('the hand moves what it holds with its weight and an arm\'s quickness on top, never more than it has', () => {
    expect(holdForceOf({ mass: 1.2, gravity: G, newtons: HOLD_NEWTONS })).toBeCloseTo(1.2 * 3 * G, 6)
    expect(holdForceOf({ mass: 40, gravity: G, newtons: HOLD_NEWTONS })).toBe(HOLD_NEWTONS)
  })

  it('a held can with nothing in its way reaches the hand and stays there, held up against its weight', () => {
    const system = new PieceSystem(THREE, { physics: physicsOption(), groundAt: () => 0, gravity: G, onHardLanding: () => undefined, scene: new THREE.Scene() })
    const can = box(system, 'can', [0, 0.06, 0], [0.04, 0.06, 0.04], 0.5)
    for (let i = 0; i < 10; i++) system.update(DT)
    const held = system.get('can')!
    held.held = true
    held.sleeping = false
    for (let i = 0; i < 60; i++) {
      can.position.set(0.2, 1.2, 0.3)
      can.updateMatrixWorld(true)
      system.update(DT)
    }
    held.held = false
    system.update(DT)
    expect(can.position.y).toBeCloseTo(1.2, 1)
    expect(can.position.x).toBeCloseTo(0.2, 1)
  })
})

describe('the hand\'s pull (holdDrive)', () => {
  const still = [0, 0, 0, 0, 0, 0]
  const at = [0, 0, 0, 0, 0, 0, 1]
  it('reaches a target it can reach in one step, holding up the weight', () => {
    const d = holdDrive({ pose: at, velocity: still, target: [0, 0.001, 0], targetRotation: [0, 0, 0, 1], step: DT, mass: 1, reach: 0.1, gravity: G, newtons: HOLD_NEWTONS })
    expect(d.linear[1]).toBeCloseTo(0.001 / DT + G * DT, 9)
  })
  it('changes the speed by no more than newtons / mass in a step, however far the target', () => {
    const d = holdDrive({ pose: at, velocity: still, target: [0, 0, -100], targetRotation: [0, 0, 0, 1], step: DT, mass: 50, reach: 0.5, gravity: G, newtons: HOLD_NEWTONS })
    expect(speed(d.linear)).toBeLessThanOrEqual((HOLD_NEWTONS / 50) * DT + 1e-9)
  })
  it('turns the short way round', () => {
    const half = Math.SQRT1_2
    expect(turnBetween([0, 0, 0, 1], [0, half, 0, half])[1]).toBeCloseTo(Math.PI / 2, 9)
    expect(turnBetween([0, 0, 0, 1], [0, -half, 0, -half])[1]).toBeCloseTo(Math.PI / 2, 9)
  })
})
