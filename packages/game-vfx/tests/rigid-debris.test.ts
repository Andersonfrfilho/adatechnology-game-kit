import { describe, expect, it } from 'vitest'

import { WORKSHOP_EFFECTS, WorkshopEngine, createEffectPlayer, lehmer } from '../src'
import type { EffectRigidDebris, RigidDebrisHandle, RigidDebrisLaunch } from '../src'

/** A host's bodies as the effects see them: each one falls to the ground at 0 and lies there on its launch turn, asleep once it lands. */
interface FakeBody {
  readonly handle: RigidDebrisHandle
  readonly launch: RigidDebrisLaunch
  y: number
  removed: boolean
}

function fakeHost(): EffectRigidDebris & { readonly bodies: FakeBody[]; step(dt: number): void } {
  const bodies: FakeBody[] = []
  const bodyOf = (handle: RigidDebrisHandle): FakeBody => bodies.find((body) => body.handle === handle)!
  return {
    bodies,
    add(launch) {
      const handle = { __rigidDebris: true } as RigidDebrisHandle
      bodies.push({ handle, launch, y: launch.position[1], removed: false })
      return handle
    },
    readPose(handle, out, offset) {
      const body = bodyOf(handle)
      out[offset] = body.launch.position[0]
      out[offset + 1] = body.y
      out[offset + 2] = body.launch.position[2]
      for (let i = 0; i < 4; i++) out[offset + 3 + i] = body.launch.rotation[i]!
    },
    asleep: (handle) => bodyOf(handle).y <= bodyOf(handle).launch.half[1],
    remove(handle) {
      bodyOf(handle).removed = true
    },
    step(dt) {
      for (const body of bodies) body.y = Math.max(body.launch.half[1], body.y - 3 * dt)
    },
  }
}

const run = (engine: WorkshopEngine, host: { step(dt: number): void }, seconds: number): void => {
  for (let frame = 0; frame < seconds * 60; frame++) {
    host.step(1 / 60)
    engine.debris.update(1 / 60)
  }
}

describe('big effect debris moved by the host bodies (EffectRigidDebris)', () => {
  it('a weighed piece becomes a body with its mass, material and bounce, follows its pose, and is removed when its life ends', () => {
    const host = fakeHost()
    const engine = new WorkshopEngine({ random: lehmer(3), groundAt: () => 0 })
    engine.setRigidDebris(host)
    engine.debrisPiece({ p: [1, 2, 3], v: [0, 4, 0], sp: 0, size: [1.6, 0.06, 1.2], spin: 6, bounce: 0.2, life: 2, mass: 15, material: 'steel' })
    expect(host.bodies).toHaveLength(1)
    const launch = host.bodies[0]!.launch
    expect(launch).toMatchObject({ half: [0.8, 0.03, 0.6], mass: 15, material: 'steel', restitution: 0.2, position: [1, 2, 3], velocity: [0, 4, 0] })
    expect(Math.hypot(...launch.rotation)).toBeCloseTo(1, 9)
    run(engine, host, 1)
    const piece = engine.debris.pieces.find((entry) => entry.on)!
    expect([piece.x, piece.y, piece.z]).toEqual([1, 0.03, 3])
    expect(piece.rest).toBe(true)
    expect(engine.debris.rigidLive).toBe(1)
    run(engine, host, 1.5)
    expect(host.bodies[0]!.removed).toBe(true)
    expect(engine.debris.rigidLive).toBe(0)
  })

  it('a chip stays with the light rules; a long piece with no mass of its own becomes a body', () => {
    const host = fakeHost()
    const engine = new WorkshopEngine({ random: lehmer(3), groundAt: () => 0 })
    engine.setRigidDebris(host)
    engine.debrisPiece({ p: [0, 1, 0], sp: 0, size: [0.05, 0.01, 0.04], life: 5 })
    expect(host.bodies).toHaveLength(0)
    engine.debrisPiece({ p: [0, 1, 0], sp: 0, size: [0.12, 0.12, 0.66], life: 5 })
    expect(host.bodies).toHaveLength(1)
    expect(host.bodies[0]!.launch.mass).toBeUndefined()
  })

  it('past 12 live bodies a piece moves by the light rules and is counted, never dropped in silence', () => {
    const host = fakeHost()
    const engine = new WorkshopEngine({ random: lehmer(3), groundAt: () => 0 })
    engine.setRigidDebris(host)
    for (let i = 0; i < 14; i++) engine.debrisPiece({ p: [i, 1, 0], sp: 0, size: [0.7, 0.05, 0.7], life: 30, mass: 4 })
    expect(host.bodies).toHaveLength(12)
    expect(engine.debris.rigidOverflow).toBe(2)
    expect(engine.debris.pieces.filter((piece) => piece.on)).toHaveLength(14)
  })

  it('without bodies lent, every piece moves by the light rules (the Workshop page, Node)', () => {
    const engine = new WorkshopEngine({ random: lehmer(3), groundAt: () => 0 })
    engine.debrisPiece({ p: [0, 1, 0], sp: 0, size: [1.6, 0.06, 1.2], life: 30, mass: 15, material: 'steel' })
    run(engine, { step: () => undefined }, 8)
    const piece = engine.debris.pieces.find((entry) => entry.on)!
    expect(piece.body).toBeNull()
    expect(piece.rest).toBe(true)
    expect(piece.y).toBeCloseTo(0.03, 6)
  })

  it('clearing the pool gives every body back', () => {
    const host = fakeHost()
    const engine = new WorkshopEngine({ random: lehmer(3), groundAt: () => 0 })
    engine.setRigidDebris(host)
    for (let i = 0; i < 3; i++) engine.debrisPiece({ p: [i, 1, 0], sp: 0, size: [0.7, 0.05, 0.7], life: 30, mass: 4 })
    engine.debris.clear()
    expect(host.bodies.every((body) => body.removed)).toBe(true)
    expect(engine.debris.rigidLive).toBe(0)
  })

  it("the recipes hand their big pieces' mass and SDK material to the bodies (the barrel's lid)", () => {
    const host = fakeHost()
    const engine = new WorkshopEngine({ random: lehmer(1), groundAt: () => 0 })
    engine.setRigidDebris(host)
    const view = { position: [0, 1.6, 4] as [number, number, number], forward: (local: readonly number[]) => [local[0] ?? 0, local[1] ?? 0, local[2] ?? 0] as [number, number, number] }
    const player = createEffectPlayer({ engine, effects: WORKSHOP_EFFECTS, view })
    expect(player.play('explosive_barrel', [0, 0, 0], { seed: 4 })).not.toBeNull()
    for (let frame = 0; frame < 600 && !host.bodies.some((body) => body.launch.material === 'steel'); frame++) {
      player.update(1 / 60)
      engine.update(1 / 60)
    }
    const lid = host.bodies.find((body) => body.launch.material === 'steel')
    expect(lid?.launch.mass).toBe(4)
  })
})
