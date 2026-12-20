import { createDestruction } from '@adatechnology/game-destruction'
import type { Vec3 } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { createDestructionRenderer } from '@adatechnology/game-destruction-three'

import { houseSolids } from '../src/test-area/blocker-solids'
import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

// The lot's wall is the structure's (`lot_*` parts): the renderer draws those parts, so breaking it is local and nothing of its top is left in the air.

const built = (build = {}, template = 'single_storey_a') => {
  const world = createDestruction({ seed: 3 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house } = houseOf(planOf(template, 1), { destruction: world, destructionRenderer: renderer }, build)
  scene.add(house.group)
  return { world, house, scene, renderer }
}
type House = ReturnType<typeof built>['house']

// (`lot_wall:<id>` is the piece of a fence or of the Visor's wall, not a part of the structure)
const lotParts = (house: House) => house.structure.parts.filter((part) => part.id.startsWith('lot_') && !part.id.includes(':'))
const isDown = (status: string | undefined): boolean => status === 'broken' || status === 'collapsed'
/** The bond beam that rests on a stretch of the lot's wall (their numbering follows the stretches there are). */
const beamOn = ({ parts, supports }: House['structure'], wall: string) =>
  parts.find((part) => part.id.startsWith('lot_bond_beam_') && supports.some((s) => s.part === part.id && s.on === wall))!

type Built = ReturnType<typeof built>
/**
 * A part the blows took down: broken whole, or, a member cast in blocks round its cage (a pillar, a bond beam), cut through where it was struck, what stood on it
 * leaning on its bars from there (`giveAtCut` of game-destruction: a blow takes a member's blocks where it lands, it never strips it whole).
 */
const gaveWay = ({ house, world }: Built, id: string): boolean =>
  isDown(house.destruction.piece(id)?.status) || world.state(house.destruction.id!)!.parts.some((part) => part.id.startsWith(`${id}.cut`))

const run = ({ world, renderer }: Built, frames = 300): void => {
  for (let i = 0; i < frames; i++) {
    world.update(1 / 60)
    renderer.update(1 / 60)
  }
}

/** The highest point drawn over a plan rectangle by anything in the scene (a range collapsed to a point draws nothing). */
function highestOver(scene: THREE.Object3D, rect: readonly number[]): number {
  let highest = -Infinity
  scene.updateMatrixWorld(true)
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
  const area = new THREE.Triangle()
  scene.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    for (let n: THREE.Object3D | null = mesh; n; n = n.parent) if (!n.visible) return
    const positions = mesh.geometry.attributes.position!
    const index = mesh.geometry.index
    const total = index ? index.count : positions.count
    for (let i = 0; i < total; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(positions, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld))
      if (area.set(...corners).getArea() < 1e-8) continue
      for (const at of corners) if (at.x > rect[0]! && at.x < rect[2]! && at.z > rect[1]! && at.z < rect[3]!) highest = Math.max(highest, at.y)
    }
  })
  return highest
}

