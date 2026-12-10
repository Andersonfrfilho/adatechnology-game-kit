import type * as THREE_NS from 'three'
import type { HoldFrame } from '@adatechnology/game-contracts'

import { BODY_HOLD, reachScale } from './body-hold'
import type { HandAnchor, MirrorPlane } from './hand-hold'

/**
 * How a body carries a tool held by its handle at rest, in third person (owner, 2026-12-08). The rest is written as the working hand's pose, wrist straight, so the arm always reaches
 * it: a fist closed round a handle has its knuckles along the forearm and the handle across the palm, so the forearm's way is the edge's way and the handle stands across it.
 * Grips are metres of a grown body in the frame of the right shoulder's pocket (x right, y up, -z ahead), turned with the body's facing only.
 */
export const REST_HOLD = {
  /** In one hand: the arm hanging relaxed at the side, the elbow bent, the fist ahead of the hip, the tool upright near its base. */
  one: {
    grip: [0.12, -0.42, -0.24],
    /** The forearm's way below level, radians. */
    forearmDown: 0.75,
    /** The wrist bent toward the thumb (radial deviation, a wrist goes to about 0.35), standing the tool up from square to the forearm. */
    radial: 0.3,
    /** The tool leaned out of the body's front plane toward the working side, radians (none in one hand). */
    across: 0,
  },
  /**
   * In two hands, a low ready with the working arm drawn in (owner, 2026-12-08, repouso-lado.jpg: both arms reached out nearly straight and leaned the same way): its upper arm hangs
   * straight down at the ribs (`upperArm`, radians ahead of straight down), the elbow bent near a right angle (`elbow`, the flexion), so the upper fist is at the lower chest, close to
   * the body, holding the haft up there; the forearm is then a little above level, the handle about square to it leans its head a little back and its base
   * ahead and low, where the support hand holds it farther out. The wrist bends a little toward the little finger (`radial` below 0) and the handle leans across the body to the
   * working side (`across`), so a long haft's head stands beside the face, over the working shoulder: bent toward the thumb, or upright, it came back into the face as a blow ended. The
   * working grip and the forearm's way follow from the arm (`armRest`), at the body's own reach.
   */
  two: {
    upperArm: 0,
    elbow: 1.75,
    radial: -0.05,
    across: 0.38,
  },
  /**
   * A tool on a side handle (a tonfa, the `sideHandle` mark) carried in guard in one hand: the forearm a little below level, the wrist straight (the shaft lies along the forearm, so
   * any bend of the wrist takes it off the forearm), and the forearm turned in toward the body's middle (`inward`, radians about the vertical) as the arm hangs it from an elbow out
   * at the side.
   */
  guard: {
    grip: [0.1, -0.36, -0.3],
    forearmDown: 0.3,
    radial: 0,
    across: 0,
    inward: 0.35,
  },
} as const

/** A rest written as the working hand's grip and the forearm's way: one hand's as it is, two hands' from the arm that holds it there (`armRest`). */
type Rest = { readonly grip: readonly [number, number, number]; readonly forearmDown: number; readonly radial: number; readonly across: number; readonly inward?: number }

/**
 * The working hand's grip and its forearm's way from an arm bent as `REST_HOLD.two` says: the upper arm and the forearm (to the middle of the palm) each half of the arm's reach
 * (`BODY_HOLD.reach`, a grown body's; scaled to the body with the grip), in the shoulder's vertical plane ahead, the fist straight ahead of its shoulder.
 */
const armRest = ({ upperArm, elbow, radial, across }: (typeof REST_HOLD)['two']): Rest => {
  const segment = BODY_HOLD.reach / 2
  const forearm = upperArm + elbow
  const ahead = segment * (Math.sin(upperArm) + Math.sin(forearm))
  const down = segment * (Math.cos(upperArm) + Math.cos(forearm))
  return { grip: [0, -down, -ahead], forearmDown: Math.PI / 2 - forearm, radial, across }
}

const RESTS: Readonly<Record<'one' | 'two' | 'guard', Rest>> = { one: REST_HOLD.one, two: armRest(REST_HOLD.two), guard: REST_HOLD.guard }

