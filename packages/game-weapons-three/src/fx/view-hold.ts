import type * as THREE_NS from 'three'

import type { EyeRule, SightLine } from '../models/sight-line'
import type { ModelParts } from '../models/types'
import type { HandPose } from '@adatechnology/game-contracts'

import { BODY_HOLD } from './body-hold'
import type { BodyHoldPlacement } from './body-hold'
import type { HandAnchor, Hold as HandHold, MirrorPlane } from './hand-hold'

/**
 * How a tool is held in the first-person view: a pistol or a revolver, a rocket launcher, a long gun, a tool in one hand (a blade, a bat, a grenade, a lighter), a gun carried
 * at the hip (a hand-held rotary gun), or a gun in one hand with another in the other hand (`dual`, held out to its side; the left one is its mirror).
 */
export type ViewHoldKind = 'handgun' | 'launcher' | 'long' | 'tool' | 'guard' | 'hip' | 'dual' | 'bow' | 'mounted'

type Hold = {
  /** The right hand's grip at the hip, from the eye (x right, y up, -z ahead, metres). */
  readonly grip: readonly [number, number, number]
  /** Aimed down the sights: how far ahead of the eye the sights sit, and how far back from the rear of the gun they are. */
  readonly sights: { readonly distance: number; readonly fromRear: number }
  /** Aimed, where the eye is along the gun (`sightLineOf`), in place of `sights`: a gun put to the shoulder has the eye over its comb, not behind its butt. */
  readonly eye?: EyeRule
  /** Radians the tool is tilted up about the eye's x (a blade carried point up); none for a gun, whose barrel stays on the aim. */
  readonly tilt?: number
  /** Where a tool rests between its blows, in place of `grip` and `tilt`: held upright before the chest, both hands in the view; a blow leaves it for `grip` and `tilt` and comes back. Its grip is in the eye's frame, as the tool is turned up by `tilt`. */
  readonly rest?: { readonly grip: readonly [number, number, number]; readonly tilt: number; readonly lean?: number }
}

/**
 * The first-person viewmodel aimed down the sights: the sights on the line of the eye. Unaimed, the eye sees the gun where the body holds it (`placeOnBody`, the same pose as the third
 * person); the viewmodel eases from that pose to this one. `grip` is where the right hand holds a gun the view frames on its own (a tool held point up, `box-fx`). It is drawn over the
 * world on a layer of its own with the depth cleared (it never goes into a wall), through the world's own lens: the gun and the arms at their real size.
 */
