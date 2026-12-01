import type * as THREE_NS from 'three'
import type { HandPose } from '@adatechnology/game-contracts'

type Three = typeof THREE_NS

/**
 * How a hand that goes to a part of the gun stays outside it, in metres of the model: the palm and the base of the fingers as a box (`palm`), how much of it may sink into a
 * solid before the hand is pushed out (`tolerance`), and how far past the surface it is put (`margin`). The part the hand works is not a solid for it: the fingers close on that one.
 */
export const HAND_CLEARANCE = {
  palm: { length: 0.09, thickness: 0.03, width: 0.085 },
  tolerance: 0.002,
  margin: 0.003,
  /** Each pass pushes out of the deepest solid; this many passes settle a hand between two. */
  passes: 6,
  /** A solid thinner than this (m) is a detail (a pin, a sight blade), not something the hand goes round. */
  thinnest: 0.012,
} as const

/** A box of geometry of the gun the hand keeps out of. */
export interface Solid {
  readonly mesh: THREE_NS.Mesh
  readonly box: THREE_NS.Box3
}

/** The solids of a model: the meshes with volume, except the ones under `exempt` (the part the hand works). */
export const solidsOf = (root: THREE_NS.Object3D, exempt: readonly THREE_NS.Object3D[]): Solid[] => {
  const solids: Solid[] = []
  const under = (node: THREE_NS.Object3D | null): boolean => (node ? exempt.includes(node) || under(node.parent) : false)
  root.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh || under(mesh)) return
    mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox
    if (box) solids.push({ mesh, box })
  })
  return solids
}

/**
 * The pose with its palm out of every solid, or the pose itself when nothing holds it more than `tolerance`. The palm is a box and a solid a box: where they overlap, the palm is moved along
 * the way of its own axes (the back of the hand, the fingers, across) that takes the least to separate them (the separating-axis test), the deepest solid first, a few passes.
 */
export function clearOfSolids(THREE: Three, pose: HandPose, solids: readonly Solid[]): HandPose {
  const { palm } = HAND_CLEARANCE
  const quaternion = new THREE.Quaternion(...pose.quaternion)
  const position = new THREE.Vector3(...pose.position)
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((axis) => axis.applyQuaternion(quaternion))
  const halves = [palm.length / 2, palm.thickness / 2, palm.width / 2]
  const reach = Math.hypot(...halves)
  const scale = new THREE.Vector3()
  const corner = new THREE.Vector3()
  const centre = new THREE.Vector3()
  let moved = false
  for (let pass = 0; pass < HAND_CLEARANCE.passes; pass++) {
    let deepest: number = HAND_CLEARANCE.tolerance
    const push = new THREE.Vector3()
    for (const { mesh, box } of solids) {
      mesh.updateWorldMatrix(true, false)
      scale.setFromMatrixScale(mesh.matrixWorld)
      if (Math.min(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) * Math.min(scale.x, scale.y, scale.z) < HAND_CLEARANCE.thinnest) continue
      // a solid the palm cannot reach is left out before its corners are projected
      const sphere = mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere)
      if (sphere && centre.copy(sphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(position) > sphere.radius * Math.max(scale.x, scale.y, scale.z) + reach) continue
      const low = [Infinity, Infinity, Infinity]
      const high = [-Infinity, -Infinity, -Infinity]
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        corner.set(x, y, z).applyMatrix4(mesh.matrixWorld)
        axes.forEach((axis, index) => {
          const along = corner.dot(axis)
          low[index] = Math.min(low[index] ?? Infinity, along)
          high[index] = Math.max(high[index] ?? -Infinity, along)
        })
      }
      // along each axis of the palm: how far it is inside the solid, and which way is the short way out
      let nearest = Infinity
      let way: THREE_NS.Vector3 | null = null
      let overlaps = true
      for (let index = 0; index < 3 && overlaps; index++) {
        const at = position.dot(axes[index]!)
        const up = (high[index] ?? 0) - (at - (halves[index] ?? 0))
        const down = at + (halves[index] ?? 0) - (low[index] ?? 0)
        if (up <= 0 || down <= 0) overlaps = false
        else if (Math.min(up, down) < nearest) {
          nearest = Math.min(up, down)
          way = axes[index]!.clone().multiplyScalar(up < down ? 1 : -1)
        }
      }
      if (!overlaps || !way || nearest <= deepest) continue
      deepest = nearest
      push.copy(way).multiplyScalar(nearest + HAND_CLEARANCE.margin)
    }
    if (push.lengthSq() === 0) break
    position.add(push)
    moved = true
  }
  return moved ? { position: [position.x, position.y, position.z], quaternion: pose.quaternion } : pose
}
