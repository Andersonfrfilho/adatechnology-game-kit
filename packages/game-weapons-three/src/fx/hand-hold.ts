import type * as THREE_NS from 'three'
import { HAND_FIST, HAND_HOOK, HAND_PALM } from '@adatechnology/game-contracts'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'
import type { WeaponModel } from '../models'
import type { HandWork } from './hand-work'
import type { FeedSource } from './feed-source'
import { handleHold } from './forend-handle'

/**
 * How the hands take a tool, in metres of the model. Constants of the grip (the thickness of a palm against the thing it holds), not of any weapon: the models say where their grip is.
 */
export const HAND_HOLD = {
  /** Half the width of a pistol grip, the palm sits this far (plus the palm) off its middle. */
  gripHalfWidth: 0.0145,
  /** Half the thickness of the palm, the body's (`HAND_PALM`): the hand seats its middle this far off what it holds. */
  palm: HAND_PALM.halfThickness,
  /** How far up the grip the web of the hand sits from its middle. */
  gripUp: 0.006,
  /** A two-handed tool's shaft, for the left hand to slide along: from this share of the way from the right grip to the left one (a hand's width off the right hand)... */
  slideFrom: 0.35,
  /** ...to this share, past the left grip... */
  slideTo: 1.8,
  /** ...but no nearer the end of the haft than half a hand's width. */
  slideEnd: 0.045,
  /** How far down the grip the supporting hand of a pistol sits from the middle. */
  supportDown: 0.036,
  /** Where along the handguard (0 the receiver, 1 the end of the forend) the supporting hand closes. */
  forendAt: 0.6,
  /** How far under the handguard the palm sits (half a handguard plus the palm). */
  forendUnder: 0.034,
  /** The grip of a long gun that has no drawn pistol grip: how far under the receiver the hand sits. */
  strapUnder: 0.04,
  /** How far lower than touching the palm hangs under a handguard, so the fingers close under it and not over it. */
  forendDrop: 0.03,
  /** How far (radians) the fingers of a support hand under a handguard rise from level. */
  forendTilt: 0.5,
  /** How far a handgun's support hand dips for the new magazine, along the grip. */
  magDip: 0.045,
  /** Closure of the fingers on a grip and on a forend (0 open, 1 closed). */
  closed: 0.9,
  forend: 0.6,
  /** How far the shooting hand slides on its grip so the thumb reaches the safety lever. */
  thumbReach: 0.02,
  /** A palm resting on a carry handle: how far above the handle's mark its middle sits (a palm's whole thickness, so the hand lies on the bar and not through it). */
  handleLift: 0.03,
  /** How far back (toward the hand's own side) from the handle's mark that palm sits, so the knuckles reach the far edge of the bar and the fingers close around it. */
  handleBack: 0.03,
  /** How fast the supporting hand goes to the magazine and back, per second. */
  magRate: 7,
} as const

/** A point a hand holds: `offset` in the local space of `part` and the hand's orientation in the model root's space. */
export interface HandAnchor {
  part: THREE_NS.Object3D
  offset: THREE_NS.Vector3
  quaternion: THREE_NS.Quaternion
  /** The turn of `part` against the model root when the anchor was made: a hand on a part that turns (a bolt handle) turns with it. */
  restTurn?: THREE_NS.Quaternion
}

/** Where the hands take a model. `leftMagazine` is where the supporting hand goes while the magazine is changed. */
export interface Hold {
  right: HandAnchor | null
  /** Where the hand on `right` closes while the tool is carried at rest, when that is farther up the haft (`WeaponGrips.rest`): the carry blends the hand there (`restedHold`). */
  rightRest?: HandAnchor | null
  left: HandAnchor | null
  /** What the hand on `left` closes on, where the model says it (a handle under a forend): how far along the fingers and out of the palm its axis is, and half its thickness, metres. */
  leftHaft?: { readonly along: number; readonly depth: number; readonly half: number }
  leftMagazine: HandAnchor | null
  scale: number
  grip: number
  gripLeft: number
  /** The hand that supports and changes the magazine (`leftMagazine` is where it goes): the left one for a right-handed player, the right one for a left-handed one (`handedHold`). Default 'L'. */
  supportHand?: 'R' | 'L'
  /**
   * The plane the tool is its own mirror image across, where the other hand's hold is mirrored (`mirrorAnchor`): a gun's middle plane (z = 0, the default), a tool laid flat its flat
   * middle (`holdOfProp`). Mirrored across z, a blade's edge (+z) went to its back: a left-handed body carried and swung it edge to the rear.
   */
  mirrorPlane?: MirrorPlane
  /** Where that plane is along its axis, in the space of the anchors' part (0 when absent): a tool laid flat rests on its side (y from 0 up), its middle half its thickness up. */
  mirrorAt?: number
  /** The shaft of a two-handed tool the support hand (`supportHand`) may slide along when its grip is out of reach (`HandTargets.slideL`), in the space of `part`. */
  slideLeft?: { readonly part: THREE_NS.Object3D; readonly from: THREE_NS.Vector3; readonly to: THREE_NS.Vector3; readonly hollow?: { readonly along: number; readonly depth: number }; readonly round?: boolean; readonly heldUp?: boolean } | null
  /** Where the weapon is held in place when that is not the right hand: the hand that holds a bow out (the riser), while the right hand draws the string. */
  place?: HandAnchor | null
  /** What the hands do to the parts the clips move (`handWorkOf`); empty until the viewmodel adds it. */
  works?: readonly HandWork[]
  /** Where a reload takes what it loads from, and the place on the gun the hand brings it to (`reload-feed.ts`); absent until the viewmodel adds it. */
  feed?: { readonly source: FeedSource; readonly receiver: HandAnchor | null } | null
}

