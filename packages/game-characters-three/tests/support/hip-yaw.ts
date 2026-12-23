import * as THREE from 'three'

/** The heading of a drawn body's hips (radians, about the vertical): from where its two hip joints are in the world. */
export const hipYawOf = (root: THREE.Object3D): number => {
  root.updateWorldMatrix(true, true)
  const left = root.getObjectByName('hipL')!.getWorldPosition(new THREE.Vector3())
  const right = root.getObjectByName('hipR')!.getWorldPosition(new THREE.Vector3())
  return Math.atan2(-(left.z - right.z), left.x - right.x)
}

/** The short way from heading `a` to heading `b` (radians). */
export const turnBetween = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a))

/** Where a drawn body's hips are over the floor (world x and z, metres), into `out`: half way between its two hip joints. */
export const hipPlaceOf = (root: THREE.Object3D, out: THREE.Vector2): THREE.Vector2 => {
  root.updateWorldMatrix(true, true)
  const left = root.getObjectByName('hipL')!.getWorldPosition(new THREE.Vector3())
  const right = root.getObjectByName('hipR')!.getWorldPosition(new THREE.Vector3())
  return out.set((left.x + right.x) / 2, (left.z + right.z) / 2)
}
