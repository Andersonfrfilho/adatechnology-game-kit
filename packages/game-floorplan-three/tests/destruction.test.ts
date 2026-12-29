import { createDestruction } from '@adatechnology/game-destruction'
import type { MaterialDef } from '@adatechnology/game-destruction'
import type { DestructionEvent } from '@adatechnology/game-contracts'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import type { House } from '../src'
import type { StructureRangeItem } from '../src/destruction/types'
import type { BufferGeometry, InstancedMesh, Material, Mesh, MeshLambertMaterial, Object3D } from 'three'
import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'
import { SOFT_BRICK } from './helpers/soft-brick'

/** What the tests read of a part of the structure. */
/** A breach mask as the shells and units carry it (`userData.breachMask`, `userData.breachCore`). */
type WallMaskData = { data: Uint8Array; w: number; h: number; axes: { along: number; up: number; across: number }; start: number; len: number; y0: number; height: number }
type StageEvent = Extract<DestructionEvent, { type: 'stage' }>
type StructurePiece = { id: string; role: string; aabb: number[]; y0: number; y1: number }

// The third slice: the house bound to the destruction of its structure (a vertex range per piece, brick courses at LOD 0, spalls and the rebar cage
// from the renderer) with a real world of @adatechnology/game-destruction and the real renderer of @adatechnology/game-destruction-three.
function setup(options: { template?: string; seed?: number; onDamage?: (...args: unknown[]) => void; materials?: MaterialDef[] } = {}) {
  const plan = planOf(options.template ?? 'sobrado', options.seed ?? 3)
  const world = createDestruction({ seed: 5, ...(options.materials && { materials: options.materials }) })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house } = houseOf(plan, { destruction: world, destructionRenderer: renderer, onDamage: options.onDamage })
  scene.add(house.group)
  const d = house.destruction
  d.activate()
  const events: DestructionEvent[] = []
  world.on('*', (e: DestructionEvent) => events.push(e))
  const run = (seconds: number): void => { for (let t = 0; t < seconds; t += 0.05) { world.update(0.05); renderer.update(0.05) } }
  /**
   * The middle of a part, or for a wall the point of its masonry nearest its middle: clear of its window gaps (a wall is not laid there, a hit there is a hit on the glass)
   * and of the pillars cast in it, by a quarter of a metre.
   */
  const centre = (id: string): [number, number, number] => {
    const p = house.structure.byId.get(id)!
    const mid: [number, number, number] = [(p.aabb[0] + p.aabb[2]) / 2, (p.y0 + p.y1) / 2, (p.aabb[1] + p.aabb[3]) / 2]
    if (p.role !== 'wall' && p.role !== 'partition') return mid
    const alongU = p.aabb[2] - p.aabb[0] >= p.aabb[3] - p.aabb[1], lo = alongU ? p.aabb[0] : p.aabb[1], hi = alongU ? p.aabb[2] : p.aabb[3], m = alongU ? mid[0] : mid[2]
    const gaps = ((house.structure.openings ?? []) as { kind: string; wall: string; from: number; to: number; y0: number; y1: number }[]).filter((o) => o.kind === 'window' && o.wall === id && mid[1] > o.y0 - 0.25 && mid[1] < o.y1 + 0.25).map((o) => [o.from, o.to])
    const pillars = house.structure.parts.filter((q) => q.role === 'column' && q.aabb[0] <= p.aabb[2] && q.aabb[2] >= p.aabb[0] && q.aabb[1] <= p.aabb[3] && q.aabb[3] >= p.aabb[1]).map((q) => (alongU ? [q.aabb[0], q.aabb[2]] : [q.aabb[1], q.aabb[3]]))
    let best = m
    for (let k = 0, found = false; !found && k < 400; k++) {
      for (const s of [m + k * 0.02, m - k * 0.02]) {
        if (s < lo + 0.3 || s > hi - 0.3 || [...gaps, ...pillars].some(([a, b]) => s > a! - 0.25 && s < b! + 0.25)) continue
        best = s
        found = true
        break
      }
    }
    return alongU ? [best, mid[1], mid[2]] : [mid[0], mid[1], best]
  }
  /** `centre` of a wall drawn along x, on its face toward +z: where a round fired along -z enters it (a mark goes on a drawn face, never inside the wall). */
  const front = (id: string): [number, number, number] => {
    const [x, y] = centre(id)
    return [x, y, house.structure.byId.get(id)!.aabb[3]!]
  }
  return { plan, world, scene, renderer, house, d, events, run, centre, front }
}

