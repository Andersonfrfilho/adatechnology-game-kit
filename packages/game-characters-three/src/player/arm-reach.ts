import type { HandPose, HandTargets } from '@adatechnology/game-contracts'

import { createTwoBone, solveTwoBone } from '../first-person/ik'
import { limitHandToForearm, wristAllowedForearm, wristAnglesOf, wristReachOf } from '../joint-limits'
import type { RichRig } from '../rich/animator'
import type { Three, THREE_NS } from '../three'

/**
 * Limits of the human arm the reach respects, radians and metres. A hand farther than the arm stretches turns the chest (the support shoulder forward, as a shooter blades the body to a long
 * gun) and then protracts the shoulder blade, before the elbow is allowed to lock.
 */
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
  /** In a view the elbow keeps at least this interior bend where a hand is out of reach, right then left (the first-person arms' numbers). */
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
/** A swivel of the elbow inside the shoulder's range (`ARM_REACH.elbowSwivel`). */
const clampSwivel = (turn: number): number => Math.max(-ARM_REACH.elbowSwivel, Math.min(ARM_REACH.elbowSwivel, turn))
/** Radians: a hand turned less than this by the wrist's range is reached in one pass. */
const WRIST_SETTLED = 0.01
type Vec3Tuple = [number, number, number]
type ReachArm = { readonly g: THREE_NS.Object3D; readonly el: THREE_NS.Object3D; readonly hand: THREE_NS.Object3D; readonly outward: 1 | -1 }

/**
 * The eye the hands are seen from, given per call to `apply` (null or none is the body seen from outside: nothing changes). `reachBend` keeps the elbow bent where a hand is out of reach, the hand stopping
 * short instead of the arm locking; `keepOutside` pulls a hand back so it stays in front of the surface `contact` finds along the camera's forward.
 */
