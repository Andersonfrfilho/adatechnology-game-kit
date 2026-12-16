import { createDestruction } from '@adatechnology/game-destruction'
import { engine } from '@adatechnology/game-floorplan'
import type { Vec3 } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { houseOf, planOf, THREE } from './helpers/houses'

/** An M67 as the room's arsenal gives it: 200 kJ, 0.24 kg of TNT, a steel casing of 1000 fragments; felt 15 m out. */
const M67 = { energy: 200000, radius: 15, options: { charge: { tnt: 0.24, casing: { mass: 0.19, material: 'steel', fragments: 1000, chargeMass: 0.18, gurneyVelocity: 2700 } } } }
/** Metres a piece of the roof's timber that rests on no other timber may be from what holds it: it lies on it. */
const TOUCH = 0.3

type House = ReturnType<typeof houseOf>['house']
type Part = House['structure']['parts'][number]

const staged = (world: ReturnType<typeof createDestruction>): House => houseOf(planOf('townhouse', 1), { destruction: world }, { constructionStages: true }).house
const isTimber = (id: string): boolean => /^roof_(timber|batten):/.test(id)
const gapBetween = (a: Part, b: Part): number => Math.hypot(Math.max(0, b.aabb[0] - a.aabb[2], a.aabb[0] - b.aabb[2]), Math.max(0, b.y0 - a.y1, a.y0 - b.y1), Math.max(0, b.aabb[1] - a.aabb[3], a.aabb[1] - b.aabb[3]))

/**
 * The middle of side a of the roof in plan, in the house's space: a charge laid on the tiles drawn there, met by a ray from above. A patch's `y0`/`y1`
 * are those of its own row up the slope, so the eave row's height over the middle of the slope is under the roof.
 */
const chargeOnTiles = (house: House): Vec3 => {
  const tiles = house.structure.parts.filter((p) => p.role === 'roof' && p.id.startsWith('roof_a_'))
  const u = (Math.min(...tiles.map((p) => p.aabb[0])) + Math.max(...tiles.map((p) => p.aabb[2]))) / 2
  const v = (Math.min(...tiles.map((p) => p.aabb[1])) + Math.max(...tiles.map((p) => p.aabb[3]))) / 2
  return [u, drawnRoofAt(house, meshesOf(house), u, v)!.y + 0.15, v]
}

/** The same point of side a in plan, laid on the drawn timber there: on the highest log of the frame under it (the battens under the tiles). */
const chargeOnTimber = (house: House): Vec3 => {
  const [u, , v] = chargeOnTiles(house)
  const under = house.structure.parts.filter((p) => isTimber(p.id) && p.aabb[0] <= u && u <= p.aabb[2] && p.aabb[1] <= v && v <= p.aabb[3])
  return [u, Math.max(...under.map((p) => p.y1)) + 0.15, v]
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
    const at = chargeOnTimber(house)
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

/** A PG-7V as the diagnosis of 2026-12-12 fired it: 200 kJ, 0.45 kg of TNT, no casing; felt 15 m out. */
const PG7V = { energy: 200000, radius: 15, options: { charge: { tnt: 0.45 } } }
/** A patch of tiles cut from a slope (`roof[_annex]_{a|b}_{bay}_{row}`). */
const PATCH = /^roof(_.+)?_[ab]_\d+_\d+$/
/** Metres a ray straight down may meet the destruction world off the tiles the house draws (the curve of the tiles is 6 to 7 cm). */
const ON_TILES = 0.1
/** Metres a patch's slab may be thick: the covering (colonial tiles 7 cm) and a little; a box any thicker holds air. */
const SLAB_MAX = 0.1

/** Where a ray straight down meets the tiles the house draws at (x, z), with the patch they belong to; null where no roof is drawn. */
const drawnRoofAt = (house: House, meshes: readonly THREE.Object3D[], x: number, z: number): { y: number; id: string } | null => {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0))
  for (const hit of ray.intersectObjects(meshes as THREE.Object3D[], false)) {
    const id = house.structure.pieceId(hit.object, hit.faceIndex)
    if (!id) continue
    // something drawn over the tiles there (a wire dropping to the eave) is met first, rightly
    return house.structure.byId.get(id)?.role === 'roof' ? { y: hit.point.y, id } : null
  }
  return null
}
/** How far the drawn tiles over a patch depart from one plane (a hip or a valley crossing it): a slab of tiles is one plane, so its top stands this much off the crease. */
const drawnFold = (house: House, meshes: readonly THREE.Object3D[], p: Part): number => {
  const points: [number, number, number][] = []
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) {
    const x = p.aabb[0] + 0.02 + ((p.aabb[2] - p.aabb[0] - 0.04) * i) / 4, z = p.aabb[1] + 0.02 + ((p.aabb[3] - p.aabb[1] - 0.04) * k) / 4
    const at = drawnRoofAt(house, meshes, x, z)
    if (at) points.push([x, at.y, z])
  }
  if (points.length < 4) return 0
  // least squares plane through the drawn points, and the spread of the points about it
  const n = points.length, mx = points.reduce((t, q) => t + q[0], 0) / n, mz = points.reduce((t, q) => t + q[2], 0) / n, my = points.reduce((t, q) => t + q[1], 0) / n
  let sxx = 0, sxz = 0, szz = 0, sxy = 0, szy = 0
  for (const [x, y, z] of points) { sxx += (x - mx) ** 2; sxz += (x - mx) * (z - mz); szz += (z - mz) ** 2; sxy += (x - mx) * (y - my); szy += (z - mz) * (y - my) }
  const det = sxx * szz - sxz * sxz, a = det > 1e-12 ? (sxy * szz - szy * sxz) / det : 0, b = det > 1e-12 ? (szy * sxx - sxy * sxz) / det : 0
  const residuals = points.map(([x, y, z]) => y - (my + a * (x - mx) + b * (z - mz)))
  return Math.max(...residuals) - Math.min(...residuals)
}
const meshesOf = (house: House): THREE.Object3D[] => {
  const out: THREE.Object3D[] = []
  house.group.updateMatrixWorld(true)
  house.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o) })
  return out
}

