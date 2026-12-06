/**
 * What the outfit measures on a body at rest, once: the meshes of each part and the boxes the garments are fitted to, each in the space of the bone that carries the part.
 */
import type * as THREE_NS from 'three'

import type { RichRig } from '../rich/animator'

export const node = (value: unknown): THREE_NS.Object3D => value as THREE_NS.Object3D
export const meshesOf = (parent: THREE_NS.Object3D): THREE_NS.Mesh[] => parent.children.filter((child) => (child as THREE_NS.Mesh).isMesh) as THREE_NS.Mesh[]
export const isShoe = (mesh: THREE_NS.Mesh): boolean => mesh.scale.z > 1.5

export type BodyMeasure = {
  readonly torsoMeshes: readonly THREE_NS.Mesh[]
  /** The pelvis meshes drawn on the figure itself, between the trunk and the legs. */
  readonly hipMeshes: readonly THREE_NS.Mesh[]
  readonly torso: THREE_NS.Box3
  readonly head: THREE_NS.Box3
  /** The bone the head meshes ride (they and the eye socket live in its space). */
  readonly headOwner: THREE_NS.Object3D
  /** Each shoe mesh and its box in the shin's space. */
  readonly shoes: readonly { readonly mesh: THREE_NS.Mesh; readonly box: THREE_NS.Box3 }[]
  readonly handGroups: readonly (THREE_NS.Object3D | undefined)[]
  readonly handBoxes: readonly (THREE_NS.Box3 | null)[]
}

export const measureBody = (THREE: typeof THREE_NS, rig: RichRig, root: THREE_NS.Object3D): BodyMeasure => {
  root.updateWorldMatrix(true, true)
  const boxIn = (space: THREE_NS.Object3D, meshes: readonly THREE_NS.Mesh[]): THREE_NS.Box3 => {
    const box = new THREE.Box3()
    const toSpace = space.matrixWorld.clone().invert()
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox()
      const geometryBox = mesh.geometry.boundingBox
      if (geometryBox) box.union(geometryBox.clone().applyMatrix4(toSpace.clone().multiply(mesh.matrixWorld)))
    }
    return box
  }
  const skipping = [...rig.arms.map((arm) => node(arm.g)), node(rig.headG)]
  const torsoMeshes: THREE_NS.Mesh[] = []
  node(rig.upper).traverse((object) => {
    if (!(object as THREE_NS.Mesh).isMesh) return
    for (let owner: THREE_NS.Object3D | null = object; owner && owner !== node(rig.upper); owner = owner.parent) if (skipping.includes(owner)) return
    torsoMeshes.push(object as THREE_NS.Mesh)
  })
  const headOwner = node(rig.headG).children[0] ?? node(rig.headG)
  const headMeshes = meshesOf(headOwner)
  const torso = boxIn(node(rig.upper), torsoMeshes)
  torso.max.y = Math.min(torso.max.y, boxIn(node(rig.upper), headMeshes).min.y + 0.03)
  const handGroups = rig.arms.map((arm) => node(arm.el).children.find((child) => child.name.startsWith('hand_group')))
  return {
    torsoMeshes,
    hipMeshes: meshesOf(node(rig.fig)),
    torso,
    head: boxIn(headOwner, headMeshes),
    headOwner,
    shoes: rig.legs.flatMap((leg) => {
      const mesh = meshesOf(node(leg.kn)).find(isShoe)
      return mesh ? [{ mesh, box: boxIn(node(leg.kn), [mesh]) }] : []
    }),
    handGroups,
    handBoxes: handGroups.map((group) => (group ? new THREE.Box3().setFromObject(group).applyMatrix4(group.matrixWorld.clone().invert()) : null)),
  }
}