/** The hand that is on its way to the body for the next magazine or round, and where it is now (world space). */
export interface FeedHand {
  readonly hand: 'L' | 'R'
  readonly pose: HandPose
  /** The anchor kind of the place it brings the item to: the work on that place is the trip's own. */
  readonly receiver: string
  /** How far the hand has worked that place before it leaves for the item, 0..1: a crossbow's string pulled back to its latch, while the hand holds it, before the bolt is fetched. */
  readonly worked: number
  /** The item is in its place (the trip's last stretch, the hand going back to the gun): what the gun shows loaded shows from here (a bow's arrow on its string). */
  readonly seated: boolean
}

type Three = typeof THREE_NS

/** The orientation whose hand-local x is `x` and y is `y` (z follows from the right-handed frame), both in the space they are given in. */
export const handFrame = (THREE: Three, x: THREE_NS.Vector3, y: THREE_NS.Vector3): THREE_NS.Quaternion => {
  const ax = x.clone().normalize()
  const az = ax.clone().cross(y).normalize()
  const ay = az.clone().cross(ax)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, ay, az))
}

/** The pose a `Hold` gives a hand now, in the world; `rootQuaternion` is the world rotation of the model root. */
export const poseOf = (anchor: HandAnchor, rootQuaternion: THREE_NS.Quaternion): HandPose => {
  const position = anchor.part.localToWorld(anchor.offset.clone())
  const q = rootQuaternion.clone()
  if (anchor.restTurn) {
    // the part's turn since the anchor was made, in the space of the model root
    const turned = anchor.part.getWorldQuaternion(rootQuaternion.clone()).normalize()
    q.multiply(rootQuaternion.clone().invert().multiply(turned).multiply(anchor.restTurn.clone().invert()))
  }
  q.multiply(anchor.quaternion)
  return { position: [position.x, position.y, position.z], quaternion: [q.x, q.y, q.z, q.w] }
}

/** Mixes two poses (the supporting hand between the forend and the magazine). */
export const blendPose = (THREE: Three, a: HandPose, b: HandPose, k: number): HandPose => {
  const q = new THREE.Quaternion(...a.quaternion).slerp(new THREE.Quaternion(...b.quaternion), k)
  return {
    position: [a.position[0] + (b.position[0] - a.position[0]) * k, a.position[1] + (b.position[1] - a.position[1]) * k, a.position[2] + (b.position[2] - a.position[2]) * k],
    quaternion: [q.x, q.y, q.z, q.w],
  }
}

/** The targets of a hold: the right hand, the supporting hand (moved toward the magazine by `magazine` 0..1), the grip and the size of the hands. */
export const targetsOf = (THREE: Three, hold: Hold, rootQuaternion: THREE_NS.Quaternion, magazine: number, weights?: readonly number[]): HandTargets => {
  let right = hold.right ? poseOf(hold.right, rootQuaternion) : null
  let left: HandPose | null = hold.left ? poseOf(hold.left, rootQuaternion) : null
  // the supporting hand goes to the magazine while it is changed: the left one of a right-handed player, the right one of a left-handed one
  if (hold.leftMagazine && magazine > 0) {
    const toMagazine = poseOf(hold.leftMagazine, rootQuaternion)
    if (hold.supportHand === 'R') right = right ? blendPose(THREE, right, toMagazine, magazine) : null
    else left = left ? blendPose(THREE, left, toMagazine, magazine) : null
  }
  // the hand that works a part leaves what it was holding and goes to the part for as long as the clip moves it
  const supportSide = hold.supportHand === 'R' ? 'R' : 'L'
  const supportGrip = hold.supportHand === 'R' ? (hold.right ? poseOf(hold.right, rootQuaternion) : null) : hold.left ? poseOf(hold.left, rootQuaternion) : null
  // how much of the support hand's grip is left in its target (the rest is the way to the magazine and the parts it works)
  let gripKept = supportGrip && hold.leftMagazine && magazine > 0 ? 1 - Math.min(1, magazine) : 1
  hold.works?.forEach((work, index) => {
    const k = weights?.[index] ?? 0
    if (k <= 0) return
    const pose = poseOf(work.anchor, rootQuaternion)
    if (work.hand === supportSide) gripKept = (work.hand === 'R' ? right : left) ? gripKept * (1 - Math.min(1, k)) : 0
    if (work.hand === 'R') right = right ? blendPose(THREE, right, pose, k) : pose
    else left = left ? blendPose(THREE, left, pose, k) : pose
  })
  // a left-handed hold works the tool with the left hand: the body's arms take the right one for the support one
  const targets: HandTargets = { R: right, L: left, grip: hold.grip, gripL: hold.gripLeft, scale: hold.scale, ...(hold.supportHand === 'R' ? { working: 'L' as const } : {}) }
  // the support hand slides along its shaft (or forend) while it holds there; on its way to a magazine or a part it works, the way starts from where it slid to (`slideL.away`)
  if (hold.slideLeft && supportGrip && gripKept > 0 && (hold.supportHand === 'R' ? right : left)) {
    const from = hold.slideLeft.part.localToWorld(hold.slideLeft.from.clone())
    const to = hold.slideLeft.part.localToWorld(hold.slideLeft.to.clone())
    targets.slideL = {
      from: [from.x, from.y, from.z],
      to: [to.x, to.y, to.z],
      ...(hold.slideLeft.hollow ? { hollow: hold.slideLeft.hollow } : {}),
      ...(hold.slideLeft.round ? { round: true } : {}),
      ...(hold.slideLeft.heldUp ? { heldUp: true } : {}),
      ...(gripKept < 1 ? { away: { weight: 1 - gripKept, from: supportGrip } } : {}),
    }
  }
  return targets
}

