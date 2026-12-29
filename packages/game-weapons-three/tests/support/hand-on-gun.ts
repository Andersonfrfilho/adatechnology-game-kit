import * as THREE from 'three'

import { surfaceOf } from './connected-parts'

/** How far the drawn skin of each bone of the fingers round the grip is from the drawn gun, metres: the nearest of its points to the nearest face. A finger in the air has none of its bones near. */
export const FINGERS_ROUND = ['middle', 'ring', 'little'] as const
const BONES = ['MCP', 'PIP', 'DIP'] as const
/** Farther than this is not looked at more closely. */
const FAR = 0.06

export type FingerGaps = Record<(typeof FINGERS_ROUND)[number], Record<(typeof BONES)[number], number>>

export const fingerGaps = (body: THREE.Object3D, gun: THREE.Object3D, side: 'R' | 'L'): FingerGaps => {
  const point = new THREE.Vector3(), near = new THREE.Vector3(), box = new THREE.Box3()
  const wrist = body.getObjectByName(`wrist${side}`)!.getWorldPosition(new THREE.Vector3())
  const reach = new THREE.Box3().setFromCenterAndSize(wrist, new THREE.Vector3(1, 1, 1).multiplyScalar(0.6))
  const faces: { box: THREE.Box3; triangle: THREE.Triangle }[] = []
  gun.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !box.setFromObject(mesh).intersectsBox(reach)) return
    for (const triangle of surfaceOf(mesh).triangles) faces.push({ triangle, box: new THREE.Box3().setFromPoints([triangle.a, triangle.b, triangle.c]) })
  })
  const gapOf = (joint: THREE.Object3D): number => {
    let gap = FAR
    const around = box.setFromCenterAndSize(joint.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(1, 1, 1).multiplyScalar(2 * FAR)).clone()
    const close = faces.filter((face) => face.box.intersectsBox(around))
    const seen = new Set<string>()
    const look = (node: THREE.Object3D): void => {
      if (!node.visible) return
      const spots = (node as THREE.Mesh).geometry?.getAttribute('position') as THREE.BufferAttribute | undefined
      for (let i = 0; i < (spots?.count ?? 0); i++) {
        point.fromBufferAttribute(spots!, i).applyMatrix4(node.matrixWorld)
        const key = point.toArray().map((n) => n.toFixed(4)).join()
        if (seen.has(key)) continue
        seen.add(key)
        for (const face of close) if (face.box.distanceToPoint(point) < gap) gap = Math.min(gap, face.triangle.closestPointToPoint(point, near).distanceTo(point))
      }
      node.children.forEach(look)
    }
    look(joint)
    return gap
  }
  return Object.fromEntries(FINGERS_ROUND.map((finger) => [finger, Object.fromEntries(BONES.map((bone) => [bone, gapOf(body.getObjectByName(`${finger}${bone}${side}`)!)]))])) as FingerGaps
}
