/**
 * A trouser leg over what the foot wears: the leg is the outer layer, so where a shoe or boot rises into it (the collar, the shaft, the instep) the hem opens over it, at
 * most to a straight leg (as wide as the trouser is at the knee); where even a straight leg cannot hold the shoe (the instep of a wide shoe), the hem rests on the shoe
 * there instead of going through it. Every shoe against every trouser leg, both measured as drawn, in the space of the trouser shell.
 */
import type * as THREE_NS from 'three'

import { trianglesIn } from './outfit-surface'

type Three = typeof THREE_NS

/** How far the hem stands off the shoe under it (m). */
export const HEM_CLEARANCE = 0.003
/** Vertices this close in height are one ring of the leg (m). */
const RING = 1e-4

type Column = { readonly angle: number; readonly top: number; readonly bottom: number; radius: number; lift: number }

const angleOf = (x: number, z: number): number => Math.atan2(z, x)
const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** Points of the shoe to keep inside the leg: every corner, edge middle and face middle of its triangles, in the shell's own space. */
const shoePoints = (THREE: Three, shoes: readonly THREE_NS.Object3D[], shell: THREE_NS.Mesh): THREE_NS.Vector3[] =>
  shoes.flatMap((shoe) =>
    trianglesIn(THREE, shoe, shell).flatMap((triangle) => {
      const { a, b, c } = triangle
      return [a, b, c, a.clone().lerp(b, 0.5), b.clone().lerp(c, 0.5), c.clone().lerp(a, 0.5), triangle.getMidpoint(new THREE.Vector3())]
    }),
  )

/** The leg's columns (one per angle of its lowest ring), each with its top and bottom radius around the leg's axis. */
const columnsOf = (positions: THREE_NS.BufferAttribute | THREE_NS.InterleavedBufferAttribute, axis: { readonly top: number; readonly bottom: number }): Column[] => {
  const ring = (height: number): { angle: number; radius: number }[] => {
    const found: { angle: number; radius: number }[] = []
    for (let index = 0; index < positions.count; index++) {
      if (Math.abs(positions.getY(index) - height) > RING) continue
      const radius = Math.hypot(positions.getX(index), positions.getZ(index))
      if (radius > RING) found.push({ angle: angleOf(positions.getX(index), positions.getZ(index)), radius })
    }
    return found
  }
  const tops = ring(axis.top)
  const columns: Column[] = []
  for (const { angle, radius } of ring(axis.bottom)) {
    if (columns.some((column) => apart(column.angle, angle) < 1e-4)) continue
    const top = tops.reduce((best, other) => (apart(other.angle, angle) < apart(best.angle, angle) ? other : best), tops[0] ?? { angle, radius })
    columns.push({ angle, top: top.radius, bottom: radius, radius, lift: axis.bottom })
  }
  return columns.sort((a, b) => a.angle - b.angle)
}

/** Opens (and where it must, raises) each column of the hem so every shoe point at its height is inside the leg. */
const openColumns = (columns: Column[], points: readonly THREE_NS.Vector3[], axis: { readonly top: number; readonly bottom: number }): void => {
  const chord = 1 / Math.cos(Math.PI / Math.max(3, columns.length))
  const length = axis.top - axis.bottom
  for (const point of points) {
    if (point.y <= axis.bottom || point.y >= axis.top) continue
    const reach = Math.hypot(point.x, point.z) * chord + HEM_CLEARANCE
    const angle = angleOf(point.x, point.z)
    const near = [...columns].sort((a, b) => apart(a.angle, angle) - apart(b.angle, angle)).slice(0, 2)
    for (const column of near) {
      const along = (axis.top - point.y) / length
      if (column.top + (column.radius - column.top) * along >= reach) continue
      const open = column.top + (reach - column.top) / along
      if (open <= Math.max(column.top, column.bottom)) column.radius = Math.max(column.radius, open)
      else {
        column.radius = Math.max(column.radius, column.top, column.bottom)
        if (column.radius < reach) column.lift = Math.max(column.lift, point.y + HEM_CLEARANCE)
      }
    }
  }
}