/** What `targetsInto` writes in place of making objects: the targets, the two poses and the shaft they hold, and the scratch of the sums. */
export interface TargetsScratch {
  readonly targets: HandTargets
  readonly R: HandPose
  readonly L: HandPose
  readonly slide: { from: [number, number, number]; to: [number, number, number]; hollow?: { readonly along: number; readonly depth: number } | undefined; round?: boolean ; heldUp?: boolean }
  readonly at: THREE_NS.Vector3
  readonly q: THREE_NS.Quaternion
  readonly turned: THREE_NS.Quaternion
  readonly back: THREE_NS.Quaternion
}

export const createTargetsScratch = (THREE: Three): TargetsScratch => ({
  targets: {},
  R: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
  L: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
  slide: { from: [0, 0, 0], to: [0, 0, 0] },
  at: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  turned: new THREE.Quaternion(),
  back: new THREE.Quaternion(),
})

/** `poseOf` written into `out`. */
const poseInto = (anchor: HandAnchor, rootQuaternion: THREE_NS.Quaternion, out: HandPose, s: TargetsScratch): HandPose => {
  const at = anchor.part.localToWorld(s.at.copy(anchor.offset))
  const q = s.q.copy(rootQuaternion)
  if (anchor.restTurn) {
    anchor.part.getWorldQuaternion(s.turned).normalize()
    q.multiply(s.back.copy(rootQuaternion).invert().multiply(s.turned).multiply(s.turned.copy(anchor.restTurn).invert()))
  }
  q.multiply(anchor.quaternion)
  out.position[0] = at.x
  out.position[1] = at.y
  out.position[2] = at.z
  out.quaternion[0] = q.x
  out.quaternion[1] = q.y
  out.quaternion[2] = q.z
  out.quaternion[3] = q.w
  return out
}

/**
 * `targetsOf` with no magazine changed and no part worked, written into `s` (the same objects each call): what a tool in the hands asks of the arms several times a frame through a blow
 * (box-fx `askTheArm`) without making an object per frame (CLAUDE.md §15).
 */
export const targetsInto = (hold: Hold, rootQuaternion: THREE_NS.Quaternion, s: TargetsScratch): HandTargets => {
  const targets = s.targets
  targets.R = hold.right ? poseInto(hold.right, rootQuaternion, s.R, s) : null
  targets.L = hold.left ? poseInto(hold.left, rootQuaternion, s.L, s) : null
  targets.grip = hold.grip
  targets.gripL = hold.gripLeft
  targets.scale = hold.scale
  targets.working = hold.supportHand === 'R' ? 'L' : 'R'
  const slide = hold.slideLeft
  if (slide && (hold.supportHand === 'R' ? targets.R : targets.L)) {
    const into = s.slide
    slide.part.localToWorld(s.at.copy(slide.from)).toArray(into.from)
    slide.part.localToWorld(s.at.copy(slide.to)).toArray(into.to)
    into.hollow = slide.hollow
    into.round = slide.round === true
    into.heldUp = slide.heldUp === true
    targets.slideL = into
  } else targets.slideL = null
  return targets
}

const V = (THREE: Three, x: number, y: number, z: number): THREE_NS.Vector3 => new THREE.Vector3(x, y, z)

/** The palm lies on the right (or left) side of a vertical-ish grip, the fingers go forward and wrap around the front of it. `axis` is the way up the grip, in the space of `root`. */
const gripFrame = (THREE: Three, up: THREE_NS.Vector3, side: 1 | -1): THREE_NS.Quaternion => {
  const forward = V(THREE, 1, 0, 0)
  const toSide = V(THREE, 0, 0, 1)
  // fingers along the weapon's x turned with the grip's tilt; the back of the hand to the side the palm is on
  const tilt = new THREE.Quaternion().setFromUnitVectors(V(THREE, 0, 1, 0), up)
  return handFrame(THREE, forward.clone().applyQuaternion(tilt), toSide.clone().applyQuaternion(tilt).multiplyScalar(side))
}

/** The palm under a forend (palm up, back of the hand down), the fingers going to the right and closing up its right side, the thumb forward along its left. `tilt` raises the fingers, so the wrist is below and to the left: the forearm comes from under the gun. */
const forendFrame = (THREE: Three, tilt = 0): THREE_NS.Quaternion => handFrame(THREE, V(THREE, 0, Math.sin(tilt), Math.cos(tilt)), V(THREE, 0, -Math.cos(tilt), Math.sin(tilt)))

/** How far behind the rear of the forend the middle of a hand under the receiver is, metres: a palm's half width clear of the forend. */
const BEHIND_FOREND = 0.05
/** How far round it, toward the other side, radians: where the wrist gets to its turn in a blow with the butt. */
const UNDER_ROLL = -0.5