describe('the lot wall of a house', () => {
  it('draws every part of the structure wall, and none when the game has its own wall or the plan is the Visor', () => {
    const { house } = built()
    const parts = lotParts(house)
    expect(parts.length).toBeGreaterThan(40)
    expect(parts.filter((part) => house.structure.meshesOf(part.id).length === 0 && !/^lot_column_/.test(part.id)).map((part) => part.id)).toEqual([])
    expect(lotParts(built({ noPerimeter: true }).house)).toEqual([])
    expect(lotParts(built({ gutters: 'visor', eave: 'visor', wallCorners: 'visor', ceilings: 'visor' }).house)).toEqual([])
  })

  it('stands whole when nothing hits it', () => {
    const all = built()
    const { world, house } = all
    house.destruction.activate()
    run(all)
    const state = new Map(world.state(house.destruction.id!)!.parts.map((p) => [p.id, p]))
    const tops = house.structure.parts.filter((p) => p.id.startsWith('lot_top:'))
    expect(tops.length).toBeGreaterThan(5)
    expect(house.structure.unheld.filter((id) => id.startsWith('lot_'))).toEqual([])
    expect([...lotParts(house)].filter((p) => state.get(p.id)?.status !== 'intact').map((p) => p.id)).toEqual([])
  })

  it('keeps the wall farther than 4 m from a blast by the gate standing', () => {
    const all = built()
    const { world, house } = all
    house.destruction.activate()
    const at: Vec3 = [9, 0.5, -6.6]
    world.explode(at, 20e6, 8, 'test')
    run(all)
    const state = new Map(world.state(house.destruction.id!)!.parts.map((p) => [p.id, p]))
    const far = lotParts(house).filter((p) => {
      const du = Math.max(0, p.aabb[0] - at[0], at[0] - p.aabb[2]), dv = Math.max(0, p.aabb[1] - at[2], at[2] - p.aabb[3])
      return Math.hypot(du, dv) > 4
    })
    expect(far.length).toBeGreaterThan(10)
    expect(far.filter((p) => isDown(state.get(p.id)?.status)).map((p) => p.id)).toEqual([])
  })

  it('takes its coping and top down with a broken stretch, its bond beam and pillars', () => {
    const all = built()
    const { house, scene } = all
    house.destruction.activate()
    run(all, 2)
    // the back wall: wire on top, between its corners
    const wall = house.structure.parts.find((p) => p.id === 'lot_wall_m3')!
    const rect = [wall.aabb[0] + 1, wall.aabb[1] - 0.4, wall.aabb[0] + 8, wall.aabb[3] + 0.4]
    expect(highestOver(scene, rect)).toBeGreaterThan(2.3)
    const pillars = house.structure.parts.filter((p) => p.id.startsWith('lot_column_') && p.aabb[2] > rect[0]! - 1 && p.aabb[0] < rect[2]! + 1 && p.aabb[1] > 16).map((p) => p.id)
    for (const id of ['lot_wall_m3', beamOn(house.structure, 'lot_wall_m3').id, ...pillars]) {
      const part = house.structure.byId.get(id)!
      const at = { x: (part.aabb[0] + part.aabb[2]) / 2, y: (part.y0 + part.y1) / 2, z: (part.aabb[1] + part.aabb[3]) / 2 }
      for (let blow = 0; blow < 40 && !gaveWay(all, id); blow++) house.destruction.strike(id, at, 'strike', 1e9, { hpMax: 1 })
      expect(gaveWay(all, id), id).toBe(true)
    }
    run(all, 600)
    // the coping, the wire and its posts came down: nothing is left where the wall's top was
    expect(highestOver(scene, rect)).toBeLessThan(1.62)
  })

  it('drops what stands on its coping when only the coping breaks', () => {
    const all = built()
    const { house } = all
    house.destruction.activate()
    run(all, 2)
    const beam = beamOn(house.structure, 'lot_wall_m3')
    const coping = `lot_coping:${beam.id}`
    const tops = house.structure.parts.filter((part) => part.id.startsWith('lot_top:lot_wall_m3:')).map((part) => part.id)
    expect(tops.length).toBeGreaterThan(0)
    // chipped from end to end: a single point only knocks the chips off round it
    for (let blow = 0; blow < 200 && !isDown(house.destruction.piece(coping)?.status); blow++) {
      const x = beam.aabb[0] + 0.1 + ((blow * 0.25) % (beam.aabb[2] - beam.aabb[0] - 0.2))
      house.destruction.strike(coping, { x, y: beam.y1 + 0.02, z: (beam.aabb[1] + beam.aabb[3]) / 2 }, 'strike', 1e9, { hpMax: 1 })
    }
    expect(isDown(house.destruction.piece(coping)?.status)).toBe(true)
    run(all, 600)
    expect(isDown(house.destruction.piece(beam.id)?.status)).toBe(false)
    // what came loose is an object of its own, falling: none of it is still held in the house
    const inHouse = all.world.state(house.destruction.id!)!.parts.filter((part) => tops.includes(part.id) && !isDown(part.status))
    expect(inHouse.map((part) => part.id)).toEqual([])
  })

  it('is met by a bullet through its wire and its shards', () => {
    const all = built()
    const { world, house } = all
    house.destruction.activate()
    run(all, 2)
    const back = house.structure.parts.find((p) => p.id === 'lot_wall_m3')!
    const front = house.structure.parts.find((p) => p.id === 'lot_wall_m1')!
    const hit = (part: typeof back, y: number, fromZ: number, towards: number) => world.raycast([(part.aabb[0] + part.aabb[2]) / 2 + 0.3, y, fromZ], [0, 0, towards], 1.5)
    expect(hit(back, 2.1, back.aabb[3] + 0.8, -1)).toBeTruthy()
    expect(hit(front, 1.87, front.aabb[1] - 0.8, 1)).toBeTruthy()
  })

  it('does not throw a broken pillar up out of its ground beam', () => {
    const all = built()
    const { house, scene } = all
    house.destruction.activate()
    run(all, 2)
    const pillar = house.structure.parts.find((p) => p.id === 'lot_column_wall_0_1')!
    const centre = [(pillar.aabb[0] + pillar.aabb[2]) / 2, (pillar.aabb[1] + pillar.aabb[3]) / 2]
    const before = new Set(scene.children)
    for (const id of ['lot_wall_m1', beamOn(house.structure, 'lot_wall_m1').id, pillar.id]) {
      const part = house.structure.byId.get(id)!
      for (let blow = 0; blow < 60 && !gaveWay(all, id); blow++) house.destruction.strike(id, { x: Math.min(Math.max(centre[0]!, part.aabb[0]), part.aabb[2]), y: (part.y0 + part.y1) / 2, z: centre[1]! }, 'strike', 1e9, { hpMax: 1 })
      expect(gaveWay(all, id), id).toBe(true)
    }
    let highest = 0
    const box = new THREE.Box3()
    for (let frame = 0; frame < 240; frame++) {
      run(all, 1)
      for (const child of scene.children) {
        if (before.has(child) || !child.visible) continue
        box.setFromObject(child)
        if (!box.isEmpty()) highest = Math.max(highest, (box.min.y + box.max.y) / 2)
      }
    }
    // what came loose never goes higher than it stood: nothing is pushed up out of the beam it was cast in
    expect(highest).toBeGreaterThan(0)
    expect(highest).toBeLessThan(pillar.y1 + 0.5)
  })
})

