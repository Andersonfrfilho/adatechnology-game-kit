import type * as THREE_NS from 'three'
import type { HandPose, HandTargets, HoldFrame } from '@adatechnology/game-contracts'

import type { HandAnchor } from './hand-hold'

/**
 * Where a body holds a tool in a view that shows the body (third person), in the frame the host lends (`ModuleHost.holdFrame`: the pocket of the right shoulder, -z the aim, x right, y up).
 * Metres of a grown body whose arm reaches `reach`; a body that reaches less far or farther (`HoldFrame.reach`) holds every grip here in proportion. The tool is drawn at its real size.
 */
export const BODY_HOLD = {
  /** How far a grown body's arm reaches, from the shoulder joint to the middle of the palm (the body the grips below are measured on; a frame that lends no `reach` is this one). */
  reach: 0.593,
  /** With no body to lend the frame: the pocket of the right shoulder from the eye, in the eye's yaw frame (right, up, back). */
  eyeToPocket: [0.2, -0.275, 0.17],
  /** A shouldered gun's bore runs this far above the shoulder pocket (the cheek on the comb). */
  boreAbove: 0.05,
  /** A handgun's (or a short two-hand gun's) grip: toward the middle of the chest, a little low, at the reach of bent arms. */
  handgunGrip: [-0.13, -0.05, -0.4],
  /** A one-hand tool's grip: its guard ahead of the body and out of the right hip (a blade at the hip went into it), the elbow bent. */
  toolGrip: [0.06, -0.26, -0.38],
  /** A gun in each hand: each grip ahead of its own shoulder, a little in and low, the arms out at the aim (the left one is the mirror, in the left shoulder's frame). */
  dualGrip: [0, -0.06, -0.44],
  /** A tool at least this long, held by two hands, is shouldered (its stock in the pocket). */
  shoulderedFrom: 0.55,
  /** The farthest a shouldered gun's grip sits ahead of the pocket; a launcher whose grip is farther slides back, its tube behind the shoulder. */
  shoulderGripMax: 0.42,
  /** The nearest a shouldered gun's grip sits ahead of the pocket; a gun with no stock (a pistol grip at its rear) slides forward, its grip not behind the eye. */
  shoulderGripMin: 0.25,
  /** Where such a grip is brought to, ahead of the pocket. */
  shoulderGripTo: 0.34,
  /** Held ready, a shouldered gun's sights this far under the eye's line (the stock still in the shoulder, the head up): one move from the aim, not down at the chest. */
  readyUnderSights: 0.06,
  /** Aimed, a handgun's (or a short gun's) grip this far ahead of the pocket: the arms out, nearly straight, the sights before the eye. */
  aimedHandgunAhead: 0.5,
  /** The farthest apart two hands hold a long gun (a support hand past it slides back along the gun, toward the grip). */
  supportSpan: 0.5,
  /** A gun carried at the hip (`carry: 'hip'`): its rear grip low at the right hip, a little ahead of it. */
  hipGrip: [0.2, -0.4, -0.24],
  /**
   * A tool put away against the body to free its hand (a magazine changed with a tool in each hand): tucked in the front of the belt on its own side, muzzle down and grip forward, its
   * grip here in the frame of the shoulder pocket (the left one mirrored).
   */
  stowGrip: [-0.07, -0.5, -0.17],
  /** How much of the aim's pitch a tool held low in one hand follows. */
  toolPitch: 0.5,
} as const

export type BodyHoldPlacement = {
  readonly THREE: typeof THREE_NS
  /** The group the viewmodel moves (its `holder` child carries the model). */
  readonly hand: THREE_NS.Object3D
  readonly holder: THREE_NS.Object3D
  readonly frame: HoldFrame
  /** The rear end of the model along its barrel (model x), metres. */
  readonly rear: number
  readonly lengthMetres: number
  readonly handgun: boolean
  readonly right: HandAnchor | null
  readonly left: HandAnchor | null
  /** Carried at the hip (`ModelParts.carry`): the rear grip at `BODY_HOLD.hipGrip`, following the aim's pitch partly. */
  readonly hip?: boolean
  /** Where the held grip goes in the frame, instead of the one of its kind (a gun in each hand: `dualGrip`). */
  readonly grip?: readonly [number, number, number]
  /** The tool in the left hand, in the frame of the left shoulder: the grip is at the mirror of the right hand's (`right` is then the anchor the left hand holds). */
  readonly mirror?: boolean
  /** How far the gun is brought to the eye, 0 held ready to 1 aimed (its sights on the eye's line, `boreUnderEye`). Default 0. */
  readonly aim?: number
  /** The top of the gun's sights above its bore (model y), metres. */
  readonly sightTop?: number
}

