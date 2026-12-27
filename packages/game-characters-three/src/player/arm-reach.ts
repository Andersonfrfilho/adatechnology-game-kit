import { ARM_POSE_SIZE, ARM_REACH, ARM_STATE_SIZE, armBlend, armForward, strikeArmSpecOf } from '@adatechnology/game-characters'
import type { ArmChainSpec } from '@adatechnology/game-characters'
import { HAND_FIST, HAND_STRIKE_TRACK_VERSION } from '@adatechnology/game-contracts'
import type { HandPose, HandStrikeArm, HandStrikeTrack, HandTargets } from '@adatechnology/game-contracts'

import { createTwoBone, solveTwoBone } from '../first-person/ik'
import { ARM_JOINT_LIMITS, limitHandToForearm, wristAllowedForearm, wristAnglesInto, wristReachOf } from '../joint-limits'
import type { RichRig } from '../rich/animator'
import type { Three, THREE_NS } from '../three'
import { createShaftGrip, type Shaft } from './shaft-grip'

/**
 * The axes of `HandPose` (x the fingers' way, y the back of the hand, z across) in the space of the body's hand group, for each hand: the fingers hang along its -y, the palm faces the
 * body (+x for the right hand, -x for the left), the thumb is in front.
 */
export const HAND_GROUP_BASIS = {
  R: { x: [0, -1, 0], y: [-1, 0, 0], z: [0, 0, -1] },
  L: { x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1] },
} as const

/** The arm's reach numbers are data of the body (game-characters `arm-ranges`), shared with the pure arm chain. */
export { ARM_REACH }

type Side = 'R' | 'L'
const SIDES = ['R', 'L'] as const
/** Radians: a hand turned less than this by the wrist's range is reached in one pass. */
export const WRIST_SETTLED = 0.01
/** The most turns a support hand takes on a round shaft (`HandTargets.slideL.round`) to give up the roll its forearm cannot: each takes what is left about the shaft. */
export const SHAFT_TURNS = 6
/** Metres: a palm this near where it is asked is already there. */
const HELD_STILL = 0.001
/** The share of a blow's track at each end where the reach blends into the track's joints and back out (`HandStrike.track`). */
const TRACK_ENDS = 0.1
/** Halvings of the elbow's turn at a blow's ends toward the most its wrist takes (`roundInWrist`): a hundredth of it. */
const WRIST_HALVINGS = 7
type ReachArm = { readonly g: THREE_NS.Object3D; readonly el: THREE_NS.Object3D; readonly hand: THREE_NS.Object3D; readonly outward: 1 | -1 }
type ArmPose = { readonly position: THREE_NS.Vector3; readonly g: THREE_NS.Quaternion; readonly el: THREE_NS.Quaternion; readonly hand: THREE_NS.Quaternion }

/**
 * The eye the hands are seen from, given per call to `apply` (null or none is the body seen from outside: nothing changes). `reachBend` keeps the elbow bent where a hand is out of reach, the hand stopping
 * short instead of the arm locking; `keepOutside` pulls a hand back so it stays in front of the surface `contact` finds along the camera's forward.
 */
export type ReachView = {
  readonly camera: THREE_NS.Object3D
  /** The least interior bend of the elbow, radians, the working arm's then the support arm's. Default `ARM_REACH.viewBend`. */
  readonly reachBend?: readonly [number, number]
  readonly keepOutside?: {
    /** The distance to the surface from `origin` along `direction` within `maxDistance`, or null. */
    contact(origin: [number, number, number], direction: [number, number, number], maxDistance: number): number | null
    /** Default `ARM_REACH.contactMargin`. */
    readonly margin?: number
    /** Default `ARM_REACH.contactNearest`. */
    readonly nearest?: number
  }
}

export type ArmReach = {
  /** Brings the hands to `targets` (world space) over the pose the body already has; null leaves the arms as the pose put them. A `view` keeps the elbows bent and the hands out of walls. */
  apply(targets: HandTargets | null, view?: ReachView | null): void
  /** Puts back what the last `apply` changed, so the pose and its smoothing see only their own numbers next frame. */
  restore(): void
  /**
   * Sets the last `apply` aside without touching the arms, for a body its owner has put back to the pose it had before that reach (a trial asked after the reach); answers whether
   * one was on. `resume` with that answer puts it back.
   */
  suspend(): boolean
  resume(applied: boolean): void
  /** Where a hand is now (world space, `HandPose`): the palm and the hand's turn, as the pose and the last `apply` left them inside the arm's range. */
  handPose(side: Side): HandPose
  /**
   * Where `apply(targets, view)` would bring each hand, with the arms, the chest and what the reach keeps from frame to frame put back after: a tool asks this before the reach so it
   * asks the hand only for what the arm gives. Null after an `apply` not yet put back (`restore`). The same objects each call, written in place. `reuse`: the body is as it was at
   * the last trial (its caller knows it is), and that trial's frames of the body are reached on again instead of read: the same answers, without reading the scene. `swivel`: where each elbow went round (`ReachTrial.swivel`).
   */
  trial(targets: HandTargets, view?: ReachView | null, reuse?: boolean): (Readonly<Record<Side, HandPose>> & { readonly swivel: Readonly<Record<Side, number>> }) | null
  /** The arm's length from the shoulder joint to the middle of the palm, stretched, metres of the world (the rig's own bones, at the body's scale). */
  length(side: Side): number
  /**
   * How far from its shoulder joint (as the pose leaves it) this arm delivers the middle of the palm, fingers along the line, metres of the world: `far` is exactly where `apply`
   * stops the wrist (`wristCap`, the shoulder blade's slide past it, the palm), `near` the wrist with the elbow folded all the way. The same numbers the reach clamps to, so a hand
   * asked for nearer than `far` lands and one past it stops short.
   */
  envelope(side: Side, query?: ReachEnvelopeQuery): ReachEnvelope
  /**
   * The arm's shell in a blow (`ArmShell`, specs/golpe-na-mira-design.md §2.4 rev. 3): the shoulder joint in the chest's frame (position and turn, no scale), `near` the palm with the
   * elbow folded all the way, `far` where `apply` stops it (`envelope` with `strike`), and the arm's `bones` with the body's right (chest-local) for a march of the arm. Written in place.
   */
  shell(side: Side, out: ArmShellSlot): ArmShellSlot
}

/** An `ArmShell` written in place (`ArmReach.shell`). */
export type ArmShellSlot = {
  joint: [number, number, number]
  near: number
  far: number
  cock: number
  bones: { upper: number; fore: number; palm: number; right: [number, number, number] }
}

/** What the reach is asked with: a view (`ReachView`: its bend holds), the arm supporting (its own bend), a blow (`HandTargets.strike`: no view bend). */
export type ReachEnvelopeQuery = { readonly view?: boolean; readonly support?: boolean; readonly strike?: boolean }
/** Metres from the shoulder joint to the middle of the palm, the nearest and the farthest the arm delivers (`ArmReach.envelope`); in a blow, the most the hips step toward it (`step`). */
export type ReachEnvelope = { readonly near: number; readonly far: number; readonly step?: number }

/**
 * Three-joint reach of the rich body: shoulder (ball), elbow (hinge) and wrist (bend and twist), each kept inside its human range. The hand frame is the one of `HandPose`
 * (game-contracts): x from the wrist to the knuckles, y the back of the hand, z the little-finger side of a right hand; the left hand is the mirror image.
 */