/** The left hand under the receiver of a pump gun, behind its forend, the fingers slanted toward the muzzle by `slant` (radians); in the frame of `part`, which stands as the model's root. */
export const receiverHold = (THREE: Three, model: WeaponModel, slant: number, part: THREE_NS.Object3D): HandAnchor | null => {
  const { forend, frames } = model.parts
  if (!forend || !frames) return null
  const { x } = model.root.worldToLocal(model.inner.localToWorld(V(THREE, forend.rear, 0, 0)))
  const rolled = new THREE.Quaternion().setFromAxisAngle(V(THREE, 1, 0, 0), UNDER_ROLL)
  return { part, offset: V(THREE, x - BEHIND_FOREND, -frames.receiverHeight / 2 - HAND_HOLD.palm, 0).applyQuaternion(rolled), quaternion: rolled.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(THREE, 0, 1, 0), slant)).multiply(forendFrame(THREE)) }
}

/** How far each side of a drawn grip stands off the gun's middle plane (m, in the frame of `root`): never less than the usual grip's half width. */
function gripHalfWidthOf(THREE: Three, root: THREE_NS.Object3D, grip: THREE_NS.Object3D): { right: number; left: number } {
  const toRoot = root.matrixWorld.clone().invert()
  const box = new THREE.Box3()
  const meshBox = new THREE.Box3()
  grip.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    if (mesh.geometry.boundingBox) box.union(meshBox.copy(mesh.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld)))
  })
  if (box.isEmpty()) return { right: HAND_HOLD.gripHalfWidth, left: HAND_HOLD.gripHalfWidth }
  return { right: Math.max(HAND_HOLD.gripHalfWidth, box.max.z), left: Math.max(HAND_HOLD.gripHalfWidth, -box.min.z) }
}

/** The hold of a gallery model: the right hand on the pistol grip, the left on the forend (or wrapped under the right on a handgun), on the pump of a pump gun, on the magazine while it is changed. */
export function holdOfModel(THREE: Three, model: WeaponModel, holderScale: number): Hold {
  const { root, inner, parts } = model
  const frames = parts.frames
  const toRoot = (x: number, y: number, z: number): THREE_NS.Vector3 => V(THREE, inner.position.x + x * inner.scale.x, y, z)
  const handgun = parts.family === 'pistol' || parts.family === 'revolver'
  root.updateWorldMatrix(true, true)

  // the right hand: on the pivot of the drawn pistol grip, else under the receiver at the grip's x
  if (parts.holdRight || parts.holdLeft) return namedHold(THREE, model, holderScale)
  if (parts.spadeGrips) return spadeHold(THREE, model, holderScale)
  let gripAt: THREE_NS.Vector3
  let up: THREE_NS.Vector3
  if (parts.grip) {
    gripAt = toRoot(parts.grip.position.x, parts.grip.position.y, parts.grip.position.z)
    up = V(THREE, 0, 1, 0).applyQuaternion(parts.grip.quaternion)
  } else {
    const receiverHeight = frames?.receiverHeight ?? 0.06
    gripAt = toRoot(frames?.gripX ?? 0.07, -receiverHeight / 2 - HAND_HOLD.strapUnder, 0)
    up = V(THREE, Math.sin(0.3), Math.cos(0.3), 0)
  }
  // a handgun's palms lie on the sides of its own grip: a grip wider than the usual one (a revolver's, a Desert Eagle's) put them inside it, and fingers that start in it stay straight
  const halfWidth = handgun && parts.grip ? gripHalfWidthOf(THREE, root, parts.grip) : { right: HAND_HOLD.gripHalfWidth, left: HAND_HOLD.gripHalfWidth }
  const side = halfWidth.right + HAND_HOLD.palm
  const right: HandAnchor = {
    part: root,
    offset: gripAt.clone().addScaledVector(up, HAND_HOLD.gripUp).add(V(THREE, 0, 0, side)),
    quaternion: gripFrame(THREE, up, 1),
  }

  let left: HandAnchor | null = null
  let leftHaft: Hold['leftHaft']
  let leftMagazine: HandAnchor | null = null
  let slideLeft: Hold['slideLeft'] = null
  if (handgun) {
    // both hands on a handgun: the left wraps the grip from its side, under the fingers of the right
    left = { part: root, offset: gripAt.clone().addScaledVector(up, -HAND_HOLD.supportDown).add(V(THREE, 0, 0, -(halfWidth.left + HAND_HOLD.palm))), quaternion: gripFrame(THREE, up, -1) }
  } else if (parts.foreGrip) {
    const foreUp = V(THREE, 0, 1, 0).applyQuaternion(parts.foreGrip.quaternion)
    const foreAt = toRoot(parts.foreGrip.position.x, parts.foreGrip.position.y, parts.foreGrip.position.z)
    left = { part: root, offset: foreAt.addScaledVector(foreUp, HAND_HOLD.gripUp).add(V(THREE, 0, 0, -side)), quaternion: gripFrame(THREE, foreUp, -1) }
  } else if (parts.forendGrip) {
    // the handle under a forend: the hand closes round it, and moves with the forend it hangs from
    const handle = handleHold(THREE, parts.forendGrip, gripFrame(THREE, V(THREE, 0, 1, 0), -1), fistRound)
    left = handle.anchor
    leftHaft = handle.haft
  } else if (parts.pump) {
    const box = new THREE.Box3().setFromObject(parts.pump)
    const center = box.getCenter(new THREE.Vector3())
    const under = parts.pump.worldToLocal(V(THREE, center.x, box.min.y - HAND_HOLD.palm, center.z))
    left = { part: parts.pump, offset: under, quaternion: forendFrame(THREE) }
    // the pump is the forend of a pump gun: the hand cradles it anywhere along it, and slides back along it to the nearest point the arm reaches (moving with it as it is racked)
    slideLeft = { part: parts.pump, from: parts.pump.worldToLocal(V(THREE, box.min.x, box.min.y - HAND_HOLD.palm, center.z)), to: parts.pump.worldToLocal(V(THREE, box.max.x, box.min.y - HAND_HOLD.palm, center.z)) , heldUp: true }
  } else if (frames) {
    const handguardHeight = frames.receiverHeight * 0.8
    const x = frames.receiverEnd + (frames.handguardEnd - frames.receiverEnd) * HAND_HOLD.forendAt
    const under = frames.barrelY - handguardHeight / 2 - HAND_HOLD.palm - HAND_HOLD.forendDrop
    left = { part: root, offset: toRoot(x, under, 0), quaternion: forendFrame(THREE, HAND_HOLD.forendTilt) }
    // the support hand cradles the handguard anywhere along it: out of the arm's reach it slides back along it to the nearest point the arm reaches, as on a haft (`HandTargets.slideL`)
    slideLeft = { part: root, from: toRoot(frames.receiverEnd, under, 0), to: toRoot(frames.handguardEnd, under, 0), heldUp: true }
  }
  if (left && parts.mag) {
    const box = new THREE.Box3().setFromObject(parts.mag)
    const center = box.getCenter(new THREE.Vector3())
    // the magazine well of a handgun is inside the grip: the hand goes under its base, where the new magazine is slapped in
    const local = parts.mag.worldToLocal(V(THREE, center.x, box.min.y - HAND_HOLD.palm, center.z))
    // a handgun's new magazine comes from the belt: the hand dips a little along the grip and stays in the view; a long gun's goes under its magazine
    leftMagazine = handgun && left ? { part: root, offset: left.offset.clone().addScaledVector(up, -HAND_HOLD.magDip), quaternion: left.quaternion } : { part: parts.mag, offset: local, quaternion: forendFrame(THREE) }
  }
  return {
    right,
    left,
    leftMagazine,
    // the hands at the tool's scale: a tool drawn smaller than the hands looks like a toy in them
    scale: holderScale,
    grip: HAND_HOLD.closed,
    gripLeft: parts.forendGrip ? HAND_HOLD.closed : HAND_HOLD.forend,
    slideLeft,
    ...(leftHaft ? { leftHaft } : {}),
  }
}

