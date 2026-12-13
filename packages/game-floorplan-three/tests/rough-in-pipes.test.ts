import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { describe, expect, it } from 'vitest'

import { TEMPLATES, THREE, houseOf, planOf } from './helpers/houses'

/** The yellow of the house's own hose (NBR 8613). */
const HOUSE_HOSE_COLOR = new THREE.Color(0xd9b43c)

type Staged = ReturnType<typeof houseOf>['house'] & { setConstructionLevel(level: number, options?: { waterLayer?: boolean }): number; excavations(): { rect: readonly number[] }[] }

const staged = (template: string, level: number, options = {}): Staged => {
  const { house } = houseOf(planOf(template, 1), options, { quality: 'game', constructionStages: true, constructionLevel: level })
  const out = house as Staged
  out.setConstructionLevel(level)
  out.group.updateMatrixWorld(true)
  return out
}

const shown = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true }

/** The points of a grid inside every trench or pit dug within the house's own footprint. */
function trenchSamples(house: Staged, footprint: readonly number[]): [number, number][] {
  const out: [number, number][] = []
  for (const { rect } of house.excavations())
    for (let x = rect[0]! + 0.02; x < rect[2]!; x += 0.2)
      for (let z = rect[1]! + 0.02; z < rect[3]!; z += 0.2) if (x > footprint[0]! && x < footprint[2]! && z > footprint[1]! && z < footprint[3]!) out.push([x, z])
  return out
}

/** The samples where a ray down meets a shown surface of the foundation lying on the ground (the bed or the ground slab: a ground beam is not one, the pipe passes it). */
function covered(house: Staged, samples: readonly (readonly [number, number])[]): number {
  const foundation = house.groups['stage:1:foundation'] as THREE.Object3D
  const meshes: THREE.Object3D[] = []
  foundation.traverse((o) => { if ((o as THREE.Mesh).isMesh && shown(o) && !/^(ground_beam|base_beam|footing)/.test(String(o.userData.structurePartId ?? ''))) meshes.push(o) })
  const ray = new THREE.Raycaster()
  return samples.filter(([x, z]) => {
    ray.set(new THREE.Vector3(x, 0.05, z), new THREE.Vector3(0, -1, 0))
    ray.far = 0.14
    return ray.intersectObjects(meshes, false).length > 0
  }).length
}

/** A straight stretch of a run laid in the house's frame [x, y, z]. */
type Stretch = { readonly a: readonly number[]; readonly b: readonly number[]; readonly radius: number; readonly part: THREE.Object3D }

function stretchesOf(root: THREE.Object3D, part: string, radius: (o: THREE.Object3D) => number): Stretch[] {
  const out: Stretch[] = []
  root.traverse((o) => {
    if (o.userData.part !== part) return
    for (const route of (o.userData.routes ?? []) as number[][][]) for (let i = 0; i + 1 < route.length; i++) out.push({ a: route[i]!, b: route[i + 1]!, radius: radius(o), part: o })
  })
  return out
}

/** The boxes of a batched mesh, from its pairs of opposite faces (a cut layer lays no side on a cut edge, but always its two faces across). */
function boxesOf(mesh: THREE.Mesh): THREE.Box3[] {
  const position = mesh.geometry.getAttribute('position'), normal = mesh.geometry.getAttribute('normal')
  const faces = new Map<string, { plane: number; sign: number; box: THREE.Box3 }[]>()
  for (let i = 0; i + 4 <= position.count; i += 4) {
    const box = new THREE.Box3()
    for (let k = i; k < i + 4; k++) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld))
    const n = new THREE.Vector3().fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld)
    const axis = Math.abs(n.x) > 0.5 ? 0 : Math.abs(n.y) > 0.5 ? 1 : 2
    const key = [0, 1, 2].filter((k) => k !== axis).flatMap((k) => [box.min.getComponent(k), box.max.getComponent(k)]).map((v) => v.toFixed(4)).join() + ':' + axis
    faces.set(key, [...(faces.get(key) ?? []), { plane: box.min.getComponent(axis), sign: Math.sign(n.getComponent(axis)), box }])
  }
  return [...faces.values()].flatMap((group) => {
    const sorted = group.sort((a, b) => a.plane - b.plane || a.sign - b.sign)
    // (no unit is thicker than 0.2 m: two faces farther apart are the outer sides of two pieces with a cut between them)
    return sorted.flatMap((face, i) => (face.sign < 0 && sorted[i + 1]?.sign === 1 && sorted[i + 1]!.plane - face.plane < 0.2 ? [face.box.clone().union(sorted[i + 1]!.box)] : []))
  })
}