export const VIEW_HOLD: Readonly<Record<ViewHoldKind, Hold>> = {
  // the cheek on the comb: the eye 12 cm ahead of the butt plate (10 to 15 cm on a rifle or a shotgun shouldered), over a comb 2.5 cm under the sights at the least (a shotgun's
  // drop at the comb is about 3.8 cm); a gun with none, behind it as `sights` puts it
  // a gun with no stock, or too short behind its trigger for the shoulder (the MP5K, the pistol-grip 500), is held out as if it had one: an MP5A3's is 0.337 from the trigger
  long: { grip: [0.2, -0.28, -0.38], sights: { distance: 0.34, fromRear: 0.3 }, eye: { cheek: 0.12, comb: 0.025, held: { reaches: 0.24, pull: 0.33, behind: 0.04 } } },
  handgun: { grip: [0.13, -0.15, -0.33], sights: { distance: 0.42, fromRear: 0.02 } },
  // the eye behind the sight at its eye relief, the tube on the shoulder beside the head
  launcher: { grip: [0.2, -0.14, -0.3], sights: { distance: 0.18, fromRear: 0.25 }, eye: { cheek: 0.07, relief: 0.06 } },
  // a tool rests upright (owner, 2026-12-08: never lying forward), its handle as far off vertical as the body's carry (`BODY_HOLD.toolRestTilt`), at a low ready: leaned across the
  // view with its head out toward the upper hand's side and held out at a forearm and a half, so both hands are seen on the handle and the head stands at the edge of the view, not
  // over its right half (straight up before the eye it hid the right of the view and the lower hand was below it); the upper fist out at the right and at the height of the
  // breastbone, so the forearm comes in from the bottom right corner beside it rather than in front of it, and the lower fist is in the lower third of the view, not under its edge
  // (owner, 2026-12-08: both hands clearly in view); a blow is drawn from the ready hold (`grip`, `tilt`). The upper fist 35 cm out: with the edge turned ahead (`edgeToPositiveZ`) an
  // axe's bit stands ahead of its haft, nearer the eye's line, and at 30 cm it drew the head in from the edge of the view
  tool: { grip: [0.21, -0.31, -0.36], sights: { distance: 0.3, fromRear: 0.1 }, tilt: 0.3, rest: { grip: [0.35, -0.14, -0.58], tilt: BODY_HOLD.toolRestTilt, lean: -0.7 } },
  // a tool on a side handle (a tonfa, the `sideHandle` mark) is laid with its shaft along the forearm (`BoxFx`): carried in guard, the fist low and to the right with the short end
  // ahead of it tipped up and the long arm running back down along the forearm toward the elbow, the handle leaned in a little as a fist raised before the body turns; its blows are
  // drawn from the guard a little lower and nearer (`grip`, `tilt`)
  guard: { grip: [0.2, -0.3, -0.38], sights: { distance: 0.3, fromRear: 0.1 }, tilt: 0.15, rest: { grip: [0.22, -0.22, -0.46], tilt: 0.8, lean: 0.15 } },
  // the gun at the hip, its rear grip low and to the right, the barrels ahead of the body; it has no sights to bring to the eye
  hip: { grip: [0.34, -0.28, -0.4], sights: { distance: 0.6, fromRear: 0.1 } },
  // the lens of the long guns and the tools: a gun beside a blade in the other hand is drawn through the same one
  // a gun on its tripod: both spade grips ahead of the chest, its legs going down out of the view
  mounted: { grip: [0.05, -0.32, -0.45], sights: { distance: 0.6, fromRear: 0.1 } },
  // a bow held out in the left hand: its riser ahead and to the left of the eye, the limbs up and down the view
  bow: { grip: [-0.12, -0.06, -0.62], sights: { distance: 0.3, fromRear: 0.1 } },
  dual: { grip: [0.19, -0.2, -0.4], sights: { distance: 0.42, fromRear: 0.02 } },
}

/** How a model is held in the view: two weapons in the hands, or a model of another family, a rocket launcher or a gun carried at the hip, each have a hold of their own. */
export const viewKindOf = (parts: Pick<ModelParts, 'family' | 'carry'>, oneHand: boolean): ViewHoldKind => (oneHand ? 'dual' : parts.carry === 'hip' ? 'hip' : parts.carry === 'mounted' ? 'mounted' : parts.family === 'pistol' || parts.family === 'revolver' ? 'handgun' : parts.family === 'rocket' ? 'launcher' : 'long')

/**
 * A bow drawn, from the eye (x right, y up, -z ahead, metres): the string's nock at the corner of the mouth on the drawing hand's side (the anchor the third person's body takes,
 * `bodySlot` `anchorR`: half the lips' width, 3.5 cm, to the right of the face's middle), under the eye and a little ahead of it, so the arrow on it lies along the line of the eye's aim.
 * The view's eye is the face's middle, between the eyes, not the aiming eye: the nock under it put the string, the arrow and the riser in one plane through the eye, drawn as one line,
 * and 3 cm to its left (the bow's side, taken for the left of the aiming eye) laid the arrow over the sleeve of the bow arm, which comes up to the riser from the lower left.
 */
export const BOW_ANCHOR = [0.035, -0.08, -0.07] as const

/** A gun with no grip anchor: the rear of its bore, from the eye. */
const NO_GRIP_REAR = [0.2, -0.24, -0.12] as const

