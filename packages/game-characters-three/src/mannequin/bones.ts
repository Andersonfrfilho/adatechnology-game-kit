import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'

/**
 * The levels of the body, as data (spec 027, niveis-musculos-orgaos.md): what each shows. `skin` is the opacity of the skin (and of the lids: 0 hides it), `bones` the skeleton,
 * `hardware` the mannequin's joint balls and pins (not anatomy: shown with the opaque skin only), `hair` the hair. A level of muscles or organs is one more entry here (and the pieces it draws),
 * nothing else changes: the order of the array is the order of the bench's slider.
 */
export type BodyLevel = { readonly id: string; readonly skin: number; readonly bones: boolean; readonly hardware: boolean; readonly hair: boolean }
/** Drawing choice, not anatomy: how see-through the skin is at the translucent level. */
const TRANSLUCENT = 0.3
export const BODY_LEVELS: readonly BodyLevel[] = [
  { id: 'skin', skin: 1, bones: false, hardware: true, hair: true },
  { id: 'skin_translucent', skin: TRANSLUCENT, bones: true, hardware: false, hair: false },
  { id: 'skeleton', skin: 0, bones: true, hardware: false, hair: false },
]

/**
 * The size of the bone end at a joint (`sections.joints`: humeral head, epicondyles, styloids, femoral head, malleoli, metacarpal head). Where the table has no row the nearest sourced size
 * stands in, and the spec says so: the vertebral bodies take the femoral head's, the neck, the jaw and the head's base the wrist's, the clavicle, the fingers and the toes the knuckle's.
 */
const SIZE_OF: Readonly<Record<string, pure.JointSizeId>> = {
  shoulder: 'shoulder', elbow: 'elbow', forearm: 'elbow', wrist: 'wrist', hip: 'hip', knee: 'knee', ankle: 'ankle',
  pelvis: 'hip', lumbar: 'hip', thoracic: 'hip', neck: 'wrist', head: 'wrist', jaw: 'wrist',
}
/** Drawing ratio, not anatomy: how much of the room a bone end has (the size of the end, or of the head) the bone takes; the skin and the soft tissue are the rest, so no bone reaches the skin. */
const BONE_FIT = 0.6
/** Drawing ratio: a bone that ends at a tip (a fingertip, the toes, the jaw's chin) is this much as thick there as at its start. */
const TIP_TAPER = 0.5
const CYLINDER_SEGMENTS = 12

/** What a bone is, for the checks: the joint it starts at and the joint it ends at (`null` for a tip: the skull, a fingertip). */
export type BoneInfo = { readonly joint: string; readonly to: string | null; readonly radiusFrom: number; readonly radiusTo: number }
export type Bones = {
  readonly meshes: readonly THREE_NS.Mesh[]
  setVisible(visible: boolean): void
}

/**
 * The skeleton drawn from the pure one and nothing else: a bone for each segment a joint carries (joint to its end, a tapered cylinder from the size of the bone end at the joint to that
 * of the joint it reaches), one for each link that is not a joint's main child (the pelvic bar to each hip, the clavicle's root, the carpal to each finger and the thumb), and the skull
 * (an ellipsoid of the head's measures). Each bone is a child of the node of the joint it starts at, so it follows the pose with the joint: nothing is written per frame. The eyes are
 * soft organs and have no bone. `shifts` moves the bones of a joint whose piece is not centred on its node (the toes: the bone runs along one toe, which lies off the ankle's axis).
 */