/**
 * Known debt, it only shrinks: where a ray down meets the box of another part over the drawn tiles (counted per template, both seeds). Patches of the structure's
 * roof over a plan where the house draws another cover (a lower storey's): the structure roofs the bounding box of the top storey with one gable while the house
 * draws a cover per maximal rectangle, so they draw no tiles of their own there and keep the structure's slope. The box of the water tank's castle roof, of a
 * service drop's wire and of a ceiling slab drawn under the roof's tiles.
 */
const IN_THE_WAY_DEBT: Record<string, number> = { high_end_contemporary: 14, mansion: 56, supermarket: 2, drugstore: 2, gun_shop: 2, school: 2 }

// a tower (5 floors and up) is the same storey again: left out for the time it takes
const roofTemplates = (): string[] => {
  planOf('single_storey_a', 1)
  return (engine.listTemplates() as unknown as readonly { id: string; floorRange?: readonly number[] }[]).filter((t) => (t.floorRange?.[0] ?? 1) < 5).map((t) => t.id)
}

describe('a ray straight down meets the roof on the tiles the house draws (every house of the catalogue, a gable and a hipped seed)', () => {
  for (const template of roofTemplates()) {
    it(template, () => {
      const off: string[] = [], inTheWay: string[] = [], thick: string[] = []
      for (const seed of [1, 2]) {
        const world = createDestruction({ seed: 3 })
        const { house } = houseOf(planOf(template, seed), { destruction: world }, { quality: 'game', terrain: false })
        house.destruction.activate()
        const meshes = meshesOf(house)
        // in the world the house registers, each patch is a slab of tiles: as thin as its covering, never a box holding the air under a fold of the roof (§12)
        // (with the patches of a patch's tiles on another plane, `<id>_p<k>`)
        for (const part of house.destruction.spec!.parts.filter((sp) => PATCH.test(sp.id) || PATCH.test(sp.id.replace(/_p\d+$/, '')))) {
          const size = part.shape.kind === 'box' ? part.shape.size : part.shape.kind === 'prism' ? [part.shape.height] : [Infinity]
          if (Math.min(...size) > SLAB_MAX) thick.push(`seed ${seed} ${part.id}: ${Math.min(...size).toFixed(2)} m`)
        }
        for (const p of house.structure.parts.filter((part) => part.role === 'roof' && PATCH.test(part.id))) {
          const x = (p.aabb[0] + p.aabb[2]) / 2, z = (p.aabb[1] + p.aabb[3]) / 2
          const drawn = drawnRoofAt(house, meshes, x, z)
          if (!drawn) continue
          const hit = world.raycast([x, 100, z], [0, -1, 0], 200, { body: true })
          const gap = hit ? hit.point[1] - drawn.y : Infinity
          if (Math.abs(gap) <= ON_TILES) continue
          const line = `seed ${seed} ${p.id}: ${hit ? `${hit.part} at ${hit.point[1].toFixed(2)}` : 'nothing'}, tiles of ${drawn.id} at ${drawn.y.toFixed(2)}`
          // a patch whose own tiles are drawn there lies on them (up to the crease of a hip crossing it); a box of anything else met over them is the debt below
          if (drawn.id !== p.id || (hit && hit.part !== p.id && gap > 0)) inTheWay.push(line)
          else if (Math.abs(gap) > ON_TILES + drawnFold(house, meshes, p)) off.push(line)
        }
        house.dispose()
      }
      expect(thick).toEqual([])
      expect(off).toEqual([])
      expect(inTheWay.length).toBeLessThanOrEqual(IN_THE_WAY_DEBT[template] ?? 0)
    }, 600000)
  }
})

