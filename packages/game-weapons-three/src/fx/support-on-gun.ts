import type * as THREE_NS from 'three'

import { HAND_HOLD, handFrame } from './hand-hold'
import type { HandAnchor } from './hand-hold'

/**
 * Where the support hand takes a long gun fed by magazines, measured on what is drawn: under the handguard, or closed round a grip that hangs from it. Nothing here knows the name of a gun or of a piece. All of it for the
 * left hand of a right-handed shooter, in the frame of the model's root; `handedHold` mirrors it.
 */
type Three = typeof THREE_NS

/** Half the breadth of a hand: what is drawn this far along from its middle is what it lies on, metres. */
const HALF_HAND = 0.035
/**
 * The hands of each hold, CHOSEN and then measured on the drawn body (`hand-on-gun.ts`): `turn` the fingers toward the outer side about a grip that hangs, so that the palm comes from behind it, as the forearm does, and `cant` up across it: the forearm rises to the grip, and a fist square on it asks the wrist for more than it bends; `rise` the
 * fingers up the far side of a handguard and `slant` ahead along it, radians; `along`: how far along the fingers from the middle of the palm the middle of what is held lies, metres.
 */
export const SUPPORT_HOLD = { post: { turn: 0.4, cant: 0.3, along: 0.026 }, under: { rise: 0.2, slant: 0.73, along: 0.03 } } as const

/** The corners of what is drawn of `object`, in the frame of `root`. */
const cornersOf = (THREE: Three, root: THREE_NS.Object3D, object: THREE_NS.Object3D, left: ReadonlySet<THREE_NS.Object3D>): THREE_NS.Vector3[] => {
  root.updateWorldMatrix(true, true)
  const out: THREE_NS.Vector3[] = [], back = root.matrixWorld.clone().invert(), into = new THREE.Matrix4()
  const walk = (node: THREE_NS.Object3D): void => {
    if (left.has(node) || !node.visible) return
    const mesh = node as THREE_NS.Mesh
    if (mesh.isMesh) {
      const at = mesh.geometry.getAttribute('position')
      into.multiplyMatrices(back, mesh.matrixWorld)
      for (let i = 0; i < at.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(into))
    }
    for (const child of node.children) walk(child)
  }
  walk(object)
  return out
}

export interface HeldUnder {
  readonly anchor: HandAnchor
  /** The middle of what is held in the frame of the hand, and its half thickness there: what the fist turns about (`HeldTool.hafts`). */
  readonly haft: { readonly along: number; readonly depth: number; readonly half: number }
}

/** The palm laid flat on what is drawn round `middle`: out along the back of the hand until it touches. */
const layPalm = (corners: readonly THREE_NS.Vector3[], middle: THREE_NS.Vector3, quaternion: THREE_NS.Quaternion, along: number, part: THREE_NS.Object3D): HeldUnder => {
  const fingers = middle.clone().set(1, 0, 0).applyQuaternion(quaternion), back = middle.clone().set(0, 1, 0).applyQuaternion(quaternion)
  const half = corners.reduce((most, corner) => Math.max(most, corner.dot(back) - middle.dot(back)), 0)
  return {
    anchor: { part, offset: middle.clone().addScaledVector(back, half + HAND_HOLD.palm).addScaledVector(fingers, -along), quaternion },
    haft: { along, depth: half + HAND_HOLD.palm, half },
  }
}

export interface SupportOptions {
  readonly THREE: Three
  readonly root: THREE_NS.Object3D
  /** What the anchor hangs from. */
  readonly part: THREE_NS.Object3D
}

/** The hand under a handguard at `x` along it, its line (`y`) in the middle of the gun; `left`: what moves on the gun and is not held. */
export const underHandguard = ({ THREE, root, part }: SupportOptions, x: number, y: number, left: readonly THREE_NS.Object3D[]): HeldUnder => {
  const { rise, slant, along } = SUPPORT_HOLD.under
  const quaternion = handFrame(THREE, new THREE.Vector3(0, Math.sin(rise), Math.cos(rise)), new THREE.Vector3(0, -Math.cos(rise), Math.sin(rise)))
  quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), slant))
  const corners = cornersOf(THREE, root, root, new Set(left)).filter((at) => Math.abs(at.x - x) < HALF_HAND)
  return layPalm(corners, new THREE.Vector3(x, y, 0), quaternion, along, part)
}

/** The fist round a grip that hangs (`object`): its line from the middle of its upper end to that of its lower one. */
export const roundPost = ({ THREE, root, part }: SupportOptions, object: THREE_NS.Object3D): HeldUnder => {
  const { turn, cant, along } = SUPPORT_HOLD.post
  const corners = cornersOf(THREE, root, object, new Set())
  const box = new THREE.Box3().setFromPoints(corners), height = box.max.y - box.min.y
  const middleOf = (from: number, to: number): THREE_NS.Vector3 => new THREE.Box3().setFromPoints(corners.filter(({ y }) => y >= box.min.y + height * from && y <= box.min.y + height * to)).getCenter(new THREE.Vector3())
  const low = middleOf(0, 0.25), high = middleOf(0.45, 0.8)
  const up = high.clone().sub(low).setZ(0).normalize(), middle = low.lerp(high, 0.6)
  const quaternion = handFrame(THREE, new THREE.Vector3(up.y, -up.x, 0), new THREE.Vector3(0, 0, -1))
  quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(up, turn)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -cant))
  return layPalm(corners.filter((at) => Math.abs(at.clone().sub(middle).dot(up)) < HALF_HAND), middle, quaternion, along, part)
}
