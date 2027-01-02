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
  /**
   * A tool held by its handle in two hands (an axe, a pickaxe, a katana, a spear): its grip ahead of the shoulder pocket where a shouldered gun's is, but the tool not shouldered (its head
   * went ahead along the aim and the wrist hung it head down). Nearer the middle of the chest (`handgunGrip`), a bat's blow went through the trunk.
   */
  handleGrip: [0, -0.05, -0.34],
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
  /** The farthest apart two hands hold a long gun (a support hand past it slides back along the gun, toward the grip). */
  supportSpan: 0.5,
  /** A gun carried at the hip (`carry: 'hip'`): its rear grip low at the right hip, a little ahead of it. */
  hipGrip: [0.2, -0.4, -0.24],
  /** A gun on its tripod (`carry: 'mounted'`): the spade grips ahead of the middle of the chest, at the height of the waist, a forearm and a half from the body. */
  mountedGrip: [-0.18, -0.3, -0.36],
  /**
   * A tool put away against the body to free its hand (a magazine changed with a tool in each hand): tucked in the front of the belt on its own side, muzzle down and grip forward, its
   * grip here in the frame of the shoulder pocket (the left one mirrored).
   */
  stowGrip: [-0.07, -0.5, -0.17],
  /** A bow held out at arm's length in the left hand: its grip (the riser in the fist) ahead of the left shoulder, in the frame of the right shoulder's pocket (the string hand is drawn to the face by the string itself). */
  bowGrip: [-0.32, 0.03, -0.492],
  /** Where a drawn bow's string comes to on a body that lends no face (`bodySlot` `anchorR`, the corner of the mouth): up and in from the right shoulder's pocket, in its frame. */
  bowAnchor: [-0.13, 0.17, -0.02],
  /** How much of the aim's pitch a tool held low in one hand follows. */
  toolPitch: 0.5,
  /**
   * How far (radians, about the frame's x) a tool in one hand at rest is turned up from the aim about its grip: carried head up, as a hammer or a knife is held ready (the first
   * person carries it point up too, `VIEW_HOLD.tool`). Level on the aim, the fist cannot hold a handle across it with the forearm ahead, and the wrist the arm turned back into its
   * range hung the tool upside down. A blow is drawn from the level placement its clip was made for.
   */
  toolRestTilt: 1.45,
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
  /** On its tripod (`ModelParts.carry`): the grips at `BODY_HOLD.mountedGrip`. */
  readonly mounted?: boolean
  /** A bow: `right` is the anchor of the hand that holds it out (the riser), at `BODY_HOLD.bowGrip`, turned fully with the aim. */
  readonly bow?: boolean
  /** Where the held grip goes in the frame, instead of the one of its kind (a gun in each hand: `dualGrip`). */
  readonly grip?: readonly [number, number, number]
  /** A tool worked by its handle in two hands (an axe, a pickaxe, a katana, a spear): never shouldered as a long gun, its grip at `handleGrip`. */
  readonly handle?: boolean
  /** The tool in the left hand (a second tool, or a left-handed player's), in the frame of the left shoulder: every grip is at the mirror of the right hand's (`right` is then the anchor the left hand holds). */
  readonly mirror?: boolean
  /** A shouldered gun's own place in the pocket (`LONG_GUN_STANCE`): the butt `inward` of the joint and `ahead` of it, the bore `boreAbove` it; the grip is left where the gun's length puts it. */
  readonly pocket?: { readonly inward: number; readonly ahead: number; readonly boreAbove: number; /** The share of the aim's pitch the hollow is turned by, with the chest it is on. */ readonly folds: number; /** How far in the butt goes as the aim goes straight up, and out as it goes down: the breast it would sink in lies under the pocket. Absent: it stays. */ readonly sweeps?: number }
}

/** How much nearer (or farther) than a grown body's this body holds a grip: its arm's reach against the one the grips are measured on. */
export const reachScale = (frame: HoldFrame): number => (frame.reach ?? BODY_HOLD.reach) / BODY_HOLD.reach

const scratch = { a: null as THREE_NS.Vector3 | null, b: null as THREE_NS.Vector3 | null, euler: null as THREE_NS.Euler | null }

/** A grip written in the right shoulder's frame, for the side the placement is on: its mirror across the body (x) for the left one. */
const sideOf = (grip: readonly [number, number, number], mirror: boolean | undefined): [number, number, number] => [mirror ? -grip[0] : grip[0], grip[1], grip[2]]