/** True when every vertex of the piece's ranges sits on one point (the piece is hidden). */
function hidden(house: House, id: string): boolean {
  const items = house.structure.meshesOf(id).filter((it): it is StructureRangeItem => !!(it.mesh && !it.whole && !it.obj))
  expect(items.length).toBeGreaterThan(0)
  return items.every((it) => {
    const a = it.mesh.geometry.attributes.position.array
    for (let k = it.v0 + 1; k < it.v1; k++) if (a[k * 3] !== a[it.v0 * 3] || a[k * 3 + 1] !== a[it.v0 * 3 + 1] || a[k * 3 + 2] !== a[it.v0 * 3 + 2]) return false
    return true
  })
}

describe('registration in the world', () => {
  it('describes the walls one part each, with the assembly of their masonry', () => {
    const { d, house } = setup()
    const wall = d.spec!.parts.find((p) => p.id === 'wall_0_0')
    expect(wall).toBeTruthy()
    expect(wall!.units).toBeTruthy()
    expect(wall!.breach).toBeTruthy()
    expect(d.spec!.parts.some((p) => /_pier_|_sill_|_lintel_/.test(p.id) && house.structure.byId.has(p.id.replace(/_(pier|sill|lintel|spandrel)_\d+$/, '')))).toBe(false)
  })

  it('gives the water tank what it holds and the gas cylinder what makes it explode, with the thin wall of each', () => {
    const { d } = setup({ template: 'single_storey_a', seed: 1 })
    const tank = d.spec!.parts.find((p) => p.id === 'water_tank')
    const gas = d.spec!.parts.find((p) => /^gas_cylinder/.test(p.id))
    expect(tank!.contains).toEqual({ fluid: 'water', liters: 500 })
    expect(tank!.thickness).toBeLessThan(0.01)
    expect(gas!.contains!.pressurized).toBe(true)
    expect(gas!.explodes!.energy).toBeGreaterThan(0)
    expect(gas!.thickness).toBeLessThan(0.01)
  })

  it('gives the concrete that is drawn (a panel of the slab) the rebar of reinforced concrete', () => {
    const { d } = setup()
    const slab = d.spec!.parts.find((p) => p.id === 'slab_1_p0')
    expect(slab!.reinforcement).toBeTruthy()
    expect(d.spec!.parts.find((p) => p.id === 'roof_a_0' || p.material === 'ceramic')?.reinforcement).toBeUndefined()
  })

  it('registers the house once and the world knows every part', () => {
    const { d, world, house } = setup()
    expect(d.active).toBe(true)
    expect(world.has(d.id!)).toBe(true)
    for (const id of house.structure.byId.keys()) expect(world.part(d.id!, id), id).toBeTruthy()
    d.activate()
    expect(world.has(d.id!)).toBe(true)
  })

  it('binds each part to the vertex range, mesh or group that draws it', () => {
    const { d, house } = setup()
    const ranges = d.ranges()
    const drawn = [...house.structure.byId.keys()].filter((id) => house.structure.meshesOf(id).length)
    expect(Object.keys(ranges).sort()).toEqual(drawn.sort())
    for (const [id, items] of Object.entries(ranges)) {
      for (const bound of items) {
        const item = bound as Partial<Object3D> & { mesh: Mesh; range?: [number, number] }
        if (item.range) {
          expect(item.mesh.isMesh, id).toBe(true)
          expect(item.range[1]).toBeGreaterThan(item.range[0])
          expect(item.range[1]).toBeLessThanOrEqual(item.mesh.geometry.attributes.position.count)
        } else expect(item.isObject3D, id).toBe(true)
      }
    }
  })

  it('leaves the world on dispose', () => {
    const { d, world, house } = setup()
    const id = d.id
    house.dispose()
    expect(world.has(id!)).toBe(false)
  })
})