export const createArmReach = (THREE: Three, rig: RichRig, hands: Readonly<Record<Side, THREE_NS.Object3D>>): ArmReach => {
  // the right arm is the weapon hand (the puppet's right, at -x), the left the support hand (+x)
  const arms: Record<Side, ReachArm> = {
    R: { g: rig.armR.g as unknown as THREE_NS.Object3D, el: rig.armR.el as unknown as THREE_NS.Object3D, hand: hands.R, outward: -1 },
    L: { g: rig.armL.g as unknown as THREE_NS.Object3D, el: rig.armL.el as unknown as THREE_NS.Object3D, hand: hands.L, outward: 1 },
  }
  const upper = rig.upper as unknown as THREE_NS.Object3D
  // hand-local axes of `HandPose` in the hand group's space: the fingers hang along -y, the palm faces the body (+x for the right hand, -x for the left), the thumb is in front (+z)
  const basisOf = (side: Side): THREE_NS.Quaternion => {
    const { x, y, z } = HAND_GROUP_BASIS[side]
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z))).invert()
  }
  const handBasis = { R: basisOf('R'), L: basisOf('L') }
  // and back: the hand group's world turn times this is the HandPose frame
  const handFrame = { R: handBasis.R.clone().invert(), L: handBasis.L.clone().invert() }
  const armPose = (): ArmPose => ({ position: new THREE.Vector3(), g: new THREE.Quaternion(), el: new THREE.Quaternion(), hand: new THREE.Quaternion() })
  const saved = {
    twist: 0,
    arms: { R: armPose(), L: armPose() },
  }
  // the working arm as its last reach left it, and where it put the hand
  const landed = { R: { ...armPose(), at: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } as HandPose, has: false }, L: { ...armPose(), at: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } as HandPose, has: false } }
  let applied = false
  const bone = createTwoBone(THREE)
  const v = { shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3(), palm: new THREE.Vector3(), target: new THREE.Vector3(), pole: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), base: new THREE.Vector3(), axis: new THREE.Vector3() }
  const q = { target: new THREE.Quaternion(), pose: new THREE.Quaternion(), hand: new THREE.Quaternion(), parent: new THREE.Quaternion(), body: new THREE.Quaternion(), local: new THREE.Quaternion(), swing: new THREE.Quaternion(), twist: new THREE.Quaternion(), rest: new THREE.Quaternion(), wanted: new THREE.Quaternion() }
  const basis = new THREE.Matrix4()
  const lengthScale = new THREE.Vector3()
  const camera = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), inverse: new THREE.Quaternion(), probe: new THREE.Vector3(), forward: new THREE.Vector3(), fingers: new THREE.Vector3(), hand: new THREE.Quaternion() }
  let bendLimit: readonly [number, number] | null = null
  /**
   * A blow's reach: each pass slides the shoulder blade from where the pose has it, so the hand never lands past the arm's shell (`envelope`). Any other reach keeps the slide a pass left
   * and slides on in the next (the wrist turned back into its range), as it did before the shell: what the room asks of a hand for a drink or a lighter is not bound by it.
   */
  let strikeReach = false
  /** The hand a gesture puts on a point of the world (`HandTargets.reachOut`): the view's bend does not hold its elbow. */
  let reachOut: Side | null = null
  /** The hand closed round a round shaft across its fist (`HandTargets.roundFist`). */
  let roundFist: Side | null = null
  /** The arm that supports the tool (`HandTargets.working` the other one): the left of a right-handed hold, the right of a left-handed one. */
  let support: Side = 'L'
  const yAxis = new THREE.Vector3(0, 1, 0)
  /**
   * A trial (`trial`) reaches on the body's frames read once, in vector maths, and writes nothing of the scene: the chest's own frame (its parent's, its place, turn and scale, so a turn
   * of the chest is a recompose), each shoulder's parent in the chest's frame, the shoulders where they are, the arms' scale, and the hands where the reach put them.
   */
  let trialing = false
  const frames = {
    upperParent: new THREE.Matrix4(), upperAt: new THREE.Vector3(), upperEuler: new THREE.Euler(), upperScale: new THREE.Vector3(), upperLocal: new THREE.Matrix4(), upper: new THREE.Matrix4(),
    upperTurn: new THREE.Quaternion(), turn: new THREE.Quaternion(), twist: 0,
    relative: { R: new THREE.Matrix4(), L: new THREE.Matrix4() }, parent: { R: new THREE.Matrix4(), L: new THREE.Matrix4() }, parentInverse: { R: new THREE.Matrix4(), L: new THREE.Matrix4() },
    shoulder: { R: new THREE.Vector3(), L: new THREE.Vector3() }, scale: { R: 1, L: 1 }, swivel: { R: 0, L: 0 },
    hand: { R: newPoseOf(), L: newPoseOf() }, reached: { R: false, L: false }, reuse: false, readTwist: 0,
    handNow: { R: newPoseOf(), L: newPoseOf() }, readParentInverse: { R: new THREE.Matrix4(), L: new THREE.Matrix4() }, kept: new THREE.Quaternion(), at: new THREE.Vector3(), scratch: new THREE.Vector3(), m: new THREE.Matrix4(),
  }
  function newPoseOf(): HandPose {
    return { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  }
  /** Reads the frames a trial reaches on (the scene as the pose has it; the body updated its matrices). */
  const readFrames = (): void => {
    const parent = upper.parent!
    parent.updateWorldMatrix(true, false)
    frames.upperParent.copy(parent.matrixWorld)
    frames.upperAt.copy(upper.position)
    frames.upperEuler.copy(upper.rotation)
    frames.upperScale.copy(upper.scale)
    upper.updateWorldMatrix(false, true)
    frames.m.copy(upper.matrixWorld).invert()
    for (const side of SIDES) {
      const arm = arms[side]
      frames.relative[side].multiplyMatrices(frames.m, arm.g.parent!.matrixWorld)
      frames.scale[side] = arm.g.getWorldScale(frames.scratch).y
      // a hand not asked hangs as the pose has it: kept with its shoulder's parent, for the chest's turn to carry
      frames.readParentInverse[side].copy(arm.g.parent!.matrixWorld).invert()
      copyPose(frames.handNow[side], poseOfHand(side))
    }
    frames.readTwist = upper.rotation.y
    turnChestTo(frames.readTwist)
  }
  /** The chest turned to `twist` about its own y (`upper.rotation.y`, as `turnChest` turns it): the chest, the shoulders' parents and the shoulders, recomposed. */
  const turnChestTo = (twist: number): void => {
    frames.twist = twist
    frames.upperEuler.y = twist
    frames.upperLocal.compose(frames.upperAt, frames.turn.setFromEuler(frames.upperEuler), frames.upperScale)
    frames.upper.multiplyMatrices(frames.upperParent, frames.upperLocal)
    frames.upper.decompose(frames.at, frames.upperTurn, frames.scratch)
    for (const side of SIDES) {
      frames.parent[side].multiplyMatrices(frames.upper, frames.relative[side])
      frames.parentInverse[side].copy(frames.parent[side]).invert()
      frames.shoulder[side].copy(arms[side].g.position).applyMatrix4(frames.parent[side])
    }
  }

  // the lengths, the wrist's angles and its question, the poses a reach moves a hand to: written in place, the reach runs several times a frame (CLAUDE.md §15)
  const lengths = { upper: 0, fore: 0, palm: 0 }
  const wristAngles = { flexion: 0, deviation: 0 }
  const wrist: { forearm: THREE_NS.Vector3; hand: THREE_NS.Quaternion; side: Side } = { forearm: v.b, hand: q.pose, side: 'R' }
  const newPose = (): HandPose => ({ position: [0, 0, 0], quaternion: [0, 0, 0, 1] })
  /** The shaft a hand holds round across its fist (`HandTargets.roundFist`): through the hollow, along the hand's z; written in place. */
  const fistShaft = { from: [0, 0, 0] as [number, number, number], to: [0, 0, 0] as [number, number, number], round: true }
  const keptPose = newPose()
  const outsidePose = { R: newPose(), L: newPose() }
  const contactFrom: [number, number, number] = [0, 0, 0]
  const contactAlong: [number, number, number] = [0, 0, 0]
  const shaftGrip = createShaftGrip(THREE)
  const slideArm = { shoulder: v.shoulder, wrist: v.wrist, reachable: 0, steps: ARM_REACH.slideSteps }
  const writePose = (out: HandPose, position: THREE_NS.Vector3 | readonly number[], quaternion: THREE_NS.Quaternion | readonly number[]): HandPose => {
    if (Array.isArray(position)) for (let index = 0; index < 3; index++) out.position[index] = position[index] ?? 0
    else {
      const at = position as THREE_NS.Vector3
      out.position[0] = at.x
      out.position[1] = at.y
      out.position[2] = at.z
    }
    if (Array.isArray(quaternion)) for (let index = 0; index < 4; index++) out.quaternion[index] = quaternion[index] ?? 0
    else {
      const turn = quaternion as THREE_NS.Quaternion
      out.quaternion[0] = turn.x
      out.quaternion[1] = turn.y
      out.quaternion[2] = turn.z
      out.quaternion[3] = turn.w
    }
    return out
  }

  const lengthsOf = (arm: ReachArm): { upper: number; fore: number; palm: number } => {
    const scale = trialing ? frames.scale[arm === arms.R ? 'R' : 'L'] : arm.g.getWorldScale(v.a).y
    lengths.upper = arm.el.position.length() * scale
    lengths.fore = arm.hand.position.length() * scale
    lengths.palm = ARM_REACH.palm * scale
    return lengths
  }

  /** The wrist-to-shoulder distance past which the chest and the shoulder blade move: the arm nearly straight, or with the elbow at the view's bend (law of cosines). */
  const limitOf = (side: Side, upperLength: number, fore: number): number => {
    if (!bendLimit || side === reachOut) return (upperLength + fore) * ARM_REACH.slack
    return Math.sqrt(upperLength * upperLength + fore * fore + 2 * upperLength * fore * Math.cos(bendLimit[side === support ? 1 : 0]))
  }

  /** The farthest from its (slid) shoulder the reach puts the wrist: the elbow kept from locking, and in a view kept at its bend (`limitOf`). */
  const wristCap = (side: Side, upperLength: number, fore: number): number => {
    const lockLimit = Math.sqrt(upperLength * upperLength + fore * fore + 2 * upperLength * fore * Math.cos(ARM_REACH.elbowMin))
    return bendLimit ? Math.min(lockLimit, limitOf(side, upperLength, fore)) : lockLimit
  }

  /** The wrist joint and the world orientation of the hand group for a hand pose. */
  const wristOf = (side: Side, pose: HandPose, palm: number): void => {
    q.hand.fromArray(pose.quaternion).multiply(handBasis[side])
    v.palm.fromArray(pose.position)
    v.wrist.copy(v.palm).addScaledVector(v.a.set(0, -1, 0).applyQuaternion(q.hand), -palm)
  }

  /**
   * Turns the chest so a shoulder comes toward a hand it cannot reach: by all it is short for the support hand; by what its shoulder blade's slide (`protract`, at most
   * `ARM_REACH.protraction`) still leaves short for `spare` (the hand a gesture puts on a point, `HandTargets.reachOut`). `share` of the turn is taken: a blow's track carries its
   * own chest (`HandStrikeTrack.chest`), and one turned under it took the working shoulder, and the tool with it, up to 16 cm off the marched one.
   */
  const turnChest = (side: Side, pose: HandPose, spare = 0, share = 1): void => {
    const arm = arms[side]
    const { upper: up, fore, palm } = lengthsOf(arm)
    wristOf(side, pose, palm)
    const excess = shoulderOf(side, v.shoulder).distanceTo(v.wrist) - limitOf(side, up, fore) - spare
    if (excess <= 0) return
    // the left shoulder is at +x of the chest, the right at -x, the front is +z: a turn of -a about y brings the left one forward, of +a the right one
    const chestRadius = Math.hypot(arm.g.position.x, arm.g.position.z) * (trialing ? frames.scale[side] : arm.g.getWorldScale(v.a).y)
    const turn = share * arm.outward * Math.min(ARM_REACH.chestTurn, excess / Math.max(0.05, chestRadius))
    if (trialing) {
      turnChestTo(frames.twist - turn)
      return
    }
    upper.rotation.y -= turn
    upper.updateMatrixWorld(true)
  }
  /** A shoulder joint where it is now (a trial's: where its frames put it), into `out`. */
  const shoulderOf = (side: Side, out: THREE_NS.Vector3): THREE_NS.Vector3 => (trialing ? out.copy(frames.shoulder[side]) : arms[side].g.getWorldPosition(out))

  /**
   * Slides the shoulder blade toward a hand still out of reach, from where the pose has it: a reach that takes a second pass (the wrist turned back into its range) slid it again from
   * where the first left it, and a hand 5 cm past the arm's `far` landed (specs/golpe-na-mira-design.md R2, arm-shell.test.ts).
   */
  const protract = (side: Side, arm: ReachArm, limit: number): void => {
    if (trialing) {
      v.shoulder.copy(frames.shoulder[side])
      const excess = v.shoulder.distanceTo(v.wrist) - limit
      if (excess > 0) v.shoulder.add(v.b.copy(v.wrist).sub(v.shoulder).normalize().multiplyScalar(Math.min(excess, ARM_REACH.protraction)))
      return
    }
    if (strikeReach) {
      arm.g.position.copy(saved.arms[side].position)
      arm.g.updateMatrixWorld(true)
    }
    const excess = arm.g.getWorldPosition(v.shoulder).distanceTo(v.wrist) - limit
    if (excess <= 0) return
    const parent = arm.g.parent!
    v.b.copy(v.wrist).sub(v.shoulder).normalize().multiplyScalar(Math.min(excess, ARM_REACH.protraction)).add(v.shoulder)
    arm.g.position.copy(parent.worldToLocal(v.b))
    arm.g.updateMatrixWorld(true)
  }

  /** Keeps the forearm's turn about its own axis inside its range (the wrist's bend is kept by `limitHandToForearm` before). */
  const limitTwist = (local: THREE_NS.Quaternion): THREE_NS.Quaternion => {
    // swing-twist about the forearm axis (y): the twist is the forearm turning, the swing the wrist bending
    const projection = v.c.set(local.x, local.y, local.z).projectOnVector(yAxis)
    q.twist.set(projection.x, projection.y, projection.z, local.w).normalize()
    const twistAngle = 2 * Math.atan2(q.twist.y, q.twist.w)
    const swing = q.swing.copy(local).multiply(q.twist.invert())
    const clampedTwist = Math.max(-ARM_REACH.wristTwist, Math.min(ARM_REACH.wristTwist, Math.atan2(Math.sin(twistAngle), Math.cos(twistAngle))))
    return local.copy(swing).multiply(q.twist.setFromAxisAngle(yAxis, clampedTwist))
  }

  /** Solves the arm with the elbow on the side of `v.pole`, sets the bones and turns the hand inside the forearm's and the wrist's ranges; leaves the hand's turn in `q.pose`. */
  const placeArm = (side: Side, arm: ReachArm, up: number, fore: number): void => {
      solveTwoBone(v.shoulder, v.target, up, fore, v.pole, bone)
      // the elbow goes round its circle toward where the forearm meets the hand within the wrist's range, when the pole's side bends the wrist past it
      q.pose.copy(q.hand).multiply(handFrame[side])
      const solved = v.b.copy(bone.end).sub(bone.joint)
      wrist.forearm = solved
      wrist.hand = q.pose
      wrist.side = side
      if (wristReachOf(wristAnglesInto(THREE, wrist, wristAngles)) > 1) {
        wristAllowedForearm(THREE, wrist, v.b)
        v.pole.copy(bone.end).addScaledVector(v.b, -fore).sub(v.shoulder)
        solveTwoBone(v.shoulder, v.target, up, fore, v.pole, bone)
      }
      // upper arm: local -y runs to the elbow, local +z is the side the forearm folds toward (the elbow bends about local x, negative forward)
      const along = v.a.copy(bone.joint).sub(v.shoulder).normalize()
      const forearm = v.b.copy(bone.end).sub(bone.joint).normalize()
      const fold = v.c.copy(forearm).addScaledVector(along, -forearm.dot(along))
      if (fold.lengthSq() < 1e-8) fold.copy(v.pole).addScaledVector(along, -v.pole.dot(along)).negate()
      fold.normalize()
      const yWorld = v.elbow.copy(along).negate()
      basis.makeBasis(v.pole.crossVectors(yWorld, fold), yWorld, fold)
      arm.g.parent!.getWorldQuaternion(q.parent)
      arm.g.quaternion.setFromRotationMatrix(basis).premultiply(q.parent.invert())
      arm.el.rotation.set(-Math.acos(Math.max(-1, Math.min(1, along.dot(forearm)))), 0, 0)
      arm.g.updateMatrixWorld(true)
      // the wrist sits a little off the forearm's line: turn the whole arm about the shoulder so it lands on the target, the elbow keeping its bend
      const reached = arm.hand.getWorldPosition(v.a).sub(v.shoulder).normalize()
      q.swing.setFromUnitVectors(reached, v.b.copy(v.target).sub(v.shoulder).normalize())
      arm.g.parent!.getWorldQuaternion(q.parent)
      arm.g.quaternion.premultiply(q.parent).premultiply(q.swing).premultiply(q.parent.invert())
      arm.g.updateMatrixWorld(true)
      // wrist: the hand group turns to the grip, inside the wrist's range
      // the forearm's turn first, then the bend: the bend is measured off the forearm's line, so it is kept last
      arm.el.getWorldQuaternion(q.parent)
      limitTwist(q.local.copy(q.parent).invert().multiply(q.hand))
      q.hand.copy(q.parent).multiply(q.local)
      arm.hand.getWorldPosition(v.wrist)
      wrist.forearm = v.b.copy(v.wrist).sub(arm.el.getWorldPosition(v.elbow))
      wrist.hand = q.pose.copy(q.hand).multiply(handFrame[side])
      wrist.side = side
      limitHandToForearm(THREE, wrist, q.pose)
      q.hand.copy(q.pose).multiply(handBasis[side])
      arm.hand.quaternion.copy(q.parent.invert().multiply(q.hand))
  }

  /**
   * `placeArm` in vector maths alone, the scene graph untouched (a search asks it up to 50 times a reach): the bones' world turns from the shoulder's parent turn `pure.parent` and the
   * joints' offsets at the arm's world scale (`armFrame`), the hand's turn left in `pure.pose`. The same steps in the same order; only the drawing goes through the bones.
   */
  const pure = {
    elbowAt: new THREE.Vector3(), handAt: new THREE.Vector3(), upperTurn: new THREE.Quaternion(), elbowTurn: new THREE.Quaternion(),
    foreTurn: new THREE.Quaternion(), hand: new THREE.Quaternion(), pose: new THREE.Quaternion(), local: new THREE.Quaternion(), swing: new THREE.Quaternion(), wanted: new THREE.Quaternion(),
    pole: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3(), xAxis: new THREE.Vector3(1, 0, 0),
  }
  const pureBone = createTwoBone(THREE)
  const pureWrist: { forearm: THREE_NS.Vector3; hand: THREE_NS.Quaternion; side: Side } = { forearm: pure.b, hand: pure.pose, side: 'R' }
  /** The arm's frame for a pure search: its shoulder's parent turn and its joints' offsets in the world's scale. */
  const armFrame = (arm: ReachArm): void => armOffsets(arm, arm.g.getWorldScale(pure.a).y)
  const armOffsets = (arm: ReachArm, scale: number): void => {
    pure.elbowAt.copy(arm.el.position).multiplyScalar(scale)
    pure.handAt.copy(arm.hand.position).multiplyScalar(scale)
  }
  // the arm's lengths and the swivel tried, as fields: a double handed to a call V8 does not inline is boxed on the heap, and a search makes ~50 of them (CLAUDE.md §15)
  const length = { up: Number.NaN, fore: Number.NaN, turn: Number.NaN, error: Number.NaN }
  // the steps in small functions: one function of them all goes past what V8 inlines, and the calls it leaves box their doubles
  const placeArmPure = (side: Side): void => {
    pureSolve(side)
    pureBones()
    pureHand(side)
  }
  const pureSolve = (side: Side): void => {
    solveTwoBone(v.shoulder, v.target, length.up, length.fore, pure.pole, pureBone)
    pure.pose.copy(pure.hand).multiply(handFrame[side])
    pureWrist.forearm = pure.b.copy(pureBone.end).sub(pureBone.joint)
    pureWrist.hand = pure.pose
    pureWrist.side = side
    if (wristReachOf(wristAnglesInto(THREE, pureWrist, wristAngles)) > 1) pureResolve()
  }
  const pureResolve = (): void => {
    wristAllowedForearm(THREE, pureWrist, pure.b)
    pure.pole.copy(pureBone.end).addScaledVector(pure.b, -length.fore).sub(v.shoulder)
    solveTwoBone(v.shoulder, v.target, length.up, length.fore, pure.pole, pureBone)
  }
  const pureBones = (): void => {
    const along = pure.a.copy(pureBone.joint).sub(v.shoulder).normalize()
    const forearm = pure.b.copy(pureBone.end).sub(pureBone.joint).normalize()
    const fold = pure.c.copy(forearm).addScaledVector(along, -forearm.dot(along))
    if (fold.lengthSq() < 1e-8) fold.copy(pure.pole).addScaledVector(along, -pure.pole.dot(along)).negate()
    fold.normalize()
    const yWorld = pure.elbow.copy(along).negate()
    basis.makeBasis(pure.pole.crossVectors(yWorld, fold), yWorld, fold)
    pure.upperTurn.setFromRotationMatrix(basis)
    pure.elbowTurn.setFromAxisAngle(pure.xAxis, -Math.acos(Math.max(-1, Math.min(1, along.dot(forearm)))))
    // where the bones put the hand, then the whole arm turned about the shoulder so it lands on the target
    pure.foreTurn.copy(pure.upperTurn).multiply(pure.elbowTurn)
    const reached = pure.a.copy(pure.handAt).applyQuaternion(pure.foreTurn).add(pure.elbow.copy(pure.elbowAt).applyQuaternion(pure.upperTurn)).normalize()
    pure.swing.setFromUnitVectors(reached, pure.b.copy(v.target).sub(v.shoulder).normalize())
    pure.upperTurn.premultiply(pure.swing)
    pure.foreTurn.copy(pure.upperTurn).multiply(pure.elbowTurn)
  }
  const pureHand = (side: Side): void => {
    limitTwist(pure.local.copy(pure.foreTurn).invert().multiply(pure.hand))
    pure.hand.copy(pure.foreTurn).multiply(pure.local)
    pureLimit(side)
  }
  const pureLimit = (side: Side): void => {
    pure.elbow.copy(pure.elbowAt).applyQuaternion(pure.upperTurn)
    pureWrist.forearm = pure.b.copy(pure.handAt).applyQuaternion(pure.foreTurn)
    pureWrist.hand = pure.pose.copy(pure.hand).multiply(handFrame[side])
    pureWrist.side = side
    limitHandToForearm(THREE, pureWrist, pure.pose)
  }

  /** The hand's turn off its grip with the elbow `turn` round from its default side, plus a little per radian of that swivel so the default side wins a tie. */
  const swivelError = (side: Side): void => {
    pure.pole.copy(v.base).applyAxisAngle(v.axis, length.turn)
    pure.hand.copy(q.wanted)
    placeArmPure(side)
    length.error = pure.pose.angleTo(pure.wanted) + ARM_REACH.swivelCost * Math.abs(length.turn)
  }

  /**
   * The swivel the elbow goes round to, from `from` (radians): a few steps down the hand's turn off its grip, and the whole range where that stops in a hollow. Pure: it reads the reach's
   * shoulder, target, default pole (`v.base`), axis and wanted turn, and the arm's offsets (`armFrame`), and writes only scratch.
   */
  const searchSwivel = (side: Side): void => {
    let best = length.turn
    swivelError(side)
    let bestError = length.error
    for (let step = ARM_REACH.swivelStep; step >= ARM_REACH.swivelStepMin; step /= 2) {
      const from = best
      for (let sign = -1; sign <= 1; sign += 2) {
        const turn = from + sign * step
        if (Math.abs(turn) > ARM_REACH.elbowSwivel) continue
        length.turn = turn
        swivelError(side)
        const error = length.error
        if (error < bestError - 1e-9) {
          bestError = error
          best = turn
        }
      }
    }
    // the search from last frame's swivel can stop in a hollow (a hand 4 to 14 degrees off a grip another swivel gives): then the whole range, as the first-person arms search it
    if (bestError - ARM_REACH.swivelCost * Math.abs(best) > ARM_REACH.swivelScanFrom) {
      let scanned = 0
      let scannedError = Number.POSITIVE_INFINITY
      for (let turn = -ARM_REACH.elbowSwivel; turn <= ARM_REACH.elbowSwivel; turn += ARM_REACH.swivelStep) {
        length.turn = turn
        swivelError(side)
        const error = length.error
        if (error < scannedError - 1e-9) {
          scannedError = error
          scanned = turn
        }
      }
      for (let step = ARM_REACH.swivelStep / 2; step >= ARM_REACH.swivelStepMin; step /= 2) {
        const from = scanned
        for (let sign = -1; sign <= 1; sign += 2) {
          const turn = from + sign * step
          if (Math.abs(turn) > ARM_REACH.elbowSwivel) continue
          length.turn = turn
          swivelError(side)
          const error = length.error
          if (error < scannedError - 1e-9) {
            scannedError = error
            scanned = turn
          }
        }
      }
      // taken only where it holds the grip: where no swivel does (a hand asked past the wrist), the elbow stays on its path and does not jump between hollows frame to frame
      if (scannedError < bestError - 1e-9 && scannedError - ARM_REACH.swivelCost * Math.abs(scanned) <= ARM_REACH.swivelScanFrom) best = scanned
    }
    length.turn = best
  }

  /** Where each elbow last went round the line from its shoulder to its wrist (radians): the next frame starts there, unless the hands are asked for a rest. */
  const swivel: Record<Side, number> = { R: 0, L: 0 }
  /** The hands are asked for the rest the body carries a tool in (`HandTargets.restSupport`). */
  let atRest = false
  /** One pass of the reach; answers the hand's turn as the wrist's range left it (the target's own turn when it was inside). */
  const reachOnce = (side: Side, pose: HandPose): THREE_NS.Quaternion => {
    const arm = arms[side]
    const { upper: up, fore, palm } = lengthsOf(arm)
    wristOf(side, pose, palm)
    protract(side, arm, limitOf(side, up, fore))
    if (!trialing) arm.g.getWorldPosition(v.shoulder)
    // the elbow points down and out of the body, whichever way the body faces
    if (trialing) q.body.copy(frames.upperTurn)
    else upper.getWorldQuaternion(q.body)
    const pole = side === support ? ARM_REACH.elbowPoleSupport : ARM_REACH.elbowPole
    v.pole.set(pole[0] * arm.outward, pole[1], pole[2]).applyQuaternion(q.body)
    // the elbow keeps a little bend: shorten the line to the wrist rather than lock it
    const most = wristCap(side, up, fore)
    const least = Math.sqrt(up * up + fore * fore + 2 * up * fore * Math.cos(ARM_REACH.elbowMax))
    const line = v.c.copy(v.wrist).sub(v.shoulder)
    const distance = Math.min(most, Math.max(least, line.length()))
    v.target.copy(v.shoulder).addScaledVector(line.normalize(), distance)
    v.base.copy(v.pole)
    q.wanted.copy(q.hand)
    // the elbow goes round the line from the shoulder to the wrist (the upper arm turning in the shoulder) to where the hand keeps the turn of its grip: the forearm's turn and the wrist's
    // bend are each kept in range, and what they cannot give is taken by the elbow's place, never by turning the hand off its grip
    v.axis.copy(v.target).sub(v.shoulder).normalize()
    if (trialing) armOffsets(arm, frames.scale[side])
    else armFrame(arm)
    pure.wanted.copy(q.wanted).multiply(handFrame[side])
    // a few steps down the hand's turn off its grip (at most 1 + 2 × steps solves), from where the elbow was last frame, so it moves on smoothly as the hand moves; at rest from the
    // default side, so the rest is a function of the shoulder, the wrist and the grip: started where the path left it, the elbow settled in whichever hollow that was, and a
    // left-handed axe rested with its support hand 8 cm off the mirror of the right-handed one
    const memory = trialing ? frames.swivel : swivel
    length.up = up
    length.fore = fore
    length.turn = atRest ? 0 : Math.max(-ARM_REACH.elbowSwivel, Math.min(ARM_REACH.elbowSwivel, memory[side]))
    searchSwivel(side)
    const best = length.turn
    memory[side] = best
    if (trialing) {
      // the arm placed in vector maths: the hand where its bones put it (the palm a palm's length past the wrist), its turn as the forearm and the wrist left it
      pure.pole.copy(v.base).applyAxisAngle(v.axis, best)
      pure.hand.copy(q.wanted)
      placeArmPure(side)
      const at = frames.at.copy(pure.handAt).applyQuaternion(pure.foreTurn).add(pure.elbow.copy(pure.elbowAt).applyQuaternion(pure.upperTurn)).add(v.shoulder)
      q.rest.copy(pure.pose).multiply(handBasis[side])
      at.addScaledVector(v.b.set(0, -1, 0).applyQuaternion(q.rest), palm)
      writePose(frames.hand[side], at, pure.pose)
      frames.reached[side] = true
      return frames.kept.copy(pure.pose)
    }
    v.pole.copy(v.base).applyAxisAngle(v.axis, best)
    q.hand.copy(q.wanted)
    placeArm(side, arm, up, fore)
    return q.pose
  }

  /** The shaft across the fist of a hand at `pose`: from the hollow (`HAND_FIST`) a metre along the hand's z. */
  const shaftInFist = (pose: HandPose): NonNullable<HandTargets['slideL']> => {
    q.target.fromArray(pose.quaternion)
    v.a.set(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(q.target).add(v.palm.fromArray(pose.position)).toArray(fistShaft.from)
    v.a.add(v.b.set(0, 0, 1).applyQuaternion(q.target)).toArray(fistShaft.to)
    return fistShaft
  }

  /** A hand the wrist could not turn all the way is reached again with the turn it has, so its palm lands on the grip and not a wrist's swing away from it. */
  const reach = (side: Side, pose: HandPose, slide?: HandTargets['slideL']): void => {
    const shaft = slide ?? (side === roundFist ? shaftInFist(pose) : null)
    let kept = reachOnce(side, pose)
    q.target.fromArray(pose.quaternion)
    if (kept.angleTo(q.target) < WRIST_SETTLED) return
    let at = pose.position
    if (shaft?.round && shaftGrip.isAcrossFist(pose, shaft)) {
      // a round shaft spins in the fist: the hand turns on it by what it is still short of about it, again until its forearm gives the rest (a bat swung aimed high asked the left
      // forearm 140 degrees); a flat or oval grip (a katana's tsuka, an axe's haft) cannot spin in a closed fist, and there the forearm's range binds
      let onShaft = pose
      for (let turns = 0; turns < SHAFT_TURNS; turns++) {
        onShaft = shaftGrip.turnedOnShaft(onShaft, kept, shaft)
        kept = reachOnce(side, onShaft)
        if (kept.angleTo(q.target.fromArray(onShaft.quaternion)) < WRIST_SETTLED) return
      }
      at = onShaft.position
    }
    reachOnce(side, writePose(keptPose, at, kept))
  }

  /**
   * A blow's working arm played from its track (`HandStrike.track`, golpe-antebraco): the joints at the track's time, blended between the two samples about it (`armBlend`), drawn
   * by the march's own chain (`armForward`) from the shoulder where it is, carried by the track's chest. No reach is solved for it in the frame: the twist and the swivel are the
   * march's, so the forearm never turns to the other end of its range between frames. At the blow's ends (`TRACK_ENDS` of it) only the elbow blends, round the line from the
   * shoulder to the wrist, from where the frame before the track had it and out to where the reach puts it: the hand is the track's on every frame. Blended bone by bone, two arms
   * that hold the same hand with the elbow in two places took it 3 to 6 degrees and up to 6 cm off the tool in between.
   */
  const playedArm = () => ({
    spec: null as ArmChainSpec | null,
    /** The upper arm's turn as the last frame drew it, in its parent's frame. */
    last: new THREE.Quaternion(),
    /** How far round the shoulder-to-wrist line (radians) the elbow was drawn from the track's, the frame before the track began; NaN until its first frame measures it. */
    entry: Number.NaN,
  })
  const play = {
    id: -1,
    R: playedArm(),
    L: playedArm(),
    state: new Float64Array(ARM_STATE_SIZE),
    pose: new Float64Array(ARM_POSE_SIZE),
    chest: new THREE.Quaternion(),
  }
  /** The arm of `side` in the track: the working one's, the support's, or none. */
  const armOf = (side: Side, track: HandStrikeTrack): HandStrikeArm | null => (track.hand === side ? track : track.support?.hand === side ? track.support : null)
  /** The track the working arm plays now, or null (a trial, another hand's, another layout, no track). */
  const trackOf = (side: Side, targets: HandTargets): HandStrikeTrack | null => {
    const track = targets.strike?.track
    if (trialing || !track || track.version !== HAND_STRIKE_TRACK_VERSION || track.hand !== side || track.count < 2) return null
    if (track.id !== play.id || !play[side].spec) {
      play.id = track.id
      for (const each of SIDES) {
        const arm = armOf(each, track)
        play[each].spec = arm ? strikeArmSpecOf(each, arm.bones, arm.reference, each !== track.hand) : null
        play[each].entry = Number.NaN
      }
    }
    return track
  }
  /** How much of the arm is the track's at its time: 0 at the blow's two ends, 1 through its body. */
  const trackShare = (track: HandStrikeTrack): number => {
    const end = track.times[track.count - 1]!
    const ramp = TRACK_ENDS * end
    if (ramp <= 0) return 1
    return Math.max(0, Math.min(1, track.time / ramp, (end - track.time) / ramp))
  }
  /** A joint of `play.pose` (at `at`) in the world: from the march's shoulder, turned by the chest, put on the shoulder where it is. */
  const fromTrack = (track: HandStrikeArm, at: number, out: THREE_NS.Vector3): THREE_NS.Vector3 =>
    out.set(play.pose[at]! - track.shoulder[0], play.pose[at + 1]! - track.shoulder[1], play.pose[at + 2]! - track.shoulder[2]).applyQuaternion(play.chest).add(v.shoulder)
  /** How far round the line from `v.shoulder` to `v.target` (radians) the elbow of an upper arm turned `turn` in the parent's frame (`q.parent`) is from the track's (`v.elbow`). */
  const roundTo = (turn: THREE_NS.Quaternion): number => {
    const line = v.c.subVectors(v.target, v.shoulder).normalize()
    const from = v.a.subVectors(v.elbow, v.shoulder)
    from.addScaledVector(line, -from.dot(line))
    const to = v.b.set(0, -1, 0).applyQuaternion(turn).applyQuaternion(q.parent)
    to.addScaledVector(line, -to.dot(line))
    // an arm straight along the line has its elbow nowhere round it
    if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return 0
    return Math.atan2(v.wrist.crossVectors(from, to).dot(line), from.dot(to))
  }
  /** How much of its swing the wrist takes (1: its range's edge) with the elbow, `off` from the shoulder, turned `round` the `line` and the hand and the wrist (`v.target`) the track's. */
  const wristAt = (spec: ArmChainSpec, off: THREE_NS.Vector3, line: THREE_NS.Vector3, round: number): number => {
    const fore = v.a.copy(off).applyAxisAngle(line, round).add(v.shoulder).sub(v.target).negate().normalize()
    fore.applyQuaternion(q.hand.set(play.pose[6]!, play.pose[7]!, play.pose[8]!, play.pose[9]!).premultiply(play.chest).invert())
    const across = Math.hypot(fore.y, fore.z)
    if (across < 1e-9) return 0
    const angle = Math.atan2(across, fore.x) / across
    const { towardY, awayY, towardZ, awayZ } = spec.swing
    return Math.hypot((fore.y * angle) / (fore.y <= 0 ? towardY : awayY), (fore.z * angle) / (fore.z <= 0 ? towardZ : awayZ))
  }
  /** As much of `round` as leaves the wrist in its range: the hand is held to the tool, so what the elbow turns off the track's the wrist bends. */
  const roundInWrist = (spec: ArmChainSpec, off: THREE_NS.Vector3, line: THREE_NS.Vector3, round: number): number => {
    if (wristAt(spec, off, line, round) <= 1) return round
    let within = 0
    let past = round
    for (let i = 0; i < WRIST_HALVINGS; i++) {
      const middle = (within + past) / 2
      if (wristAt(spec, off, line, middle) <= 1) within = middle
      else past = middle
    }
    return within
  }
  /** `asked`: the support hand's place on the tool (world): its palm goes there whatever the chest did under the track, on the track's elbow. */
  const playTrack = (side: Side, track: HandStrikeTrack, share: number, asked: HandPose | null = null): void => {
    const played = play[side]
    const spec = played.spec!
    const marched = armOf(side, track)!
    const arm = arms[side]
    arm.g.updateWorldMatrix(true, true)
    arm.g.getWorldPosition(v.shoulder)
    play.chest.fromArray(track.chest.quaternion)
    let k = 0
    while (k < track.count - 2 && track.times[k + 1]! <= track.time) k++
    const span = track.times[k + 1]! - track.times[k]!
    const between = span > 0 ? Math.max(0, Math.min(1, (track.time - track.times[k]!) / span)) : 0
    armBlend(spec, marched.shoulder, marched.states, k * ARM_STATE_SIZE, marched.states, (k + 1) * ARM_STATE_SIZE, between, play.state, 0)
    armForward(spec, marched.shoulder, play.state, 0, play.pose, 0)
    fromTrack(marched, 0, v.elbow)
    fromTrack(marched, 3, v.target)
    // the shoulder where the march's shoulder blade slid it toward the wrist (`ArmChainSpec.protraction`): the upper arm hangs from there, as `protract` slides it in a reach
    fromTrack(marched, 10, v.pole)
    const parent = arm.g.parent!
    v.shoulder.copy(v.pole)
    arm.g.position.copy(parent.worldToLocal(v.pole))
    if (asked) {
      const { upper: up, fore, palm } = lengthsOf(arm)
      wristOf(side, asked, palm)
      solveTwoBone(v.shoulder, v.wrist, up, fore, v.a.subVectors(v.elbow, v.shoulder), bone)
      v.elbow.copy(bone.joint)
      v.target.copy(bone.end)
    }
    if (share < 1) {
      parent.getWorldQuaternion(q.parent)
      if (Number.isNaN(played.entry)) played.entry = roundTo(played.last)
      const round = track.time < track.times[track.count - 1]! / 2 ? played.entry : roundTo(arm.g.quaternion)
      const line = v.c.subVectors(v.target, v.shoulder).normalize()
      const offLine = v.pole.copy(v.elbow).sub(v.shoulder)
      const turn = roundInWrist(spec, offLine, line, round * (1 - share))
      v.elbow.copy(offLine).applyAxisAngle(line, turn).add(v.shoulder)
    }
    // upper arm: local -y runs to the elbow, local +z is the side the forearm folds toward (as `placeArm`)
    const along = v.a.copy(v.elbow).sub(v.shoulder).normalize()
    const forearm = v.b.copy(v.target).sub(v.elbow).normalize()
    const fold = v.c.copy(forearm).addScaledVector(along, -forearm.dot(along))
    // a straight arm has no fold: any side square to it (the hand's turn is set on its own below)
    if (fold.lengthSq() < 1e-8) fold.set(0, 0, 1).applyQuaternion(play.chest).addScaledVector(along, -fold.dot(along))
    fold.normalize()
    const yWorld = v.wrist.copy(along).negate()
    basis.makeBasis(v.pole.crossVectors(yWorld, fold), yWorld, fold)
    arm.g.parent!.getWorldQuaternion(q.parent)
    arm.g.quaternion.setFromRotationMatrix(basis).premultiply(q.parent.invert())
    arm.el.rotation.set(-Math.acos(Math.max(-1, Math.min(1, along.dot(forearm)))), 0, 0)
    arm.g.updateMatrixWorld(true)
    // the wrist sits a little off the forearm's line: the whole arm turned about the shoulder so it lands on the marched wrist
    const reached = arm.hand.getWorldPosition(v.a).sub(v.shoulder).normalize()
    q.swing.setFromUnitVectors(reached, v.b.copy(v.target).sub(v.shoulder).normalize())
    arm.g.parent!.getWorldQuaternion(q.parent)
    arm.g.quaternion.premultiply(q.parent).premultiply(q.swing).premultiply(q.parent.invert())
    arm.g.updateMatrixWorld(true)
    // solved to the tool, the forearm lies a hair off the chain's: at its range's edge the wrist gives no more, and the hand lies back toward the forearm by what is over
    const bent = asked ? wristAt(spec, arm.el.getWorldPosition(v.elbow).sub(v.shoulder), v.c.set(0, 1, 0), 0) : 0
    // the hand as the chain turns it
    q.hand.set(play.pose[6]!, play.pose[7]!, play.pose[8]!, play.pose[9]!).premultiply(play.chest)
    if (bent > 1) {
      q.swing.setFromUnitVectors(v.a.set(1, 0, 0).applyQuaternion(q.hand), v.b.subVectors(v.target, v.shoulder).sub(v.elbow).normalize())
      q.hand.premultiply(q.parent.identity().slerp(q.swing, 1 - 1 / bent))
    }
    q.hand.multiply(handBasis[side])
    arm.el.getWorldQuaternion(q.parent)
    arm.hand.quaternion.copy(q.parent.invert().multiply(q.hand))
    arm.g.updateMatrixWorld(true)
    landed[side].has = false
  }

  /** Pulls a hand back, along the camera's forward, to the surface in front of it minus what the hand reaches forward and a margin; never nearer than `nearest` to the eye. */
  const keepOutside = (pose: HandPose, outside: NonNullable<ReachView['keepOutside']>, into: HandPose): HandPose => {
    // the hand in the camera's space: x right, y up, the view looks down -z
    const place = v.a.fromArray(pose.position).sub(camera.position).applyQuaternion(camera.inverse)
    camera.probe.set(place.x, place.y, 0).applyQuaternion(camera.quaternion).add(camera.position)
    camera.forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    const distance = outside.contact(camera.probe.toArray(contactFrom), camera.forward.toArray(contactAlong), ARM_REACH.contactProbe)
    if (distance === null) return pose
    camera.hand.fromArray(pose.quaternion).premultiply(camera.inverse)
    const ahead = Math.max(ARM_REACH.contactPalm, -camera.fingers.set(1, 0, 0).applyQuaternion(camera.hand).z * ARM_REACH.contactFingers)
    const limit = Math.max(outside.nearest ?? ARM_REACH.contactNearest, distance - ahead - (outside.margin ?? ARM_REACH.contactMargin))
    if (-place.z <= limit) return pose
    place.z = -limit
    place.applyQuaternion(camera.quaternion).add(camera.position)
    return writePose(into, place, pose.quaternion)
  }

  /**
   * A support grip (the left hand's, the right's in a left-handed hold) out of reach on a two-handed tool: the palm slides along the shaft to the point nearest its grip that the arm
   * reaches (with the shoulder blade forward), the hand keeping its turn on the shaft (`ShaftGrip.slideOnShaft`).
   */
  const slideOnShaft = (pose: HandPose, shaft: Shaft): HandPose => {
    const arm = arms[support]
    const { upper: up, fore, palm } = lengthsOf(arm)
    wristOf(support, pose, palm)
    shoulderOf(support, v.shoulder)
    slideArm.reachable = limitOf(support, up, fore) + ARM_REACH.protraction * ARM_REACH.slideProtraction
    return shaftGrip.slideOnShaft(pose, shaft, slideArm)
  }
  const awayPose = newPose()
  const awayShift = new THREE.Vector3()
  /**
   * The support hand on the shaft, or on its way off it (`HandTargets.slideL.away`): the way starts from the point of the shaft its grip slides to, so the target given (the mix from
   * the grip as asked) is moved by what is left of the way times the slide.
   */
  const supportOnShaft = (pose: HandPose, shaft: Shaft): HandPose => {
    const away = shaft.away
    if (!away) return slideOnShaft(pose, shaft)
    const onShaft = slideOnShaft(away.from, shaft)
    if (onShaft === away.from) return pose
    const rest = 1 - Math.max(0, Math.min(1, away.weight))
    awayShift.fromArray(onShaft.position).sub(v.a.fromArray(away.from.position)).multiplyScalar(rest).add(v.a.fromArray(pose.position))
    return writePose(awayPose, awayShift, pose.quaternion)
  }

  const toPose = { R: handBasis.R.clone().invert(), L: handBasis.L.clone().invert() }
  // read every frame: one pose per hand, written in place
  const handPoses: Record<Side, HandPose> = { R: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }, L: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } }
  /** The palm and the turn of a hand as the arm left it, in the frame of `HandPose` (the same object each call, written in place). */
  const poseOfHand = (side: Side): HandPose => {
    const arm = arms[side]
    arm.hand.updateWorldMatrix(true, false)
    arm.hand.getWorldQuaternion(q.rest)
    const { palm } = lengthsOf(arm)
    const at = arm.hand.getWorldPosition(v.a).addScaledVector(v.b.set(0, -1, 0).applyQuaternion(q.rest), palm)
    q.rest.multiply(toPose[side])
    const out = handPoses[side]
    out.position[0] = at.x
    out.position[1] = at.y
    out.position[2] = at.z
    q.rest.toArray(out.quaternion)
    return out
  }

  /** Puts one arm back as the pose had it before this frame's reach (or as `from` has it). */
  const restoreArm = (side: Side, from: ArmPose = saved.arms[side]): void => {
    const arm = arms[side]
    arm.g.position.copy(from.position)
    arm.g.quaternion.copy(from.g)
    arm.el.quaternion.copy(from.el)
    arm.hand.quaternion.copy(from.hand)
    arm.g.updateMatrixWorld(true)
  }

  const restore = (): void => {
    if (!applied) return
    applied = false
    upper.rotation.y = saved.twist
    restoreArm('R')
    restoreArm('L')
  }

  const saveArm = (side: Side, into: ArmPose): void => {
    const arm = arms[side]
    into.position.copy(arm.g.position)
    into.g.copy(arm.g.quaternion)
    into.el.copy(arm.el.quaternion)
    into.hand.copy(arm.hand.quaternion)
  }

  const save = (): void => {
    saved.twist = upper.rotation.y
    saveArm('R', saved.arms.R)
    saveArm('L', saved.arms.L)
  }

  /**
   * The working hand asked for where its last reach put it, from the same shoulder, takes the arm that reach left: the elbow's search from its default side does not land on its own
   * answer (its cost pulls the elbow back toward that side), so a tool resting where the hand landed (game-weapons-three `seat`) was asked a little elsewhere every frame and crept
   * frame after frame (an axe 7 degrees in the first frame, 25 after a second and a half, to a rest the path chose). Kept, the rest is the first reach's answer to the grip.
   */
  const reachLanded = (side: Side, pose: HandPose): boolean => {
    const last = landed[side]
    if (!last.has || !isNear(last.at, inShoulder(side, pose))) return false
    restoreArm(side, last)
    return isAt(side, pose)
  }

  // a hand pose in the frame of the body the arm hangs from (the same object each call, written in place)
  const shoulderPose: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  const inShoulder = (side: Side, pose: HandPose): HandPose => {
    const body = arms[side].g.parent
    if (!body) return pose
    body.updateWorldMatrix(true, false)
    body.worldToLocal(v.c.fromArray(pose.position)).toArray(shoulderPose.position)
    body.getWorldQuaternion(q.local).invert().multiply(q.rest.fromArray(pose.quaternion)).toArray(shoulderPose.quaternion)
    return shoulderPose
  }

  const keepLanded = (side: Side): void => {
    const last = landed[side]
    saveArm(side, last)
    const at = inShoulder(side, poseOfHand(side))
    copyPose(last.at, at)
    last.has = true
  }

  /** Two hand poses the same to the eye: palms within `HELD_STILL` metres, turns within `WRIST_SETTLED`. */
  const isNear = (a: HandPose, b: HandPose): boolean => {
    if (Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1], a.position[2] - b.position[2]) > HELD_STILL) return false
    return q.rest.fromArray(a.quaternion).angleTo(q.target.fromArray(b.quaternion)) < WRIST_SETTLED
  }

  /** A hand the last reach left where `pose` asks it. */
  const isAt = (side: Side, pose: HandPose): boolean => isNear(poseOfHand(side), pose)

  /** `pose` carried by the frame `m` (a point and a turn), into `out` (which may be `pose`). */
  const poseThrough = (m: THREE_NS.Matrix4, pose: HandPose, out: HandPose): HandPose => {
    m.decompose(frames.scratch, q.local, v.c)
    v.c.fromArray(pose.position).applyMatrix4(m)
    q.local.multiply(q.rest.fromArray(pose.quaternion))
    return writePose(out, v.c, q.local)
  }
  const shoulderTrialPose = newPose()
  /** `reachLanded` in a trial: the working arm as its last reach left it puts the hand where it is asked, in the chest as the trial turned it. */
  const landedInTrial = (side: Side, pose: HandPose): boolean => {
    const last = landed[side]
    if (!last.has || !isNear(last.at, poseThrough(frames.parentInverse[side], pose, shoulderTrialPose))) return false
    poseThrough(frames.parent[side], last.at, frames.hand[side])
    if (!isNear(frames.hand[side], pose)) return false
    frames.reached[side] = true
    return true
  }
  const trialPoses: Record<Side, HandPose> & { swivel: Record<Side, number> } = {
    R: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }, L: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }, swivel: { R: 0, L: 0 },
  }
  // index by index: a spread into `splice` makes an array per call (CLAUDE.md §15)
  function copyPose(into: HandPose, from: HandPose): void {
    for (let index = 0; index < 3; index++) into.position[index] = from.position[index] ?? 0
    for (let index = 0; index < 4; index++) into.quaternion[index] = from.quaternion[index] ?? 0
  }

  const envelopeOut = { near: 0, far: 0 }
  const armReach: ArmReach = {
    apply(targets, view) {
      if (!targets || (!targets.R && !targets.L)) return
      const working: Side = targets.working === 'L' ? 'L' : 'R'
      const asked = targets[working]
      // a second reach in the same frame (the tool moved with the hand it could not bring all the way) that asks the working hand for where the first one left it keeps that arm and the
      // chest, and brings only the other hand to the tool where it now is. Started again from the pose, the chest turned anew toward the moved support grip, the working shoulder went
      // with it, and the hand landed off the place it had just been asked for (a shovel at rest 12 degrees off its grip, an axe 7): reaching what a reach gave changes nothing.
      const kept = !trialing && applied && !!asked && isAt(working, asked)
      support = working === 'L' ? 'R' : 'L'
      if (trialing) {
        if (frames.reuse) turnChestTo(frames.readTwist)
        else readFrames()
      } else {
        if (kept) restoreArm(support)
        else {
          // any other reach starts again from the pose, not from the last one
          restore()
          save()
        }
        applied = true
        upper.updateWorldMatrix(true, true)
      }
      let { R, L } = targets
      // two hands on one shaft (a shovel, an axe) reach out along it as far as the arms go: the view's bend is for a tool held up before the eye (a gun on its forend, `slideL.heldUp`);
      // nor is it for a body side-on to the aim (`HandTargets.sideOn`), which holds its bow arm out straight (kept, the bow arm out of it turned the chest, and the face the string is
      // anchored at with it), nor for a blow: the arm is thrown out as far as it goes, from both shoulders
      const alongShaft = !!targets.slideL && !targets.slideL.heldUp
      strikeReach = (targets.strike?.weight ?? 0) > 0
      bendLimit = view && !alongShaft && !targets.sideOn && !strikeReach ? (view.reachBend ?? ARM_REACH.viewBend) : null
      if (view?.keepOutside) {
        view.camera.updateWorldMatrix(true, false)
        view.camera.matrixWorld.decompose(camera.position, camera.quaternion, v.a)
        camera.inverse.copy(camera.quaternion).invert()
        if (R) R = keepOutside(R, view.keepOutside, outsidePose.R)
        if (L) L = keepOutside(L, view.keepOutside, outsidePose.L)
      }
      atRest = !!targets.restSupport
      reachOut = targets.reachOut ?? null
      roundFist = targets.roundFist ?? null
      // a blow with its track plays the working arm's joints (`playTrack`); the reach is solved for it only where it blends in and out at the blow's ends
      const track = kept ? null : trackOf(working, targets)
      const share = track ? trackShare(track) : 0
      if (L && R && !kept && share < 1) turnChest(support, targets.restSupport ?? (support === 'L' ? L : R), 0, 1 - share)
      // a hand a gesture puts on a point past its arm and its shoulder blade (the string of the bow in the other hand an arrow is nocked on) turns the chest for the rest: a slide
      // started again on each pass of the reach stops at `ARM_REACH.protraction`, as the arm's shell says (`envelope`), and the hand fell 4 cm short of the string
      const outHand = reachOut === 'R' ? R : reachOut === 'L' ? L : null
      if (reachOut && reachOut !== support && outHand && !kept) turnChest(reachOut, outHand, ARM_REACH.protraction)
      // the support arm of a blow is its track's too, its target where that march has the hand on the haft
      const supportHeld = track && armOf(support, track) ? (support === 'L' ? L : R) : null
      if (targets.slideL && support === 'L' && L && !supportHeld) L = supportOnShaft(L, targets.slideL)
      if (targets.slideL && support === 'R' && R && !supportHeld) R = supportOnShaft(R, targets.slideL)
      const stays = !kept && !track && !!asked && (trialing ? landedInTrial : reachLanded)(working, working === 'R' ? (R ?? asked) : (L ?? asked))
      const held = kept || stays || share >= 1
      const supportPlayed = supportHeld !== null && share >= 1
      if (R && !(working === 'R' ? held : supportPlayed)) reach('R', R, support === 'R' ? targets.slideL : null)
      if (L && !(working === 'L' ? held : supportPlayed)) reach('L', L, support === 'L' ? targets.slideL : null)
      if (track && supportHeld) playTrack(support, track, share, supportHeld)
      if (track) playTrack(working, track, share)
      else if (!trialing && !kept && !stays && asked) keepLanded(working)
      if (!trialing) for (const side of SIDES) play[side].last.copy(arms[side].g.quaternion)
      bendLimit = null
      strikeReach = false
      reachOut = null
      roundFist = null
      support = 'L'
    },
    handPose: (side) => poseOfHand(side),
    restore,
    suspend() {
      const was = applied
      applied = false
      return was
    },
    resume(was) {
      applied = was
    },
    trial(targets, view, reuse = false) {
      if (applied) return null
      if (!targets || (!targets.R && !targets.L)) {
        copyPose(trialPoses.R, poseOfHand('R'))
        copyPose(trialPoses.L, poseOfHand('L'))
        return trialPoses
      }
      // the reach in vector maths on the frames the pose has (`frames`): the scene, the elbows' memory and the landed arms are left as they are
      trialing = true
      frames.reuse = reuse
      // a blow's samples asked in order along its path start each elbow where the sample before left it (`HandStrike.swivel`)
      frames.swivel.R = targets.strike?.swivel?.R ?? swivel.R
      frames.swivel.L = targets.strike?.swivel?.L ?? swivel.L
      frames.reached.R = false
      frames.reached.L = false
      const rest = atRest
      armReach.apply(targets, view)
      for (const side of SIDES) {
        if (frames.reached[side]) copyPose(trialPoses[side], frames.hand[side])
        // an arm not reached hangs as the pose has it, carried by the chest's turn
        else if (frames.twist === frames.readTwist) copyPose(trialPoses[side], frames.handNow[side])
        else poseThrough(frames.parent[side], poseThrough(frames.readParentInverse[side], frames.handNow[side], trialPoses[side]), trialPoses[side])
      }
      trialPoses.swivel.R = frames.swivel.R
      trialPoses.swivel.L = frames.swivel.L
      trialing = false
      atRest = rest
      return trialPoses
    },
    envelope(side, query = {}) {
      const arm = arms[side]
      arm.g.updateWorldMatrix(true, false)
      const { upper: up, fore, palm } = lengthsOf(arm)
      const kept = { bend: bendLimit, support }
      bendLimit = query.view && !query.strike ? ARM_REACH.viewBend : null
      support = query.support ? side : side === 'R' ? 'L' : 'R'
      const cap = wristCap(side, up, fore)
      bendLimit = kept.bend
      support = kept.support
      const least = Math.sqrt(up * up + fore * fore + 2 * up * fore * Math.cos(ARM_REACH.elbowMax))
      envelopeOut.near = least
      envelopeOut.far = cap + ARM_REACH.protraction + palm
      return envelopeOut
    },
    shell(side, out) {
      const { near, far } = armReach.envelope(side, { strike: true })
      const bones = lengthsOf(arms[side])
      const palm = bones.palm
      out.bones.upper = bones.upper
      out.bones.fore = bones.fore
      out.bones.palm = palm
      upper.getWorldQuaternion(q.local).invert()
      // the body's right in the chest's frame: from the left shoulder to the right one
      arms.R.g.getWorldPosition(v.b).sub(arms.L.g.getWorldPosition(v.a)).applyQuaternion(q.local).normalize()
      out.bones.right[0] = v.b.x
      out.bones.right[1] = v.b.y
      out.bones.right[2] = v.b.z
      upper.getWorldPosition(v.a)
      arms[side].g.getWorldPosition(v.b).sub(v.a).applyQuaternion(q.local)
      out.joint[0] = v.b.x
      out.joint[1] = v.b.y
      out.joint[2] = v.b.z
      out.near = near + palm
      out.far = far
      // a tool in the fist is cocked in its swing's plane by the wrist's bend toward the thumb and the little finger
      out.cock = ARM_JOINT_LIMITS.wristRadial + ARM_JOINT_LIMITS.wristUlnar
      return out
    },
    length(side) {
      // asked every frame by the host's hold frame: the same sum as `lengthsOf`, with no object made
      const arm = arms[side]
      arm.g.updateWorldMatrix(true, false)
      return (arm.el.position.length() + arm.hand.position.length() + ARM_REACH.palm) * arm.g.getWorldScale(lengthScale).y
    },
  }
  return armReach
}
