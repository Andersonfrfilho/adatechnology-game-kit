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
/** What is this near the end of a piece is its end, metres. */
const EDGE = 0.002
/**
 * The hands of each hold, CHOSEN and then measured on the drawn body (`hand-on-gun.ts`): `turn` the fingers toward the outer side about a grip that hangs, so that the palm comes from behind it, as the forearm does, and `cant` up across it: the forearm rises to the grip, and a fist square on it asks the wrist for more than it bends; `rise` the
 * fingers up the far side of a handguard and `slant` ahead along it, radians; `fitted` is the post of a piece put on under a handguard, farther ahead, and `ramp` the palm under one that lies along the gun, both found by search; `along`: how far along the fingers from the middle of the palm the middle of what is held lies, metres.
 */
export const SUPPORT_HOLD = { post: { turn: 0.4, cant: 0.3, along: 0.026 }, under: { rise: 0.2, slant: 0.73, along: 0.03 }, fitted: { turn: 0.954, cant: 0.594, along: 0.016 }, ramp: { rise: -0.454, slant: 1.007, along: 0.04 } } as const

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
export const roundPost = ({ THREE, root, part }: SupportOptions, object: THREE_NS.Object3D, hold: Readonly<Record<'turn' | 'cant' | 'along', number>> = SUPPORT_HOLD.post): HeldUnder => {
  const { turn, cant, along } = hold
  const corners = cornersOf(THREE, root, object, new Set())
  const box = new THREE.Box3().setFromPoints(corners), height = box.max.y - box.min.y
  const middleOf = (from: number, to: number): THREE_NS.Vector3 => new THREE.Box3().setFromPoints(corners.filter(({ y }) => y >= box.min.y + height * from && y <= box.min.y + height * to)).getCenter(new THREE.Vector3())
  const low = middleOf(0, 0.25), high = middleOf(0.45, 0.8)
  const up = high.clone().sub(low).setZ(0).normalize(), middle = low.lerp(high, 0.6)
  const quaternion = handFrame(THREE, new THREE.Vector3(up.y, -up.x, 0), new THREE.Vector3(0, 0, -1))
  quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(up, turn)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -cant))
  return layPalm(corners.filter((at) => Math.abs(at.clone().sub(middle).dot(up)) < HALF_HAND), middle, quaternion, along, part)
}

/** Where the support hand takes a grip fitted under the handguard, by its shape alone: the fist round one that hangs, the palm under the ramp of one that lies along the gun. */
export const onFittedGrip = (on: SupportOptions, object: THREE_NS.Object3D): HeldUnder & { readonly hangs: boolean } => {
  const { THREE, root, part } = on
  const corners = cornersOf(THREE, root, object, new Set())
  const { min, max } = new THREE.Box3().setFromPoints(corners), length = max.x - min.x
  if (max.y - min.y > length) return { ...roundPost(on, object, SUPPORT_HOLD.fitted), hangs: true }
  // the ramp: from its deepest point up to its front end
  const lowest = corners.filter(({ y }) => y < min.y + EDGE), front = corners.filter(({ x }) => x > max.x - EDGE)
  const deepAt = Math.max(...lowest.map(({ x }) => x)), frontAt = Math.min(...front.map(({ y }) => y))
  const ramp = Math.atan2(frontAt - min.y, max.x - deepAt)
  const { rise, slant, along } = SUPPORT_HOLD.ramp
  const quaternion = handFrame(THREE, new THREE.Vector3(0, Math.sin(rise), Math.cos(rise)), new THREE.Vector3(0, -Math.cos(rise), Math.sin(rise)))
  quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), slant)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ramp))
  const middle = new THREE.Vector3((deepAt + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2)
  return { ...layPalm(corners.filter(({ x }) => Math.abs(x - middle.x) < HALF_HAND), middle, quaternion, along, part), hangs: false }
}
