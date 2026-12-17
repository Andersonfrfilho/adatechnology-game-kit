import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, PartSpec } from '@adatechnology/game-destruction'
import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { RebarCages } from '../src/rebar'

/**
 * The lumps of concrete a bar still grips are drawn as what they are: pieces broken out of the member, not the cut faces of the blocks the world counts them in (the
 * room's 30 rifle rounds drew square windows of equal boxes round the hole). A lump is bounded by the member's own faces where it lies on them and by cracks: across the
 * bar (fib Model Code 2010, 7.6.4.4) and splitting along it (Tepfers 1979).
 *
 * The limit, on the edges of the cracks. Concrete is isotropic: the blocks are a device of the simulation, and a crack has no reason to run along them. For edges pointing
 * every way alike, the share within α of one of three axes is 3(1 − cos α) (the two caps of half-angle α round each axis, over the sphere): 1.1 % for α = 5°; the bound is
 * three times that, 3.4 %. A box, the old drawing, has every edge on an axis (100 %).
 *
 * The edges on the member's own faces (`cast`) are not counted: they are the shape the pole was cast with, not cracks. The pole is a tube spun round its axis, and the bars
 * run along it, so its outer and inner faces are cylinders whose generatrices run along the bar: drawn as chords, the edges between two chords lie on the round and run
 * along the bar, and the trace of a crack on the round lies on it. Leaving them in would ask the casting to be cracked.
 */
const ALIGNED = (5 * Math.PI) / 180
const LIMIT = 3 * 3 * (1 - Math.cos(ALIGNED))

/** The largest grain of the concrete's aggregate (`MaterialDef.aggregate`), which the renderer roughens the lumps by. */
const GRAIN = createDestruction().materials.get('concrete')!.aggregate!

const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120, steel: 5 } }
const C4 = { energy: 345_600, radius: 18 }

/** A spun concrete pole as the catalogue casts it (`game-urban` riser pole): stretches of a reinforced tube 5 cm thick, the foot anchored, bars at 10 cm. */
const stretch = (i: number): PartSpec => ({
  id: `mast${i}`, material: 'concrete', shape: { kind: 'cylinder', radius: 0.208, height: 1.333 }, position: [0, 0.6665 + 1.333 * i, 0], ...(i === 0 ? { anchored: true } : {}),
  thickness: 0.05, fill: 0.4224, reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [0.05, 0.05, 0.05], bond: 'stack', mortar: 'concrete' }, structure: { role: 'column' },
})
const pole = () => {
  const world = createDestruction({ seed: 7 })
  world.add({ name: 'pole', fixed: true, parts: [0, 1, 2, 3].map(stretch), joints: [1, 2, 3].map((i) => ({ a: `mast${i}`, b: `mast${i - 1}`, kind: 'rebar' as const })) }, { id: 'pole' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const settle = (s: number): void => {
    for (let t = 0; t < s; t += 1 / 60) world.update(1 / 60)
  }
  settle(1)
  return { world, events, settle }
}
type Expose = Extract<DestructionEvent, { type: 'expose' }>
const lastExposes = (events: readonly DestructionEvent[]): Expose[] => {
  const last = new Map<string, Expose>()
  for (const e of events) if (e.type === 'expose') last.set(e.part, e)
  return [...last.values()]
}

/** The room's run at the exit of the street: 30 rifle rounds at chest height from 1 m. */
const shotHole = (): Expose[] => {
  const { world, events, settle } = pole()
  for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 1.5 + 0.01 * (i % 3), -1], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
  settle(1)
  return lastExposes(events)
}
/** The room's run at the foot: 30 rounds, a C4, 20 s, another C4. What stays is the stub (the anchored stretch); what came down left its cage on its own. */
const footCharges = (): Expose[] => {
  const { world, events, settle } = pole()
  for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 0.3 + 0.01 * (i % 3), -1], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
  settle(1)
  world.explode([0, 0.3, -0.25], C4.energy, C4.radius, 'test')
  settle(20)
  world.explode([0, 0.3, -0.25], C4.energy, C4.radius, 'test')
  settle(3)
  return lastExposes(events)
}

type Lump = NonNullable<Expose['lumps']>[number]
/**
 * The face of the member the lump was cast with (`cast`) the point `p` (the lump's frame) lies on: a side of its box on a face of the member, or the tube's outer or inner
 * round; undefined off them.
 */