/** What each gate hangs on: break one pillar at a time and see which leaf comes down with it. */
describe('the gates of a lot, pillar by pillar', () => {
  it.each(['single_storey_a', 'townhouse', 'market'])('%s: a leaf falls with what holds it, and only with that', (template) => {
    const plan = planOf(template, 1)
    const holds = (gate: NonNullable<typeof plan.lot>['gates'][number]) => built({}, template).house.structure.supports.filter((s) => s.part === `ix:gate:${gate.id}`)
    for (const gate of plan.lot!.gates) {
      const supports = holds(gate)
      for (const side of ['a', 'b'] as const) {
        const all = built({}, template)
        const { house } = all
        house.destruction.activate()
        run(all, 2)
        const u = gate.u + (side === 'a' ? -1 : 1) * (gate.width / 2 + 0.01)
        const pillar = house.structure.parts.find((p) => p.id.startsWith('lot_column_gate_') && u > p.aabb[0] && u < p.aabb[2] && gate.v > p.aabb[1] && gate.v < p.aabb[3])!
        const needed = supports.some((s) => s.on === pillar.id)
        const at = { x: (pillar.aabb[0] + pillar.aabb[2]) / 2, y: 0.5, z: gate.v }
        // what a walking body is stopped at: the shut leaf, and the opener's column on each pillar of a tilt-up gate
        house.parts[`ix:gate:${gate.id}`]!.opens(0)
        const stops = (type: string, piece: string): boolean => {
          const keys = new Set(houseSolids(THREE, house, true).map((solid) => solid.key))
          return house.colliders.some((collider, index) => collider.type === type && (collider as { piece?: string }).piece === piece && keys.has(`${type}:${index}`))
        }
        expect(stops('gate', `ix:gate:${gate.id}`)).toBe(true)
        expect(stops('gate_opener', pillar.id)).toBe(gate.model === 'tilting')
        for (let blow = 0; blow < 60 && !gaveWay(all, pillar.id); blow++) house.destruction.strike(pillar.id, at, 'strike', 1e9, { hpMax: 1 })
        expect(gaveWay(all, pillar.id), pillar.id).toBe(true)
        run(all, 300)
        // (a leaf that came loose is an object of its own, falling: it is no longer a part of the house)
        const held = all.world.state(house.destruction.id!)!.parts.some((part) => part.id === `ix:gate:${gate.id}` && !isDown(part.status))
        expect(!held, `${gate.model} ${gate.id} without its pillar ${side}`).toBe(needed)
        // nothing invisible collides: what fell with the pillar stops nobody
        expect(stops('gate', `ix:gate:${gate.id}`), `shut ${gate.id} without ${side}`).toBe(!needed)
        expect(stops('gate_opener', pillar.id), `opener of ${gate.id} without ${side}`).toBe(false)
      }
      // a swing leaf needs its hinges, a tilt-up one both axles, a sliding one its track and its guide
      expect(supports.map((s) => s.required).filter(Boolean)).toHaveLength(gate.model === 'pedestrian' ? 1 : 2)
    }
  })
})
