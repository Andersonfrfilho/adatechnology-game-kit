/**
 * What the outfit measures on a body at rest, once: the meshes of each part and the boxes the garments are fitted to, each in the space of the bone that carries the part.
 */
import type * as THREE_NS from 'three'

import type { RichRig } from '../rich/animator'
import { isHairMesh } from '../rich/best-builder'

export const node = (value: unknown): THREE_NS.Object3D => value as THREE_NS.Object3D
export const meshesOf = (parent: THREE_NS.Object3D): THREE_NS.Mesh[] => parent.children.filter((child) => (child as THREE_NS.Mesh).isMesh) as THREE_NS.Mesh[]
export const isShoe = (mesh: THREE_NS.Mesh): boolean => mesh.scale.z > 1.5

export type BodyMeasure = {
  readonly torsoMeshes: readonly THREE_NS.Mesh[]
  /** The pelvis meshes drawn on the figure itself, between the trunk and the legs. */
  readonly hipMeshes: readonly THREE_NS.Mesh[]
  readonly torso: THREE_NS.Box3
  readonly head: THREE_NS.Box3
  /** The box of the head without its hair (skull, face, ears, nose): what a closed helmet is fitted round, the hair going under it. */
  readonly skin: THREE_NS.Box3
  /** The meshes the head is drawn with (skull, face, ears, hair), before anything is worn on it. */
  readonly headMeshes: readonly THREE_NS.Mesh[]
  /** The hair on the scalp: a covering worn on the head tucks it under itself. */
  readonly hair: readonly THREE_NS.Mesh[]
  /** The middle of the skull (the largest of the head's meshes, not the jaw or the nose), in the head bone's space: what a covering is fitted round. */
  readonly headCentre: THREE_NS.Vector3
  /** The bone the head meshes ride (they and the eye socket live in its space). */
  readonly headOwner: THREE_NS.Object3D
  /** Each shoe mesh and its box in the shin's space. */
  readonly shoes: readonly { readonly mesh: THREE_NS.Mesh; readonly box: THREE_NS.Box3 }[]
  readonly handGroups: readonly (THREE_NS.Object3D | undefined)[]
  readonly handBoxes: readonly (THREE_NS.Box3 | null)[]
}

const skullCentre = (THREE: typeof THREE_NS, meshes: readonly THREE_NS.Mesh[], boxIn: (meshes: readonly THREE_NS.Mesh[]) => THREE_NS.Box3): THREE_NS.Vector3 => {
  const volume = (box: THREE_NS.Box3): number => {
    const size = box.getSize(new THREE.Vector3())
    return size.x * size.y * size.z
  }
  const boxes = meshes.map((mesh) => boxIn([mesh]))
  const largest = boxes.reduce((best, box) => (volume(box) > volume(best) ? box : best), boxes[0] ?? new THREE.Box3())
  return largest.getCenter(new THREE.Vector3())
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
    skin: boxIn(headOwner, headMeshes.filter((mesh) => !isHairMesh(mesh))),
    headMeshes,
    hair: headMeshes.filter(isHairMesh),
    headCentre: skullCentre(THREE, headMeshes.filter((mesh) => !isHairMesh(mesh)), (meshes) => boxIn(headOwner, meshes)),
    headOwner,
    shoes: rig.legs.flatMap((leg) => {
      const mesh = meshesOf(node(leg.kn)).find(isShoe)
      return mesh ? [{ mesh, box: boxIn(node(leg.kn), [mesh]) }] : []
    }),
    handGroups,
    handBoxes: handGroups.map((group) => (group ? new THREE.Box3().setFromObject(group).applyMatrix4(group.matrixWorld.clone().invert()) : null)),
  }
}
