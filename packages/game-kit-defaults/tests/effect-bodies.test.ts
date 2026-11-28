import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { WorkshopEngine, lehmer } from '@adatechnology/game-vfx'
import type { DebrisSpawn } from '@adatechnology/game-vfx'

import { createEffectRigidDebris } from '../src/world/effect-bodies'

const engine = await createJoltEngine()
const worlds: PhysicsWorld[] = []
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose()
})

const STEP = 1 / 60
const DENSITIES: Readonly<Record<string, number>> = { steel: 7850, rubber: 1100, brick: 1900 }
/** The car explosion's bonnet as `effects/vehicles/boom.ts` throws it. */
const BONNET: DebrisSpawn = { p: [0, 1.3, 0], v: [0.4, 9, -0.3], sp: 0, size: [1.6, 0.06, 1.2], spin: 6, life: 30, bounce: 0.2, mass: 15, material: 'steel' }
const DOOR: DebrisSpawn = { p: [0, 0.9, 0], v: [6, 1, 0], sp: 0, size: [0.06, 0.7, 1.1], spin: 5, life: 30, bounce: 0.2, mass: 20, material: 'steel' }
const PLAYER = { x: 2.2, z: 0, radius: 0.3, bottom: 0, top: 1.75 }

/** A Jolt world with a ground slab at 0 and the player standing as a capsule, the effects lent its bodies. */
function scene(options: { readonly player?: boolean } = {}): { world: PhysicsWorld; effects: WorkshopEngine; run(seconds: number, each?: () => void): void } {
  const world = engine.createWorld(KIT_WORLD)
  worlds.push(world)
  world.createBody({ shape: { kind: 'box', half: [30, 0.5, 30] }, motion: 'static', position: [0, -0.5, 0], user: 0 })
  if (options.player) {
    const halfHeight = (PLAYER.top - PLAYER.bottom) / 2 - PLAYER.radius
    world.createBody({ shape: { kind: 'capsule', halfHeight, radius: PLAYER.radius }, motion: 'static', position: [PLAYER.x, (PLAYER.top + PLAYER.bottom) / 2, PLAYER.z], layer: 'character', user: 0 })
  }
  const effects = new WorkshopEngine({ random: lehmer(5), groundAt: () => 0 })
  effects.setRigidDebris(createEffectRigidDebris({ world, densityOf: (id) => DENSITIES[id] }))
  return {
    world,
    effects,
    run(seconds, each) {
      for (let frame = 0; frame < seconds / STEP; frame++) {
        world.step(STEP)
        effects.debris.update(STEP)
        each?.()
      }
    },
  }
}

/** The world corners of a piece's drawn box, from the pose the effects copied (Euler XYZ, as the renderer draws it). */
function cornersOf(piece: { x: number; y: number; z: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number }): [number, number, number][] {
  const cx = Math.cos(piece.rx), sx = Math.sin(piece.rx), cy = Math.cos(piece.ry), sy = Math.sin(piece.ry), cz = Math.cos(piece.rz), sz = Math.sin(piece.rz)
  const axes = [[cy * cz, sx * sy * cz + cx * sz, sx * sz - cx * sy * cz], [-cy * sz, cx * cz - sx * sy * sz, cx * sy * sz + sx * cz], [sy, -sx * cy, cx * cy]] as const
  const half = [piece.sx / 2, piece.sy / 2, piece.sz / 2]
  const centre = [piece.x, piece.y, piece.z]
  const corners: [number, number, number][] = []
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    const k = [a * half[0]!, b * half[1]!, c * half[2]!]
    corners.push([0, 1, 2].map((w) => centre[w]! + axes[0][w]! * k[0]! + axes[1][w]! * k[1]! + axes[2][w]! * k[2]!) as [number, number, number])
  }
  return corners
}

