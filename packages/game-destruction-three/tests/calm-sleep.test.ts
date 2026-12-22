import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { describe, expect, it } from 'vitest'

import { CalmSleep, terrainNormal } from '../src/calm'
import type { CalmHost } from '../src/calm'
import type { PieceBody } from '../src/internal'
import { PieceSystem } from '../src/pieces'

/**
 * The rule that puts a piece to sleep after 2 s in place (`CalmSleep`) is a net under the engine's own sleep: it must not put to sleep what is not at rest (§12).
 */
const piece = (over: Partial<PieceBody> = {}): PieceBody => {
  const root = new THREE.Object3D()
  return { root, halfExtents: [0.5, 0.05, 0.5], sleeping: false, held: false, debris: false, onGround: true, tipping: null, gaining: false, calm: 0, calmAt: null, balancing: false, ...over } as unknown as PieceBody
}
const host = (over: Partial<CalmHost> = {}): CalmHost => ({ cell: 0.5, centre: (b) => b.root.position, rests: () => true, steep: () => false, surfaces: () => [], ...over })
const run = (calm: CalmSleep, list: PieceBody[], h: CalmHost, seconds: number): readonly PieceBody[] => {
  let out: readonly PieceBody[] = []
  for (let t = 0; t <= seconds + 1e-9; t += 1 / 60) out = calm.step(list, t, h)
  return out
}

describe('CalmSleep', () => {
  it('a piece that stays in place for 2 s with something under it sleeps; before that, no', () => {
    const b = piece()
    expect(run(new CalmSleep(), [b], host(), 1.5)).toEqual([])
    expect(run(new CalmSleep(), [b], host(), 2.5)).toEqual([b])
  })

  it('does not sleep on a slope it would slide down, on nothing, tipping or starting to fall', () => {
    for (const [name, b, h] of [
      ['a slope', piece(), host({ steep: () => true })],
      ['nothing under it (against a wall)', piece(), host({ rests: () => false })],
      ['tipping', piece({ tipping: { x: 1, z: 0, seconds: 0.1 } }), host()],
      ['starting to fall', piece({ gaining: true }), host()],
      ['off the ground', piece({ onGround: false }), host()],
      ['held', piece({ held: true }), host()],
    ] as const) expect(run(new CalmSleep(), [b], h, 4), name).toEqual([])
  })

  it('a piece creeping 1 cm a second is not in place: it does not sleep', () => {
    const b = piece()
    const calm = new CalmSleep()
    let out: readonly PieceBody[] = []
    for (let t = 0; t <= 6; t += 1 / 60) {
      b.root.position.x = 0.01 * t
      out = calm.step([b], t, host())
    }
    expect(out).toEqual([])
  })

  it('sleeps only together with the pieces awake around it', () => {
    const a = piece()
    const moving = piece()
    const around = host({ surfaces: () => [{ body: moving, c: [0, 0, 0], r: 1 }] })
    const calm = new CalmSleep()
    let out: readonly PieceBody[] = []
    for (let t = 0; t <= 4; t += 1 / 60) {
      moving.root.position.x = t
      out = calm.step([a, moving], t, around)
    }
    expect(out).toEqual([])
    expect(run(new CalmSleep(), [a, moving], around, 3)).toEqual([a, moving])
  })

  it('the terrain normal leans with the slope', () => {
    const n = terrainNormal((x) => x, 3, 3, [0, 0, 0])
    expect(n[0]).toBeCloseTo(-Math.SQRT1_2, 3)
    expect(n[1]).toBeCloseTo(Math.SQRT1_2, 3)
  })
})

const labOf = async (groundAt: (x: number, z: number) => number, options: { calmSleep?: boolean } = {}) => {
  const engine = await createJoltEngine()
  // the engine never sleeps by itself here: what sleeps is the kit's rule
  const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 1e6, sleepSpeed: 0.08 })
  const system = new PieceSystem(THREE, { groundAt, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world, ...options })
  const step = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) system.update(1 / 60)
  }
  return { world, system, step }
}

describe('CalmSleep in the piece system', () => {
  it('a slab lying on the ground sleeps after 2 s; with the rule off it never does', async () => {
    for (const calmSleep of [true, false]) {
      const { world, system, step } = await labOf(() => 0, { calmSleep })
      const root = new THREE.Object3D()
      root.position.set(0, 0.05, 0)
      const slab = system.create('slab', root, [0.5, 0.05, 0.5], new THREE.Vector3(), 10)
      step(5)
      expect(slab.sleeping).toBe(calmSleep)
      world.dispose()
    }
  })

  it('a piece on the ground of a slope steeper than its friction holds is on a steep support; on the flat it is not', async () => {
    const slope = Math.atan(1)
    for (const [ground, steep] of [[(x: number) => x, true], [() => 0, false]] as const) {
      const { world, system } = await labOf(ground)
      const root = new THREE.Object3D()
      root.position.set(0, 0.05 / Math.cos(slope), 0)
      if (steep) root.rotation.z = slope
      const b = system.create('slab', root, [0.5, 0.05, 0.5], new THREE.Vector3(), 10)
      b.friction = { static: 0.1, dynamic: 0.1 }
      const host = (system as unknown as { calmHost: CalmHost }).calmHost
      expect(host.steep(b)).toBe(steep)
      world.dispose()
    }
  })

  it('what slept wakes when what it lay on is taken away', async () => {
    const { world, system, step } = await labOf(() => 0)
    const low = new THREE.Object3D()
    low.position.set(0, 0.05, 0)
    system.create('low', low, [0.5, 0.05, 0.5], new THREE.Vector3(), 10)
    const high = new THREE.Object3D()
    high.position.set(0, 0.2, 0)
    const top = system.create('high', high, [0.2, 0.05, 0.2], new THREE.Vector3(), 2)
    step(6)
    expect(top.sleeping).toBe(true)
    const was = high.position.y
    system.remove('low')
    step(2)
    expect(top.sleeping).toBe(false)
    expect(high.position.y).toBeLessThan(was - 0.03)
    world.dispose()
  })
})