export type ViewHoldPlacement = {
  readonly THREE: typeof THREE_NS
  /** The group the viewmodel moves; its `holder` child turns the model's barrel (x) down the aim (-z). */
  readonly hand: THREE_NS.Object3D
  readonly holder: THREE_NS.Object3D
  readonly camera: THREE_NS.Camera
  /** Where the right hand holds the gun (`Hold.right`); null puts the rear of the bore at a fixed point low and right. */
  readonly right: HandAnchor | null
  /** The model's box in its own space (x along the barrel, rear at `min.x`), at rest. */
  readonly box: THREE_NS.Box3
  readonly kind: ViewHoldKind
  /** 0 at the hip to 1 aimed down the sights. */
  readonly aim: number
  /** Added to the holder, in the eye's frame: the bob of the step and the sway. */
  readonly offset: THREE_NS.Vector3
  /** The model's sight line in its own space (`sightLineOf`): aimed, that line is the eye's, so the front sight or the optic is at the centre of the screen. */
  readonly sightLine?: SightLine
  /** The tool in the left hand: the grip is at the mirror of the right hand's, across the middle of the view (`right` is then the anchor the left hand holds). */
  readonly mirror?: boolean
  /**
   * The plane of the tool its left hand's grip is the mirror of the right one's across (`Hold.mirrorPlane`): across its flat middle (y), the tool in the left hand is turned half
   * round its length from the right one's turn mirrored. Absent: the turn mirrored only.
   */
  readonly mirrorPlane?: MirrorPlane
  /** How far the tool is at its rest (`Hold.rest`), 0 at the ready hold to 1 at rest (eased by the host through a blow). */
  readonly rest?: number
  /** The tool has an edge (toward its model's +z, the `bladeEdge` mark): at rest it is carried with that edge ahead. */
  readonly edged?: boolean
  /** Held in one hand: at rest the fist carries it as the body does (`REST_HOLD.one`), the knuckles ahead and the back of the hand out of the body's side. */
  readonly oneHand?: boolean
}

const scratch = { flip: null as THREE_NS.Quaternion | null, unflip: null as THREE_NS.Quaternion | null, flipAxis: null as THREE_NS.Vector3 | null, ready: null as THREE_NS.Vector3 | null, roll: null as THREE_NS.Quaternion | null, rest: null as THREE_NS.Vector3 | null, xAxis: null as THREE_NS.Vector3 | null, zAxis: null as THREE_NS.Vector3 | null, lean: null as THREE_NS.Quaternion | null, grip: null as THREE_NS.Vector3 | null, hip: null as THREE_NS.Vector3 | null, aimed: null as THREE_NS.Vector3 | null, tilt: null as THREE_NS.Quaternion | null, pitch: null as THREE_NS.Quaternion | null, across: null as THREE_NS.Vector3 | null }
const ease = (k: number): number => k * k * (3 - 2 * k)