export const createBones = (THREE: Three, skeleton: pure.Skeleton, nodes: ReadonlyMap<string, THREE_NS.Object3D>, material: THREE_NS.Material, shifts: Readonly<Record<string, readonly [number, number, number]>> = {}): Bones => {
  const { defs, count, offset, endOffset, measures } = skeleton
  const S = measures.sections
  /** The sections beside each bone end: the end is never wider than the narrowest of them (the same rule the joint pieces of the skin follow). */
  const beside: Readonly<Record<pure.JointSizeId, readonly { readonly breadth: number; readonly depth: number }[]>> = {
    shoulder: [S.upperArm.proximal],
    elbow: [S.upperArm.distal, S.forearm.proximal],
    wrist: [S.forearm.distal],
    hip: [S.thigh.proximal],
    knee: [S.thigh.distal, S.shank.proximal],
    ankle: [S.shank.distal],
    knuckle: [],
  }
  const radiusAt = (base: string): number => {
    const size = SIZE_OF[base] ?? 'knuckle'
    return (BONE_FIT * Math.min(S.joints[size], ...beside[size].flatMap((section) => [section.breadth, section.depth]))) / 2
  }
  const tipOf = (radius: number): number => radius * TIP_TAPER
  const meshes: THREE_NS.Mesh[] = []
  const Y = new THREE.Vector3(0, 1, 0)
  const direction = new THREE.Vector3()
  /** One bone from `joint` along `vector` (its frame) with the radii at its two ends. */
  const bone = (joint: number, to: number | null, vector: readonly [number, number, number], radiusFrom: number, radiusTo: number): void => {
    direction.set(vector[0], vector[1], vector[2])
    const length = direction.length()
    const made = new THREE.Mesh(new THREE.CylinderGeometry(radiusTo, radiusFrom, length, CYLINDER_SEGMENTS, 1), material)
    made.position.set(vector[0] / 2, vector[1] / 2, vector[2] / 2)
    made.quaternion.setFromUnitVectors(Y, direction.divideScalar(length))
    made.name = to === null ? `bone:${defs[joint]!.id}` : `bone:${defs[joint]!.id}>${defs[to]!.id}`
    made.userData.bone = { joint: defs[joint]!.id, to: to === null ? null : defs[to]!.id, radiusFrom, radiusTo } satisfies BoneInfo
    const shift = shifts[defs[joint]!.id]
    if (shift) made.position.add(direction.set(shift[0], shift[1], shift[2]))
    nodes.get(defs[joint]!.id)!.add(made)
    meshes.push(made)
  }
  const vec = (array: Float64Array, i: number): [number, number, number] => [array[i * 3]!, array[i * 3 + 1]!, array[i * 3 + 2]!]
  const EPSILON = 1e-9
  for (let i = 0; i < count; i++) {
    const def = defs[i]!
    if (def.base === 'eye') continue
    const carried = vec(endOffset, i)
    const reaches = skeleton.children[i]!.find((c) => Math.hypot(...vec(offset, c).map((v, k) => v - carried[k]!) as [number, number, number]) < EPSILON)
    if (def.base === 'head') {
      // the cranium: an ellipsoid from the skull base (the head joint) to the vertex, of the head's breadth and depth (the face is drawn around the same ellipsoid)
      const top = Math.hypot(...carried)
      const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material)
      skull.scale.set((BONE_FIT * measures.headBreadth) / 2, top / 2, (BONE_FIT * measures.headDepth) / 2)
      skull.position.set(0, top / 2, 0)
      skull.name = 'bone:head'
      skull.userData.bone = { joint: def.id, to: null, radiusFrom: skull.scale.x, radiusTo: skull.scale.x } satisfies BoneInfo
      nodes.get(def.id)!.add(skull)
      meshes.push(skull)
    } else if (Math.hypot(...carried) > EPSILON) {
      // a bone that ends at a tip stops short of it by its own thickness and a half: the tip of the segment is the surface of the skin
      const length = Math.hypot(...carried)
      const radius = radiusAt(def.base)
      const stops = reaches === undefined ? 1 - (3 * radius) / length : 1
      bone(i, reaches ?? null, carried.map((v) => v * stops) as [number, number, number], radius, reaches === undefined ? tipOf(radius) : radiusAt(defs[reaches]!.base))
    }
    // the links that are not the main child: the child's own bone starts at the child, so this one reaches it from here
    for (const c of skeleton.children[i]!) {
      const child = defs[c]!
      if (c === reaches || child.base === 'eye') continue
      const link = vec(offset, c)
      if (Math.hypot(...link) > EPSILON) bone(i, c, link, radiusAt(def.base), radiusAt(child.base))
    }
  }
  return {
    meshes,
    setVisible(visible) {
      for (const mesh of meshes) mesh.visible = visible
    },
  }
}