/**
 * The trouser shell `shell` (its geometry as first drawn: `drawn`) fitted over the shoes worn on the same bone, or null when nothing of them rises into it. The leg runs
 * along the shell's own y axis, its lowest ring is the hem.
 */
export const fitHem = (THREE: Three, shell: THREE_NS.Mesh, drawn: THREE_NS.BufferGeometry, shoes: readonly THREE_NS.Object3D[]): THREE_NS.BufferGeometry | null => {
  if (shoes.length === 0) return null
  const drawnPositions = drawn.getAttribute('position')
  const heights: number[] = []
  for (let index = 0; index < drawnPositions.count; index++) if (Math.hypot(drawnPositions.getX(index), drawnPositions.getZ(index)) > RING) heights.push(drawnPositions.getY(index))
  if (heights.length === 0) return null
  // the rings, not the middles of the end caps (which an inflated shell pushes past them)
  const axis = { top: Math.max(...heights), bottom: Math.min(...heights) }
  const columns = columnsOf(drawnPositions, axis)
  if (columns.length < 3) return null
  openColumns(columns, shoePoints(THREE, shoes, shell), axis)
  if (columns.every((column) => column.radius === column.bottom && column.lift === axis.bottom)) return null
  const fitted = drawn.clone()
  const positions = fitted.getAttribute('position')
  const lowest = Math.min(...columns.map((column) => column.lift))
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index)
    const y = positions.getY(index)
    const z = positions.getZ(index)
    const along = Math.min(1, Math.max(0, (axis.top - y) / (axis.top - axis.bottom)))
    if (Math.hypot(x, z) <= RING) {
      positions.setY(index, y + (lowest - axis.bottom) * along)
      continue
    }
    const angle = angleOf(x, z)
    const column = columns.reduce((best, other) => (apart(other.angle, angle) < apart(best.angle, angle) ? other : best))
    const radius = Math.hypot(x, z) + (column.radius - column.bottom) * along
    positions.setXYZ(index, Math.cos(angle) * radius, y + (column.lift - axis.bottom) * along, Math.sin(angle) * radius)
  }
  positions.needsUpdate = true
  fitted.computeVertexNormals()
  fitted.computeBoundingBox()
  fitted.computeBoundingSphere()
  return fitted
}

type WornPart = { readonly part: { readonly slot: string; readonly object: THREE_NS.Object3D }; readonly parent: THREE_NS.Object3D }

export type HemFitter = {
  /** Every trouser leg among `worn` fitted over the shoes worn on the same shin now (the drawn leg when there are none). */
  refit(worn: readonly WornPart[]): void
  /** Forgets a shell that leaves the body, freeing the leg fitted for it. */
  release(shell: THREE_NS.Object3D): void
}

/** Keeps each trouser leg on the shins `shins` fitted over the shoes under it, refitted as either is put on or taken off. */
export const createHemFitter = (THREE: Three, shins: readonly THREE_NS.Object3D[]): HemFitter => {
  /** Each trouser shell's geometry as drawn, and the one fitted over the shoes now (disposed when refitted). */
  const hems = new Map<THREE_NS.Object3D, { readonly drawn: THREE_NS.BufferGeometry; fitted: THREE_NS.BufferGeometry | null }>()
  const refitShin = (shin: THREE_NS.Object3D, worn: readonly WornPart[]): void => {
    const shoes = worn.filter((build) => build.part.slot === 'feet' && build.parent === shin).map((build) => build.part.object)
    for (const build of worn) {
      const shell = build.part.object as THREE_NS.Mesh
      if (build.part.slot !== 'legs' || build.parent !== shin || !shell.isMesh) continue
      const hem = hems.get(shell) ?? { drawn: shell.geometry, fitted: null }
      hems.set(shell, hem)
      shin.updateWorldMatrix(true, true)
      hem.fitted?.dispose()
      hem.fitted = fitHem(THREE, shell, hem.drawn, shoes)
      shell.geometry = hem.fitted ?? hem.drawn
    }
  }
  return {
    refit(worn) {
      for (const shin of shins) refitShin(shin, worn)
    },
    release(shell) {
      hems.get(shell)?.fitted?.dispose()
      hems.delete(shell)
    },
  }
}