/** Puts the gun in the first-person view (`VIEW_HOLD`): the hand on the camera and turned with it, the holder at the hip pose eased to the sights by `aim`, plus `offset`. */
export function placeInView(placement: ViewHoldPlacement): void {
  const { THREE, hand, holder, camera, right, box, kind } = placement
  const hold = VIEW_HOLD[kind]
  const resting = hold.rest ? Math.max(0, Math.min(1, placement.rest ?? 0)) : 0
  const tilt = (hold.tilt ?? 0) + ((hold.rest?.tilt ?? 0) - (hold.tilt ?? 0)) * resting
  // the grip is set in the hand's frame, which the tilt turned: the rest's grip, given in the eye's frame, is turned back by the rest's tilt
  scratch.rest ??= new THREE.Vector3()
  scratch.xAxis ??= new THREE.Vector3(1, 0, 0)
  scratch.zAxis ??= new THREE.Vector3(0, 0, 1)
  // and by its lean across the view, the head toward the upper hand's side (`rest.lean`), turned first
  const side = placement.mirror ? -1 : 1
  const lean = (hold.rest?.lean ?? 0) * resting * side
  // a blade, or any tool in one fist, at rest is turned a quarter about its length after the tilt (`roll` below), and its grip with it: the mirror of the grip is taken first, then turned back
  const roll = (placement.edged || placement.oneHand) && hold.rest?.tilt ? -Math.sign(hold.rest.tilt) * (Math.PI / 2) : 0
  // in the left hand the tool is the right one's mirror image, as the left fist holds the mirror of the right one's grip across the tool's flat middle (`mirrorAnchor`, plane y):
  // the right one's turn mirrored (the lean and the roll the other way), then the turn that is the mirror across the view's x after the one across that middle (`x̂ n` as a quaternion,
  // n the middle's normal in the hand: a half turn about the tool's length when n is square to x̂, none when it is x̂). Without it a hammer's face, a bat's or a pipe's +z, went backward
  const flip = placement.mirror === true && placement.mirrorPlane === 'y'
  const rolled = (flip ? -1 : 1) * roll * resting
  scratch.flipAxis ??= new THREE.Vector3()
  scratch.flip ??= new THREE.Quaternion()
  scratch.unflip ??= new THREE.Quaternion()
  if (flip) {
    const normal = scratch.flipAxis.set(0, 1, 0).applyQuaternion(holder.quaternion)
    const dot = normal.x
    normal.crossVectors(scratch.xAxis, normal)
    scratch.flip.set(normal.x, normal.y, normal.z, -dot).normalize()
    scratch.unflip.copy(scratch.flip).invert()
  }
  /** A point given before that turn, in the frame after it. */
  const unflip = (point: THREE_NS.Vector3): THREE_NS.Vector3 => (flip ? point.applyQuaternion(scratch.unflip!) : point)
  const restGrip = hold.rest
    ? unflip(scratch.rest.set(side * hold.rest.grip[0], hold.rest.grip[1], hold.rest.grip[2]).applyAxisAngle(scratch.zAxis, -side * (hold.rest.lean ?? 0)).applyAxisAngle(scratch.xAxis, -hold.rest.tilt).applyAxisAngle(scratch.zAxis, -(flip ? -roll : roll)))
    : null
  // the grip on the side the hold is on: the ready hold's mirrored (in the left hand, in the frame the half turn turned), the rest's already is
  scratch.ready ??= new THREE.Vector3()
  const readyGrip = unflip(scratch.ready.set(side * hold.grip[0], hold.grip[1], hold.grip[2]))
  const gripAt = (axis: 0 | 1 | 2): number => {
    const ready = readyGrip.getComponent(axis)
    return ready + ((restGrip ? restGrip.getComponent(axis) : ready) - ready) * resting
  }
  holder.scale.setScalar(1)
  hand.position.copy(camera.position)
  hand.quaternion.copy(camera.quaternion)
  if (lean) {
    scratch.lean ??= new THREE.Quaternion()
    hand.quaternion.multiply(scratch.lean.setFromAxisAngle(scratch.zAxis, lean))
  }
  if (tilt) {
    scratch.tilt ??= new THREE.Quaternion()
    hand.quaternion.multiply(scratch.tilt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt))
  }
  // the model lies down the view with its edge (+z) to the right (x); a blade at rest is turned a quarter about its length, the edge down (-y), which the tilt that stands it up turns
  // ahead: carried edge to the right it showed its flat to the eye, and the hands' knuckles (toward the edge) faced out of the body's side. A tool in one fist is turned so too,
  // edge or none: the knuckles ahead along the forearm and the back of the hand out of the body's side, as the body carries it (`REST_HOLD.one`); a hammer or a bottle left
  // unturned stood with the back of the hand to the eye and the forearm between the eye and the tool
  if (rolled) {
    scratch.roll ??= new THREE.Quaternion()
    hand.quaternion.multiply(scratch.roll.setFromAxisAngle(scratch.zAxis, rolled))
  }
  if (flip) hand.quaternion.multiply(scratch.flip)
  hand.scale.setScalar(1)
  holder.position.set(0, 0, 0)
  hand.updateMatrixWorld(true)
  scratch.hip ??= new THREE.Vector3()
  const hip = scratch.hip
  if (right) {
    scratch.grip ??= new THREE.Vector3()
    const grip = hand.worldToLocal(right.part.localToWorld(scratch.grip.copy(right.offset)))
    hip.set(gripAt(0) - grip.x, gripAt(1) - grip.y, gripAt(2) - grip.z)
  } else hip.set(side * NO_GRIP_REAR[0], NO_GRIP_REAR[1], NO_GRIP_REAR[2] + box.min.x)
  // aimed: the gun's sight line on the line of the eye, `fromRear` along it at `distance` ahead; the holder turns model (x, y, z) to the eye's (z, y, -x)
  const k = ease(Math.max(0, Math.min(1, placement.aim)))
  if (k > 0) {
    const along = box.min.x + hold.sights.fromRear
    scratch.aimed ??= new THREE.Vector3()
    // the eye on the sight line (over the rear sight onto the front one, or through the optic), at the model's x the eye is at; a model with none measured is aimed over its top
    const sight = placement.sightLine
    const at = sight?.eye ?? along - hold.sights.distance
    const lineAtEye = sight ? sight.front.y + sight.slope * (sight.front.x - at) : box.max.y
    // the sights to one side of the bore (a launcher's, on the left of its tube) are brought over the eye's middle too: the model's z is the eye's x
    hip.lerp(scratch.aimed.set(-(sight?.front.z ?? 0), -lineAtEye, at), k)
  }
  holder.position.copy(hip).add(placement.offset)
  // a line that rises toward the rear is levelled: the muzzle comes up about the eye until the front sight is on the middle of the view
  if (k > 0 && placement.sightLine && placement.sightLine.slope > 0) {
    scratch.pitch ??= new THREE.Quaternion()
    scratch.across ??= new THREE.Vector3(1, 0, 0)
    hand.quaternion.multiply(scratch.pitch.setFromAxisAngle(scratch.across, k * Math.atan(placement.sightLine.slope)))
  }
  hand.updateMatrixWorld(true)
}

