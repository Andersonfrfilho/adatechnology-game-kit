import { createDestruction } from '@adatechnology/game-destruction'
import type { Vec3 } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { houseOf, planOf } from './helpers/houses'

/** An M67 as the room's arsenal gives it: 200 kJ, 0.24 kg of TNT, a steel casing of 1000 fragments; felt 15 m out. */
const M67 = { energy: 200000, radius: 15, options: { charge: { tnt: 0.24, casing: { mass: 0.19, material: 'steel', fragments: 1000, chargeMass: 0.18, gurneyVelocity: 2700 } } } }
/** Metres a piece of the roof's timber that rests on no other timber may be from what holds it: it lies on it. */
const TOUCH = 0.3

type House = ReturnType<typeof houseOf>['house']
type Part = House['structure']['parts'][number]

const staged = (world: ReturnType<typeof createDestruction>): House => houseOf(planOf('townhouse', 1), { destruction: world }, { constructionStages: true }).house
const isTimber = (id: string): boolean => /^roof_(timber|batten):/.test(id)
const gapBetween = (a: Part, b: Part): number => Math.hypot(Math.max(0, b.aabb[0] - a.aabb[2], a.aabb[0] - b.aabb[2]), Math.max(0, b.y0 - a.y1, a.y0 - b.y1), Math.max(0, b.aabb[1] - a.aabb[3], a.aabb[1] - b.aabb[3]))

/** The middle of the tiles of side a of the roof, in the house's space: a charge laid on them. */
const chargeOnTiles = (house: House): Vec3 => {
  const tiles = house.structure.parts.filter((p) => p.role === 'roof' && p.id.startsWith('roof_a_'))
  const u = (Math.min(...tiles.map((p) => p.aabb[0])) + Math.max(...tiles.map((p) => p.aabb[2]))) / 2
  const v = (Math.min(...tiles.map((p) => p.aabb[1])) + Math.max(...tiles.map((p) => p.aabb[3]))) / 2
  return [u, (tiles[0]!.y0 + tiles[0]!.y1) / 2 + 0.15, v]
}

describe('a grenade on the tiles of a house', () => {
  it('breaks a hole about its reach: the tiles within it come down and the rest of the roof stays on its frame', () => {
    const world = createDestruction({ seed: 3 })
    const house = staged(world)
    const d = house.destruction
    d.activate()
    const at = chargeOnTiles(house)
    world.explode(at, M67.energy, M67.radius, 'test', M67.options as never)
    for (let i = 0; i < 300; i++) world.update(1 / 60)
    const state = new Map(world.state(d.id!)!.parts.map((p) => [p.id, p]))
    const tiles = house.structure.parts.filter((p) => p.role === 'roof')
    const down = tiles.filter((p) => state.get(p.id)?.status === 'broken' || state.get(p.id)?.status === 'collapsed')
    // the farthest corner of what came down, in plan, from the charge
    const reach = (p: Part): number => Math.max(...[[p.aabb[0], p.aabb[1]], [p.aabb[0], p.aabb[3]], [p.aabb[2], p.aabb[1]], [p.aabb[2], p.aabb[3]]].map(([u, v]) => Math.hypot(u! - at[0], v! - at[2])))
    expect(down.length).toBeGreaterThanOrEqual(4)
    expect(Math.max(...down.map(reach))).toBeLessThan(2)
    expect(down.length / tiles.length).toBeLessThan(0.1)
    // the frame under the roof is still up: no rafter or truss came down
    const frames = house.structure.parts.filter((p) => /^(rafter|truss)_/.test(p.id))
    expect(frames.filter((p) => state.get(p.id)?.status === 'collapsed').map((p) => p.id)).toEqual([])
  })

  it('splinters the timber it reaches, and lets go what it cut off from everything it rested on', () => {
    const world = createDestruction({ seed: 3 })
    const house = staged(world)
    const d = house.destruction
    d.activate()
    const at = chargeOnTiles(house)
    world.explode(at, M67.energy, M67.radius, 'test', M67.options as never)
    for (let i = 0; i < 300; i++) world.update(1 / 60)
    const snapshot = world.state(d.id!)!
    const state = new Map(snapshot.parts.map((p) => [p.id, p]))
    const timber = house.structure.parts.filter((p) => isTimber(p.id))
    const near = timber.filter((p) => gapBetween(p, { ...p, aabb: [at[0], at[2], at[0], at[2]], y0: at[1], y1: at[1] }) < 0.5)
    expect(near.length).toBeGreaterThan(3)
    expect(near.filter((p) => state.get(p.id)?.status === 'broken').length).toBeGreaterThan(0)
    // a stretch the blast cut off from all it rested on is let go (all its joints open: the house drops it as a loose piece), never left standing on nothing
    const joints = snapshot.joints
    const cutOff = timber.filter((p) => {
      const mine = joints.filter((j) => j.a === p.id || j.b === p.id)
      return state.get(p.id)?.status !== 'broken' && mine.length > 0 && mine.every((j) => { const other = j.a === p.id ? j.b : j.a; return j.open || state.get(other)?.status === 'broken' })
    })
    for (const p of cutOff) expect(joints.filter((j) => (j.a === p.id || j.b === p.id) && !j.open), p.id).toEqual([])
  })
})

describe('the timber of a roof frame', () => {
  it('is held by what it rests on: a batten by its rafters, a rafter by its purlins, a purlin by its posts; never by a wall metres away', () => {
    const world = createDestruction({ seed: 3 })
    const house = staged(world)
    const parts = new Map(house.structure.parts.map((p) => [p.id, p]))
    const timber = house.structure.parts.filter((p) => isTimber(p.id))
    expect(timber.length).toBeGreaterThan(300)
    const far: string[] = []
    for (const p of timber) {
      for (const s of house.structure.supports) {
        if (s.part !== p.id || s.on === 'ground') continue
        const on = parts.get(s.on)
        if (on && gapBetween(p, on) > TOUCH) far.push(`${p.id} on ${s.on} (${gapBetween(p, on).toFixed(2)} m)`)
      }
    }
    expect(far).toEqual([])
    // a batten rests on rafters, a rafter on purlins: the frame carries itself down to the posts on the slab
    const restsOnTimber = (kind: string): number => timber.filter((p) => (p.tags as string[] | undefined)?.[1] === kind && house.structure.supports.some((s) => s.part === p.id && s.joint === 'nail' && isTimber(s.on))).length
    const ofKind = (kind: string): number => timber.filter((p) => (p.tags as string[] | undefined)?.[1] === kind).length
    expect(restsOnTimber('batten') / ofKind('batten')).toBeGreaterThan(0.9)
    expect(restsOnTimber('rafter') / ofKind('rafter')).toBeGreaterThan(0.8)
  })
})
