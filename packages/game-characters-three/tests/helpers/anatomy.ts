import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import { createMannequin } from '../../src/mannequin'
import type { AnatomyMeshInfo, Mannequin } from '../../src/mannequin'
import { mannequinMeasuresOf } from '../../src/testing'
import { GRID_ROW, MANNEQUIN_ROW } from './mannequin-row'

const { buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure

export const skeletonOf = (id: string): pure.Skeleton => {
  const body = MANNEQUIN_ROW.find((b) => b.id === id) ?? GRID_ROW.find((b) => b.id === id)
  if (!body) throw new Error(`no body "${id}" in the row or the grid`)
  return buildSkeleton(mannequinMeasuresOf(body))
}

/** A mannequin of a body of the row at a level, built (the asset loaded). */
export const mannequinAt = async (id: string, level: string): Promise<{ readonly skeleton: pure.Skeleton; readonly mannequin: Mannequin }> => {
  const skeleton = skeletonOf(id)
  const mannequin = createMannequin(skeleton, { THREE })
  mannequin.setLevel(level)
  await mannequin.levelReady()
  return { skeleton, mannequin }
}

/** A pose of the body: the rest (`null`) or a demo sequence at a share of its length. */
export type PoseAt = { readonly sequence: string | null; readonly share: number }
export const REST: PoseAt = { sequence: null, share: 0 }
/** Every demo sequence at `phases` shares of its length. */
export const sequencePoses = (phases: number): PoseAt[] => DEMO_SEQUENCES.flatMap((s) => Array.from({ length: phases }, (_, k) => ({ sequence: s.id, share: (k + 0.5) / phases })))
export const poseName = (at: PoseAt): string => (at.sequence ? `${at.sequence}@${at.share.toFixed(2)}` : 'rest')

export const applyPose = (skeleton: pure.Skeleton, mannequin: Mannequin, at: PoseAt): pure.PosedSkeleton => {
  const pose = createPose(skeleton)
  if (at.sequence) {
    const compiled = compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === at.sequence)!)
    sampleSequence(compiled, at.share * compiled.sequence.duration, pose)
  }
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, posed)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  return posed
}

export const anatomyMeshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.userData.anatomy) found.push(object as THREE.Mesh)
  })
  return found
}

/** One piece as drawn: its mesh, the piece's own vertices (indices into the mesh) and its id with the side (`femurL`). */
export type DrawnPiece = { readonly mesh: THREE.Mesh; readonly key: string; readonly id: string; readonly vertices: readonly number[] }
export const drawnPieces = (root: THREE.Object3D): DrawnPiece[] =>
  anatomyMeshes(root).flatMap((mesh) => {
    const info = mesh.userData.anatomy as AnatomyMeshInfo
    const index = mesh.geometry.index!
    return info.pieces.map((piece) => {
      const vertices = new Set<number>()
      for (let k = piece.start; k < piece.start + piece.count; k++) vertices.add(index.getX(k))
      return { mesh, key: `${piece.id}${piece.side ?? ''}`, id: piece.id, vertices: [...vertices] }
    })
  })

const DIRECTIONS = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize())

/** The piece's outermost vertices (the farthest along the axes and the diagonals, in the mesh's frame): where a piece leaves a surface first. */
export const extremesOf = (piece: DrawnPiece): number[] => {
  const position = piece.mesh.geometry.getAttribute('position')
  const picks = new Set<number>()
  for (const d of DIRECTIONS) {
    let best = -Infinity
    let pick = -1
    for (const v of piece.vertices) {
      const s = position.getX(v) * d.x + position.getY(v) * d.y + position.getZ(v) * d.z
      if (s > best) {
        best = s
        pick = v
      }
    }
    picks.add(pick)
  }
  return [...picks]
}

/**
 * A closed surface (or several meshes that are one surface cut open, the cranium and the jaw), posed, as world triangles (9 numbers each) and their box: inside by the parity of a
 * ray's crossings, depth by the nearest triangle. Flat numbers, not three's raycaster: the containment test asks it some hundred thousand times.
 */
export type Surface = { readonly name: string; readonly triangles: Float64Array; readonly box: THREE.Box3 }

export const surfaceOf = (name: string, meshes: readonly THREE.Mesh[]): Surface => {
  const out: number[] = []
  const box = new THREE.Box3()
  const p = new THREE.Vector3()
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    const count = index ? index.count : position.count
    for (let k = 0; k < count; k++) {
      p.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(mesh.matrixWorld)
      out.push(p.x, p.y, p.z)
      box.expandByPoint(p)
    }
  }
  return { name, triangles: Float64Array.from(out), box }
}

/**
 * The rays the parity test casts, none along an axis or a diagonal (they would run along the edges of the lofted rings): the skin of the trunk is a tube open where the next piece
 * takes over, and a ray that leaves through that opening reads a point inside as outside; whatever way the trunk bends, some of these cross its wall instead. Inside by one is
 * inside (a point outside the body would have to see a tube's opening from outside, and the next piece covers each opening).
 */
