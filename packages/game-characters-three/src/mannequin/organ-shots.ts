import { isOrganId } from '@adatechnology/game-characters'
import type { OrganId, skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'
import type { AnatomyMeshInfo } from './anatomy/build'
import { loadAnatomy } from './anatomy/load'
import { buildOrgans } from './anatomy/organs'
import type { MannequinShotHit } from './shot-ray'

/**
 * The organs a bullet goes through: its line in the body's rest frame, from the skin it went in by to the one it came out of, against the surfaces of the very organs the body draws at
 * its organ level (anatomy/organs.ts), as they stand at rest. The surfaces are read once for a body, when it is asked to be `ready`; until then no organ is met.
 */
export type OrganPass = { readonly organ: OrganId; /** Which one, for an organ of several pieces (`kidney_left`). */ readonly piece: string; /** From the skin, and how much of it is crossed, metres. */ readonly at: number; readonly through: number }
export type MannequinOrgans = {
  /** Reads the organs' surfaces (the anatomy is loaded the first time in the page). */
  ready(): Promise<void>
  /** In the order they are met; `reach`: how far the bullet goes before it stops, metres. */
  pass(hit: MannequinShotHit, reach?: number): readonly OrganPass[]
}

/** The cord runs behind the middle of the vertebrae the spine's joints stand in, metres; and how near a bullet has to go to cut it. */
const CORD = { behind: 0.02, radius: 0.009 } as const
const SPINE = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head'] as const
/** The cord ends at the first lumbar vertebrae: this share of the way from the lumbar joint to the thoracic one. */
const CORD_FROM = 1

type Surface = { readonly positions: Float32Array; readonly index: ArrayLike<number>; readonly pieces: AnatomyMeshInfo['pieces']; readonly organOf: ReadonlyMap<string, OrganId> }

/** Bodies of one skeleton have their organs in the same places: read once for all of them. */
const SURFACES = new WeakMap<pure.Skeleton, Surface>()

export const createMannequinOrgans = (THREE: Three, skeleton: pure.Skeleton, root: THREE_NS.Object3D, nodes: ReadonlyMap<string, THREE_NS.Object3D>): MannequinOrgans => {
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  const spine = SPINE.flatMap((name) => {
    const node = nodes.get(name)
    if (!node) return []
    const at = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld).applyMatrix4(toRoot)
    at.z -= CORD.behind
    return [at]
  }).slice(CORD_FROM)
  let surface: Surface | null = null
  let pending: Promise<void> | null = null
  const from = new THREE.Vector3(), way = new THREE.Vector3()

  const read = async (): Promise<Surface> => {
    const known = SURFACES.get(skeleton)
    if (known) return known
    const loaded = await loadAnatomy()
    const holder = new THREE.Group()
    const material = new THREE.MeshBasicMaterial()
    const { mesh } = buildOrgans(THREE, skeleton, holder, material, loaded, false)
    const named = new Map(loaded.asset.pieces.map((piece) => [piece.id, piece.organ ?? piece.id]))
    const { pieces } = mesh.userData.anatomy as AnatomyMeshInfo
    const organOf = new Map<string, OrganId>()
    for (const { id } of pieces) {
      const organ = named.get(id) ?? id
      if (isOrganId(organ)) organOf.set(id, organ)
    }
    const made: Surface = { positions: Float32Array.from(mesh.geometry.getAttribute('position').array as Float32Array), index: Uint32Array.from(mesh.geometry.index!.array as ArrayLike<number>), pieces, organOf }
    mesh.geometry.dispose()
    material.dispose()
    SURFACES.set(skeleton, made)
    return made
  }
  /** Where the line crosses the triangle, along it, metres; or null (Möller-Trumbore, both sides). */
  const crossing = (p: Float32Array, i: number, j: number, k: number): number | null => {
    const ax = p[i]!, ay = p[i + 1]!, az = p[i + 2]!
    const ux = p[j]! - ax, uy = p[j + 1]! - ay, uz = p[j + 2]! - az
    const vx = p[k]! - ax, vy = p[k + 1]! - ay, vz = p[k + 2]! - az
    const px = way.y * vz - way.z * vy, py = way.z * vx - way.x * vz, pz = way.x * vy - way.y * vx
    const det = ux * px + uy * py + uz * pz
    if (det === 0) return null
    const tx = from.x - ax, ty = from.y - ay, tz = from.z - az
    const u = (tx * px + ty * py + tz * pz) / det
    if (u < 0 || u > 1) return null
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux
    const v = (way.x * qx + way.y * qy + way.z * qz) / det
    if (v < 0 || u + v > 1) return null
    return (vx * qx + vy * qy + vz * qz) / det
  }

  return {
    ready: () =>
      (pending ??= read().then((found) => {
        surface = found
      })),
    pass(hit, reach = Infinity) {
      if (!hit.exit) return []
      from.fromArray(hit.anchor.restPosition as unknown as number[])
      way.fromArray(hit.exit.anchor.restPosition as unknown as number[]).sub(from)
      const length = Math.min(way.length(), reach)
      way.normalize()
      const passes: OrganPass[] = []
      if (surface) {
        const { positions, index, pieces, organOf } = surface
        for (const { id, start, count } of pieces) {
          const organ = organOf.get(id)
          if (!organ) continue
          let first = Infinity, last = -Infinity
          for (let k = start; k < start + count; k += 3) {
            const at = crossing(positions, index[k]! * 3, index[k + 1]! * 3, index[k + 2]! * 3)
            if (at === null || at < 0 || at > length) continue
            first = Math.min(first, at)
            last = Math.max(last, at)
          }
          if (first < Infinity) passes.push({ organ, piece: id, at: first, through: last - first })
        }
      }
      const ray = new THREE.Ray(from, way)
      const onWay = new THREE.Vector3()
      for (let i = 1; i < spine.length; i++) {
        if (ray.distanceSqToSegment(spine[i - 1]!, spine[i]!, onWay) > CORD.radius ** 2) continue
        const at = onWay.distanceTo(from)
        if (at <= length) passes.push({ organ: 'spinalCord', piece: 'spinal_cord', at, through: CORD.radius })
        break
      }
      return passes.sort((a, b) => a.at - b.at)
    },
  }
}