/** Aimed, the sights run this far under the eye's line (the eye looks over the rear sight onto the front one), metres of a grown body. */
export const SIGHT_UNDER_EYE = 0.02

/** How far under the eye's line a gun's bore runs once aimed: its sights `SIGHT_UNDER_EYE` under the eye, the bore `sightTop` under its sights. */
export const boreUnderEye = (params: { readonly sightTop: number; readonly scale: number }): number => params.sightTop + SIGHT_UNDER_EYE * params.scale

export type ShoulderedBoreParams = {
  /** The eye over the shoulder pocket, metres (the frame's y). */
  readonly eyeHeight: number
  readonly sightTop: number
  /** The body against a grown one (`reachScale`). */
  readonly scale: number
  /** 0 held ready to 1 aimed. */
  readonly aim: number
}

/**
 * Where a shouldered gun's bore runs over the shoulder pocket: aimed, its sights on the eye's line (`boreUnderEye`); held ready, `readyUnderSights` lower, but never under the stock's own
 * rest in the pocket (`boreAbove`). The eased blend between the two as the gun comes up.
 */
export const shoulderedBoreHeight = (params: ShoulderedBoreParams): number => {
  const aimed = params.eyeHeight - boreUnderEye(params)
  const ready = Math.max(BODY_HOLD.boreAbove * params.scale, aimed - BODY_HOLD.readyUnderSights * params.scale)
  return ready + (aimed - ready) * aimEase(params.aim)
}

function aimEase(aim: number): number {
  const k = Math.max(0, Math.min(1, aim))
  return k * k * (3 - 2 * k)
}


/** The body's eye in the frame (pocket at the origin, -z the aim, y up), into `out`; with no eye lent, a grown body's eye over the pocket (`eyeToPocket`) scaled by its reach. */
const eyeInFrame = (THREE: typeof THREE_NS, frame: HoldFrame, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
  if (!frame.eye) return out.set(-BODY_HOLD.eyeToPocket[0], -BODY_HOLD.eyeToPocket[1], -BODY_HOLD.eyeToPocket[2]).multiplyScalar(reachScale(frame))
  scratch.turn ??= new THREE.Quaternion()
  return out.set(...frame.eye).sub(scratch.c!.set(...frame.position)).applyQuaternion(scratch.turn.set(...frame.quaternion).invert())
}

/** How much nearer (or farther) than a grown body's this body holds a grip: its arm's reach against the one the grips are measured on. */
export const reachScale = (frame: HoldFrame): number => (frame.reach ?? BODY_HOLD.reach) / BODY_HOLD.reach

const scratch = { a: null as THREE_NS.Vector3 | null, b: null as THREE_NS.Vector3 | null, c: null as THREE_NS.Vector3 | null, eye: null as THREE_NS.Vector3 | null, euler: null as THREE_NS.Euler | null, turn: null as THREE_NS.Quaternion | null }

