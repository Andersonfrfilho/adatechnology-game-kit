import * as THREE from 'three'

import type { KitWorld } from '@adatechnology/game-kit-defaults/world'

/**
 * "What is drawn is solid": points of every visible mesh of a scene, sampled by area with a fixed seed of its group, are asked to the destruction world (a short ray against the face) and, where a
 * walking body would be, to the host's blockers. Asked of the world and never of `userData`, so a mesh with no part and a group nobody registered both show.
 */
export type DrawnGroup = {
  /** Points sampled above the ground, and those the world's rays found nothing at. */
  points: number
  unowned: number
  /** Points at a walking body's height, and those no blocker stops at. */
  walkPoints: number
  open: number
}

export type MeasureDrawnParams = {
  readonly roots: readonly THREE.Object3D[]
  readonly world: KitWorld['destruction']['world']
  readonly blocked: (x: number, z: number, radius: number) => boolean
  /** Drawn things that are no object of the world (effects, marks, the ground itself), by group name. */
  readonly ignore?: readonly RegExp[]
  readonly seed?: number
  readonly pointsPerGroup?: number
}

/**
 * Points sampled in each group. At 120 a group near the tolerance or near a debt's `atMost` passed or failed by the draw (the compact pickup read 9% to 20%,
 * the street trees 26% to 39%); at 1000 the failing groups are the same as at 6000.
 */
const POINTS_PER_GROUP = 1000
/** A ray comes from this far out of the face and reads 6 cm past the drawn point: it finds nothing when a shot at that point passes through. */
const RAY_OUT = 0.25
const RAY_REACH = 0.31
/** Below this height over the floor (y = 0) a point is the ground's. */
const GROUND_SKIN = 0.06
const WALK_FROM = 0.3
const WALK_TO = 1.8
const WALK_RADIUS = 0.15

type Triangle = { readonly mesh: THREE.Mesh; readonly matrix: THREE.Matrix4; readonly offset: number; readonly area: number }

function seeded(seed: number): () => number {
  let state = seed >>> 0 || 1
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/** Each group draws its own points: what is drawn besides it does not move them. */
const seedOfGroup = (seed: number, name: string): number => [...name].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) | 0, seed)