const castFaceOf = (lump: Lump, p: THREE.Vector3): string | undefined => {
  const side = (lump.cast?.sides ?? []).findIndex((s) => Math.abs(p.dot(new THREE.Vector3(...s)) - Math.abs(new THREE.Vector3(...s).dot(new THREE.Vector3(...lump.size))) / 2) < 1e-6)
  if (side >= 0) return `side${side}`
  const tube = lump.cast?.tube
  if (!tube) return undefined
  const way = new THREE.Vector3(...tube.way).normalize()
  const off = p.clone().sub(new THREE.Vector3(...tube.axis))
  const r = off.sub(way.multiplyScalar(off.dot(way))).length()
  // the chords keep within 0.1 mm of the round (`ROUND_SAG`)
  return Math.abs(r - tube.outer) < 2e-4 ? 'outer' : Math.abs(r - tube.inner) < 2e-4 ? 'inner' : undefined
}
/** Whether the edge from `a` to `b` (the lump's frame) lies on one face of the member as cast: its ends and its middle on the same one (an edge across the wall is a crack's). */
const onCast = (lump: Lump, a: THREE.Vector3, b: THREE.Vector3): boolean => {
  const face = castFaceOf(lump, a)
  return face !== undefined && castFaceOf(lump, b) === face && castFaceOf(lump, a.clone().add(b).multiplyScalar(0.5)) === face
}
/** Each lump of `e` drawn as the renderer draws it, one cage of its own, and the feature edges of its drawing (two faces meeting at more than 1°) in the lump's own axes. */
const drawnEdges = (e: Expose): Array<{ lump: number; dirs: THREE.Vector3[]; root: THREE.Scene }> => {
  const out: Array<{ lump: number; dirs: THREE.Vector3[]; root: THREE.Scene }> = []
  const look = { material: new THREE.MeshStandardMaterial(), grain: GRAIN }
  ;(e.lumps ?? []).forEach((lump, n) => {
    const scene = new THREE.Scene()
    const cages = new RebarCages(THREE, scene)
    cages.set(`pole|${e.part}`, e.bars, undefined, [lump], look)
    const toLump = new THREE.Quaternion(...lump.rotation).invert()
    const frame = new THREE.Matrix4().compose(new THREE.Vector3(...lump.center), new THREE.Quaternion(...lump.rotation), new THREE.Vector3(1, 1, 1)).invert()
    const dirs: THREE.Vector3[] = []
    for (const mesh of cages.lumpMeshes()) {
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
      const pos = geometry.getAttribute('position')
      const instances = mesh instanceof THREE.InstancedMesh ? mesh.count : 1
      for (let k = 0; k < instances; k++) {
        const m = new THREE.Matrix4()
        if (mesh instanceof THREE.InstancedMesh) mesh.getMatrixAt(k, m)
        m.premultiply(mesh.matrixWorld)
        const tri: THREE.Vector3[] = []
        for (let i = 0; i < pos.count; i++) tri.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m))
        // each edge with the normals of the triangles on it
        const key = (v: THREE.Vector3): string => v.toArray().map((x) => x.toFixed(6)).join(',')
        const edges = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; normals: THREE.Vector3[] }>()
        for (let t = 0; t + 2 < tri.length; t += 3) {
          const [a, b, c] = [tri[t]!, tri[t + 1]!, tri[t + 2]!]
          const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
          if (normal.lengthSq() < 1e-18) continue
          normal.normalize()
          for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
            const id = [key(p), key(q)].sort().join('|')
            const edge = edges.get(id) ?? { a: p, b: q, normals: [] }
            edge.normals.push(normal)
            edges.set(id, edge)
          }
        }
        for (const edge of edges.values()) {
          const [n0, n1] = edge.normals
          if (n1 && n0!.dot(n1) > Math.cos((1 * Math.PI) / 180)) continue
          const d = new THREE.Vector3().subVectors(edge.b, edge.a)
          if (d.length() < 1e-5) continue
          if (onCast(lump, edge.a.clone().applyMatrix4(frame), edge.b.clone().applyMatrix4(frame))) continue
          dirs.push(d.normalize().applyQuaternion(toLump))
        }
      }
    }
    out.push({ lump: n, dirs, root: scene })
  })
  return out
}
const alignedShare = (dirs: readonly THREE.Vector3[]): number => dirs.filter((d) => Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)) > Math.cos(ALIGNED)).length / Math.max(dirs.length, 1)