export type ReachView = {
  readonly camera: THREE_NS.Object3D
  /** The least interior bend of the elbow, radians, right then left. Default `ARM_REACH.viewBend`. */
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
  /** The arm's length from the shoulder joint to the middle of the palm, stretched, metres of the world (the rig's own bones, at the body's scale). */
  length(side: Side): number
}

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
  const handBasis = {
    R: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1))).invert(),
    L: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))).invert(),
  }
  // and back: the hand group's world turn times this is the HandPose frame
  const handFrame = { R: handBasis.R.clone().invert(), L: handBasis.L.clone().invert() }
  const saved = {
    twist: 0,
    arms: { R: { position: new THREE.Vector3(), g: new THREE.Quaternion(), el: new THREE.Quaternion(), hand: new THREE.Quaternion() }, L: { position: new THREE.Vector3(), g: new THREE.Quaternion(), el: new THREE.Quaternion(), hand: new THREE.Quaternion() } },
  }
  let applied = false
  const bone = createTwoBone(THREE)
  const v = { d: new THREE.Vector3(), e: new THREE.Vector3(), shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3(), palm: new THREE.Vector3(), target: new THREE.Vector3(), pole: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), base: new THREE.Vector3(), axis: new THREE.Vector3() }
  const q = { target: new THREE.Quaternion(), pose: new THREE.Quaternion(), hand: new THREE.Quaternion(), parent: new THREE.Quaternion(), body: new THREE.Quaternion(), local: new THREE.Quaternion(), swing: new THREE.Quaternion(), twist: new THREE.Quaternion(), rest: new THREE.Quaternion(), wanted: new THREE.Quaternion() }
  const basis = new THREE.Matrix4()
  const camera = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), inverse: new THREE.Quaternion(), probe: new THREE.Vector3(), forward: new THREE.Vector3(), fingers: new THREE.Vector3(), hand: new THREE.Quaternion() }
  let bendLimit: readonly [number, number] | null = null
  const yAxis = new THREE.Vector3(0, 1, 0)

  const lengthsOf = (arm: ReachArm): { upper: number; fore: number; palm: number } => {
    const scale = arm.g.getWorldScale(v.a).y
    return { upper: arm.el.position.length() * scale, fore: arm.hand.position.length() * scale, palm: ARM_REACH.palm * scale }
  }

  /** The wrist-to-shoulder distance past which the chest and the shoulder blade move: the arm nearly straight, or with the elbow at the view's bend (law of cosines). */
  const limitOf = (side: Side, upperLength: number, fore: number): number => {
    if (!bendLimit) return (upperLength + fore) * ARM_REACH.slack
    return Math.sqrt(upperLength * upperLength + fore * fore + 2 * upperLength * fore * Math.cos(bendLimit[side === 'R' ? 0 : 1]))
  }

  /** The wrist joint and the world orientation of the hand group for a hand pose. */
  const wristOf = (side: Side, pose: HandPose, palm: number): void => {
    q.hand.set(...pose.quaternion).multiply(handBasis[side])
    v.palm.set(...pose.position)
    v.wrist.copy(v.palm).addScaledVector(v.a.set(0, -1, 0).applyQuaternion(q.hand), -palm)
  }

  /** Turns the chest so the support shoulder comes toward a hand it cannot reach. */
  const turnChest = (pose: HandPose): void => {
    const { upper: up, fore, palm } = lengthsOf(arms.L)
    wristOf('L', pose, palm)
    const excess = arms.L.g.getWorldPosition(v.shoulder).distanceTo(v.wrist) - limitOf('L', up, fore)
    if (excess <= 0) return
    // the support shoulder is at +x of the chest, the front is +z: a turn of -a about y brings it forward
    const chestRadius = Math.hypot(arms.L.g.position.x, arms.L.g.position.z) * arms.L.g.getWorldScale(v.a).y
    upper.rotation.y -= Math.min(ARM_REACH.chestTurn, excess / Math.max(0.05, chestRadius))
    upper.updateMatrixWorld(true)
  }

  /** Slides the shoulder blade toward a hand still out of reach. */
  const protract = (arm: ReachArm, limit: number): void => {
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
      limitHandToForearm(THREE, { forearm: v.b.copy(v.wrist).sub(arm.el.getWorldPosition(v.elbow)), hand: q.pose.copy(q.hand).multiply(handFrame[side]), side }, q.pose)
      q.hand.copy(q.pose).multiply(handBasis[side])
      arm.hand.quaternion.copy(q.parent.invert().multiply(q.hand))
  }

  /** Where each elbow last went round the line from its shoulder to its wrist (radians): the next frame starts there. */
  const swivel: Record<Side, number> = { R: 0, L: 0 }
  let diagFirstPass = false
  /** The hand's turn off its grip with the elbow `turn` round from its default side, plus a little per radian of that swivel so the default side wins a tie. */
  const swivelError = (side: Side, arm: ReachArm, up: number, fore: number, turn: number): number => {
    v.pole.copy(v.base).applyAxisAngle(v.axis, turn)
    q.hand.copy(q.wanted)
    placeArm(side, arm, up, fore)
    return q.pose.angleTo(q.target.copy(q.wanted).multiply(handFrame[side])) + ARM_REACH.swivelCost * Math.abs(turn)
  }

  /**
   * Where round the line from the shoulder to the wrist the elbow goes for the forearm to meet the hand inside the wrist's range, with the elbow now at `turn` (radians from `v.base` about
   * `v.axis`): `turn` itself when the wrist is already inside it. A start for the search, which then weighs the wrist's bend and the forearm's turn together.
   */
  const wristSwivel = (side: Side, up: number, fore: number, turn: number): number => {
    v.pole.copy(v.base).applyAxisAngle(v.axis, turn)
    solveTwoBone(v.shoulder, v.target, up, fore, v.pole, bone)
    q.pose.copy(q.wanted).multiply(handFrame[side])
    const solved = v.b.copy(bone.end).sub(bone.joint)
    if (wristReachOf(wristAnglesOf(THREE, { forearm: solved, hand: q.pose, side })) <= 1) return turn
    wristAllowedForearm(THREE, { forearm: solved, hand: q.pose, side }, v.b)
    // the elbow a forearm's length back from the wrist along the line the wrist allows, as a turn round the axis from the default side
    const elbow = v.d.copy(bone.end).addScaledVector(v.b, -fore).sub(v.shoulder)
    elbow.addScaledVector(v.axis, -elbow.dot(v.axis))
    const base = v.e.copy(v.base).addScaledVector(v.axis, -v.base.dot(v.axis))
    if (elbow.lengthSq() < 1e-10 || base.lengthSq() < 1e-10) return turn
    return Math.atan2(v.axis.dot(v.b.crossVectors(base, elbow)), base.dot(elbow))
  }

  /** One pass of the reach; answers the hand's turn as the wrist's range left it (the target's own turn when it was inside). */
  const reachOnce = (side: Side, pose: HandPose): THREE_NS.Quaternion => {
    const arm = arms[side]
    const { upper: up, fore, palm } = lengthsOf(arm)
    wristOf(side, pose, palm)
    protract(arm, limitOf(side, up, fore))
    arm.g.getWorldPosition(v.shoulder)
    // the elbow points down and out of the body, whichever way the body faces
    upper.getWorldQuaternion(q.body)
    const pole = side === 'L' ? ARM_REACH.elbowPoleSupport : ARM_REACH.elbowPole
    v.pole.set(pole[0] * arm.outward, pole[1], pole[2]).applyQuaternion(q.body)
    // the elbow keeps a little bend: shorten the line to the wrist rather than lock it
    const lockLimit = Math.sqrt(up * up + fore * fore + 2 * up * fore * Math.cos(ARM_REACH.elbowMin))
    const most = bendLimit ? Math.min(lockLimit, limitOf(side, up, fore)) : lockLimit
    const least = Math.sqrt(up * up + fore * fore + 2 * up * fore * Math.cos(ARM_REACH.elbowMax))
    const line = v.c.copy(v.wrist).sub(v.shoulder)
    const distance = Math.min(most, Math.max(least, line.length()))
    v.target.copy(v.shoulder).addScaledVector(line.normalize(), distance)
    v.base.copy(v.pole)
    q.wanted.copy(q.hand)
    // the elbow goes round the line from the shoulder to the wrist (the upper arm turning in the shoulder) to where the hand keeps the turn of its grip: the forearm's turn and the wrist's
    // bend are each kept in range, and what they cannot give is taken by the elbow's place, never by turning the hand off its grip
    v.axis.copy(v.target).sub(v.shoulder).normalize()
    // a few steps down the hand's turn off its grip, from where the elbow was last frame: the elbow moves on smoothly as the hand moves, and a frame costs at most 1 + 2 × steps solves
    let best = clampSwivel(swivel[side])
    let bestError = swivelError(side, arm, up, fore, best)
    // the elbow the wrist's range asks for is tried too: the search then trades the wrist's bend against the forearm's turn, neither one alone fixing the elbow
    const seed = clampSwivel(wristSwivel(side, up, fore, best))
    if (seed !== best) {
      const seedError = swivelError(side, arm, up, fore, seed)
      if (seedError < bestError - 1e-9) {
        bestError = seedError
        best = seed
      }
    }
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
    const diag = (globalThis as { __armDiag?: Record<string, unknown> }).__armDiag
    if (diag && side === 'L' && diagFirstPass) {
      let freeBest = best
      let freeError = Infinity
      for (let k = -180; k < 180; k++) {
        const turn = (k * Math.PI) / 180
        const error = swivelError(side, arm, up, fore, turn) - ARM_REACH.swivelCost * Math.abs(turn)
        if (error < freeError) {
          freeError = error
          freeBest = turn
        }
      }
      diag.L = { chosen: best, chosenError: bestError - ARM_REACH.swivelCost * Math.abs(best), freeBest, freeError, clamp: ARM_REACH.elbowSwivel }
    }
    swivel[side] = best
    v.pole.copy(v.base).applyAxisAngle(v.axis, best)
    q.hand.copy(q.wanted)
    placeArm(side, arm, up, fore)
    return q.pose
  }

  /** A hand the wrist could not turn all the way is reached again with the turn it has, so its palm lands on the grip and not a wrist's swing away from it. */
  const reach = (side: Side, pose: HandPose): void => {
    diagFirstPass = true
    const kept = reachOnce(side, pose)
    diagFirstPass = false
    q.target.set(...pose.quaternion)
    if (kept.angleTo(q.target) < WRIST_SETTLED) return
    reachOnce(side, { position: pose.position, quaternion: [kept.x, kept.y, kept.z, kept.w] })
  }

  /** Pulls a hand back, along the camera's forward, to the surface in front of it minus what the hand reaches forward and a margin; never nearer than `nearest` to the eye. */
  const keepOutside = (pose: HandPose, outside: NonNullable<ReachView['keepOutside']>): HandPose => {
    // the hand in the camera's space: x right, y up, the view looks down -z
    const place = v.a.set(...pose.position).sub(camera.position).applyQuaternion(camera.inverse)
    camera.probe.set(place.x, place.y, 0).applyQuaternion(camera.quaternion).add(camera.position)
    camera.forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    const distance = outside.contact([camera.probe.x, camera.probe.y, camera.probe.z], [camera.forward.x, camera.forward.y, camera.forward.z], ARM_REACH.contactProbe)
    if (distance === null) return pose
    camera.hand.set(...pose.quaternion).premultiply(camera.inverse)
    const ahead = Math.max(ARM_REACH.contactPalm, -camera.fingers.set(1, 0, 0).applyQuaternion(camera.hand).z * ARM_REACH.contactFingers)
    const limit = Math.max(outside.nearest ?? ARM_REACH.contactNearest, distance - ahead - (outside.margin ?? ARM_REACH.contactMargin))
    if (-place.z <= limit) return pose
    place.z = -limit
    place.applyQuaternion(camera.quaternion).add(camera.position)
    return { ...pose, position: [place.x, place.y, place.z] }
  }

  /**
   * A left grip out of reach on a two-handed tool: the palm slides along the shaft to the point nearest its grip that the arm reaches (with the shoulder blade forward), the
   * hand keeping its turn on the shaft. With no point in reach, the point of the shaft nearest the shoulder.
   */
  const slideOnShaft = (pose: HandPose, shaft: { readonly from: Vec3Tuple; readonly to: Vec3Tuple }): HandPose => {
    const arm = arms.L
    const { upper: up, fore, palm } = lengthsOf(arm)
    wristOf('L', pose, palm)
    arm.g.getWorldPosition(v.shoulder)
    const reachable = limitOf('L', up, fore) + ARM_REACH.protraction * ARM_REACH.slideProtraction
    if (v.shoulder.distanceTo(v.wrist) <= reachable) return pose
    // the wrist keeps its offset from the palm while the palm moves along the shaft
    const offset = v.a.copy(v.wrist).sub(v.palm)
    const grip = v.b.set(...pose.position)
    let best: { at: Vec3Tuple; miss: number; out: number } | null = null
    for (let k = 0; k <= ARM_REACH.slideSteps; k++) {
      const t = k / ARM_REACH.slideSteps
      const at: Vec3Tuple = [shaft.from[0] + (shaft.to[0] - shaft.from[0]) * t, shaft.from[1] + (shaft.to[1] - shaft.from[1]) * t, shaft.from[2] + (shaft.to[2] - shaft.from[2]) * t]
      const out = Math.max(0, v.c.set(...at).add(offset).distanceTo(v.shoulder) - reachable)
      const miss = v.c.set(...at).distanceTo(grip)
      if (!best || out < best.out - 1e-6 || (Math.abs(out - best.out) <= 1e-6 && miss < best.miss)) best = { at, miss, out }
    }
    return best ? { ...pose, position: best.at } : pose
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

  const restore = (): void => {
    if (!applied) return
    applied = false
    upper.rotation.y = saved.twist
    for (const side of ['R', 'L'] as const) {
      const arm = arms[side]
      const from = saved.arms[side]
      arm.g.position.copy(from.position)
      arm.g.quaternion.copy(from.g)
      arm.el.quaternion.copy(from.el)
      arm.hand.quaternion.copy(from.hand)
    }
  }

  const save = (): void => {
    saved.twist = upper.rotation.y
    for (const side of ['R', 'L'] as const) {
      const arm = arms[side]
      const into = saved.arms[side]
      into.position.copy(arm.g.position)
      into.g.copy(arm.g.quaternion)
      into.el.copy(arm.el.quaternion)
      into.hand.copy(arm.hand.quaternion)
    }
  }

  return {
    apply(targets, view) {
      if (!targets || (!targets.R && !targets.L)) return
      // a second reach in the same frame (the tool moved with the hand it could not bring all the way) starts again from the pose, not from the first reach
      restore()
      save()
      applied = true
      upper.updateWorldMatrix(true, true)
      let { R, L } = targets
      // two hands on one shaft (a shovel, an axe) reach out along it as far as the arms go: the view's bend is for a tool held up before the eye
      bendLimit = view && !targets.slideL ? (view.reachBend ?? ARM_REACH.viewBend) : null
      if (view?.keepOutside) {
        view.camera.updateWorldMatrix(true, false)
        view.camera.matrixWorld.decompose(camera.position, camera.quaternion, v.a)
        camera.inverse.copy(camera.quaternion).invert()
        if (R) R = keepOutside(R, view.keepOutside)
        if (L) L = keepOutside(L, view.keepOutside)
      }
      if (L && R) turnChest(L)
      if (L && targets.slideL) L = slideOnShaft(L, targets.slideL)
      if (R) reach('R', R)
      if (L) reach('L', L)
      bendLimit = null
    },
    handPose: (side) => poseOfHand(side),
    restore,
    length(side) {
      arms[side].g.updateWorldMatrix(true, false)
      const { upper: up, fore, palm } = lengthsOf(arms[side])
      return up + fore + palm
    },
  }
}