const RAYS: readonly (readonly [number, number, number])[] = [
  [0.6, 0.05, 0.8], [-0.8, 0.07, 0.6], [0.31, 0.77, 0.55], [-0.45, -0.75, 0.48], [0.12, 0.95, -0.28], [0.7, -0.6, -0.39],
].map(([x, y, z]) => {
  const n = Math.sqrt(x * x + y * y + z * z)
  return [x / n, y / n, z / n] as const
})
const crossingsOf = (t: Float64Array, point: THREE.Vector3, RX: number, RY: number, RZ: number): number => {
  let crossings = 0
  for (let k = 0; k < t.length; k += 9) {
    // Möller-Trumbore, both faces
    const e1x = t[k + 3]! - t[k]!
    const e1y = t[k + 4]! - t[k + 1]!
    const e1z = t[k + 5]! - t[k + 2]!
    const e2x = t[k + 6]! - t[k]!
    const e2y = t[k + 7]! - t[k + 1]!
    const e2z = t[k + 8]! - t[k + 2]!
    const px = RY * e2z - RZ * e2y
    const py = RZ * e2x - RX * e2z
    const pz = RX * e2y - RY * e2x
    const det = e1x * px + e1y * py + e1z * pz
    if (det > -1e-14 && det < 1e-14) continue
    const inv = 1 / det
    const sx = point.x - t[k]!
    const sy = point.y - t[k + 1]!
    const sz = point.z - t[k + 2]!
    const u = (sx * px + sy * py + sz * pz) * inv
    if (u < 0 || u > 1) continue
    const qx = sy * e1z - sz * e1y
    const qy = sz * e1x - sx * e1z
    const qz = sx * e1y - sy * e1x
    const v = (RX * qx + RY * qy + RZ * qz) * inv
    if (v < 0 || u + v > 1) continue
    if ((e2x * qx + e2y * qy + e2z * qz) * inv > 0) crossings++
  }
  return crossings
}
export const isInside = (surface: Surface, point: THREE.Vector3): boolean => {
  if (!surface.box.containsPoint(point)) return false
  return RAYS.some(([x, y, z]) => crossingsOf(surface.triangles, point, x, y, z) % 2 === 1)
}

const triangle = new THREE.Triangle()
const closest = new THREE.Vector3()
/** The distance to the nearest of the surfaces whose box is within `reach` of the point (the depth of a point outside them). */
export const depthTo = (surfaces: readonly Surface[], point: THREE.Vector3, reach = 0.05): number => {
  let best = Infinity
  for (const surface of surfaces) {
    if (surface.box.distanceToPoint(point) > reach) continue
    const t = surface.triangles
    for (let k = 0; k < t.length; k += 9) {
      triangle.a.set(t[k]!, t[k + 1]!, t[k + 2]!)
      triangle.b.set(t[k + 3]!, t[k + 4]!, t[k + 5]!)
      triangle.c.set(t[k + 6]!, t[k + 7]!, t[k + 8]!)
      triangle.closestPointToPoint(point, closest)
      best = Math.min(best, closest.distanceToSquared(point))
    }
  }
  return Math.sqrt(best)
}

/**
 * The skin of the mannequin as closed surfaces: every drawn piece that is not anatomy (the skin of each segment, the joint pieces, the nose and the lips), the cranium and the jaw
 * as one (the head's surface, cut at the jaw line).
 */
export const skinSurfaces = (root: THREE.Object3D): Surface[] => {
  const surfaces: Surface[] = []
  const head: THREE.Mesh[] = []
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || mesh.userData.anatomy || mesh.name === 'mouth') return
    if (/^(cranium|jaw)$/.test(mesh.name)) head.push(mesh)
    else surfaces.push(surfaceOf(`${mesh.name}@${mesh.parent?.name ?? ''}`, [mesh]))
  })
  surfaces.push(surfaceOf('head', head))
  return surfaces
}

/** How far each piece's outermost vertices lie outside the skin in a pose (metres; pieces wholly inside are left out). */
export const outsideSkin = (root: THREE.Object3D): Map<string, number> => {
  const skin = skinSurfaces(root)
  const worst = new Map<string, number>()
  const point = new THREE.Vector3()
  for (const piece of drawnPieces(root)) {
    const position = piece.mesh.geometry.getAttribute('position')
    for (const v of extremesOf(piece)) {
      point.fromBufferAttribute(position, v).applyMatrix4(piece.mesh.matrixWorld)
      if (skin.some((surface) => isInside(surface, point))) continue
      const depth = depthTo(skin, point)
      if (depth > (worst.get(piece.key) ?? 0)) worst.set(piece.key, depth)
    }
  }
  return worst
}