/** Puts the tool on the body at its real size: a long two-hand gun with its stock in the shoulder pocket, anything else with its grip where a hand holds it ready. */
export const placeOnBody = (placement: BodyHoldPlacement): void => {
  const { THREE, hand, holder, frame } = placement
  scratch.a ??= new THREE.Vector3()
  scratch.b ??= new THREE.Vector3()
  scratch.c ??= new THREE.Vector3()
  scratch.eye ??= new THREE.Vector3()
  holder.scale.setScalar(1)
  hand.position.set(...frame.position)
  hand.quaternion.set(...frame.quaternion)
  if (placement.hip) return placeAtHip(placement)
  const shouldered = !placement.handgun && placement.left !== null && placement.lengthMetres >= BODY_HOLD.shoulderedFrom
  if (shouldered) {
    // the model's barrel (x) runs down the aim (-z) by the holder's quarter turn: the rear end at the pocket; brought to the eye, the bore rises to the eye's line less the sights
    // (the body raises the shoulder under the stock and lays the cheek on it, game-characters-three `AIM_POSE`)
    const bore = shoulderedBoreHeight({ eyeHeight: eyeInFrame(THREE, frame, scratch.eye).y, sightTop: placement.sightTop ?? 0, scale: reachScale(frame), aim: placement.aim ?? 0 })
    holder.position.set(0, bore, placement.rear)
    hand.updateMatrixWorld(true)
    if (!placement.right) return
    const grip = hand.worldToLocal(placement.right.part.localToWorld(scratch.a.copy(placement.right.offset)))
    const scale = reachScale(frame)
    if (-grip.z <= BODY_HOLD.shoulderGripMax * scale && -grip.z >= BODY_HOLD.shoulderGripMin * scale) return
    holder.position.z += -grip.z - BODY_HOLD.shoulderGripTo * scale
    hand.updateMatrixWorld(true)
    return
  }
  // a tool held low in one hand follows the aim's pitch only partly, so a look down does not fold the wrist into the shoulder; a handgun brought to the eye follows it all
  // a handgun or a short gun with a support hand comes to the eye; a gun in each hand (`grip` given) and a tool in one hand do not
  const k = (placement.handgun || placement.left) && !placement.grip && !placement.mirror ? aimEase(placement.aim ?? 0) : 0
  scratch.euler ??= new THREE.Euler()
  const turn = scratch.euler.setFromQuaternion(hand.quaternion, 'YXZ')
  hand.quaternion.setFromEuler(turn.set(turn.x * (BODY_HOLD.toolPitch + (1 - BODY_HOLD.toolPitch) * k), turn.y, 0, 'YXZ'))
  holder.position.set(0, 0, 0)
  hand.updateMatrixWorld(true)
  if (!placement.right) return
  // a short gun with a support hand is held like a handgun, in the middle of the chest, not low like a one-hand tool
  const grip = placement.grip ?? (placement.handgun || placement.left ? BODY_HOLD.handgunGrip : BODY_HOLD.toolGrip)
  const want = scratch.a.set(placement.mirror ? -grip[0] : grip[0], grip[1], grip[2]).multiplyScalar(reachScale(frame)).applyQuaternion(hand.quaternion).add(hand.position)
  const now = placement.right.part.localToWorld(scratch.b.copy(placement.right.offset))
  hand.position.add(want.sub(now))
  hand.updateMatrixWorld(true)
  if (k > 0) raiseToEye(placement, k)
}

/** A handgun brought to the eye: its bore (through the hand group's origin) moved, by `k`, onto the eye's line less its sights, in front of the eye. */
const raiseToEye = (placement: BodyHoldPlacement, k: number): void => {
  const { THREE, hand, frame } = placement
  const eye = eyeInFrame(THREE, frame, scratch.eye!)
  scratch.turn ??= new THREE.Quaternion()
  const bore = scratch.a!.copy(hand.position).sub(scratch.c!.set(...frame.position)).applyQuaternion(scratch.turn.set(...frame.quaternion).invert())
  const frameTurn = scratch.turn.set(...frame.quaternion)
  const scale = reachScale(frame)
  const lift = scratch.b!.set(eye.x - bore.x, eye.y - boreUnderEye({ sightTop: placement.sightTop ?? 0, scale }) - bore.y, 0).multiplyScalar(k)
  // the arms go out, nearly straight: the grip `aimedHandgunAhead` ahead of the pocket
  const grip = placement.right ? hand.worldToLocal(placement.right.part.localToWorld(scratch.c!.copy(placement.right.offset))) : null
  if (grip) lift.z = (-BODY_HOLD.aimedHandgunAhead * scale - (bore.z + grip.z)) * k
  hand.position.add(lift.applyQuaternion(frameTurn))
  hand.updateMatrixWorld(true)
}

/** A gun carried at the hip: level-ish ahead (the aim's pitch partly), its rear grip at `grip` (by default `BODY_HOLD.hipGrip`), scaled by the body's arm reach. */
const placeAtHip = (placement: BodyHoldPlacement, grip: readonly [number, number, number] = BODY_HOLD.hipGrip): void => {
  const { THREE, hand, holder, frame } = placement
  scratch.a ??= new THREE.Vector3()
  scratch.b ??= new THREE.Vector3()
  scratch.euler ??= new THREE.Euler()
  const turn = scratch.euler.setFromQuaternion(hand.quaternion, 'YXZ')
  hand.quaternion.setFromEuler(turn.set(turn.x * BODY_HOLD.toolPitch, turn.y, 0, 'YXZ'))
  holder.position.set(0, 0, 0)
  hand.updateMatrixWorld(true)
  if (!placement.right) return
  const want = scratch.a.set(...grip).multiplyScalar(reachScale(frame)).applyQuaternion(hand.quaternion).add(hand.position)
  const now = placement.right.part.localToWorld(scratch.b.copy(placement.right.offset))
  hand.position.add(want.sub(now))
  hand.updateMatrixWorld(true)
}