describe('fracture and reset', () => {
  it('binds the house to the panels the slab is cut into when it has a world, and draws the slab whole when it has none', () => {
    const { house } = setup()
    const panels = [...house.structure.byId.keys()].filter((id) => /^slab_1_p\d+$/.test(id))
    expect(panels.length).toBeGreaterThan(1)
    expect(house.structure.byId.has('slab_1')).toBe(false)
    expect(panels.filter((id) => house.structure.meshesOf(id).length).length).toBeGreaterThan(1)
    for (const id of panels) expect(house.structure.byId.get(id)!.role).toBe('slab')
    const bare = houseOf(planOf('sobrado', 3)).house
    expect(bare.structure.byId.has('slab_1')).toBe(true)
    expect(bare.structure.byId.has('slab_1_p0')).toBe(false)
  })

  it('a slab panel that fractures hides its own tiles and leaves the other panels of the slab', () => {
    const { house, d, world, centre, run, events } = setup()
    const drawn = [...house.structure.byId.keys()].filter((id) => /^slab_1_p\d+$/.test(id) && house.structure.meshesOf(id).some((it) => it.mesh && !it.whole))
    expect(drawn.length).toBeGreaterThan(1)
    const first = drawn[0]!
    const dist = (id: string): number => Math.hypot(...(centre(id).map((v, k) => v - centre(first)[k]) as number[]))
    const other = [...drawn].sort((a, b) => dist(b) - dist(a))[0]!
    expect(hidden(house, first)).toBe(false)
    world.hitPart(d.id!, first, { type: 'explosive', point: centre(first), energy: 5e9, radius: 1, source: 'test' })
    run(1)
    expect(events.some((e) => (e.type === 'fracture' && e.part === first) || (e.type === 'collapse' && e.parts.includes(first)))).toBe(true)
    expect(hidden(house, first)).toBe(true)
    expect(hidden(house, other)).toBe(false)
  })

  it('hides the wall that fractures and puts it back on reset', () => {
    const { house, d, world, centre, run, events } = setup()
    const before = house.structure.meshesOf('wall_0_0').map((it) => it.mesh!.geometry.attributes.position.array.slice(it.v0! * 3, it.v1! * 3))
    expect(hidden(house, 'wall_0_0')).toBe(false)
    world.hitPart(d.id!, 'wall_0_0', { type: 'blunt', point: centre('wall_0_0'), energy: 3e6, radius: 0.35, source: 'test' })
    run(1)
    expect(events.some((e) => e.type === 'fracture' && e.part === 'wall_0_0')).toBe(true)
    expect(hidden(house, 'wall_0_0')).toBe(true)
    d.reset()
    expect(hidden(house, 'wall_0_0')).toBe(false)
    const after = house.structure.meshesOf('wall_0_0').map((it) => it.mesh!.geometry.attributes.position.array.slice(it.v0! * 3, it.v1! * 3))
    expect(after).toEqual(before)
    expect(d.piece('wall_0_0')!.status).toBe('intact')
  })

  it('draws a spall decal where a bullet hits a wall', () => {
    const { d, world, renderer, front, run, events } = setup()
    const decals = renderer.stats().decals
    // a 9 mm round: it scars the plaster but does not knock the brick under it out (a brick that comes out takes its marks with it)
    world.hitPart(d.id!, 'wall_0_0', { type: 'ballistic', point: front('wall_0_0'), direction: [0, 0, -1], energy: 500, caliber: 9 })
    run(0.2)
    expect(events.some((e) => e.type === 'chip')).toBe(false)
    expect(renderer.stats().decals).toBeGreaterThan(decals)
  })

  it('takes the plaster off a 9 mm hit in a ragged patch with the brick under it, and no flat patch or star of cracks', () => {
    const { d, house, world, front, run, events } = setup()
    const at = front('wall_0_0')
    world.hitPart(d.id!, 'wall_0_0', { type: 'ballistic', point: at, direction: [0, 0, -1], energy: 500, caliber: 9 })
    run(0.2)
    const spall = events.find((e: DestructionEvent) => e.type === 'spall' && e.part === 'wall_0_0') as Extract<DestructionEvent, { type: 'spall' }>
    expect(spall).toBeDefined()
    expect(events.some((e: DestructionEvent) => e.type === 'crack' && e.part === 'wall_0_0')).toBe(false)
    const statistics = d.statistics().breached
    expect(statistics.flakes).toBe(1)
    expect(statistics.gone).toBe(0)
    expect(statistics.craters).toBe(0)
    const shell = house.group.getObjectByName('breach-shell') as Mesh<BufferGeometry, MeshLambertMaterial>
    expect(shell.userData.cutAt(new THREE.Vector3(...(spall.point as [number, number, number])))).toBe(true)
    const units = house.group.getObjectByName('breach:wall_0_0') as InstancedMesh<BufferGeometry, MeshLambertMaterial>
    expect(units.count).toBeGreaterThan(0)
    expect(units.material.userData.breachCore.data.some((x: number) => x > 0)).toBe(false)
    // the destruction renderer drew no patch of the coat of its own on the wall (the house cuts its plaster): what lies under the hole is the crater the round
    // knocked out of the brick, a few centimetres across, not the spall's patch: its rim of fresh brick and the hollow in its middle (bugs-rua R34)
    const item = house.structure.meshesOf('wall_0_0').find((it) => it.mesh)
    expect(item!.mesh!.userData.drawnSpalls).toContain('wall_0_0')
    const under = item!.mesh!.children.filter((c) => c.renderOrder === 1)
    expect(under.length).toBeLessThanOrEqual(2)
    for (const crater of under) expect(2 * crater.getWorldScale(new THREE.Vector3()).x).toBeLessThan(Math.min(0.05, 2 * Math.sqrt(spall.area / Math.PI)))
    // the hole sits on the brick laid bare, behind the face of the plaster
    const hole = item!.mesh!.children.find((c) => c.renderOrder === 2)
    expect(hole).toBeDefined()
  })

  it('lays the hole of a round on the brick under the plaster it took off, never in the air in front of it (bugs-rua R34, R35)', () => {
    const { d, house, world, front, run } = setup()
    const at = front('wall_0_0')
    world.hitPart(d.id!, 'wall_0_0', { type: 'ballistic', point: at, direction: [0, 0, -1], energy: 500, caliber: 9 })
    run(0.2)
    const item = house.structure.meshesOf('wall_0_0').find((it) => it.mesh)
    const hole = item!.mesh!.children.find((c) => c.renderOrder === 2)
    expect(hole).toBeDefined()
    const units = house.group.getObjectByName('breach:wall_0_0') as InstancedMesh<BufferGeometry, MeshLambertMaterial>
    units.updateWorldMatrix(true, false)
    const point = hole!.getWorldPosition(new THREE.Vector3())
    const out = new THREE.Vector3(0, 0, 1).applyQuaternion(hole!.getWorldQuaternion(new THREE.Quaternion()))
    // coming in along the hole, the face of the brick under it is the first thing met, a few millimetres behind the hole: not the 15 mm of the plaster that came off
    const hit = new THREE.Raycaster(point.clone().addScaledVector(out, 0.05), out.clone().negate(), 0, 0.2).intersectObject(units)[0]
    expect(hit).toBeDefined()
    expect(hit!.distance - 0.05).toBeGreaterThan(0)
    expect(hit!.distance - 0.05).toBeLessThan(0.005)
  })

  it('takes the marks of a brick that comes out away with it', () => {
    const { d, world, renderer, centre, run, events } = setup({ materials: SOFT_BRICK })
    const decals = renderer.stats().decals
    world.hitPart(d.id!, 'wall_0_0', { type: 'ballistic', point: centre('wall_0_0'), direction: [0, 0, -1], energy: 2e4, caliber: 12 })
    run(0.2)
    expect(events.some((e) => e.type === 'chip')).toBe(true)
    expect(renderer.stats().decals).toBe(decals)
  })

  it('draws the rebar cage of a concrete slab that spalls, as instanced bars', () => {
    const { d, world, renderer, run, events } = setup()
    expect(renderer.rebarCount()).toBe(0)
    world.hitPart(d.id!, 'slab_1_p0', { type: 'explosive', point: d.spec!.parts.find((p) => p.id === 'slab_1_p0')!.position, energy: 4e5, radius: 1.5 })
    run(1)
    expect(events.some((e) => e.type === 'expose')).toBe(true)
    expect(renderer.rebarCount()).toBeGreaterThan(0)
  })

  it('turns the legacy damage of a door into a hit in the world', () => {
    const calls: unknown[][] = []
    const { house, d } = setup({ onDamage: (...args) => calls.push(args) })
    const part = house.parts['door:d0_0']
    expect(part.damageable!.hp).toBeGreaterThan(0)
    house.damage('door:d0_0', null, 'strike', 1e6)
    expect(part.damageable!.hp).toBe(0)
    expect(d.piece('door:d0_0')!.status).toBe('broken')
    expect(calls.length).toBeGreaterThan(0)
  })
})

