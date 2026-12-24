import type * as THREE_NS from 'three'
import * as THREE from 'three'

import type { MannequinAvatar } from '../../src/test-area/mannequin-avatar'

/** What the first-person camera draws of the player's own body, read off the meshes: how near the lens a part comes inside the view (nearer than the near plane, it is cut open), and what covers the view. */

type Hook = (renderer: unknown, scene: unknown, camera: unknown, geometry: unknown, material: unknown, group: unknown) => void
const materialsOf = (mesh: THREE.Mesh): THREE.Material[] => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])

/** The meshes of `avatar` that `camera` draws now (their render hooks run). */
export const ownDrawnBy = (avatar: MannequinAvatar, camera: THREE.Camera): THREE.Mesh[] => {
  const drawn: THREE.Mesh[] = []
  avatar.root.updateMatrixWorld(true)
  // the room hides the body while a scripted view stands away from its eyes: its parts are read all the same
  for (const part of avatar.root.children) part.traverseVisible((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const material = materialsOf(mesh)[0]!
    if (!material.visible) return
    ;(mesh.onBeforeRender as unknown as Hook)(null, null, camera, null, material, null)
    if (material.colorWrite) drawn.push(mesh)
    ;(mesh.onAfterRender as unknown as Hook)(null, null, camera, null, material, null)
  })
  return drawn
}

/** The joint a mesh hangs from, the thighs of the one skin of the lower trunk told apart by the vertex. */
const partOf = (mesh: THREE_NS.Object3D, vertex: number): string => {
  const side = (mesh.userData['lowerTrunk'] as { thighSide: Int8Array } | undefined)?.thighSide[vertex] ?? 0
  return side === 0 ? mesh.parent!.name : 'thigh'
}

const toView = new THREE.Matrix4()
const corner = new THREE.Vector3()
/** The least depth (metres along the look) at which any part of `meshes` stands inside the view of `camera`, and the joint it hangs from; Infinity with none in the view. */
export const nearestInView = (camera: THREE.PerspectiveCamera, meshes: readonly THREE.Mesh[]): { readonly depth: number; readonly part: string } => {
  const up = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom
  const across = up * camera.aspect
  let depth = Infinity, part = ''
  // the sides of the view through the eye: a point is inside where all of them are positive (z is the depth)
  const inside = [(p: readonly number[]) => p[2]! * across - p[0]!, (p: readonly number[]) => p[2]! * across + p[0]!, (p: readonly number[]) => p[2]! * up - p[1]!, (p: readonly number[]) => p[2]! * up + p[1]!]
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    toView.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    const seen: number[][] = []
    for (let v = 0; v < position.count; v++) {
      corner.fromBufferAttribute(position, v).applyMatrix4(toView)
      seen.push([corner.x, corner.y, -corner.z])
    }
    for (let t = 0; t < (index ? index.count : position.count); t += 3) {
      const at = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k))
      let polygon = at.map((v) => seen[v]!)
      if (polygon.every((p) => p[2]! >= depth) || polygon.every((p) => p[2]! <= 0)) continue
      for (const side of inside) {
        const clipped: number[][] = []
        polygon.forEach((p, k) => {
          const next = polygon[(k + 1) % polygon.length]!
          const a = side(p), b = side(next)
          if (a >= 0) clipped.push(p)
          if (a >= 0 !== b >= 0) clipped.push(p.map((x, c) => x + ((next[c]! - x) * a) / (a - b)))
        })
        polygon = clipped
      }
      for (const p of polygon) {
        if (p[2]! >= depth) continue
        depth = p[2]!
        part = partOf(mesh, at[0]!)
      }
    }
  }
  return { depth, part }
}

const caster = new THREE.Raycaster()
const direction = new THREE.Vector3()
const normal = new THREE.Vector3()
/** What stands first along a ray of the view (`x`, `y` from -1 to 1) past the near plane, both sides of each skin, or null. */
export const ownAlong = (camera: THREE.PerspectiveCamera, meshes: readonly THREE.Mesh[], x: number, y: number): { readonly part: string; readonly distance: number; readonly inside: boolean } | null => {
  const sides = new Map(meshes.flatMap(materialsOf).map((material) => [material, material.side] as const))
  for (const material of sides.keys()) material.side = THREE.DoubleSide
  direction.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize()
  caster.set(camera.position, direction)
  caster.near = camera.near / camera.getWorldDirection(normal).dot(direction)
  const hit = caster.intersectObjects([...meshes], false)[0]
  for (const [material, side] of sides) material.side = side
  return hit ? { part: partOf(hit.object, hit.face!.a), distance: hit.distance, inside: normal.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld).dot(direction) > 0 } : null
}