/** A support hand too far from the grip for two arms (a long rifle's forend) slides back along the gun toward the grip, to `supportSpan`. */
export const limitSupportSpan = (targets: HandTargets): HandTargets => {
  const right = targets.R?.position
  const left = targets.L?.position
  if (!right || !left || !targets.L) return targets
  const span = Math.hypot(left[0] - right[0], left[1] - right[1], left[2] - right[2])
  if (span <= BODY_HOLD.supportSpan) return targets
  const k = BODY_HOLD.supportSpan / span
  const position: [number, number, number] = [right[0] + (left[0] - right[0]) * k, right[1] + (left[1] - right[1]) * k, right[2] + (left[2] - right[2]) * k]
  return { ...targets, L: { ...targets.L, position } }
}

/** With no body to lend `holdFrame`: the pocket of a body's right shoulder under the camera's eye (`BODY_HOLD.eyeToPocket`, turned by the camera's yaw), the frame turned to the camera's aim. */
export const createEyeFrame = (THREE: typeof THREE_NS, camera: THREE_NS.Camera, side: 'R' | 'L' = 'R'): (() => HandPose) => {
  const frame: { position: [number, number, number]; quaternion: [number, number, number, number] } = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  const turn = new THREE.Euler(0, 0, 0, 'YXZ')
  const pocket = new THREE.Vector3()
  return () => {
    turn.setFromQuaternion(camera.quaternion, 'YXZ')
    pocket.set(side === 'L' ? -BODY_HOLD.eyeToPocket[0] : BODY_HOLD.eyeToPocket[0], BODY_HOLD.eyeToPocket[1], BODY_HOLD.eyeToPocket[2]).applyEuler(turn.set(0, turn.y, 0)).add(camera.position)
    frame.position = [pocket.x, pocket.y, pocket.z]
    frame.quaternion = [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w]
    return frame
  }
}

const stowScratch = { euler: null as THREE_NS.Euler | null, yaw: null as THREE_NS.Quaternion | null, turn: null as THREE_NS.Quaternion | null, a: null as THREE_NS.Vector3 | null, b: null as THREE_NS.Vector3 | null }

/** Puts a tool away against the body (`BODY_HOLD.stowGrip`): turned with the body (its yaw only), muzzle down, the grip where the hand left it. `mirror` for the left side. */
export const placeStowed = (placement: { readonly THREE: typeof THREE_NS; readonly hand: THREE_NS.Object3D; readonly holder: THREE_NS.Object3D; readonly frame: HoldFrame; readonly anchor: HandAnchor | null; readonly mirror?: boolean }): void => {
  const { THREE, hand, holder, frame, anchor } = placement
  stowScratch.euler ??= new THREE.Euler()
  stowScratch.yaw ??= new THREE.Quaternion()
  stowScratch.turn ??= new THREE.Quaternion()
  stowScratch.a ??= new THREE.Vector3()
  stowScratch.b ??= new THREE.Vector3()
  const yaw = stowScratch.euler.setFromQuaternion(stowScratch.yaw.set(...frame.quaternion), 'YXZ').y
  hand.position.set(...frame.position)
  // the holder turns the barrel down the aim (-z); a quarter turn about x points it down, a half turn about the vertical puts the grip forward
  hand.quaternion.setFromEuler(stowScratch.euler.set(0, yaw, 0, 'YXZ'))
  hand.quaternion.multiply(stowScratch.turn.setFromAxisAngle(stowScratch.a.set(0, 1, 0), Math.PI))
  hand.quaternion.multiply(stowScratch.turn.setFromAxisAngle(stowScratch.a.set(1, 0, 0), -Math.PI / 2))
  holder.position.set(0, 0, 0)
  hand.updateMatrixWorld(true)
  if (!anchor) return
  const grip = BODY_HOLD.stowGrip
  const want = stowScratch.a.set(placement.mirror ? -grip[0] : grip[0], grip[1], grip[2]).multiplyScalar(reachScale(frame)).applyEuler(stowScratch.euler.set(0, yaw, 0, 'YXZ')).add(hand.position)
  const now = anchor.part.localToWorld(stowScratch.b.copy(anchor.offset))
  hand.position.add(want.sub(now))
  hand.updateMatrixWorld(true)
}