/** Both hands on the spade grips at the rear of a mounted gun (`ModelParts.spadeGrips`): each round its handle from the outside, as on a pistol grip, palms facing in. */
function spadeHold(THREE: Three, model: WeaponModel, holderScale: number): Hold {
  const { inner, parts } = model
  const spades = parts.spadeGrips
  const up = V(THREE, 0, 1, 0)
  const side = HAND_HOLD.gripHalfWidth + HAND_HOLD.palm
  const on = (at: readonly [number, number, number], outward: 1 | -1): HandAnchor => ({ part: inner, offset: V(THREE, at[0], at[1] + HAND_HOLD.gripUp, at[2] + outward * side), quaternion: gripFrame(THREE, up, outward) })
  return {
    right: spades ? on(spades.right, 1) : null,
    left: spades ? on(spades.left, -1) : null,
    leftMagazine: null,
    scale: holderScale,
    grip: HAND_HOLD.closed,
    gripLeft: HAND_HOLD.closed,
  }
}

/** The hold a model names (`holdRight`, `holdLeft`): each palm on top of its handle, the back of the hand up; the right hand's fingers forward over a handle across the gun, the left's across the carry handle. */
function namedHold(THREE: Three, model: WeaponModel, holderScale: number): Hold {
  const { parts } = model
  if (parts.draw) return bowHold(THREE, model, holderScale)
  const on = (mark: THREE_NS.Object3D | undefined, fingers: THREE_NS.Vector3, offset: THREE_NS.Vector3): HandAnchor | null => (mark ? { part: mark, offset, quaternion: handFrame(THREE, fingers, V(THREE, 0, 1, 0)) } : null)
  return {
    right: on(parts.holdRight, V(THREE, 1, 0, 0), V(THREE, 0, HAND_HOLD.palm, 0)),
    left: on(parts.holdLeft, V(THREE, 0, 0, 1), V(THREE, 0, HAND_HOLD.handleLift, -HAND_HOLD.handleBack)),
    leftMagazine: null,
    scale: holderScale,
    grip: HAND_HOLD.closed,
    gripLeft: HAND_HOLD.closed,
  }
}

/**
 * The hold of a bow: the left hand closes on the riser (the bow is held there), the right hooks the string at the nock, so it goes back with the draw. The string hand continues the forearm: the
 * knuckles point down the arrow toward the bow and the back of the hand faces out (+z, away from the bow), so the forearm runs back from the string along the arrow to an elbow behind it.
 */