const lowest = (corners: readonly [number, number, number][]): number => Math.min(...corners.map((corner) => corner[1]))
/** World up component of the piece's thin axis (local y for the bonnet): 1 when it lies flat. */
const flatness = (piece: { rx: number; ry: number; rz: number }): number => Math.abs(Math.cos(piece.rx) * Math.cos(piece.rz) - Math.sin(piece.rx) * Math.sin(piece.ry) * Math.sin(piece.rz))

describe('effect debris as bodies of the world (car explosion pieces in Jolt)', () => {
  it('the bonnet flies, lands flat on the ground (not in it, not over it) and sleeps, never higher than its throw allows', () => {
    const { effects, run } = scene()
    effects.debrisPiece(BONNET)
    const piece = effects.debris.pieces.find((entry) => entry.on)!
    expect(piece.body).not.toBeNull()
    // no rule of the kit gives it energy: its centre never passes the top of its throw (v²/2g), plus the half diagonal it can turn up
    const apex = BONNET.p[1] + BONNET.v![1] ** 2 / (2 * 9.81) + Math.hypot(0.8, 0.03, 0.6)
    let highest = -Infinity
    let deepest = Infinity
    run(10, () => {
      highest = Math.max(highest, piece.y)
      deepest = Math.min(deepest, lowest(cornersOf(piece)))
    })
    expect(highest).toBeLessThanOrEqual(apex)
    expect(deepest).toBeGreaterThan(-0.03)
    expect(piece.rest).toBe(true)
    expect(flatness(piece)).toBeGreaterThan(0.99)
    expect(Math.abs(lowest(cornersOf(piece)))).toBeLessThan(0.02)
  })

  it('a door thrown at the player stops at the body and falls there: no corner of it ever inside the player', () => {
    const { effects, run } = scene({ player: true })
    effects.debrisPiece(DOOR)
    const piece = effects.debris.pieces.find((entry) => entry.on)!
    let inside = 0
    run(6, () => {
      for (const [x, y, z] of cornersOf(piece)) {
        if (y > PLAYER.bottom + 0.05 && y < PLAYER.top - 0.05 && Math.hypot(x - PLAYER.x, z - PLAYER.z) < PLAYER.radius - 0.03) inside++
      }
    })
    expect(inside).toBe(0)
    expect(Math.max(...cornersOf(piece).map((corner) => corner[0]))).toBeLessThan(PLAYER.x)
    expect(piece.rest).toBe(true)
  })

  it('two bonnets dropped on one spot lie one on the other, both flat and asleep, neither inside the other', () => {
    const { effects, run } = scene()
    effects.debrisPiece({ ...BONNET, v: [0, 0, 0], spin: 0.01, p: [0, 0.5, 0] })
    run(2)
    effects.debrisPiece({ ...BONNET, v: [0, 0, 0], spin: 0.01, p: [0.1, 1.2, 0.05] })
    run(4)
    const [under, over] = effects.debris.pieces.filter((entry) => entry.on).sort((a, b) => a.y - b.y)
    expect(under!.rest && over!.rest).toBe(true)
    expect(flatness(under!)).toBeGreaterThan(0.99)
    expect(flatness(over!)).toBeGreaterThan(0.99)
    expect(over!.y - under!.y).toBeGreaterThan(0.06 - 0.01)
    expect(over!.y - under!.y).toBeLessThan(0.06 + 0.02)
  })

  it('a slab of brick named by the recipe is a body of the world where the effects put it', () => {
    const world = engine.createWorld(KIT_WORLD)
    worlds.push(world)
    const port = createEffectRigidDebris({ world, densityOf: (id) => DENSITIES[id] })
    const handle = port.add({ half: [0.4, 0.125, 0.3], mass: undefined, material: 'brick', restitution: 0.1, position: [0, 1, 0], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], spin: [0, 0, 0] })
    const out = new Float64Array(7)
    port.readPose(handle, out, 0)
    expect(out[1]).toBeCloseTo(1, 6)
    expect(port.asleep(handle)).toBe(false)
    port.remove(handle)
  })
})