describe('a PG-7V on the tiles', () => {
  for (const [template, seed] of [['single_storey_a', 1], ['single_storey_a', 2], ['townhouse', 1]] as const) {
    it(`${template}, seed ${seed}: where a ray down meets the roof, it breaks the tiles within its reach and leaves the rest of the roof on its frame`, () => {
      const world = createDestruction({ seed: 3 })
      const { house } = houseOf(planOf(template, seed), { destruction: world }, { constructionStages: true })
      const d = house.destruction
      d.activate()
      const tiles = house.structure.parts.filter((p) => p.role === 'roof' && PATCH.test(p.id))
      // on the patch half way up side a, in the middle of the eave (between two rafters): the rocket goes off where a ray down meets the roof, as a
      // projectile does (game-test-room explosives)
      const side = tiles.filter((p) => p.id.startsWith('roof_a_'))
      const mid = [(Math.min(...side.map((p) => p.aabb[0])) + Math.max(...side.map((p) => p.aabb[2]))) / 2, (Math.min(...side.map((p) => p.aabb[1])) + Math.max(...side.map((p) => p.aabb[3]))) / 2]
      const centre = (p: Part): [number, number] => [(p.aabb[0] + p.aabb[2]) / 2, (p.aabb[1] + p.aabb[3]) / 2]
      const target = side.slice().sort((a, b) => Math.hypot(centre(a)[0] - mid[0]!, centre(a)[1] - mid[1]!) - Math.hypot(centre(b)[0] - mid[0]!, centre(b)[1] - mid[1]!))[0]!
      const [x, z] = centre(target)
      const hit = world.raycast([x, 100, z], [0, -1, 0], 200, { body: true })!
      const drawn = drawnRoofAt(house, meshesOf(house), x, z)!
      expect(Math.abs(hit.point[1] - drawn.y)).toBeLessThanOrEqual(ON_TILES)
      world.explode([x, hit.point[1] + 0.05, z], PG7V.energy, PG7V.radius, 'test', PG7V.options as never)
      for (let i = 0; i < 300; i++) world.update(1 / 60)
      const state = new Map(world.state(d.id!)!.parts.map((p) => [p.id, p]))
      const down = tiles.filter((p) => state.get(p.id)?.status === 'broken' || state.get(p.id)?.status === 'collapsed')
      const near = (p: Part): number => Math.hypot(Math.max(0, p.aabb[0] - x, x - p.aabb[2]), Math.max(0, p.aabb[1] - z, z - p.aabb[3]))
      // the patches within half a metre of it are gone, and what came down is about it, not the roof
      expect(tiles.filter((p) => near(p) < 0.5).filter((p) => !down.includes(p)).map((p) => p.id)).toEqual([])
      expect(Math.max(...down.map(near))).toBeLessThan(3)
      expect(down.length / tiles.length).toBeLessThan(0.25)
      house.dispose()
    })
  }
})

describe('a patch a hip crosses is cut along the drawn planes: one thin slab on each', () => {
  it('casaA, seed 1 (hipped): each piece of a cut patch is a prism on its own plane, met by a ray down where its tiles are and not past the hip', () => {
    const world = createDestruction({ seed: 3 })
    const { house } = houseOf(planOf('casaA', 1), { destruction: world }, { quality: 'game', terrain: false })
    house.destruction.activate()
    const spec = new Map(house.destruction.spec!.parts.map((p) => [p.id, p]))
    const cut = house.structure.parts.filter((p) => p.role === 'roof' && /_p\d+$/.test(p.id))
    expect(cut.length).toBeGreaterThan(0)
    for (const piece of cut) {
      const patch = house.structure.byId.get(piece.id.replace(/_p\d+$/, ''))!
      for (const p of [piece, patch]) {
        const part = spec.get(p.id)!
        expect(part.shape.kind, p.id).toBe('prism')
        if (part.shape.kind !== 'prism') continue
        expect(part.shape.height, p.id).toBeLessThanOrEqual(SLAB_MAX)
        // over the middle of its tiles, the first patch a ray down meets is it (the structure's own timber standing over the drawn tiles is the debt above)
        const o = p.outline!
        const x = o.reduce((t, q) => t + q[0], 0) / o.length, z = o.reduce((t, q) => t + q[1], 0) / o.length
        const ignoreParts: { object: string; part: string }[] = []
        let hit = world.raycast([x, 100, z], [0, -1, 0], 200, { body: true })
        while (hit && !PATCH.test(hit.part.replace(/_p\d+$/, '')) && ignoreParts.length < 20) {
          ignoreParts.push({ object: hit.object, part: hit.part })
          hit = world.raycast([x, 100, z], [0, -1, 0], 200, { body: true, ignoreParts })
        }
        expect(hit?.part, p.id).toBe(p.id)
      }
      // each piece weighs its share of the patch's tiles, by the area of its tiles
      const area = (o: readonly [number, number][]): number => Math.abs(o.reduce((t, q, i) => t + q[0] * o[(i + 1) % o.length]![1] - o[(i + 1) % o.length]![0] * q[1], 0)) / 2
      expect(piece.mass / patch.mass, piece.id).toBeCloseTo(area(piece.outline!) / area(patch.outline!), 2)
    }
    house.dispose()
  }, 600000)
})
