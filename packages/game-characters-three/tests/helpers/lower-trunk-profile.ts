import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import { createMannequin } from '../../src/mannequin'
import type { Mannequin } from '../../src/mannequin'
import type { MANNEQUIN_ROW } from '../../src/testing'

/** What the shading guards of the lower trunk read: the built body at rest, its skin mesh, and the profile of its front on a vertical plane. */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure

export type RowBody = (typeof MANNEQUIN_ROW)[number]

export const posedAt = (body: RowBody) => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = createPosedSkeleton(skeleton)
  const show = (pose: Float64Array): void => {
    poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
  }
  return { skeleton, mannequin, show, rest: () => createPose(skeleton) }
}

export const namedMesh = (mannequin: Mannequin, name: string): THREE.Mesh => {
  let found: THREE.Mesh | undefined
  mannequin.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found = object as THREE.Mesh
  })
  return found!
}

export type Station = { readonly id: string; readonly y: number; readonly side?: number }
export type PelvisInfo = { readonly splitY: number; readonly crotchY: number }

/**
 * The z of the front-most skin on the vertical plane x = `x`, at each y of `ys`: the skin triangles (the side, not the caps) cut by the plane are segments, and the front is the
 * largest z of the segments that span the height.
 */
export const frontProfile = (mesh: THREE.Mesh, x: number, ys: readonly number[]): number[] => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index!
  const skinCount = mesh.geometry.groups[0]!.count
  const segments: [number, number, number, number][] = []
  const corners = [0, 1, 2].map(() => new THREE.Vector3())
  for (let t = 0; t < skinCount; t += 3) {
    corners.forEach((c, k) => c.fromBufferAttribute(position, index.getX(t + k)))
    const cuts: [number, number][] = []
    for (let k = 0; k < 3; k++) {
      const a = corners[k]!
      const b = corners[(k + 1) % 3]!
      if ((a.x - x) * (b.x - x) < 0) {
        const u = (x - a.x) / (b.x - a.x)
        cuts.push([a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u])
      }
    }
    if (cuts.length === 2) segments.push([cuts[0]![0], cuts[0]![1], cuts[1]![0], cuts[1]![1]])
  }
  return ys.map((y) => {
    let front = -Infinity
    for (const [y0, z0, y1, z1] of segments) {
      if ((y - y0) * (y - y1) > 0 || y0 === y1) continue
      front = Math.max(front, z0 + ((z1 - z0) * (y - y0)) / (y1 - y0))
    }
    return front
  })
}

/** The pitch of the front (degrees, positive when the surface recedes going down) over the metre-fraction `h` below `y` and above it, and how much it changes per centimetre across `y`. */
export const pitchChange = (mesh: THREE.Mesh, x: number, y: number, h = 0.01): { readonly below: number; readonly above: number; readonly perCm: number } => {
  const [z0, z1, z2] = frontProfile(mesh, x, [y - h, y, y + h]) as [number, number, number]
  const below = (Math.atan2(z1 - z0, h) * 180) / Math.PI
  const above = (Math.atan2(z2 - z1, h) * 180) / Math.PI
  return { below, above, perCm: Math.abs(above - below) / (h / 0.01) }
}
