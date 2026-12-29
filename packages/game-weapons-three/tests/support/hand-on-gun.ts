import * as THREE from 'three'

import { surfaceOf } from './connected-parts'

const FINGERS_ROUND = ['middle', 'ring', 'little'] as const
const BONES = ['MCP', 'PIP', 'DIP'] as const
/** Farther than this is not looked at more closely, metres. */
const FAR = 0.06

/** How far the drawn skin of each of those bones of a hand (`thumbIP`, `middlePIP`) is from the drawn gun, metres: the nearest of its points to the nearest face. */
export const boneGaps = (body: THREE.Object3D, gun: THREE.Object3D, side: 'R' | 'L', bones: readonly string[]): number[] => {
  const point = new THREE.Vector3(), near = new THREE.Vector3(), box = new THREE.Box3()
  const reach = new THREE.Box3().setFromCenterAndSize(body.getObjectByName(`wrist${side}`)!.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(1, 1, 1).multiplyScalar(0.6))
  const faces: { box: THREE.Box3; triangle: THREE.Triangle }[] = []
  gun.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !box.setFromObject(mesh).intersectsBox(reach)) return
    for (const triangle of surfaceOf(mesh).triangles) faces.push({ triangle, box: new THREE.Box3().setFromPoints([triangle.a, triangle.b, triangle.c]) })
  })
  return bones.map((bone) => {
    let gap = FAR
    const joint = body.getObjectByName(`${bone}${side}`)!, seen = new Set<string>()
    const around = new THREE.Box3().setFromCenterAndSize(joint.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(1, 1, 1).multiplyScalar(2 * FAR))
    const close = faces.filter((face) => face.box.intersectsBox(around))
    joint.traverseVisible((node) => {
      const spots = (node as THREE.Mesh).geometry?.getAttribute('position') as THREE.BufferAttribute | undefined
      for (let i = 0; i < (spots?.count ?? 0); i++) {
        point.fromBufferAttribute(spots!, i).applyMatrix4(node.matrixWorld)
        const key = point.toArray().map((n) => n.toFixed(4)).join()
        if (seen.has(key)) continue
        seen.add(key)
        for (const face of close) if (face.box.distanceToPoint(point) < gap) gap = Math.min(gap, face.triangle.closestPointToPoint(point, near).distanceTo(point))
      }
    })
    return gap
  })
}

export type FingerGaps = Record<(typeof FINGERS_ROUND)[number], Record<(typeof BONES)[number], number>>
/** The same for the three fingers that go round a grip: one in the air has none of its bones near. */
export const fingerGaps = (body: THREE.Object3D, gun: THREE.Object3D, side: 'R' | 'L'): FingerGaps => {
  const gaps = boneGaps(body, gun, side, FINGERS_ROUND.flatMap((finger) => BONES.map((bone) => `${finger}${bone}`)))
  return Object.fromEntries(FINGERS_ROUND.map((finger, f) => [finger, Object.fromEntries(BONES.map((bone, b) => [bone, gaps[f * BONES.length + b]!]))])) as FingerGaps
}