/**
 * Where the world draws a point of the first-person layer: the layer is drawn with the lens `lensFov` and the world with `worldFov`, so a point at a depth lands on the screen where the
 * world draws the point at the same depth moved toward the axis by tan(world / 2) / tan(lens / 2). The flash, the smoke and the casings, drawn by the world, start there.
 */
export function toWorldLens(camera: THREE_NS.Camera, point: THREE_NS.Vector3, worldFov: number, lensFov: number): THREE_NS.Vector3 {
  const k = Math.tan((worldFov * Math.PI) / 360) / Math.tan((lensFov * Math.PI) / 360)
  camera.updateMatrixWorld()
  camera.worldToLocal(point)
  point.x *= k
  point.y *= k
  return camera.localToWorld(point)
}

/** What `heldOnBody` needs to say how the body holds a gun. */
export type HeldOnBody = {
  readonly THREE: typeof THREE_NS
  readonly hand: THREE_NS.Object3D
  readonly holder: THREE_NS.Object3D
  /** Where the body holds the tool (`ModuleHost.holdFrame`), or the frame of a shoulder under the eye with no body. */
  readonly frame: HandPose
  /** The model's rear end along its barrel and its length, metres. */
  readonly rear: number
  readonly lengthMetres: number
  readonly parts: Pick<ModelParts, 'family' | 'carry'>
  /** The hold of the gun; with a gun in each hand, the anchor that hand holds is `right`. */
  readonly hold: HandHold | null
  readonly oneHand: boolean
  readonly mirror: boolean
}

/**
 * How the body holds a gun (`placeOnBody`), in both cameras: the third person draws it there and the first person sees it there from the eye (and eases it to the sights when aimed).
 * One gun in one hand beside another is held out as `dualGrip`; a bow by its riser; a gun at the hip or on its tripod by its rear grips.
 */
export const heldOnBody = ({ THREE, hand, holder, frame, rear, lengthMetres, parts, hold, oneHand, mirror }: HeldOnBody): BodyHoldPlacement => {
  const handgun = parts.family === 'pistol' || parts.family === 'revolver'
  if (oneHand) {
    const anchor = hold?.place ?? (mirror ? (hold?.left ?? null) : (hold?.right ?? null))
    return { THREE, hand, holder, frame, rear, lengthMetres, handgun: true, right: anchor, left: null, grip: BODY_HOLD.dualGrip, ...(mirror ? { mirror: true } : {}) }
  }
  // a left-handed player's hold (`handedHold`, `mirror`): the left hand on the grip, the right one supporting, every grip at its mirror from the left shoulder
  const working = (mirror ? hold?.left : hold?.right) ?? null
  const support = (mirror ? hold?.right : hold?.left) ?? null
  return { THREE, hand, holder, frame, rear, lengthMetres, handgun, hip: parts.carry === 'hip', mounted: parts.carry === 'mounted', right: hold?.place ?? working, left: support, ...(hold?.place ? { bow: true } : {}), ...(mirror ? { mirror: true } : {}) }
}