function bowHold(THREE: Three, model: WeaponModel, holderScale: number): Hold {
  const { parts } = model
  // the riser runs through the hollow of the bow hand's fist (along the hand's z, up the bow), the palm on its left face and the fingers round its front: an offset of the palm alone
  // left the riser beside the hollow, and the palm seated against it closed the fingers on air
  const fist = handFrame(THREE, V(THREE, 1, 0, 0), V(THREE, 0, 0, -1))
  const grip = parts.holdLeft
  const hollow = grip?.parent ? fistRound(haftHalf(THREE, grip.parent, grip.position, V(THREE, 0, 0, 1))) : HAND_FIST
  const left: HandAnchor | null = grip ? { part: grip, offset: V(THREE, -hollow.along, hollow.depth, 0).applyQuaternion(fist), quaternion: fist } : null
  // a bow's draw hand hooks the string (a Mediterranean draw, `HAND_HOOK`): its palm behind the string, the string in the corner of the hooked fingers, the nock between the index
  // and the middle finger (this frame: the fingers along +x, the back of the hand out +z, the little finger down). With the palm on the string the fingers started inside the arrow
  // and the string, and the finger wrap left them straight.
  const drawFrame = handFrame(THREE, V(THREE, 1, 0, 0), V(THREE, 0, 0, 1))
  const hook = parts.drawHook && parts.string ? { part: parts.string, offset: V(THREE, -HAND_HOOK.along, HAND_HOOK.nockZ, HAND_HOOK.depth), quaternion: drawFrame } : null
  const right: HandAnchor | null = hook ?? (parts.holdRight ? { part: parts.holdRight, offset: V(THREE, 0, 0, 0), quaternion: drawFrame } : null)
  return { right, left, leftMagazine: null, place: left, scale: holderScale, grip: HAND_HOLD.closed, gripLeft: HAND_HOLD.closed }
}

/** The radius of the bar `HAND_FIST` was measured on: the depth of its hollow less the palm's half thickness (the palm lies on the bar). */
const FIST_BAR = HAND_FIST.depth - HAND_PALM.halfThickness
/** How far the hollow moves toward the wrist per metre of a bar thicker than `FIST_BAR`: the finger roots stay over the bar's far side, as on the bar it was measured on. */
const FIST_SHIFT = 0.6

/**
 * Where a fist closed on a bar of half thickness `half` has the bar's middle, in the frame of a `HandPose` (`along` the fingers, `depth` out of the palm): the palm lies on the bar and the
 * finger roots over its far side. `HAND_FIST` is this for the bar it was measured on; a thicker haft (a cartoon axe's, 5 cm) went through the palm and stopped the first bones of the
 * fingers at once, the fist standing beside it.
 */
export const fistRound = (half: number | null): { readonly along: number; readonly depth: number } =>
  half === null ? HAND_FIST : { along: HAND_FIST.along - (half - FIST_BAR) * FIST_SHIFT, depth: half + HAND_PALM.halfThickness }

/** Half the thickness of the haft drawn through `at` across `across` (both in `group`'s space), from its meshes; null where none is drawn there. */
export const haftHalf = (THREE: Three, group: THREE_NS.Object3D, at: THREE_NS.Vector3, across: THREE_NS.Vector3): number | null => {
  group.updateMatrixWorld(true)
  const caster = new THREE.Raycaster()
  const ends: number[] = []
  for (const sign of [1, -1]) {
    const from = group.localToWorld(at.clone().addScaledVector(across, sign))
    const to = group.localToWorld(at.clone())
    caster.set(from, to.sub(from).normalize())
    const hit = caster.intersectObject(group, true)[0]
    if (!hit) return null
    ends.push(group.worldToLocal(hit.point.clone()).sub(at).dot(across))
  }
  const half = (ends[0]! - ends[1]!) / 2
  return half > 0 ? half : null
}

/**
 * The generic low-poly props and the tools drawn from item models (a handle and a head lying along x): the right hand closed round the handle, the left round the shaft of a two-handed
 * tool or under the head of a long gun. `handle` and `support` mark the middle of the haft where each hand closes (the box's middle, or the cut of an item's haft): the hollow of the fist
 * (`HAND_FIST`) goes there, so the haft runs through the curled fingers and not through the palm or beside the hand.
 */
/**
 * The box of `object`'s meshes in the space of `space` (a tool's own: x along it), whatever way it is turned in the world. A box in the world's axes measured a tool already in the hand
 * across its turn: the bat's tail came out 27 cm up its middle, and the shaft its support hand slides on ran from the grip to there, off the haft.
 */
const boxIn = (THREE: Three, space: THREE_NS.Object3D, object: THREE_NS.Object3D): THREE_NS.Box3 => {
  space.updateWorldMatrix(true, true)
  const toSpace = new THREE.Matrix4().copy(space.matrixWorld).invert()
  const box = new THREE.Box3()
  const part = new THREE.Box3()
  const matrix = new THREE.Matrix4()
  object.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    if (mesh.geometry.boundingBox) box.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(matrix.multiplyMatrices(toSpace, mesh.matrixWorld)))
  })
  return box
}

