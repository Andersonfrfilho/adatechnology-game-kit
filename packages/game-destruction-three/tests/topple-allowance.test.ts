import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { describe, expect, it } from 'vitest'

import { KIT_ENERGY_RESOLUTION, KIT_RULE, fallEnergyOf, kineticEnergyOf } from '../src/kit-energy'
import { PieceSystem } from '../src/pieces'
import type { PieceBody } from '../src/internal'

/**
 * `topple` writes a piece's spin and speed itself, so it is held to what the piece's own fall can release like every rule that goes through `PieceSystem.ruleImpulse`
 * (`KitEnergyLedger.allowance`): a block lying in its lowest pose, balanced on a ridge under its middle, was pushed to go over for ever (17 J in two seconds against its fall of none).
 */
interface Engine {
  readonly world: { contactPoints: (id: unknown, out: Float32Array) => number }
  readonly links: ReadonlyMap<PieceBody, { readonly id: unknown }>
  topple(b: PieceBody, dt: number): void
}

const GRAVITY = 9.81
const DT = 1 / 60

const lab = async () => {
  const jolt = await createJoltEngine()
  const world = jolt.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 0.5, sleepSpeed: 0.08 })
  const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: GRAVITY, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })
  const engine = (system as unknown as { engine: Engine }).engine
  // a 2 x 0.6 x 0.6 m block of 40 kg lying on its widest face, held up by a ridge of 4 cm under its middle: the push to go over starts at once
  const root = new THREE.Object3D()
  root.position.set(0, 0.3, 0)
  const block = system.create('block', root, [1, 0.3, 0.3], new THREE.Vector3(), 40)
  system.update(DT)
  // it lost a part once, so it stands on the ridge it touches and not on its box (`apart`)
  block.apart = true
  const ridge = (id: unknown, out: Float32Array): number => {
    const c = root.position
    const points = [[-0.02, c.y - 0.3, -0.3], [0.02, c.y - 0.3, -0.3], [-0.02, c.y - 0.3, 0.3], [0.02, c.y - 0.3, 0.3]]
    points.forEach((p, i) => out.set(p as [number, number, number], i * 3))
    void id
    return points.length
  }
  engine.world.contactPoints = ridge
  return { world, system, engine, block, root }
}

describe('the balancing rule is held to the fall of the piece', () => {
  it('a block lying in its lowest pose on a ridge gets no more than its fall and a millimetre of the ruler', async () => {
    const { world, system, engine, block } = await lab()
    block.onGround = true
    block.sleeping = false
    const allowed = fallEnergyOf(block) + block.mass * GRAVITY * KIT_ENERGY_RESOLUTION
    for (let i = 0; i < 120; i++) engine.topple(block, DT)
    const topple = system.kitEnergy.tally().find((rule) => rule.rule === KIT_RULE.TOPPLE)
    expect(topple?.pushes).toBeGreaterThan(0)
    // a piece at rest opens a new episode at each push (`KitEnergyLedger.begin`): the ruler's resolution twice at most, never the energy the pushes add up to
    expect(kineticEnergyOf(block)).toBeLessThanOrEqual(2 * allowed)
    expect(topple?.overs).toBe(0)
    expect(topple?.worstShare ?? 0).toBeLessThanOrEqual(1)
    world.dispose()
  })

  it('a push the fall can pay for is given whole', async () => {
    const { world, engine, block, root } = await lab()
    // standing on its end, 2 m tall: the fall it can release is far more than one push
    root.quaternion.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2))
    root.position.y = 1
    block.onGround = true
    block.sleeping = false
    const before = block.angularVelocity[2] as number
    engine.topple(block, DT)
    expect(Math.abs((block.angularVelocity[2] as number) - before)).toBeGreaterThan(0)
    world.dispose()
  })
})