/** The stretches whose volume a brick, a block or the mortar behind them shares. */
function buried(house: Staged, stretches: readonly Stretch[]): string[] {
  const units: THREE.Box3[] = []
  ;(house.groups['stage:3:masonry'] as THREE.Object3D).traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && /^masonry:(brick|block|mortar)/.test(mesh.name)) units.push(...boxesOf(mesh))
  })
  return stretches.flatMap(({ a, b, radius }) => {
    // the stretch's square section round its axis, with half a millimetre of slack
    const low = [0, 1, 2].map((k) => Math.min(a[k]!, b[k]!) - (Math.abs(a[k]! - b[k]!) < 1e-4 ? radius : 0))
    const high = [0, 1, 2].map((k) => Math.max(a[k]!, b[k]!) + (Math.abs(a[k]! - b[k]!) < 1e-4 ? radius : 0))
    const hit = units.some((u) => Math.min(u.max.x, high[0]!) - Math.max(u.min.x, low[0]!) > 0.0005 && Math.min(u.max.y, high[1]!) - Math.max(u.min.y, low[1]!) > 0.0005 && Math.min(u.max.z, high[2]!) - Math.max(u.min.z, low[2]!) > 0.0005)
    return hit ? [`${a.map((v) => v.toFixed(3)).join(',')} -> ${b.map((v) => v.toFixed(3)).join(',')}`] : []
  })
}

const footprintOf = (template: string): number[] => {
  const rooms = planOf(template, 1).rooms.filter((room) => room.floor === 0).flatMap((room) => room.parts as number[][])
  return [Math.min(...rooms.map((r) => r[0]!)), Math.min(...rooms.map((r) => r[1]!)), Math.max(...rooms.map((r) => r[2]!)), Math.max(...rooms.map((r) => r[3]!))]
}

describe.each(Object.keys(TEMPLATES))('%s: the trenches and chases of the rough-in are seen', (template) => {
  const house = staged(template, 4)

  it('no compacted bed or ground slab covers a trench inside the house at level 4, and the backfill covers it again at level 5', () => {
    const samples = trenchSamples(house, footprintOf(template))
    house.setConstructionLevel(4)
    expect(covered(house, samples)).toBe(0)
    house.setConstructionLevel(4, { waterLayer: true })
    expect(covered(house, samples)).toBe(0)
    house.setConstructionLevel(5)
    expect(covered(house, samples)).toBe(samples.length)
    house.setConstructionLevel(4)
  })

  it('every plumb stretch of a sewer drain inside a wall is shown at level 4, in its chase', () => {
    const walls = (planOf(template, 1) as { structure?: { parts: { role: string; aabb: number[]; y0: number; y1: number }[] } }).structure!.parts.filter((p) => p.role === 'wall' || p.role === 'partition')
    const drains: THREE.Object3D[] = []
    house.group.traverse((o) => { if (o.userData.part === 'drain_pipe') drains.push(o) })
    const inWall = drains.filter((o) => {
      const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3())
      // (a downpipe hangs outside its wall, on clamps)
      return !String(o.userData.run).startsWith('downpipe') && size.y > 0.15 && size.x < 0.15 && size.z < 0.15 && walls.some((w) => mid.x > w.aabb[0]! && mid.x < w.aabb[2]! && mid.z > w.aabb[1]! && mid.z < w.aabb[3]! && mid.y > w.y0 && mid.y < w.y1)
    })
    expect(inWall.filter((o) => !shown(o)).map((o) => o.userData.id)).toEqual([])
    expect(buried(house, inWall.flatMap((o) => stretchesOf(o, 'drain_pipe', () => (o.userData.bore as number) / 2)))).toEqual([])
  })
})

describe.each(['single_storey_a', 'townhouse'])('%s: the gas line is an embedded run', (template) => {
  const house = staged(template, 4)
  const plan = planOf(template, 1)
  const routes = (plan.items ?? []).flatMap((item) => (item.pipe ? [(item.pipe as { route: number[][] }).route] : []))

  it('is drawn along its route, shown from the rough-in, with no brick or mortar in its volume', () => {
    expect(routes.length).toBeGreaterThan(0)
    const line = stretchesOf(house.group, 'gas_pipe', () => 0.0075)
    expect(line.length).toBeGreaterThanOrEqual(routes.reduce((sum, route) => sum + route.length - 1, 0))
    expect(line.every((s) => shown(s.part))).toBe(true)
    expect(buried(house, line)).toEqual([])
  })

  it('has a trench where it passes under the floor', () => {
    for (const route of routes) for (let i = 0; i + 1 < route.length; i++) {
      const a = route[i]!, b = route[i + 1]!
      if (a[2]! >= 0 || b[2]! >= 0) continue
      const x = (a[0]! + b[0]!) / 2, z = (a[1]! + b[1]!) / 2
      expect(house.excavations().some(({ rect }) => x >= rect[0]! && x <= rect[2]! && z >= rect[1]! && z <= rect[3]!), `${x},${z}`).toBe(true)
    }
  })
})

describe('the hose of a stove the kit draws', () => {
  it('is the only one: the house lays none of its own beside it', () => {
    const interactives = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree }
    for (const template of ['single_storey_a', 'townhouse']) {
      const { house } = houseOf(planOf(template, 1), { interactives }, { quality: 'game' })
      let yellow = 0
      house.group.traverse((o) => {
        const color = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.getAttribute('color') : undefined
        for (let i = 0; color && i < color.count; i++) if (Math.abs(color.getX(i) - HOUSE_HOSE_COLOR.r) + Math.abs(color.getY(i) - HOUSE_HOSE_COLOR.g) + Math.abs(color.getZ(i) - HOUSE_HOSE_COLOR.b) < 1e-3) yellow++
      })
      expect(yellow, template).toBe(0)
    }
  })
})