export function holdOfProp(THREE: Three, group: THREE_NS.Object3D, category: string, scale: number): Hold {
  const handle = group.getObjectByName('handle') ?? group.getObjectByName('body') ?? group
  const head = group.getObjectByName('head')
  const size = (object: THREE_NS.Object3D): THREE_NS.Vector3 => boxIn(THREE, group, object).getSize(new THREE.Vector3())
  // the handle's long axis is x, the head at +x, the blade's edge toward +z: each fist closes round it with the thumb and the index toward the head (a hammer grip) and the knuckles
  // toward the edge, so a blow lands where the knuckles point (a fist whose palm faced the edge hung the arm a quarter turn off, and a two-hand swing threw the tool into the head).
  // The right palm is on its +y side facing -y, the left palm on its -y side facing +y: the palms face each other across the handle (owner, 2026-12-08). The right hand's `HandPose`
  // z runs from the thumb to the little finger and the left's from the little finger to the thumb (`HAND_GROUP_BASIS`), so the right has z along -x and the left along +x
  const wrap = handFrame(THREE, V(THREE, 0, 0, 1), V(THREE, 0, 1, 0))
  const wrapLeft = handFrame(THREE, V(THREE, 0, 0, 1), V(THREE, 0, -1, 0))
  // from the middle of the haft to the middle of the palm, in the tool's space: the palm on the haft and the finger roots over its far side, so the fingers close round it
  const hollowAt = (on: THREE_NS.Object3D): { readonly along: number; readonly depth: number } => fistRound(haftHalf(THREE, group, on.position, V(THREE, 0, 1, 0)))
  const round = (on: THREE_NS.Object3D, frame: THREE_NS.Quaternion, hollow = hollowAt(on)): THREE_NS.Vector3 =>
    on.position.clone().add(V(THREE, -hollow.along, hollow.depth, 0).applyQuaternion(frame))
  const right: HandAnchor = { part: group, offset: round(handle, wrap), quaternion: wrap }
  const handleRest = group.getObjectByName('handleRest')
  const rightRest: HandAnchor | null = handleRest ? { part: group, offset: round(handleRest, wrap), quaternion: wrap } : null
  // a long gun's head is its barrel: the left hand under it
  const long = head && ['smg', 'carbine', 'rifle', 'sniper', 'shotgun', 'crossbow', 'flame'].includes(category)
  const headSize = head ? size(head) : null
  const support = group.getObjectByName('support')
  const supportHollow = support ? hollowAt(support) : null
  const left: HandAnchor | null = support && supportHollow
    ? { part: group, offset: round(support, wrapLeft, supportHollow), quaternion: wrapLeft }
    : long && head && headSize ? { part: group, offset: head.position.clone().add(V(THREE, -headSize.x * 0.15, -headSize.y / 2 - HAND_HOLD.palm, 0)), quaternion: forendFrame(THREE) } : null
  // a two-handed tool's shaft runs from a hand's width off the right hand, past the left grip, never past the end of the haft
  const tail = boxIn(THREE, group, group).min.x + HAND_HOLD.slideEnd
  // the palm slides along the haft on its own side of it: from the support's own palm to where it would close at the handle (the two palms face each other across the haft, and a line
  // from one to the other ran the sliding hand through the wood)
  const beside = support && left ? left.offset.clone().add(handle.position).sub(support.position) : null
  const slideTo = beside && left ? beside.clone().lerp(left.offset, HAND_HOLD.slideTo) : null
  if (slideTo && left && slideTo.x < tail) slideTo.lerp(left.offset, (tail - slideTo.x) / Math.max(1e-6, left.offset.x - slideTo.x))
  const slideLeft = beside && left && slideTo && supportHollow
    ? { part: group, from: beside.clone().lerp(left.offset, HAND_HOLD.slideFrom), to: slideTo, hollow: supportHollow, round: group.getObjectByName('roundHaft') !== undefined }
    : null
  // a hand on a shaft closes around it like the other one; under a long gun's barrel it only cradles it
  // a long gun's prop stands upright (its middle plane z = 0); any other prop lies flat, mirrored across the flat plane through its handle's axis (the middle of the whole tool is off
  // that axis where a head or a blade stands out more on one face: a shovel's left-handed fists were 3.6 cm off its haft)
  return { right, left, leftMagazine: null, scale, grip: HAND_HOLD.closed, gripLeft: support ? HAND_HOLD.closed : HAND_HOLD.forend, slideLeft, rightRest, ...(long ? { mirrorPlane: 'z' as const } : { mirrorPlane: 'y' as const, mirrorAt: handle === group ? middleY(boxIn(THREE, group, group)) : handle.position.y }) }
}

const middleY = (box: THREE_NS.Box3): number => (box.min.y + box.max.y) / 2

/** What `restedHold` writes into: kept by its caller, so a frame makes no hold of its own. */
export type RestedHold = { hold: Hold | null; right: HandAnchor | null }

/**
 * The hold with the upper hand `share` of the way from its blow grip (`right`) to where it is carried at rest (`rightRest`): 1 carried, 0 through a blow. `hold` itself when it has no
 * rest grip or `share` is 0.
 */
export const restedHold = (hold: Hold, share: number, out: RestedHold): Hold => {
  if (!hold.right || !hold.rightRest || share <= 0) return hold
  if (!out.right || out.right.part !== hold.right.part) out.right = { ...hold.right, offset: hold.right.offset.clone() }
  out.right.offset.copy(hold.right.offset).lerp(hold.rightRest.offset, Math.min(1, share))
  if (!out.hold || out.hold.right !== out.right || out.hold.left !== hold.left) out.hold = { ...hold, right: out.right }
  return out.hold
}

/** The middle plane of a tool its other hand's hold is mirrored across (`Hold.mirrorPlane`). */
export type MirrorPlane = 'y' | 'z'