/** The name a drawn mesh is reported under: the nearest `namespace:name` of its ancestors, else the outermost named one with the mesh's own. */
export function groupNameOf(mesh: THREE.Object3D, root: THREE.Object3D): string {
  const names: string[] = []
  for (let node: THREE.Object3D | null = mesh; node && node !== root.parent; node = node.parent) {
    if (node.name.includes(':')) return node.name.replace(/[_:#-]?\d+(?=$|[:/])/g, '')
    if (node.name) names.unshift(node.name)
  }
  const outer = names[0] ?? root.type
  const own = mesh.name && mesh.name !== outer ? `/${mesh.name}` : ''
  return `${outer}${own}`.replace(/\d+/g, 'N')
}

function trianglesOf(mesh: THREE.Mesh, matrix: THREE.Matrix4, out: Triangle[]): void {
  const position = mesh.geometry.getAttribute('position')
  if (!position) return
  const index = mesh.geometry.getIndex()
  const count = index ? index.count : position.count
  const start = Math.max(0, mesh.geometry.drawRange.start)
  const end = Math.min(count, start + mesh.geometry.drawRange.count)
  const triangle = new THREE.Triangle()
  for (let offset = start; offset + 2 < end; offset += 3) {
    readTriangle({ mesh, matrix, offset }, triangle)
    const area = triangle.getArea()
    if (area > 1e-8) out.push({ mesh, matrix, offset, area })
  }
}

function readTriangle({ mesh, matrix, offset }: Pick<Triangle, 'mesh' | 'matrix' | 'offset'>, out: THREE.Triangle): void {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.getIndex()
  const corners = [out.a, out.b, out.c]
  for (let corner = 0; corner < 3; corner++) corners[corner]!.fromBufferAttribute(position, index ? index.getX(offset + corner) : offset + corner).applyMatrix4(matrix)
}

function collectGroups(roots: readonly THREE.Object3D[], ignore: readonly RegExp[]): Map<string, Triangle[]> {
  const groups = new Map<string, Triangle[]>()
  for (const root of roots) {
    root.updateMatrixWorld(true)
    root.traverseVisible((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || (mesh.material as THREE.Material).visible === false) return
      const name = groupNameOf(mesh, root)
      if (ignore.some((pattern) => pattern.test(name))) return
      const list = groups.get(name) ?? []
      groups.set(name, list)
      const instanced = mesh as THREE.InstancedMesh
      if (!instanced.isInstancedMesh) return trianglesOf(mesh, mesh.matrixWorld, list)
      for (let slot = 0; slot < instanced.count; slot++) {
        const matrix = new THREE.Matrix4()
        instanced.getMatrixAt(slot, matrix)
        matrix.premultiply(mesh.matrixWorld)
        if (Math.abs(matrix.determinant()) > 1e-12) trianglesOf(mesh, matrix, list)
      }
    })
  }
  return groups
}

export function measureDrawn({ roots, world, blocked, ignore = [], seed = 1, pointsPerGroup = POINTS_PER_GROUP }: MeasureDrawnParams): Map<string, DrawnGroup> {
  const triangle = new THREE.Triangle()
  const point = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const result = new Map<string, DrawnGroup>()
  for (const [name, triangles] of collectGroups(roots, ignore)) {
    const random = seeded(seedOfGroup(seed, name))
    let total = 0
    for (const entry of triangles) total += entry.area
    const group: DrawnGroup = { points: 0, unowned: 0, walkPoints: 0, open: 0 }
    let at = 0
    let passed = 0
    // evenly spread along the area: a point each `total / pointsPerGroup` square metres, anywhere in its triangle
    for (let sample = 0; sample < pointsPerGroup && triangles.length > 0; sample++) {
      const target = ((sample + random()) / pointsPerGroup) * total
      while (at < triangles.length - 1 && passed + triangles[at]!.area < target) passed += triangles[at++]!.area
      const entry = triangles[at]!
      readTriangle(entry, triangle)
      const [u, v] = [Math.sqrt(random()), random()]
      point.set(0, 0, 0).addScaledVector(triangle.a, 1 - u).addScaledVector(triangle.b, u * (1 - v)).addScaledVector(triangle.c, u * v)
      if (point.y <= GROUND_SKIN) continue
      triangle.getNormal(normal)
      if (entry.matrix.determinant() < 0) normal.negate()
      group.points++
      const origin: [number, number, number] = [point.x + normal.x * RAY_OUT, point.y + normal.y * RAY_OUT, point.z + normal.z * RAY_OUT]
      if (!world.raycast(origin, [-normal.x, -normal.y, -normal.z], RAY_REACH)) group.unowned++
      if (point.y < WALK_FROM || point.y > WALK_TO || entry.mesh.userData.destructionPassable) continue
      group.walkPoints++
      if (!blocked(point.x, point.z, WALK_RADIUS)) group.open++
    }
    if (group.points > 0) result.set(name, group)
  }
  return result
}

/** A share of the points of a group is "too much" above this. */
export const DRAWN_TOLERANCE = 0.05

/** A debt the guard knows of: the groups it covers, why they are not solid yet and how many of them fail today. */
export type DrawnDebt = {
  readonly match: RegExp
  readonly why: string
  readonly groups: number
  /** The largest share a covered group may miss, when the group is solid but for part of it: above it the group is broken. */
  readonly atMost?: number
}

export type DrawnProblems = {
  /** Groups no debt covers with unowned or walk-through points. */
  readonly broken: readonly string[]
  /** Debts whose count is not the number of groups still failing: the list only shrinks, so the entry is lowered (or goes out). */
  readonly paid: readonly string[]
}

const share = (part: number, whole: number): number => (whole === 0 ? 0 : part / whole)

/** Holds a measure against the debt list. */
export function problemsOf(measure: ReadonlyMap<string, DrawnGroup>, debts: readonly DrawnDebt[]): DrawnProblems {
  const broken: string[] = []
  const failing = debts.map(() => 0)
  for (const [name, group] of measure) {
    const unowned = share(group.unowned, group.points)
    const open = share(group.open, group.walkPoints)
    if (unowned <= DRAWN_TOLERANCE && open <= DRAWN_TOLERANCE) continue
    const debt = debts.findIndex((entry) => entry.match.test(name) && Math.max(unowned, open) <= (entry.atMost ?? 1))
    if (debt >= 0) failing[debt]!++
    else broken.push(`${name}: ${(unowned * 100).toFixed(0)}% of ${group.points} points with no owner in the world, ${(open * 100).toFixed(0)}% of ${group.walkPoints} walked through`)
  }
  const paid = debts.flatMap((entry, index) => (failing[index] === entry.groups ? [] : [`${entry.match.source}: ${failing[index]} groups fail, the list says ${entry.groups}`]))
  return { broken: broken.sort(), paid }
}