describe('the lumps on the bars are broken pieces, not the boxes of their blocks', () => {
  const hole = shotHole()
  const foot = footCharges()
  const cases: Array<[string, Expose[]]> = [
    ['the hole of 30 rifle rounds', hole],
    ['the stub left standing', foot.filter((e) => e.part === 'mast0')],
    ['the cage come down on its own', foot.filter((e) => e.part !== 'mast0')],
  ]
  it.each(cases)('%s: their edges keep off the axes of the blocks', (_name, exposes) => {
    const drawn = exposes.flatMap(drawnEdges)
    expect(drawn.length, 'no lump on the bars').toBeGreaterThan(0)
    // the faces it leaves out are the pole's: its outer and inner round (radius 0.208 m, wall 5 cm), drawn 2 mm in (`LUMP_INSET`)
    for (const lump of exposes.flatMap((e) => e.lumps ?? [])) {
      expect(lump.cast?.tube?.outer).toBeCloseTo(0.208 - 0.002, 6)
      expect(lump.cast?.tube?.inner).toBeCloseTo(0.158 + 0.002, 6)
    }
    const dirs = drawn.flatMap((d) => d.dirs)
    expect(dirs.length, 'no edge of a crack counted').toBeGreaterThan(0)
    expect(alignedShare(dirs), `${dirs.length} edges of ${drawn.length} lumps`).toBeLessThan(LIMIT)
  }, 120_000)

  it.each(cases)('%s: each lump is round its bar and within its blocks, and no face of one lies on another (CLAUDE.md §13)', (_name, exposes) => {
    const all = new THREE.Scene()
    const look = { material: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), grain: GRAIN }
    for (const e of exposes) {
      // the lumps only: the bars are not drawn by this
      const drawn = new RebarCages(THREE, all)
      drawn.set(`pole|${e.part}`, e.bars, undefined, e.lumps ?? [], look)
      for (const bar of drawn.meshes()) bar.removeFromParent()
      for (const lump of e.lumps ?? []) {
        const scene = new THREE.Scene()
        const cages = new RebarCages(THREE, scene)
        cages.set(`pole|${e.part}`, e.bars, undefined, [lump], look)
        const [mesh] = cages.lumpMeshes()
        const where = `${e.part}: the lump at ${lump.center.map((v) => v.toFixed(3)).join(', ')}`
        const toLump = new THREE.Matrix4().compose(new THREE.Vector3(...lump.center), new THREE.Quaternion(...lump.rotation), new THREE.Vector3(1, 1, 1)).invert()
        // its points brought into its own frame first: the box round a turned lump, turned back, is bigger than the lump
        const box = new THREE.Box3().setFromBufferAttribute(mesh!.geometry.clone().applyMatrix4(toLump).getAttribute('position') as THREE.BufferAttribute)
        for (const k of [0, 1, 2] as const) {
          expect(box.min.getComponent(k), `${where} is out of its blocks`).toBeGreaterThanOrEqual(-lump.size[k] / 2 - 1e-6)
          expect(box.max.getComponent(k), `${where} is out of its blocks`).toBeLessThanOrEqual(lump.size[k] / 2 + 1e-6)
        }
        // the bar is inside the lump at its middle: every way across the bar from there, the lump is there (a point outside a solid has a way out of it that meets
        // none of its faces)
        expect(lump.bar, `${where} has no bar`).toBeDefined()
        const [a, b] = [new THREE.Vector3(...lump.bar![0]), new THREE.Vector3(...lump.bar![1])]
        const along = b.clone().sub(a).normalize()
        const side = new THREE.Vector3(1, 0.3, 0.2).cross(along).normalize()
        const other = side.clone().cross(along)
        const mid = new THREE.Line3(a, b).closestPointToPoint(new THREE.Vector3(...lump.center), false, new THREE.Vector3())
        for (const way of [side, side.clone().negate(), other, other.clone().negate()]) expect(new THREE.Raycaster(mid, way).intersectObject(mesh!, false).length, `${where}: its bar is outside it`).toBeGreaterThan(0)
      }
    }
    all.updateMatrixWorld(true)
    expect(coincidentFacesOf(all)).toEqual([])
  }, 120_000)
})