/**
 * The same point of the tool for the other hand: across the tool's middle plane (`plane` = `at`; z = 0, a gun's, unless said), the hand mirrored with it (a left hand is the mirror image of a
 * right one, its own frame mirrored across its z, `HAND_GROUP_BASIS`). Across y the hand's frame is that mirror turned half round the tool's length (y = z mirrored, then turned about x).
 */
export const mirrorAnchor = (anchor: HandAnchor, plane: MirrorPlane = 'z', at = 0): HandAnchor => {
  const q = anchor.quaternion.clone()
  if (plane === 'z') {
    q.set(-q.x, -q.y, q.z, q.w)
    return { part: anchor.part, offset: anchor.offset.clone().setZ(2 * at - anchor.offset.z), quaternion: q }
  }
  // M_y R M_z = (M_y R M_y)(M_y M_z), and M_y M_z is the half turn about x: (-x, y, -z, w) times (1, 0, 0, 0)
  q.set(q.w, -q.z, -q.y, q.x)
  return { part: anchor.part, offset: anchor.offset.clone().setY(2 * at - anchor.offset.y), quaternion: q }
}

/** The other hand's version of a hand work: what the right hand did to a part, the left hand does to the same part (the mirror image of the hold). */
const otherHandWork = (work: HandWork, plane: MirrorPlane, at: number): HandWork => ({ ...work, hand: work.hand === 'R' ? 'L' : 'R', anchor: mirrorAnchor(work.anchor, plane, at) })

/**
 * The hold of a left-handed player (`side` 'L'): each hand takes the mirror image of where the other one held the tool, across its middle plane (z = 0), so the
 * shooting hand is the left one on the grip and the right one supports. The works (the hand that racks a slide, pulls a bolt, feeds a round) change hands with it.
 * `side` 'R' is the hold as it is: every hold is written for a right-handed player and has its left-handed version here.
 */
export const handedHold = (hold: Hold, side: 'R' | 'L'): Hold => {
  if (side === 'R') return hold
  const plane = hold.mirrorPlane ?? 'z'
  const at = hold.mirrorAt ?? 0
  const mirror = (anchor: HandAnchor | null | undefined): HandAnchor | null => (anchor ? mirrorAnchor(anchor, plane, at) : null)
  const across = (point: THREE_NS.Vector3): THREE_NS.Vector3 => (plane === 'y' ? point.clone().setY(2 * at - point.y) : point.clone().setZ(2 * at - point.z))
  return {
    ...hold,
    right: mirror(hold.left),
    left: mirror(hold.right),
    leftMagazine: mirror(hold.leftMagazine),
    rightRest: null,
    supportHand: 'R',
    grip: hold.gripLeft,
    gripLeft: hold.grip,
    // the shaft the support hand slides along is the same shaft, across the middle plane with the hands
    slideLeft: hold.slideLeft ? { ...hold.slideLeft, from: across(hold.slideLeft.from), to: across(hold.slideLeft.to) } : null,
    place: mirror(hold.place),
    ...(hold.works ? { works: hold.works.map((work) => otherHandWork(work, plane, at)) } : {}),
    // the hand that fetches and puts in the next round changes hands too (a left-handed archer nocks with the left), to the mirror of the place it puts it in
    ...(hold.feed ? { feed: { source: { ...hold.feed.source, hand: hold.feed.source.hand === 'R' ? ('L' as const) : ('R' as const) }, receiver: mirror(hold.feed.receiver) } } : {}),
  }
}

/**
 * The hold of a tool held in one hand with another tool in the other hand: in the right hand only its right grip; in the left hand the left hand on the mirror of that grip. The supporting
 * hand of a two-hand hold (a forend, the hand wrapped under a pistol's) is the other tool's now.
 */
export const oneHandHold = (hold: Hold, hand: 'R' | 'L'): Hold => {
  const works = hold.works?.filter((work) => work.hand === 'R')
  if (hand === 'R') return { ...hold, left: null, leftMagazine: null, slideLeft: null, ...(works ? { works } : {}) }
  // the left hand works it (`HandTargets.working`): the right is the one that would support, as in a left-handed hold (`handedHold`)
  return { ...hold, right: null, left: hold.right ? mirrorAnchor(hold.right, hold.mirrorPlane, hold.mirrorAt) : null, leftMagazine: null, slideLeft: null, gripLeft: hold.grip, works: [], supportHand: 'R' }
}

/**
 * A tool on a haft taken in one hand (the player's choice on a tool held in one or two, `MeleeGrip.hands`): the one fist closes at the base of the handle, where the lower hand of the
 * two-hand hold was, for the whole length of the haft as its lever (owner, 2026-12-08: a one-hand axe at the base of its handle), with the working hand's own wrap. A hold with no
 * shaft for a support hand (a gun's forend) keeps its one-hand grip (`oneHandHold`).
 */
export const oneHandAtBase = (hold: Hold, hand: 'R' | 'L'): Hold => {
  const one = oneHandHold(hold, hand)
  const working = hand === 'R' ? one.right : one.left
  if (!hold.slideLeft || !hold.left || !working) return one
  // the palm sits the same way round the haft, moved along it (x) to the base grip
  const base = { ...working, offset: working.offset.clone().setX(hold.left.offset.x) }
  return hand === 'R' ? { ...one, right: base } : { ...one, left: base }
}