export type RestOnBody = {
  readonly THREE: typeof THREE_NS
  /** The group the viewmodel moves. */
  readonly hand: THREE_NS.Object3D
  /** The body's frame (`ModuleHost.holdFrame`); only its facing (yaw) turns the rest. */
  readonly frame: HoldFrame
  /** The working hand's anchor on the tool. */
  readonly anchor: HandAnchor
  /** Held in two hands; `headToWorking` when the working hand is the one nearer the head (an axe's right hand), so the head leans to the working side. */
  readonly twoHands: boolean
  readonly headToWorking: boolean
  /** A left-handed player's: the mirror image across the body's middle plane. */
  readonly mirror: boolean
  /** The tool's own middle plane its left-hand hold is mirrored across (`Hold.mirrorPlane`; z when absent). */
  readonly mirrorPlane?: MirrorPlane
  /** A tool on a side handle (the `sideHandle` mark): carried in guard (`REST_HOLD.guard`). */
  readonly sideHandle?: boolean
}

const scratch = {
  euler: null as THREE_NS.Euler | null,
  yaw: null as THREE_NS.Quaternion | null,
  basis: null as THREE_NS.Matrix4 | null,
  want: null as THREE_NS.Quaternion | null,
  now: null as THREE_NS.Quaternion | null,
  vectors: null as THREE_NS.Vector3[] | null,
}

/** The tool's frame at rest (model x toward the head, z the edge's way), right-handed, in the body's own frame. */
const restAxes = (rest: Rest, lean: number, out: THREE_NS.Vector3[]): void => {
  const [axis, edge, side] = out as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
  // the forearm ahead and down, the handle square to it and up; the wrist's bend toward the thumb turns both about the back of the hand
  const toward = rest.forearmDown - rest.radial
  edge.set(0, -Math.sin(toward), -Math.cos(toward))
  axis.set(0, Math.cos(toward), -Math.sin(toward))
  // the back of the right hand faces out (+x); leaning the handle across the body turns it about the edge
  side.crossVectors(edge, axis)
  axis.multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean)).normalize()
  // the forearm turned in toward the body's middle: the right one's way swings to the left (about +y)
  if (rest.inward) {
    edge.set(-Math.sin(rest.inward) * Math.cos(toward), -Math.sin(toward), -Math.cos(rest.inward) * Math.cos(toward))
    axis.set(-Math.sin(rest.inward) * Math.sin(toward), Math.cos(toward), -Math.cos(rest.inward) * Math.sin(toward))
  }
}

/** Puts the tool where the body carries it at rest (`REST_HOLD`): its working grip at the grip of its kind, turned so the working wrist is straight. */
export const restOnBody = (placement: RestOnBody): void => {
  const { THREE, hand, frame, anchor } = placement
  scratch.euler ??= new THREE.Euler()
  scratch.yaw ??= new THREE.Quaternion()
  scratch.basis ??= new THREE.Matrix4()
  scratch.want ??= new THREE.Quaternion()
  scratch.now ??= new THREE.Quaternion()
  scratch.vectors ??= Array.from({ length: 5 }, () => new THREE.Vector3())
  const [axis, edge, side, grip, now] = scratch.vectors as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
  const rest = placement.sideHandle ? RESTS.guard : placement.twoHands ? RESTS.two : RESTS.one
  restAxes(rest, placement.twoHands ? (placement.headToWorking ? rest.across : -rest.across) : 0, scratch.vectors)
  // a left hand is the mirror of a right one, and so is its tool: across the body's middle plane, with the tool's middle plane its anchors were mirrored across (`mirrorPlane`) the
  // other way. Across its flat middle (y) a blade keeps its edge ahead; across z the edge went back
  if (placement.mirror) {
    axis.x = -axis.x
    if (placement.mirrorPlane === 'y') edge.x = -edge.x
    else edge.set(edge.x, -edge.y, -edge.z)
  }
  side.crossVectors(edge, axis)
  const yaw = scratch.yaw.setFromEuler(scratch.euler.set(0, scratch.euler.setFromQuaternion(scratch.yaw.set(...frame.quaternion), 'YXZ').y, 0, 'YXZ'))
  scratch.want.setFromRotationMatrix(scratch.basis.makeBasis(axis, side, edge)).premultiply(yaw)
  // the model's frame wanted, from the one it has: the whole tool takes the turn
  anchor.part.getWorldQuaternion(scratch.now)
  hand.quaternion.premultiply(scratch.want.multiply(scratch.now.invert()))
  hand.updateMatrixWorld(true)
  grip.set(placement.mirror ? -rest.grip[0] : rest.grip[0], rest.grip[1], rest.grip[2]).multiplyScalar(reachScale(frame)).applyQuaternion(yaw).add(now.set(...frame.position))
  hand.position.add(grip.sub(anchor.part.localToWorld(now.copy(anchor.offset))))
  hand.updateMatrixWorld(true)
}
