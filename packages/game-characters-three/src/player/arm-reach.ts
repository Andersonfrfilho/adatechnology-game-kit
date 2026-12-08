import { HAND_FIST } from '@adatechnology/game-contracts'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'

import { createTwoBone, solveTwoBone } from '../first-person/ik'
import { limitHandToForearm, wristAllowedForearm, wristAnglesInto, wristReachOf } from '../joint-limits'
import type { RichRig } from '../rich/animator'
import type { Three, THREE_NS } from '../three'

/**
 * Limits of the human arm the reach respects, radians and metres. A hand farther than the arm stretches turns the chest (the support shoulder forward, as a shooter blades the body to a long
 * gun) and then protracts the shoulder blade, before the elbow is allowed to lock.
 */
/**
 * The axes of `HandPose` (x the fingers' way, y the back of the hand, z across) in the space of the body's hand group, for each hand: the fingers hang along its -y, the palm faces the
 * body (+x for the right hand, -x for the left), the thumb is in front.
 */
export const HAND_GROUP_BASIS = {
  R: { x: [0, -1, 0], y: [-1, 0, 0], z: [0, 0, -1] },
  L: { x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1] },
} as const

export const ARM_REACH = {
  /** The elbow never straightens past this bend (a locked elbow reads as a stick). */
  elbowMin: 0.12,
  /** Full flexion of the elbow. */
  elbowMax: 2.5,
  /** The forearm turns (pronation and supination) up to this angle about its own axis. */
  wristTwist: 1.6,
  /** How far the elbow may go round the line from the shoulder to the wrist (the upper arm turning in the shoulder), radians. */
  elbowSwivel: 1.5,
  /** The first and the last step of the search for that swivel (radians), halved each round. */
  swivelStep: 0.4,
  swivelStepMin: 0.05,
  /** What a radian of the elbow's swivel costs against a radian of the hand off its grip: the default side wins a tie. */
  swivelCost: 0.05,
  /** The most the chest turns to bring the support shoulder toward a far hand. */
  chestTurn: 0.6,
  /** The most a shoulder blade slides toward a far hand (protraction and elevation together). */
  protraction: 0.11,
  /** A hand is within reach below this fraction of the arm's length. */
  slack: 0.96,
  /** The share of the shoulder blade's slide counted on when the left hand looks for a point of a shaft in reach (the rest is margin). */
  slideProtraction: 0.8,
  /** Points of a shaft tried for the left hand. */
  slideSteps: 48,
  /** Where the elbow points: down and out from the body, a little back (body space, x outward). */
  elbowPole: [0.55, -1, -0.25] as const,
  /** The support arm's elbow: under the gun, hardly out of the body (the first-person arms' `elbowPoleLeft`), so the forearm meets the handguard nearer the aim's line. */
  elbowPoleSupport: [0.1, -1, -0.2] as const,
  /** From the wrist joint to the middle of the palm, metres of the body. */
  palm: 0.042,
  /** In a view the elbow keeps at least this interior bend where a hand is out of reach, the working arm's then the support arm's (the first-person arms' numbers). */
  viewBend: [1.35, 0.95] as const,
  /** In a view a hand stays this far before a surface, metres. */
  contactMargin: 0.005,
  /** In a view a hand is never nearer than this to the eye, metres. */
  contactNearest: 0.12,
  /** How far in front of the eye a surface is looked for, metres. */
  contactProbe: 1.4,
  /** How far a hand reaches forward of its middle at least (the thickness of the palm), and per metre of fingers pointing ahead. */
  contactPalm: 0.03,
  /** From the middle of the palm to the fingertips. */
  contactFingers: 0.085,
} as const