/** Puts the tool on the body at its real size: a long two-hand gun with its stock in the shoulder pocket, anything else with its grip where a hand holds it ready. */
export const placeOnBody = (placement: BodyHoldPlacement): void => {
  const { THREE, hand, holder, frame } = placement
  scratch.a ??= new THREE.Vector3()
  scratch.b ??= new THREE.Vector3()
  holder.scale.setScalar(1)
  hand.position.set(...frame.position)
  hand.quaternion.set(...frame.quaternion)
  if (placement.hip || placement.mounted) return placeAtHip(placement, placement.mounted ? BODY_HOLD.mountedGrip : BODY_HOLD.hipGrip)
  if (placement.bow) return placeBow(placement)
  const shouldered = !placement.handgun && !placement.handle && placement.left !== null && placement.lengthMetres >= BODY_HOLD.shoulderedFrom
  if (shouldered) {
    // the model's barrel (x) runs down the aim (-z) by the holder's quarter turn: the rear end at the pocket
    const { pocket } = placement
    holder.position.set(0, pocket ? 0 : BODY_HOLD.boreAbove, placement.rear)
    if (pocket) {
      // the hollow is a place on the body: the gun turns up and down about the butt in it, and the butt does not climb the shoulder with the muzzle
      const level = scratch.a.set(0, 0, -1).applyQuaternion(hand.quaternion)
      const fold = Math.asin(level.y) * pocket.folds, swept = pocket.inward + (pocket.sweeps ?? 0) * level.y
      level.setY(0).normalize()
      const ahead = pocket.ahead * Math.cos(fold) - pocket.boreAbove * Math.sin(fold)
      const inward = placement.mirror ? swept : -swept
      hand.position.x += level.x * ahead - level.z * inward
      hand.position.y += pocket.boreAbove * Math.cos(fold) + pocket.ahead * Math.sin(fold)
      hand.position.z += level.z * ahead + level.x * inward
    }
    hand.updateMatrixWorld(true)
    if (pocket || !placement.right) return
    const grip = hand.worldToLocal(placement.right.part.localToWorld(scratch.a.copy(placement.right.offset)))
    const scale = reachScale(frame)
    if (-grip.z <= BODY_HOLD.shoulderGripMax * scale && -grip.z >= BODY_HOLD.shoulderGripMin * scale) return
    holder.position.z += -grip.z - BODY_HOLD.shoulderGripTo * scale
    hand.updateMatrixWorld(true)
    return
  }
  // a tool held low in one hand follows the aim's pitch only partly, so a look down does not fold the wrist into the shoulder
  scratch.euler ??= new THREE.Euler()
  const turn = scratch.euler.setFromQuaternion(hand.quaternion, 'YXZ')
  // a gun aimed at a place of its own (`grip`) points where the aim does
  hand.quaternion.setFromEuler(turn.set(turn.x * (placement.grip ? 1 : BODY_HOLD.toolPitch), turn.y, 0, 'YXZ'))
  holder.position.set(0, 0, 0)
  hand.updateMatrixWorld(true)
  if (!placement.right) return
  // a short gun with a support hand is held like a handgun, in the middle of the chest, not low like a one-hand tool
  const grip = placement.grip ?? (placement.handle && placement.left ? BODY_HOLD.handleGrip : placement.handgun || placement.left ? BODY_HOLD.handgunGrip : BODY_HOLD.toolGrip)
  const want = scratch.a.set(...sideOf(grip, placement.mirror)).multiplyScalar(reachScale(frame)).applyQuaternion(hand.quaternion).add(hand.position)
  const now = placement.right.part.localToWorld(scratch.b.copy(placement.right.offset))
  hand.position.add(want.sub(now))
  hand.updateMatrixWorld(true)
}

/**
 * A bow held out: the riser at the arm's length ahead of the left shoulder, the whole bow turned with the aim (it points where the archer looks). The riser itself goes there, not the
 * hand on it: where the hand sits on the riser is the hold's business (the riser in the hollow of the fist), and moving the hand there moved the bow into the middle of the view.
 */
const placeBow = (placement: BodyHoldPlacement): void => {
  const { THREE, hand, holder, frame } = placement
  scratch.a ??= new THREE.Vector3()
  scratch.b ??= new THREE.Vector3()
  holder.position.set(0, 0, 0)
  hand.updateMatrixWorld(true)
  if (!placement.right) return
  const want = scratch.a.set(...sideOf(BODY_HOLD.bowGrip, placement.mirror)).multiplyScalar(reachScale(frame)).applyQuaternion(hand.quaternion).add(hand.position)
  const now = placement.right.part.localToWorld(scratch.b.set(0, 0, 0))
  hand.position.add(want.sub(now))
  hand.updateMatrixWorld(true)
}

/** A gun carried at the hip: level-ish ahead (the aim's pitch partly), its rear grip at `grip` (by default `BODY_HOLD.hipGrip`), scaled by the body's arm reach. */
const placeAtHip = (placement: BodyHoldPlacement, grip: readonly [number, number, number] = BODY_HOLD.hipGrip): void => {
  const { THREE, hand, holder, frame } = placement
  scratch.a ??= new THREE.Vector3()
  scratch.b ??= new THREE.Vector3()
  scratch.euler ??= new THREE.Euler()
  const turn = scratch.euler.setFromQuaternion(hand.quaternion, 'YXZ')
  // a gun aimed at a place of its own (`grip`) points where the aim does
  hand.quaternion.setFromEuler(turn.set(turn.x * (placement.grip ? 1 : BODY_HOLD.toolPitch), turn.y, 0, 'YXZ'))
  holder.position.set(0, 0, 0)
  hand.updateMatrixWorld(true)
  if (!placement.right) return
  const want = scratch.a.set(...sideOf(grip, placement.mirror)).multiplyScalar(reachScale(frame)).applyQuaternion(hand.quaternion).add(hand.position)
  const now = placement.right.part.localToWorld(scratch.b.copy(placement.right.offset))
  hand.position.add(want.sub(now))
  hand.updateMatrixWorld(true)
}

/** A support hand too far from the grip for two arms (a long rifle's forend) slides back along the gun toward the grip, to `supportSpan`. `working`: the hand on the grip (a left-handed player's left). */
export const limitSupportSpan = (targets: HandTargets, working: 'R' | 'L' = 'R'): HandTargets => {
  const support = working === 'R' ? 'L' : 'R'
  const grip = targets[working]?.position
  const held = targets[support]
  if (!grip || !held) return targets
  const at = held.position
  const span = Math.hypot(at[0] - grip[0], at[1] - grip[1], at[2] - grip[2])
  if (span <= BODY_HOLD.supportSpan) return targets
  const k = BODY_HOLD.supportSpan / span
  const position: [number, number, number] = [grip[0] + (at[0] - grip[0]) * k, grip[1] + (at[1] - grip[1]) * k, grip[2] + (at[2] - grip[2]) * k]
  return { ...targets, [support]: { ...held, position } }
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