describe('a wall cut where its units came out, at full detail', () => {
  /** A blunt hit on a wall that reaches stage 2 without fracturing it, read at the moment of the stage event (stage 3 comes in the same step). */
  function breach() {
    const s = setup()
    const seen: { statistics: ReturnType<House['destruction']['statistics']>['breached']; mesh: Object3D | undefined; hidden: boolean; opening: StageEvent['opening'] }[] = []
    s.world.on('stage', (ev: DestructionEvent) => { const e = ev as StageEvent;
      if (e.part === 'wall_0_0' && e.stage === 2) seen.push({ statistics: s.d.statistics().breached, mesh: s.house.group.getObjectByName('breach:wall_0_0'), hidden: hidden(s.house, 'wall_0_0'), opening: e.opening })
    })
    s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'blunt', point: s.centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' })
    s.run(0.5)
    return { ...s, seen }
  }

  it('cuts the wall only where the units came out and keeps the paint of the rest', () => {
    const s = setup()
    let checked = false
    s.world.on('stage', (ev: DestructionEvent) => { const e = ev as StageEvent;
      if (e.part !== 'wall_0_0' || e.stage !== 2) return
      const statistics = s.d.statistics().breached
      expect(statistics.walls).toBe(1)
      expect(statistics.gone).toBeGreaterThan(0)
      expect(hidden(s.house, 'wall_0_0')).toBe(true)
      // the units around the opening, drawn behind the cut
      const units = s.house.group.getObjectByName('breach:wall_0_0') as InstancedMesh<BufferGeometry, MeshLambertMaterial>
      expect(units?.isInstancedMesh).toBe(true)
      expect(units.count).toBe(statistics.units)
      expect(units.count).toBeGreaterThan(0)
      expect(units.instanceColor).toBeTruthy()
      // the wall itself: the same geometry and material as the house drew it, cut by a mask only at the opening
      const shell = s.house.group.getObjectByName('breach-shell') as Mesh<BufferGeometry, MeshLambertMaterial>
      const item = s.house.structure.meshesOf('wall_0_0').find((it) => it.mesh)
      expect(shell.material.type).toBe((item!.mesh!.material as Material).type)
      expect(shell.material.map).toBe((item!.mesh!.material as MeshLambertMaterial).map)
      expect(shell.geometry.attributes.position.count).toBe(item!.v1! - item!.v0!)
      expect(Array.from(shell.geometry.attributes.color.array.slice(0, 3))).toEqual(Array.from(item!.mesh!.geometry.attributes.color.array.slice(item!.v0! * 3, item!.v0! * 3 + 3)))
      const mask = shell.userData.breachMask
      const at = (p: number[]) => {
        const v = s.house.group.worldToLocal(new THREE.Vector3(p[0], p[1], p[2]))
        const i = Math.floor(((mask.axes.along === 0 ? v.x : v.z) - mask.start) / mask.len * mask.w), j = Math.floor((v.y - mask.y0) / mask.height * mask.h)
        return mask.data[j * mask.w + i]
      }
      expect(at(e.opening!.center)).toBe(255)
      const part = s.house.structure.byId.get('wall_0_0')
      const far = mask.axes.along === 0 ? [part!.aabb[0] + 0.05, part!.y0 + 0.05, 0] : [0, part!.y0 + 0.05, part!.aabb[1] + 0.05]
      expect(mask.data[Math.floor((far[1] - mask.y0) / mask.height * mask.h) * mask.w + Math.floor(((mask.axes.along === 0 ? far[0] : far[2]) - mask.start) / mask.len * mask.w)]).toBe(0)
      expect(mask.data.filter((x: number) => x > 0).length).toBeLessThan(mask.data.length / 4)
      checked = true
    })
    s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'blunt', point: s.centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' })
    s.run(0.5)
    expect(checked).toBe(true)
  })

  it('breaks a brick where a rifle round goes through it: a crater cut through the brick, the rest of the brick and the wall around it stay', () => {
    const s = setup({ materials: SOFT_BRICK })
    const at = s.centre('wall_0_0')
    s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'ballistic', point: at, direction: [0, 0, -1], energy: 2100, caliber: 7.62, source: 'test' })
    s.run(0.2)
    const chip = s.events.find((e: DestructionEvent) => e.type === 'chip' && e.part === 'wall_0_0') as Extract<DestructionEvent, { type: 'chip' }>
    expect(chip).toBeDefined()
    expect(Math.max(chip.size[0], chip.size[2])).toBeLessThan(0.15)
    const statistics = s.d.statistics().breached
    expect(statistics.gone).toBe(0)
    expect(statistics.craters).toBe(1)
    const shell = s.house.group.getObjectByName('breach-shell') as Mesh<BufferGeometry, MeshLambertMaterial>
    const mask = shell.userData.breachMask
    const units = s.house.group.getObjectByName('breach:wall_0_0') as InstancedMesh<BufferGeometry, MeshLambertMaterial>
    expect(units.count).toBeGreaterThan(0)
    expect(units.material.side).toBe(THREE.DoubleSide)
    const texel = (m: WallMaskData, p: number[]) => {
      const v = s.house.group.worldToLocal(new THREE.Vector3(p[0], p[1], p[2]))
      return m.data[Math.floor((v.y - m.y0) / m.height * m.h) * m.w + Math.floor(((m.axes.along === 0 ? v.x : v.z) - m.start) / m.len * m.w)]
    }
    // the plaster is off around the crater and the brick is cut through at its centre, a hand away it is whole
    expect(texel(mask, chip.center)).toBe(255)
    const core = units.material.userData.breachCore ?? null
    expect(core).not.toBeNull()
    expect(texel(core, chip.center)).toBe(255)
    const aside = [chip.center[0] + (mask.axes.along === 0 ? 0.2 : 0), chip.center[1], chip.center[2] + (mask.axes.along === 0 ? 0 : 0.2)]
    expect(texel(core, aside)).toBe(0)
    expect(texel(mask, aside)).toBe(0)
    expect(core.data.filter((x: number) => x > 0).length).toBeLessThan(mask.data.filter((x: number) => x > 0).length)
  })

  it('leaves no unit inside the opening', () => {
    const s = setup()
    let checked = false
    s.world.on('stage', (ev: DestructionEvent) => { const e = ev as StageEvent;
      if (e.part !== 'wall_0_0' || e.stage !== 2) return
      const mesh = s.house.group.getObjectByName('breach:wall_0_0') as InstancedMesh<BufferGeometry, MeshLambertMaterial>
      const m = new THREE.Matrix4(); const p = new THREE.Vector3()
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); expect(p.distanceTo(new THREE.Vector3(...(e.opening!.center as [number, number, number])))).toBeGreaterThanOrEqual(e.opening!.radius - 1e-6) }
      checked = true
    })
    s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'blunt', point: s.centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' })
    s.run(0.5)
    expect(checked).toBe(true)
  })

  it('goes back to the box at LOD 1 and 2 and to the cut wall at LOD 0', () => {
    const s = setup()
    s.world.on('stage', (ev: DestructionEvent) => { const e = ev as StageEvent;
      if (e.part !== 'wall_0_0' || e.stage !== 2) return
      const mesh = s.house.group.getObjectByName('breach:wall_0_0') as InstancedMesh<BufferGeometry, MeshLambertMaterial>
      const shell = s.house.group.getObjectByName('breach-shell') as Mesh<BufferGeometry, MeshLambertMaterial>
      expect(mesh.visible).toBe(true)
      expect(shell.visible).toBe(true)
      s.house.setLod(1)
      expect(mesh.visible).toBe(false)
      expect(shell.visible).toBe(false)
      expect(hidden(s.house, 'wall_0_0')).toBe(false)
      s.house.setLod(0)
      expect(mesh.visible).toBe(true)
      expect(shell.visible).toBe(true)
      expect(hidden(s.house, 'wall_0_0')).toBe(true)
    })
    s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'blunt', point: s.centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' })
    s.run(0.5)
  })

  it('keeps the pillars and the bond beam standing where the wall came down, and takes the cut wall away when they come down too', () => {
    const { house, d, events, world, run } = breach()
    // the blow breaches the wall where it lands and breaks the stretch of its beds there, not the beds: the wall comes down once its beds let go all along
    // (the mortar knocked off with a hammer), as the wall of `wallPiece` does
    for (const j of world.state(d.id!)!.joints) if (!j.open && j.id.split('~').includes('wall_0_0')) world.disassemble(d.id!, j.id, 'hammer', 60)
    run(1)
    const wall = house.structure.byId.get('wall_0_0')
    // the concrete pillars that stand in the wall (under its plaster) and the bond beam on it
    const inWall = house.structure.parts.filter((p: StructurePiece) => p.role === 'column' && (p.aabb[0] + p.aabb[2]) / 2 >= wall!.aabb[0] && (p.aabb[0] + p.aabb[2]) / 2 <= wall!.aabb[2] && (p.aabb[1] + p.aabb[3]) / 2 >= wall!.aabb[1] && (p.aabb[1] + p.aabb[3]) / 2 <= wall!.aabb[3])
    expect(inWall.length).toBeGreaterThan(1)
    expect(events.some((e: { type: string; part?: string; parts?: Array<string | { id: string }> }) => (e.type === 'fracture' && e.part === 'wall_0_0') || (e.type === 'collapse' && (e.parts ?? []).some((p) => (typeof p === 'string' ? p : p.id) === 'wall_0_0')))).toBe(true)
    expect(events.some((e: { type: string; part?: string }) => e.type === 'fracture' && inWall.some((p: StructurePiece) => p.id === e.part))).toBe(false)
    const units = house.group.getObjectByName('breach:wall_0_0') as unknown as { count: number } | undefined
    expect(units?.count).toBeGreaterThan(0)
    expect(d.statistics().breached.walls).toBe(1)
    for (const p of house.structure.parts) if (p.id !== 'wall_0_0') d.breach.drop(p.id)
    expect(house.group.getObjectByName('breach:wall_0_0')).toBeUndefined()
    expect(house.group.getObjectByName('breach-shell')).toBeUndefined()
    expect(d.statistics().breached.walls).toBe(0)
  })

  it('draws no courses when the house is at LOD 1', () => {
    const s = setup()
    s.house.setLod(1)
    s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'blunt', point: s.centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' })
    s.run(0.5)
    expect(s.d.statistics().breached.walls).toBe(0)
  })
})

describe('the cost of damage on a house', () => {
  it('a shot and a blow on a wall never make the damage code of the house update the matrices of the whole house', () => {
    const s = setup()
    const sizeOf = (o: Object3D): number => { let n = 0; o.traverse(() => void n++); return n }
    const proto = THREE.Object3D.prototype
    const original = proto.updateMatrixWorld
    let wholeTrees = 0
    proto.updateMatrixWorld = function (this: Object3D, force?: boolean): void {
      // the house's own damage code (the destruction renderer prefits pieces from the tree once per root and frame, apart)
      if (force && sizeOf(this) > 100 && new Error().stack?.includes('game-floorplan-three/src/')) wholeTrees++
      original.call(this, force)
    }
    try {
      s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'ballistic', point: s.centre('wall_0_0'), direction: [0, 0, -1], energy: 2100, caliber: 7.62, source: 'test' })
      s.world.hitPart(s.d.id!, 'wall_0_0', { type: 'blunt', point: s.centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' })
      s.run(0.5)
    } finally {
      proto.updateMatrixWorld = original
    }
    expect(s.events.some((e: DestructionEvent) => e.type === 'chip')).toBe(true)
    expect(wholeTrees).toBe(0)
  })
})