type Side = 'R' | 'L'
/** Radians: a hand turned less than this by the wrist's range is reached in one pass. */
const WRIST_SETTLED = 0.01
/** The most turns a support hand takes on a round shaft (`HandTargets.slideL.round`) to give up the roll its forearm cannot: each takes what is left about the shaft. */
const SHAFT_TURNS = 6
/** Metres: a palm this near where it is asked is already there. */
const HELD_STILL = 0.001
type Vec3Tuple = [number, number, number]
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
  /** Where a hand is now (world space, `HandPose`): the palm and the hand's turn, as the pose and the last `apply` left them inside the arm's range. */
  handPose(side: Side): HandPose
  /**
   * Where `apply(targets, view)` would bring each hand, with the arms, the chest and what the reach keeps from frame to frame put back after: a tool asks this before the reach so it
   * asks the hand only for what the arm gives. Null after an `apply` not yet put back (`restore`). The same objects each call, written in place.
   */
  trial(targets: HandTargets, view?: ReachView | null): Readonly<Record<Side, HandPose>> | null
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
   * elbow folded all the way, `far` where `apply` stops it (`envelope` with `strike`). Written in place.
   */
  shell(side: Side, out: { joint: [number, number, number]; near: number; far: number }): { joint: [number, number, number]; near: number; far: number }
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
  // rig.arms[1] is the weapon hand (the puppet's right, at -x), rig.arms[0] the support hand (+x)
  const arms: Record<Side, ReachArm> = {
    R: { g: rig.arms[1]!.g as unknown as THREE_NS.Object3D, el: rig.arms[1]!.el as unknown as THREE_NS.Object3D, hand: hands.R, outward: -1 },
    L: { g: rig.arms[0]!.g as unknown as THREE_NS.Object3D, el: rig.arms[0]!.el as unknown as THREE_NS.Object3D, hand: hands.L, outward: 1 },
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
  /** The arm that supports the tool (`HandTargets.working` the other one): the left of a right-handed hold, the right of a left-handed one. */
  let support: Side = 'L'
  const yAxis = new THREE.Vector3(0, 1, 0)

  // the lengths, the wrist's angles and its question, the poses a reach moves a hand to: written in place, the reach runs several times a frame (CLAUDE.md §15)
  const lengths = { upper: 0, fore: 0, palm: 0 }
  const wristAngles = { flexion: 0, deviation: 0 }
  const wrist: { forearm: THREE_NS.Vector3; hand: THREE_NS.Quaternion; side: Side } = { forearm: v.b, hand: q.pose, side: 'R' }
  const newPose = (): HandPose => ({ position: [0, 0, 0], quaternion: [0, 0, 0, 1] })
  const shaftPose = newPose()
  const keptPose = newPose()
  const outsidePose = { R: newPose(), L: newPose() }
  const slidPose = newPose()
  const slideAt = new THREE.Vector3()
  const contactFrom: [number, number, number] = [0, 0, 0]
  const contactAlong: [number, number, number] = [0, 0, 0]
  const slideBest = new THREE.Vector3()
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
    const scale = arm.g.getWorldScale(v.a).y
    lengths.upper = arm.el.position.length() * scale
    lengths.fore = arm.hand.position.length() * scale
    lengths.palm = ARM_REACH.palm * scale
    return lengths
  }

  /** The wrist-to-shoulder distance past which the chest and the shoulder blade move: the arm nearly straight, or with the elbow at the view's bend (law of cosines). */
  const limitOf = (side: Side, upperLength: number, fore: number): number => {
    if (!bendLimit) return (upperLength + fore) * ARM_REACH.slack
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

  /** Turns the chest so the support shoulder comes toward a hand it cannot reach. */
  const turnChest = (pose: HandPose): void => {
    const arm = arms[support]
    const { upper: up, fore, palm } = lengthsOf(arm)
    wristOf(support, pose, palm)
    const excess = arm.g.getWorldPosition(v.shoulder).distanceTo(v.wrist) - limitOf(support, up, fore)
    if (excess <= 0) return
    // the left shoulder is at +x of the chest, the right at -x, the front is +z: a turn of -a about y brings the left one forward, of +a the right one
    const chestRadius = Math.hypot(arm.g.position.x, arm.g.position.z) * arm.g.getWorldScale(v.a).y
    upper.rotation.y -= arm.outward * Math.min(ARM_REACH.chestTurn, excess / Math.max(0.05, chestRadius))
    upper.updateMatrixWorld(true)
  }

  /**
   * Slides the shoulder blade toward a hand still out of reach, from where the pose has it: a reach that takes a second pass (the wrist turned back into its range) slid it again from
   * where the first left it, and a hand 5 cm past the arm's `far` landed (specs/golpe-na-mira-design.md R2, arm-shell.test.ts).
   */
  const protract = (side: Side, arm: ReachArm, limit: number): void => {
    arm.g.position.copy(saved.arms[side].position)
    arm.g.updateMatrixWorld(true)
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

  /** The hand's turn off its grip with the elbow `turn` round from its default side, plus a little per radian of that swivel so the default side wins a tie. */
  const swivelError = (side: Side, arm: ReachArm, up: number, fore: number, turn: number): number => {
    v.pole.copy(v.base).applyAxisAngle(v.axis, turn)
    q.hand.copy(q.wanted)
    placeArm(side, arm, up, fore)
    return q.pose.angleTo(q.target.copy(q.wanted).multiply(handFrame[side])) + ARM_REACH.swivelCost * Math.abs(turn)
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
    arm.g.getWorldPosition(v.shoulder)
    // the elbow points down and out of the body, whichever way the body faces
    upper.getWorldQuaternion(q.body)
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
    // a few steps down the hand's turn off its grip (at most 1 + 2 × steps solves), from where the elbow was last frame, so it moves on smoothly as the hand moves; at rest from the
    // default side, so the rest is a function of the shoulder, the wrist and the grip: started where the path left it, the elbow settled in whichever hollow that was, and a
    // left-handed axe rested with its support hand 8 cm off the mirror of the right-handed one
    let best = atRest ? 0 : Math.max(-ARM_REACH.elbowSwivel, Math.min(ARM_REACH.elbowSwivel, swivel[side]))
    let bestError = swivelError(side, arm, up, fore, best)
    for (let step = ARM_REACH.swivelStep; step >= ARM_REACH.swivelStepMin; step /= 2) {
      const from = best
      for (let sign = -1; sign <= 1; sign += 2) {
        const turn = from + sign * step
        if (Math.abs(turn) > ARM_REACH.elbowSwivel) continue
        const error = swivelError(side, arm, up, fore, turn)
        if (error < bestError - 1e-9) {
          bestError = error
          best = turn
        }
      }
    }
    swivel[side] = best
    v.pole.copy(v.base).applyAxisAngle(v.axis, best)
    q.hand.copy(q.wanted)
    placeArm(side, arm, up, fore)
    return q.pose
  }

  /**
   * A fist closed round a shaft holds it at any turn about the shaft: the support hand the wrist could not turn all the way to its grip is turned about the shaft's line, through the
   * hollow of the fist (the shaft's `hollow`, `HAND_FIST` without one), by the part of the turn it was short of that lies about the shaft, so the shaft stays in the curled fingers and the wrist stays in its range (an
   * upright axe or katana asked the left wrist 60 to 90 degrees past it, and the drawn fist stood 2 to 5 cm off the haft).
   */
  const turnedOnShaft = (pose: HandPose, kept: THREE_NS.Quaternion, shaft: NonNullable<HandTargets['slideL']>): HandPose => {
    const axis = v.axis.set(shaft.to[0] - shaft.from[0], shaft.to[1] - shaft.from[1], shaft.to[2] - shaft.from[2]).normalize()
    // the turn from the grip's to the hand's, and its share about the shaft (swing-twist)
    const short = q.swing.copy(kept).multiply(q.target.fromArray(pose.quaternion).invert())
    const along = axis.dot(v.c.set(short.x, short.y, short.z))
    const turn = q.twist.setFromAxisAngle(axis, 2 * Math.atan2(along, short.w))
    const fist = shaft.hollow ?? HAND_FIST
    const hollow = v.a.set(fist.along, -fist.depth, 0).applyQuaternion(q.target.fromArray(pose.quaternion)).add(v.palm.fromArray(pose.position))
    const palm = v.b.fromArray(pose.position).sub(hollow).applyQuaternion(turn).add(hollow)
    const turned = q.target.fromArray(pose.quaternion).premultiply(turn)
    return writePose(shaftPose, palm, turned)
  }

  /** A shaft the hand closes round: in the hand's frame it runs nearest the hollow of the fist (z, across the palm), not the fingers' way (x) nor through the back of the hand (y). */
  const isAcrossFist = (pose: HandPose, shaft: NonNullable<HandTargets['slideL']>): boolean => {
    const along = v.c.set(shaft.to[0] - shaft.from[0], shaft.to[1] - shaft.from[1], shaft.to[2] - shaft.from[2]).applyQuaternion(q.target.fromArray(pose.quaternion).invert())
    q.target.invert()
    return Math.abs(along.z) > Math.abs(along.x) && Math.abs(along.z) > Math.abs(along.y)
  }

  /** A hand the wrist could not turn all the way is reached again with the turn it has, so its palm lands on the grip and not a wrist's swing away from it. */
  const reach = (side: Side, pose: HandPose, shaft?: HandTargets['slideL']): void => {
    let kept = reachOnce(side, pose)
    q.target.fromArray(pose.quaternion)
    if (kept.angleTo(q.target) < WRIST_SETTLED) return
    let at = pose.position
    if (shaft?.round && isAcrossFist(pose, shaft)) {
      // a round shaft spins in the fist: the hand turns on it by what it is still short of about it, again until its forearm gives the rest (a bat swung aimed high asked the left
      // forearm 140 degrees); a flat or oval grip (a katana's tsuka, an axe's haft) cannot spin in a closed fist, and there the forearm's range binds
      let onShaft = pose
      for (let turns = 0; turns < SHAFT_TURNS; turns++) {
        onShaft = turnedOnShaft(onShaft, kept, shaft)
        kept = reachOnce(side, onShaft)
        if (kept.angleTo(q.target.fromArray(onShaft.quaternion)) < WRIST_SETTLED) return
      }
      at = onShaft.position
    }
    reachOnce(side, writePose(keptPose, at, kept))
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
   * A support grip (the left hand's, the right's in a left-handed hold) out of reach on a two-handed tool: the palm slides along the shaft to the point nearest its grip that the arm reaches (with the shoulder blade forward), the
   * hand keeping its turn on the shaft. With no point in reach, the point of the shaft nearest the shoulder.
   */
  const slideOnShaft = (pose: HandPose, shaft: { readonly from: Vec3Tuple; readonly to: Vec3Tuple }): HandPose => {
    const arm = arms[support]
    const { upper: up, fore, palm } = lengthsOf(arm)
    wristOf(support, pose, palm)
    arm.g.getWorldPosition(v.shoulder)
    const reachable = limitOf(support, up, fore) + ARM_REACH.protraction * ARM_REACH.slideProtraction
    if (v.shoulder.distanceTo(v.wrist) <= reachable) return pose
    // the wrist keeps its offset from the palm while the palm moves along the shaft
    const offset = v.a.copy(v.wrist).sub(v.palm)
    const grip = v.b.fromArray(pose.position)
    let found = false
    let bestMiss = 0
    let bestOut = 0
    for (let k = 0; k <= ARM_REACH.slideSteps; k++) {
      const t = k / ARM_REACH.slideSteps
      const at = slideAt.set(shaft.from[0] + (shaft.to[0] - shaft.from[0]) * t, shaft.from[1] + (shaft.to[1] - shaft.from[1]) * t, shaft.from[2] + (shaft.to[2] - shaft.from[2]) * t)
      const out = Math.max(0, v.c.copy(at).add(offset).distanceTo(v.shoulder) - reachable)
      const miss = at.distanceTo(grip)
      if (!found || out < bestOut - 1e-6 || (Math.abs(out - bestOut) <= 1e-6 && miss < bestMiss)) {
        found = true
        bestMiss = miss
        bestOut = out
        slideBest.copy(at)
      }
    }
    return found ? writePose(slidPose, slideBest, pose.quaternion) : pose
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

  // what a trial reach changes of the reach's own memory, put back after it, and the hands it found
  const trialKept = {
    swivel: { R: 0, L: 0 },
    landed: { R: { ...armPose(), at: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } as HandPose, has: false }, L: { ...armPose(), at: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } as HandPose, has: false } },
  }
  const trialPoses: Record<Side, HandPose> = { R: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }, L: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } }
  const copyLanded = (into: (typeof landed)['R'], from: (typeof landed)['R']): void => {
    into.position.copy(from.position)
    into.g.copy(from.g)
    into.el.copy(from.el)
    into.hand.copy(from.hand)
    copyPose(into.at, from.at)
    into.has = from.has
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
      const kept = applied && !!asked && isAt(working, asked)
      support = working === 'L' ? 'R' : 'L'
      if (kept) restoreArm(support)
      else {
        // any other reach starts again from the pose, not from the last one
        restore()
        save()
      }
      applied = true
      upper.updateWorldMatrix(true, true)
      let { R, L } = targets
      // two hands on one shaft (a shovel, an axe) reach out along it as far as the arms go: the view's bend is for a tool held up before the eye
      // nor is it for a blow: the arm is thrown out as far as it goes, from both shoulders
      bendLimit = view && !targets.slideL && !((targets.strike?.weight ?? 0) > 0) ? (view.reachBend ?? ARM_REACH.viewBend) : null
      if (view?.keepOutside) {
        view.camera.updateWorldMatrix(true, false)
        view.camera.matrixWorld.decompose(camera.position, camera.quaternion, v.a)
        camera.inverse.copy(camera.quaternion).invert()
        if (R) R = keepOutside(R, view.keepOutside, outsidePose.R)
        if (L) L = keepOutside(L, view.keepOutside, outsidePose.L)
      }
      atRest = !!targets.restSupport
      if (L && R && !kept) turnChest(targets.restSupport ?? (support === 'L' ? L : R))
      if (targets.slideL && support === 'L' && L) L = slideOnShaft(L, targets.slideL)
      if (targets.slideL && support === 'R' && R) R = slideOnShaft(R, targets.slideL)
      const stays = !kept && !!asked && reachLanded(working, working === 'R' ? (R ?? asked) : (L ?? asked))
      if (R && !((kept || stays) && working === 'R')) reach('R', R, support === 'R' ? targets.slideL : null)
      if (L && !((kept || stays) && working === 'L')) reach('L', L, support === 'L' ? targets.slideL : null)
      if (!kept && !stays && asked) keepLanded(working)
      bendLimit = null
      support = 'L'
    },
    handPose: (side) => poseOfHand(side),
    restore,
    trial(targets, view) {
      if (applied) return null
      trialKept.swivel.R = swivel.R
      trialKept.swivel.L = swivel.L
      copyLanded(trialKept.landed.R, landed.R)
      copyLanded(trialKept.landed.L, landed.L)
      const rest = atRest
      armReach.apply(targets, view)
      copyPose(trialPoses.R, poseOfHand('R'))
      copyPose(trialPoses.L, poseOfHand('L'))
      restore()
      swivel.R = trialKept.swivel.R
      swivel.L = trialKept.swivel.L
      copyLanded(landed.R, trialKept.landed.R)
      copyLanded(landed.L, trialKept.landed.L)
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
      const palm = lengthsOf(arms[side]).palm
      upper.getWorldPosition(v.a)
      upper.getWorldQuaternion(q.local).invert()
      arms[side].g.getWorldPosition(v.b).sub(v.a).applyQuaternion(q.local)
      out.joint[0] = v.b.x
      out.joint[1] = v.b.y
      out.joint[2] = v.b.z
      out.near = near + palm
      out.far = far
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
