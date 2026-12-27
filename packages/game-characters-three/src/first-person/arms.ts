import { ARM_POSE_SIZE, ARM_STATE_SIZE, armBlend, armForward, clipEventsBetween, sampleFirstPersonClip, strikeArmSpecOf } from '@adatechnology/game-characters'
import type { ArmChainSpec, FirstPersonClip, FirstPersonSampleChannel } from '@adatechnology/game-characters'
import { HAND_STRIKE_TRACK_VERSION, markKitOrigin } from '@adatechnology/game-contracts'
import type { HandPose, HandStrikeArm, HandStrikeTrack, HandTargets } from '@adatechnology/game-contracts'

import playerPreset from '../presets/player-avatar.json'
import preset from '../presets/first-person-arms.json'
import type { Three, THREE_NS } from '../three'
import { createFoamClusters } from '../player/body-foam'
import { createHandWater } from '../player/hand-water'
import { createFingerWrap } from '../player/finger-wrap'
import { fitGlove } from '../player/outfit-fit'
import { HAND_WRIST, createHandMesh } from './hand'
import type { HandMesh } from './hand'
import { ARM_JOINT_LIMITS, limitHandToForearm, wristAllowedForearm, wristAnglesInto, wristAnglesOf, wristReachOf } from '../joint-limits'
import { ARM_REACH, SHAFT_TURNS, WRIST_SETTLED } from '../player/arm-reach'
import { createShaftGrip, type Shaft } from '../player/shaft-grip'
import { createTwoBone, solveTwoBone, TWO_BONE_EPS } from './ik'
import type {
  FirstPersonArms,
  FirstPersonArmsOptions,
  FirstPersonArmsState,
  FirstPersonBob,
  FirstPersonColors,
  FirstPersonEvent,
  FirstPersonRig,
  RestPose,
  StanceDef,
} from './types'

const DEFAULT_BLEND = 0.18
/** Seconds the shoulder and the elbow take from where they were drawn to the arm of a blow as it starts, and back to the view's as it ends (the tool's own, `BoxFx`). */
const STRIKE_EASE = 0.16
/** A hand asked this near (m, radians) where a blow's track has it is the track's. */
const ON_TRACK = { distance: 1e-3, angle: 1e-2 } as const
const ELBOW_SEGMENTS = 8
/** An arm is stretched to this fraction of its length before the shoulder moves toward the target. */
const REACH_SLACK = 0.97
/** How many `reachShift`s the drawn shoulder may stand off the body's at most: a two-handed swing (a bat, a sledgehammer) takes it 0.72 m off, a hand left out at a table took it 1.2 m. */
const SHOULDER_LEASH = 2
/** An elbow put in the view stays this fraction inside its edges, and is pulled in this many times (each pull keeps the forearm's length). */
const ELBOW_VIEW_MARGIN = 0.86
const ELBOW_VIEW_PASSES = 4

type View = { tanV: number; tanH: number; near: number }
/** How far behind the plane of the eye (m) a hand target may go and still be reached for in the view: a held gun climbing under sustained fire brings its grip to within 5 cm of that plane (`behindEye`). */
const BEHIND_EYE = 0.1
/** The length of a sleeve's cuff, metres. */
const CUFF_LENGTH = 0.03
/**
 * How far short of the wrist joint the sleeve ends, metres: a bent hand swings the heel of its palm back past the joint, and a sleeve up to the joint is cut by it. The body's sleeve,
 * 4.6 cm across at its end, ends 1 cm short (the builder's forearm of 0.29 on a hand at 0.30); this one is 2.8 cm across and the palm reaches its wall sooner.
 */
const SLEEVE_GAP = 0.015
/** A foot is shown while a clip holds it by at least this much. */
/** How far (m) the world is probed in front of the camera, the closest a hand may come to the eye, and the gap left in front of a surface. */
const CONTACT_PROBE = 1.4
const CONTACT_MIN = 0.12
const CONTACT_MARGIN = 0.005
const CONTACT_PALM = 0.03
/** The toe of the shoe (and the corners of its sole) is this far (m) from the ankle along the shoe. */
const FOOT_LENGTH = 0.24

const FOOT_SHOWN = 0.001

/** The forearm's foam, back from the middle of the palm toward the elbow along the hand's x (wrist to knuckles), and its spread along the forearm (m). */
const FOREARM_FOAM_BACK = 0.15
const FOREARM_FOAM_SPREAD = [0.09, 0.03, 0.03] as const
/** An idle hand drops this far (m) below its rest place and is not drawn once it is out of the view; it goes at `AWAY_OUT` per second and comes back at `AWAY_IN`. */
const AWAY_DROP = 0.55
const AWAY_OUT = 7
const AWAY_IN = 20
const AWAY_HIDDEN = 0.97

/** How much of its own colour each material glows with (0..1). */
const FILL = 0.3

/** The stances of the preset: `relaxed` and `fists` are rest poses, `hold` follows the targets of the tool in the hands. */
export const FIRST_PERSON_STANCES = preset.stances as unknown as Readonly<Record<string, StanceDef>>
/** The rig of the preset: shoulders, bones, elbow pole, hips and the leg of the kick. */
// the hand is the body's: from the palm's middle back to the wrist joint as the body's hand is (`HAND_WRIST`)
export const FIRST_PERSON_RIG = { ...preset.rig, wrist: HAND_WRIST } as unknown as FirstPersonRig
export const FIRST_PERSON_BOB = preset.bob as FirstPersonBob

/** How far along a line a plane `a + b·s` (inside below zero) is crossed going out; never, for a line that does not head out through it. */
const exitAlong = (a: number, b: number): number => (b > 1e-9 ? -a / b : Infinity)

const hexOf = (value: string | number): number => (typeof value === 'string' ? Number.parseInt(value, 16) : value)
const scaleHex = (hex: number, factor: number): number => {
  const channel = (shift: number): number => Math.round(((hex >> shift) & 0xff) * factor)
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}
const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const ease = (k: number): number => k * k * (3 - 2 * k)

/** The colours of the player's preset: the skin and the shirt of the team game's player, trousers and shoes of a plain outfit. */
export const FIRST_PERSON_COLORS: FirstPersonColors = {
  skin: hexOf(playerPreset.spec.skin),
  sleeve: hexOf(playerPreset.shirtColor),
  cuff: scaleHex(hexOf(playerPreset.shirtColor), 0.72),
  trouser: 0x2d3440,
  shoe: 0x1c1a1a,
}

type Pose = { p: THREE_NS.Vector3; q: THREE_NS.Quaternion; grip: number; scale: number }

type Segment = THREE_NS.Mesh
/** The joints of an arm, in the space of the arms root (the camera's). */
type ArmJoints = { readonly shoulder: THREE_NS.Vector3; readonly elbow: THREE_NS.Vector3; readonly wrist: THREE_NS.Vector3 }
type Arm = {
  side: 'R' | 'L'
  sign: 1 | -1
  hand: HandMesh
  /** At the middle of the palm, in the space of the arms root. */
  anchor: THREE_NS.Group
  upper: Segment
  fore: Segment
  cuff: Segment
  elbow: THREE_NS.Mesh
  /** What the hand is told to do before a clip: eased from `from` to the stance or the target. */
  shown: Pose
  from: Pose
  mode: string | null
  blend: number
  /** What is drawn. */
  drawn: Pose
  /** The joints of the arm as drawn, in the space of the arms root (the camera's). */
  joints: { shoulder: THREE_NS.Vector3; elbow: THREE_NS.Vector3; wrist: THREE_NS.Vector3 }
  /** Whether a blow draws the arm, how much of the way from where it was drawn before that changed is left (1 to 0), how far round its elbow goes (radians), those joints, and the hold's the blow began from (`easeStrike`). */
  strike: { on: boolean; left: number; round: number; from: ArmJoints; rest: ArmJoints }
  /** 0 in the view, 1 dropped out of it and not drawn (`hideWhenIdle`). */
  away: number
}

const newPose = (THREE: Three): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), grip: 0, scale: 1 })
const copyPose = (to: Pose, from: Pose): Pose => {
  to.p.copy(from.p)
  to.q.copy(from.q)
  to.grip = from.grip
  to.scale = from.scale
  return to
}
const mixPose = (THREE: Three, out: Pose, a: Pose, b: Pose, k: number): Pose => {
  out.p.lerpVectors(a.p, b.p, k)
  out.q.copy(a.q).slerp(b.q, k)
  out.grip = mix(a.grip, b.grip, k)
  out.scale = mix(a.scale, b.scale, k)
  return out
}

/** The mirror image of a rotation across the plane x = 0 (M R M with M = diag(-1, 1, 1)): for a shoe, which is its own mirror image about its length. */
const mirrorRotation = (THREE: Three, q: THREE_NS.Quaternion): THREE_NS.Quaternion => {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q)
  const e = m.elements
  // column-major: element (row i, column j) is e[j * 4 + i]; the ones with exactly one of i, j equal to 0 change sign
  for (const [i, j] of [[0, 1], [0, 2], [1, 0], [2, 0]] as const) e[j * 4 + i] = -e[j * 4 + i]!
  return new THREE.Quaternion().setFromRotationMatrix(m)
}

/** The mirror image of a pose across the plane x = 0: the left hand that is the right one seen in a mirror (its frame is the right hand's with z flipped, so z is flipped back). */
const mirrorQuaternion = (THREE: Three, q: THREE_NS.Quaternion): THREE_NS.Quaternion => {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q)
  const e = m.elements
  // rows are x, y, z and columns the same, column-major: row 0 (x) flips, and column 2 (z) flips
  for (let column = 0; column < 3; column++) e[column * 4] = -e[column * 4]!
  for (let row = 0; row < 3; row++) e[8 + row] = -e[8 + row]!
  return new THREE.Quaternion().setFromRotationMatrix(m)
}

/**
 * The player's arms in first person, drawn in the space of the camera so they cannot leave the view. Each arm is a sleeve (upper arm and forearm, an elbow and a cuff) and a hand of skin (a palm,
 * four fingers of three segments and a thumb that close on a grip); the right leg (trouser and shoe) appears only while a kick holds it. The hands go where the stance puts them (`relaxed`, `fists`) or,
 * in the `hold` stance, where the tool in the hands asks (`HandTargets` of game-contracts, world space); a two-bone IK from fixed shoulders brings the sleeves to them, the elbow bending down and out. A
 * clip (`play`) moves the hands and the foot over that, by a weight that is 0 at its start and end.
 *
 * Hand frame (both hands, as `HandPose`): x from the wrist to the knuckles, y the back of the hand, z the little-finger side of a right hand; a left hand is the right one mirrored.
 */
export function createFirstPersonArms(THREE: Three, options: FirstPersonArmsOptions = {}): FirstPersonArms {
  const colors: FirstPersonColors = { ...FIRST_PERSON_COLORS, ...options.colors }
  const rig: FirstPersonRig = {
    ...FIRST_PERSON_RIG,
    ...options.rig,
    radius: { ...FIRST_PERSON_RIG.radius, ...options.rig?.radius },
    foot: options.rig?.foot ?? FIRST_PERSON_RIG.foot,
  }
  const stances: Record<string, StanceDef> = { ...FIRST_PERSON_STANCES, ...options.stances }
  const bob: FirstPersonBob = { ...FIRST_PERSON_BOB, ...options.bob }
  const blendSeconds = options.blend ?? DEFAULT_BLEND
  const clips = new Map<string, FirstPersonClip>((options.clips ?? []).map((clip) => [clip.id, clip]))

  const root = markKitOrigin(new THREE.Group(), { owner: 'game-characters-three', kind: 'person', id: 'first-person-arms' })
  root.name = 'first-person-arms'
  root.userData.viewmodel = true
  // a little of the colour glows by itself (`FILL`): the arms hang in the camera's space, where the scene's lights reach their undersides badly and a dark trouser would read as a hole
  const lit = (color: number): THREE_NS.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color, emissive: scaleHex(color, FILL) })
  const materials = {
    skin: lit(colors.skin),
    sleeve: lit(colors.sleeve),
    cuff: lit(colors.cuff),
    trouser: lit(colors.trouser),
    shoe: lit(colors.shoe),
    sole: lit(scaleHex(colors.shoe, 0.55)),
  }
  const geometries: THREE_NS.BufferGeometry[] = []
  const Y = new THREE.Vector3(0, 1, 0)

  /** A tapered cylinder along +y from y = 0 (the wide end) to y = length, 8 sides. */
  const limb = (parent: THREE_NS.Object3D, wide: number, narrow: number, length: number, material: THREE_NS.Material): Segment => {
    const geometry = new THREE.CylinderGeometry(narrow, wide, length, 8, 1)
    geometry.translate(0, length / 2, 0)
    geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.userData.length = length
    parent.add(mesh)
    return mesh
  }
  const ball = (parent: THREE_NS.Object3D, radius: number, material: THREE_NS.Material): THREE_NS.Mesh => {
    const geometry = new THREE.SphereGeometry(radius, ELBOW_SEGMENTS, 6)
    geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    parent.add(mesh)
    return mesh
  }
  const place = (segment: Segment, from: THREE_NS.Vector3, to: THREE_NS.Vector3): void => {
    const direction = new THREE.Vector3().subVectors(to, from)
    const length = direction.length()
    segment.position.copy(from)
    if (length > 1e-6) segment.quaternion.setFromUnitVectors(Y, direction.divideScalar(length))
    segment.scale.y = length / (segment.userData.length as number)
  }

  const arms: Record<'R' | 'L', Arm> = {} as Record<'R' | 'L', Arm>
  for (const side of ['R', 'L'] as const) {
    const sign = side === 'R' ? 1 : -1
    const hand = createHandMesh(THREE, materials.skin, { wrist: rig.wrist })
    const anchor = new THREE.Group()
    anchor.name = `first-person-hand-${side}`
    const mirror = new THREE.Group()
    mirror.scale.z = sign // the left hand is the right one mirrored about its z
    mirror.add(hand.root)
    anchor.add(mirror)
    root.add(anchor)
    const upper = limb(root, rig.radius.shoulder, rig.radius.elbow, rig.upper, materials.sleeve)
    const fore = limb(root, rig.radius.elbow, rig.radius.wrist, rig.fore, materials.sleeve)
    const cuff = limb(root, rig.radius.cuff, rig.radius.cuff, CUFF_LENGTH, materials.cuff)
    const elbow = ball(root, rig.radius.elbow * 1.02, materials.sleeve)
    elbow.name = `first-person-elbow-${side}`
    arms[side] = { side, sign, hand, anchor, upper, fore, cuff, elbow, shown: newPose(THREE), from: newPose(THREE), mode: null, blend: 1, drawn: newPose(THREE), joints: { shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3() }, strike: { on: false, left: 0, round: Number.NaN, from: { shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3() }, rest: { shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3() } }, away: options.hideWhenIdle ? 1 : 0 }
  }

  /** The glove model of the worn item on each hand (null takes it off): fitted to the hand in its frame, so the left hand's mirror turns it into a left glove. */
  const gloveOn: Partial<Record<'R' | 'L', THREE_NS.Object3D>> = {}
  const wearGloves = (model: THREE_NS.Object3D | null): void => {
    for (const side of ['R', 'L'] as const) {
      const hand = arms[side].hand.root
      const previous = gloveOn[side]
      if (previous) hand.remove(previous)
      delete gloveOn[side]
      if (!model) continue
      hand.updateWorldMatrix(true, true)
      const box = new THREE.Box3().setFromObject(hand).applyMatrix4(hand.matrixWorld.clone().invert())
      gloveOn[side] = fitGlove(THREE, model, box)
      hand.add(gloveOn[side]!)
    }
  }

  // foam while washing, on the hands and on the left forearm (the arm that does not hold the soap), like the body's: the body's own arms are hidden from the eye
  const foam = createFoamClusters(THREE, [
    { surface: 'hands', anchor: arms.R.anchor, centre: new THREE.Vector3(0, 0, 0) },
    { surface: 'hands', anchor: arms.L.anchor, centre: new THREE.Vector3(0, 0, 0) },
    { surface: 'arms', anchor: arms.L.anchor, centre: new THREE.Vector3(-FOREARM_FOAM_BACK, 0, 0), spread: FOREARM_FOAM_SPREAD },
  ])
  // the water caught in the cupped hands, as the body draws it on its own: the hand anchors are already the palms' middles, turned as `HandPose`
  const fingerWrap = createFingerWrap(THREE)
  const water = createHandWater(THREE, { R: { hand: arms.R.anchor }, L: { hand: arms.L.anchor } })

  // the right leg, shown only while a kick holds it: a trouser, a knee, a trouser, a shoe
  const leg = new THREE.Group()
  leg.name = 'first-person-leg'
  leg.visible = false
  root.add(leg)
  const thigh = limb(leg, 0.088, 0.068, rig.thigh, materials.trouser)
  const shin = limb(leg, 0.068, 0.05, rig.shin, materials.trouser)
  const knee = ball(leg, 0.07, materials.trouser)
  const shoe = new THREE.Group()
  const shoeBox = (sx: number, sy: number, sz: number, x: number, y: number, material: THREE_NS.Material): void => {
    const geometry = new THREE.BoxGeometry(sx, sy, sz)
    geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, 0)
    mesh.frustumCulled = false
    shoe.add(mesh)
  }
  shoeBox(0.27, 0.07, 0.1, 0.065, -0.05, materials.shoe)
  shoeBox(0.27, 0.025, 0.104, 0.065, -0.095, materials.sole)
  shoeBox(0.1, 0.05, 0.088, 0.17, -0.005, materials.shoe)
  leg.add(shoe)

  const shoulderOf = (sign: 1 | -1, out: THREE_NS.Vector3): THREE_NS.Vector3 => (sign === -1 && rig.shoulderLeft ? out.set(...rig.shoulderLeft) : out.set(rig.shoulder[0] * sign, rig.shoulder[1], rig.shoulder[2]))
  const poleOf = (sign: 1 | -1): THREE_NS.Vector3 => (sign === -1 && rig.elbowPoleLeft ? new THREE.Vector3(...rig.elbowPoleLeft) : new THREE.Vector3(rig.elbowPole[0] * sign, rig.elbowPole[1], rig.elbowPole[2]))
  /** The role of the arm being solved (`solveArmInto`): 1 the working hand's, -1 the support's. */
  let role: 1 | -1 = 1
  /** The shoulder and the elbow's pole of the arm on side `sign` as its role shapes them: in a left-handed hold each arm takes the other's, mirrored. */
  const shoulderFor = (sign: 1 | -1, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    shoulderOf(role, out)
    if (role !== sign) out.x = -out.x
    return out
  }
  const poleFor = (sign: 1 | -1): THREE_NS.Vector3 => {
    const pole = poleOf(role)
    if (role !== sign) pole.x = -pole.x
    return pole
  }
  const kneePole = new THREE.Vector3(...rig.kneePole)
  /** The shoulder-to-wrist distance past which the shoulder comes forward for an arm of `armRole`: the arm with its elbow at `reachBend` (law of cosines), else nearly straight. */
  const reachOf = (armRole: 1 | -1): number => {
    const bend = bendOf(armRole)
    if (bend === undefined) return (rig.upper + rig.fore) * REACH_SLACK
    return Math.sqrt(rig.upper * rig.upper + rig.fore * rig.fore + 2 * rig.upper * rig.fore * Math.cos(bend))
  }
  const hip = new THREE.Vector3(...rig.hip)
  /**
   * Through a blow (`HandTargets.strike`) the arms are the body's: each shoulder goes toward the body's own joint (`FirstPersonArmsState.body`, in the camera's space) by the blow's
   * weight, and the elbow loses the view's `reachBend`, so the hands reach where the body's arms do and the hit is the same in both views. At rest nothing changes.
   */
  const strikeShoulders = { weight: 0, R: new THREE.Vector3(), L: new THREE.Vector3() }
  const bendOf = (armRole: 1 | -1): number | undefined => (strikeShoulders.weight > 0 ? undefined : rig.reachBend?.[armRole === 1 ? 0 : 1])
  /** The arm's shoulder as drawn: the rig's for its role (`shoulderFor`), bobbing with the step, taken toward the body's through a blow. */
  const homeShoulderOf = (sign: 1 | -1, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    shoulderFor(sign, out).add(bobOffset)
    return strikeShoulders.weight > 0 ? out.lerp(sign === 1 ? strikeShoulders.R : strikeShoulders.L, strikeShoulders.weight) : out
  }
  /** The shaft the support hand slides on (`HandTargets.slideL`), in the camera's space, and which hand supports; inactive without one. */
  const slide = { active: false, support: 'L' as 'R' | 'L', shaft: { from: [0, 0, 0] as [number, number, number], to: [0, 0, 0] as [number, number, number], hollow: undefined as Shaft['hollow'], round: undefined as boolean | undefined } }
  const slideEnd = new THREE.Vector3()
  const slideWay: [number, number, number] = [0, 0, 0]
  let slideWayOf: 'R' | 'L' | null = null
  const readSlide = (targets: HandTargets | null): void => {
    const shaft = targets?.slideL
    slide.active = !!shaft
    if (!shaft) return
    slide.support = targets.working === 'L' ? 'R' : 'L'
    slideEnd.set(...shaft.from).sub(camPosition).applyQuaternion(camInverse).toArray(slide.shaft.from)
    slideEnd.set(...shaft.to).sub(camPosition).applyQuaternion(camInverse).toArray(slide.shaft.to)
    slide.shaft.hollow = shaft.hollow
    slide.shaft.round = shaft.round
  }
  const shaftGrip = createShaftGrip(THREE)
  const slideAsked: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  /**
   * A support grip past the arm on a two-handed tool slides along the haft to the nearest point the arm reaches, as the body's does (`ShaftGrip.slideOnShaft`): without it the 1p
   * support hand stopped short in the air, 0.14 m off the haft (first-person-trial.test.ts, R3). `wristAt` is moved with the palm. Only in a blow: out of one the shoulder comes
   * to the hand (the view's elbow, `reachShift`) and the grip is reached where it is; the view's bent reach slid a held shovel's fists 4 cm off the haft (melee-grip.test.ts).
   * A blow's arm reaches as far as it straightens (`solveTwoBone`).
   */
  const slideSupport = (arm: Arm, pose: Pose, striking: boolean): void => {
    if (!striking || !slide.active || arm.side !== slide.support) return
    pose.p.toArray(slideAsked.position)
    pose.q.toArray(slideAsked.quaternion)
    slideArm.reachable = rig.upper + rig.fore - TWO_BONE_EPS
    const slid = shaftGrip.slideOnShaft(slideAsked, slide.shaft, slideArm)
    if (slid === slideAsked) return
    wristAt.set(...slid.position).addScaledVector(fingers, -rig.wrist * pose.scale)
  }
  /** Reads the body's shoulders into the camera's space for a blow's targets (`strikeShoulders`); weight 0 without a blow or a body. */
  const readStrikeShoulders = (targets: HandTargets | null, body: FirstPersonArmsState['body']): void => {
    strikeShoulders.weight = body ? Math.max(0, Math.min(1, targets?.strike?.weight ?? 0)) : 0
    if (strikeShoulders.weight <= 0 || !body) return
    for (const side of ['R', 'L'] as const) strikeShoulders[side].copy(body.shoulder(side)).sub(camPosition).applyQuaternion(camInverse)
  }
  /**
   * A blow's working arm played from its track (`HandStrike.track`, golpe-antebraco), as the third person's body plays it: the joints at the track's time (`armBlend` of the two
   * samples about it, `armForward` on the march's chain), carried by the track's chest into the camera's space from the drawn shoulder, each bone the rig's length along the
   * chain's line, so the forearm's twist and the wrist's swing are the march's and no reach is solved for the arm. The support arm's is played the same (`HandStrikeTrack.support`).
   */
  const strikePlay = {
    track: null as HandStrikeTrack | null,
    id: -1,
    spec: { R: null, L: null } as Record<'R' | 'L', ArmChainSpec | null>,
    state: new Float64Array(ARM_STATE_SIZE),
    pose: new Float64Array(ARM_POSE_SIZE),
    chest: new THREE.Quaternion(),
    world: new THREE.Quaternion(),
    shoulder: new THREE.Vector3(),
    elbow: new THREE.Vector3(),
    wrist: new THREE.Vector3(),
    hand: new THREE.Quaternion(),
    line: new THREE.Vector3(),
  }
  const strikeArmOf = (side: 'R' | 'L', track: HandStrikeTrack): HandStrikeArm | null => (track.hand === side ? track : track.support?.hand === side ? track.support : null)
  /** The arm of the track `side` plays now, or null (no blow, a hand it does not have, another layout, a trial). */
  const strikeTrackOf = (side: 'R' | 'L'): HandStrikeArm | null => {
    const track = strikePlay.track
    if (!track || track.version !== HAND_STRIKE_TRACK_VERSION || track.count < 2) return null
    if (track.id !== strikePlay.id) {
      strikePlay.id = track.id
      for (const each of ['R', 'L'] as const) {
        const arm = strikeArmOf(each, track)
        strikePlay.spec[each] = arm ? strikeArmSpecOf(each, arm.bones, arm.reference, each !== track.hand) : null
      }
    }
    return strikePlay.spec[side] ? strikeArmOf(side, track) : null
  }
  /** The joint of `strikePlay.pose` at `at`, carried by the track's chest, in the camera's space. */
  const trackPoint = (track: HandStrikeTrack, at: number, out: THREE_NS.Vector3): THREE_NS.Vector3 =>
    out.fromArray(strikePlay.pose, at).applyQuaternion(strikePlay.world.fromArray(track.chest.quaternion)).add(strikePlay.line.fromArray(track.chest.position)).sub(camPosition).applyQuaternion(camInverse)
  /** The joints of the track's arm `marched` at its time into `shoulder`, `elbowAt`, `bone` and `out` (camera space). */
  const playStrikeInto = (marched: HandStrikeArm, pose: Pose, out: Pose): void => {
    const track = strikePlay.track!
    const spec = strikePlay.spec[marched.hand]!
    let k = 0
    while (k < track.count - 2 && track.times[k + 1]! <= track.time) k++
    const span = track.times[k + 1]! - track.times[k]!
    const between = span > 0 ? Math.max(0, Math.min(1, (track.time - track.times[k]!) / span)) : 0
    armBlend(spec, marched.shoulder, marched.states, k * ARM_STATE_SIZE, marched.states, (k + 1) * ARM_STATE_SIZE, between, strikePlay.state, 0)
    armForward(spec, marched.shoulder, strikePlay.state, 0, strikePlay.pose, 0)
    const p = strikePlay.pose
    // the chest's frame into the camera's: the world's turn of the chest, then the camera's inverse
    strikePlay.chest.fromArray(track.chest.quaternion).premultiply(camInverse)
    // the joints where the march has them, on the body the camera sees from: the blow is the body's arm, its bones and its shoulder (slid by the shoulder blade), so the hand is
    // where the tool was put for it
    trackPoint(track, 10, strikePlay.shoulder)
    trackPoint(track, 0, strikePlay.elbow)
    trackPoint(track, 3, strikePlay.wrist)
    strikePlay.hand.set(p[6]!, p[7]!, p[8]!, p[9]!).premultiply(strikePlay.chest)
    // the view's hand is held from its own wrist: the middle of the palm is the march's, a palm's length past the body's
    strikePlay.wrist.addScaledVector(strikePlay.line.set(1, 0, 0).applyQuaternion(strikePlay.hand), marched.bones.palm - rig.wrist * pose.scale)
    shoulder.copy(strikePlay.shoulder)
    elbowAt.copy(strikePlay.elbow)
    bone.joint.copy(strikePlay.elbow)
    bone.end.copy(strikePlay.wrist)
    // the hand is on the tool: where the tool is on its way between the view's rest and the blow (`BoxFx`), the march's elbow holds it there
    fingers.set(1, 0, 0).applyQuaternion(pose.q)
    wristAt.copy(pose.p).addScaledVector(fingers, -rig.wrist * pose.scale)
    if (wristAt.distanceToSquared(bone.end) < ON_TRACK.distance ** 2 && pose.q.angleTo(strikePlay.hand) < ON_TRACK.angle) {
      out.q.copy(strikePlay.hand)
      out.p.copy(bone.end).addScaledVector(fingers.set(1, 0, 0).applyQuaternion(out.q), rig.wrist * pose.scale)
      return
    }
    reachWrist(elbowAt.sub(shoulder), marched.bones.upper, strikePlay.elbow.distanceTo(strikePlay.wrist))
    elbowAt.copy(bone.joint)
  }
  /** Lays an arm of bones `upper` and `fore` from `shoulder` to `wristAt`, its elbow toward `pole`; one that does not get there comes with its shoulder. */
  const reachWrist = (pole: THREE_NS.Vector3, upper: number, fore: number): void => {
    solveTwoBone(shoulder, wristAt, upper, fore, pole, bone)
    const short = reachShort.subVectors(wristAt, bone.end)
    shoulder.add(short)
    bone.joint.add(short)
    bone.end.copy(wristAt)
  }

  const euler = new THREE.Euler(0, 0, 0, 'YZX')
  const quaternionOf = (r: readonly [number, number, number]): THREE_NS.Quaternion => new THREE.Quaternion().setFromEuler(euler.set(r[0], r[1], r[2], 'YZX'))
  const restPose = (rest: RestPose, mirror: boolean, out: Pose): Pose => {
    out.p.set(...rest.p)
    out.q.copy(quaternionOf(rest.r))
    if (mirror) {
      out.p.x = -out.p.x
      out.q.copy(mirrorQuaternion(THREE, out.q))
    }
    out.grip = rest.grip ?? 0
    out.scale = 1
    return out
  }
  const DEFAULT_REST: RestPose = { p: [0.17, -0.3, -0.3], r: [0, 1.5, 0], grip: 0.3 }
  const stanceRest = (id: string, side: 'R' | 'L', out: Pose): Pose => {
    const stance = stances[id] ?? stances.relaxed
    const right = stance?.R ?? DEFAULT_REST
    const left = stance?.L
    if (side === 'R') return restPose(right, false, out)
    return left && left !== 'mirror' ? restPose(left, false, out) : restPose(right, true, out)
  }

  const camPosition = new THREE.Vector3()
  const camQuaternion = new THREE.Quaternion()
  const camInverse = new THREE.Quaternion()
  const clamped = newPose(THREE)
  const probeAt = new THREE.Vector3()
  const probeForward = new THREE.Vector3()
  const probeFingers = new THREE.Vector3()
  /** Set each update when the host can answer where the world is in front of the camera (`contact` of the state). */
  let contact: ((origin: [number, number, number], direction: [number, number, number], maxDistance: number) => number | null) | undefined
  /**
   * Keeps a hand (or the foot) in front of the surface it would go into: the surface along the camera's forward through the hand's place, minus how far the hand reaches forward (its fingers when they point
   * ahead) and a few millimetres. The IK then bends the elbow instead of the hand entering the mesh. Never closer to the eye than `CONTACT_MIN`.
   */
  const keepOutside = (pose: Pose, reach: number): Pose => {
    if (!contact) return pose
    probeAt.set(pose.p.x, pose.p.y, 0).applyQuaternion(camQuaternion).add(camPosition)
    probeForward.set(0, 0, -1).applyQuaternion(camQuaternion)
    const distance = contact([probeAt.x, probeAt.y, probeAt.z], [probeForward.x, probeForward.y, probeForward.z], CONTACT_PROBE)
    if (distance === null) return pose
    const limit = Math.max(CONTACT_MIN, distance - reach - CONTACT_MARGIN)
    if (-pose.p.z <= limit) return pose
    copyPose(clamped, pose)
    clamped.p.z = -limit
    return clamped
  }
  /** How far a hand reaches forward of its middle: the fingers when they point ahead, else the thickness of the palm. */
  const forward = (pose: Pose, length: number): number => Math.max(CONTACT_PALM, -probeFingers.set(1, 0, 0).applyQuaternion(pose.q).z * length * pose.scale)
  const handReach = (pose: Pose): number => forward(pose, 0.085)
  const camScale = new THREE.Vector3()
  const toCamera = (target: HandPose, grip: number, scale: number, out: Pose): Pose => {
    out.p.set(...target.position).sub(camPosition).applyQuaternion(camInverse)
    out.q.set(...target.quaternion).premultiply(camInverse)
    out.grip = grip
    out.scale = scale
    return out
  }

  const listeners = new Set<(event: FirstPersonEvent) => void>()
  /** `left`: the foot is the left one; `swap`: the hands swap sides in a mirror. */
  let run: { clip: FirstPersonClip; time: number; left: boolean; swap: boolean } | null = null
  const emit = (event: FirstPersonEvent): void => {
    for (const listener of listeners) listener(event)
  }
  const fire = (clip: FirstPersonClip, from: number, to: number): void => {
    for (const event of clipEventsBetween(clip, from, to)) emit({ ...event, clip: clip.id })
  }

  let stanceId = 'relaxed'
  let phase = 0
  let swing = 0
  let sink = 0
  let first = true
  const bobOffset = new THREE.Vector3()
  const desired = newPose(THREE)
  const channelPose = newPose(THREE)
  const mixed = newPose(THREE)
  const dropped = newPose(THREE)
  // the index finger of each hand that holds a trigger (`HandTargets.fingers` for the right, `fingersL` for the left)
  const indexCurl: { R: number | undefined; L: number | undefined } = { R: undefined, L: undefined }
  // a hand that hooks a bowstring (`HandTargets.fingers.hook` for the right, `fingersL.hook` for the left): its fingers keep the hook and close on nothing else
  const hooked: { R: boolean; L: boolean } = { R: false, L: false }
  const bone = createTwoBone(THREE)
  const shoulder = new THREE.Vector3()
  const wristAt = new THREE.Vector3()
  const reachShort = new THREE.Vector3()
  const palmAt = new THREE.Vector3()
  const fingers = new THREE.Vector3()
  const towards = new THREE.Vector3()
  const forearmLine = new THREE.Vector3()
  const upperLine = new THREE.Vector3()
  const bodyShoulder = new THREE.Vector3()
  const foldAxis = new THREE.Vector3()
  const sleeveLine = new THREE.Vector3()
  const sleeveTop = new THREE.Vector3()
  const slideArm = { shoulder, wrist: wristAt, reachable: 0, steps: ARM_REACH.slideSteps }
  /** The lens of the camera the arms are drawn for, read each update (null for a camera that is not a perspective one). */
  let lens: View | null = null
  const lensOf: View = { tanV: 0, tanH: 0, near: 0 }

  /** The hand of the clip's channel, in the camera's space, as a pose. */
  /** `from`: the side the channel was written for (the other one when the hands swap); numbers written for the right hand, or the right's in a mirror, are mirrored onto the left and the other way round. */
  const fromChannel = (channel: FirstPersonSampleChannel, side: 'R' | 'L', base: Pose, out: Pose, from: 'R' | 'L' = side): Pose => {
    out.p.set(...channel.p)
    out.q.copy(quaternionOf(channel.r))
    const rightNumbers = from === 'R' || channel.mirror
    if (rightNumbers !== (side === 'R')) {
      out.p.x = -out.p.x
      out.q.copy(mirrorQuaternion(THREE, out.q))
    }
    out.grip = channel.grip ?? base.grip
    out.scale = base.scale
    return out
  }

  /** Where the elbow goes when it is put in the view (`elbowView`); the shoulder follows it, out of the view. */
  const elbowAt = new THREE.Vector3()
  const viewOf = (camera: THREE_NS.Object3D): View | null => {
    const lens = camera as THREE_NS.PerspectiveCamera
    if (!lens.isPerspectiveCamera) return null
    const tanV = Math.tan((lens.fov * Math.PI) / 360)
    return { tanV, tanH: tanV * lens.aspect, near: lens.near }
  }
  /** Sets `elbowAt` a forearm from the wrist along `elbowView`, pulled inside the view, and `shoulder` an upper arm behind it toward the body's shoulder; false when the rig has no `elbowView`. */
  const placeElbowInView = (sign: 1 | -1, view: View): boolean => {
    const way = rig.elbowView?.[role === 1 ? 0 : 1]
    if (!way) return false
    elbowAt.set(role === sign ? way[0] : -way[0], way[1], way[2]).setLength(rig.fore).add(wristAt)
    for (let pass = 0; pass < ELBOW_VIEW_PASSES; pass++) {
      const depth = Math.max(0.05, -elbowAt.z)
      const high = view.tanV * ELBOW_VIEW_MARGIN * depth
      const wide = view.tanH * ELBOW_VIEW_MARGIN * depth
      elbowAt.y = Math.max(elbowAt.y, -high)
      elbowAt.x = Math.min(wide, Math.max(-wide, elbowAt.x))
      elbowAt.sub(wristAt).setLength(rig.fore).add(wristAt)
    }
    shoulder.sub(elbowAt).setLength(rig.upper).add(elbowAt)
    return true
  }
  const swivel = { pole: new THREE.Vector3(), base: new THREE.Vector3(), axis: new THREE.Vector3(), angles: { flexion: 0, deviation: 0 } }
  const swivelWrist: { forearm: THREE_NS.Vector3; hand: THREE_NS.Quaternion; side: 'R' | 'L' } = { forearm: forearmLine, hand: new THREE.Quaternion(), side: 'R' }
  /** How far outside the wrist's range the hand of `pose` is with the elbow turned `turn` about the shoulder-to-wrist line (0 inside), plus the turn's cost: `bone` is left so. */
  const swivelError = (turn: number): number => {
    swivel.pole.copy(swivel.base).applyAxisAngle(swivel.axis, turn)
    solveTwoBone(shoulder, wristAt, rig.upper, rig.fore, swivel.pole, bone)
    forearmLine.subVectors(bone.end, bone.joint)
    const reach = wristReachOf(wristAnglesInto(THREE, swivelWrist, swivel.angles))
    return Math.max(0, reach - 1) + ARM_REACH.swivelCost * Math.abs(turn)
  }
  /**
   * In a blow the elbow goes round the line from the shoulder to the wrist to where the wrist keeps the hand's turn, as the body's arm does (`ArmReach`, the same search and range):
   * with its pole fixed the hand was turned back into the wrist's range and the palm landed up to 14 mm off a grip the arm reaches (arm-shell.test.ts, R2). Searched afresh
   * each time (no swivel kept from the last frame), so a trial is the drawing.
   */
  const swivelForWrist = (arm: Arm, pose: Pose): void => {
    swivel.base.copy(poleFor(arm.sign))
    swivel.axis.subVectors(wristAt, shoulder).normalize()
    swivelWrist.hand.copy(pose.q)
    swivelWrist.side = arm.side
    let best = 0
    let bestError = swivelError(best)
    // the whole range at the first step, then halving about the best: a search down from the pole's side alone stopped in a hollow 1.7 mm off
    for (let turn = -ARM_REACH.elbowSwivel; turn <= ARM_REACH.elbowSwivel; turn += ARM_REACH.swivelStep) {
      const error = swivelError(turn)
      if (error < bestError - 1e-9) {
        bestError = error
        best = turn
      }
    }
    for (let step = ARM_REACH.swivelStep / 2; step >= ARM_REACH.swivelStepMin; step /= 2) {
      const from = best
      for (let sign = -1; sign <= 1; sign += 2) {
        const turn = from + sign * step
        if (Math.abs(turn) > ARM_REACH.elbowSwivel) continue
        const error = swivelError(turn)
        if (error < bestError - 1e-9) {
          bestError = error
          best = turn
        }
      }
    }
    swivelError(best)
  }
  /**
   * Solves the arm for a hand pose (camera space): `shoulder`, `elbowAt` and `bone` are left as the arm will be drawn, and `out` the hand where it lands (short of `pose` out of reach,
   * turned back into the wrist's range). Draws nothing: `drawArm` draws what this solves, `trial` only reads it. `armRole`: 1 for the working hand's arm, -1 for the support's (the
   * right and the left of a right-handed hold); the elbow is shaped by the role, the shoulder stays on its side.
   */
  const solveArmOnce = (arm: Arm, pose: Pose, view: View | null, out: Pose, armRole: 1 | -1): Pose => {
    // through a blow the arm is the body's own (its shoulder the body's, its elbow swivelled for the wrist as the body's is): its side's shoulder and pole, as the third person has
    // them, whatever hand works the tool. The roles shape the view's arms of a held tool (a left-handed bow's working elbow out to the left)
    role = strikeShoulders.weight > 0 ? arm.sign : armRole
    copyPose(out, pose)
    const scale = pose.scale
    // the wrist is where the forearm ends: behind the palm along the fingers
    fingers.set(1, 0, 0).applyQuaternion(pose.q)
    wristAt.copy(pose.p).addScaledVector(fingers, -rig.wrist * scale)
    homeShoulderOf(arm.sign, shoulder)
    // a blow is the body's arm thrown out: its elbow is not brought into the view and its shoulder stays the body's
    const striking = strikeShoulders.weight > 0
    slideSupport(arm, pose, striking)
    const inView = view !== null && !striking && placeElbowInView(arm.sign, view)
    if (!inView) {
      // an arm that cannot reach brings its shoulder forward, toward the hand, up to `reachShift`: the shoulders are never on screen, so a weapon held out at the length of a rifle stays in the
      // hands, with the elbow still bent by `reachBend`
      const excess = shoulder.distanceTo(wristAt) - reachOf(role)
      if (excess > 0 && rig.reachShift > 0 && !striking) shoulder.addScaledVector(towards.subVectors(wristAt, shoulder).normalize(), Math.min(excess, rig.reachShift))
      if (striking) swivelForWrist(arm, pose)
      else solveTwoBone(shoulder, wristAt, rig.upper, rig.fore, poleFor(arm.sign), bone)
      elbowAt.copy(bone.joint)
    }
    // the forearm comes to the hand from where the wrist lets it (the hand's own line, bent at most as far as a wrist bends), the elbow a forearm's length behind the wrist and the
    // shoulder, never on screen, following the elbow: the elbow the view or the pole asked for is only the side the forearm leans to
    const aligned = wristReachOf(wristAnglesOf(THREE, { forearm: forearmLine.subVectors(wristAt, elbowAt), hand: pose.q, side: arm.side })) > 1
    if (aligned) alignForearmToHand(arm, pose)
    if (aligned || inView) {
      if (striking) homeShoulderOf(arm.sign, shoulder)
      else keepShoulderOnBody(arm.sign)
      solveTwoBone(shoulder, wristAt, rig.upper, rig.fore, towards.copy(elbowAt).sub(shoulder).add(elbowAt).sub(wristAt), bone)
    }
    limitHandToForearm(THREE, { forearm: forearmLine.subVectors(bone.end, bone.joint), hand: pose.q, side: arm.side }, out.q)
    fingers.set(1, 0, 0).applyQuaternion(out.q)
    out.p.copy(bone.end).addScaledVector(fingers, rig.wrist * scale)
    return out
  }
  const onShaft = newPose(THREE)
  const shaftAsked: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  /** `onShaft` turned in place on the shaft it closes round, by the turn its arm still leaves (`kept`). */
  const turnOnShaft = (kept: THREE_NS.Quaternion): void => {
    onShaft.p.toArray(shaftAsked.position)
    onShaft.q.toArray(shaftAsked.quaternion)
    const turned = shaftGrip.turnedOnShaft(shaftAsked, kept, slide.shaft)
    onShaft.p.fromArray(turned.position)
    onShaft.q.fromArray(turned.quaternion)
  }
  /**
   * The arm for a hand pose, and in a blow the support hand its wrist turned back reached again, as the body's arm does (`ArmReach`): a round shaft spins in the fist, any other is
   * held with the turn the wrist has. Solved once, the hand turned back about its wrist and the fist stood up to 4.5 cm off the haft through the recovery (melee-hands-first.test.ts).
   */
  const solveArmInto = (arm: Arm, pose: Pose, view: View | null, out: Pose, armRole: 1 | -1): Pose => {
    // an arm of a blow's track is that track's: nothing is solved for it
    const marched = strikeTrackOf(arm.side)
    if (marched) {
      copyPose(out, pose)
      playStrikeInto(marched, pose, out)
      return out
    }
    solveArmOnce(arm, pose, view, out, armRole)
    if (strikeShoulders.weight <= 0 || !slide.active || arm.side !== slide.support || out.q.angleTo(pose.q) < WRIST_SETTLED) return out
    copyPose(onShaft, pose)
    pose.p.toArray(shaftAsked.position)
    pose.q.toArray(shaftAsked.quaternion)
    if (slide.shaft.round && shaftGrip.isAcrossFist(shaftAsked, slide.shaft)) {
      for (let turns = 0; turns < SHAFT_TURNS; turns++) {
        turnOnShaft(out.q)
        solveArmOnce(arm, onShaft, view, out, armRole)
        if (out.q.angleTo(onShaft.q) < WRIST_SETTLED) return out
      }
    }
    onShaft.q.copy(out.q)
    return solveArmOnce(arm, onShaft, view, out, armRole)
  }
  // the body the last update was given, for a trial between updates
  let strikeBody: FirstPersonArmsState['body']
  // what `trial` asks and finds, written in place
  const trialAsked = newPose(THREE)
  const shells = { R: { near: 0, far: 0 }, L: { near: 0, far: 0 } }
  const trialLanded = newPose(THREE)
  const trialAt = new THREE.Vector3()
  const trialTurn = new THREE.Quaternion()
  const trialPoses: Record<'R' | 'L', HandPose> = { R: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }, L: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } }
  const drawArm = (arm: Arm, pose: Pose, view: View | null, armRole: 1 | -1, dt: number): void => {
    solveArmInto(arm, pose, view, arm.drawn, armRole)
    easeStrike(arm, dt)
    finishArm(arm, pose)
  }
  const eased = { line: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), here: { shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3() } }
  /**
   * A blow's arm hangs from the body's shoulder and goes round on its own elbow, the view's from a shoulder put where the view frames it: taken from the one to the other in the
   * frame the blow began or ended, the elbow went 30 cm with the hand still. The shoulder and the elbow go over `STRIKE_EASE` from where they were drawn last, into the blow's arm
   * and out of it to the hold it began from (`strike.rest`: the view's own answer jumps about for the tool's poses on the way back); the hand is on the tool on every frame.
   * The elbow goes round the line from the shoulder to the wrist at one pace: taken straight across it, it went over to the other side in two frames.
   */
  const easeStrike = (arm: Arm, dt: number): void => {
    const striking = strikeShoulders.weight > 0
    const { joints, strike } = arm
    if (striking !== strike.on) {
      if (striking && strike.left <= 0) copyJoints(joints, strike.rest)
      strike.on = striking
      strike.left = first ? 0 : 1
      strike.round = Number.NaN
      copyJoints(joints, strike.from)
    }
    if (strike.left <= 0) return
    strike.left = Math.max(0, strike.left - dt / STRIKE_EASE)
    const share = ease(1 - strike.left)
    const { line, from, to, side, here } = eased
    here.shoulder.copy(shoulder)
    here.elbow.copy(bone.joint)
    here.wrist.copy(bone.end)
    const toward = striking ? here : strike.rest
    wristAt.copy(bone.end)
    shoulder.lerpVectors(strike.from.shoulder, toward.shoulder, share)
    line.subVectors(wristAt, shoulder).normalize()
    from.subVectors(strike.from.elbow, strike.from.shoulder)
    from.addScaledVector(line, -from.dot(line)).normalize()
    to.subVectors(toward.elbow, toward.shoulder)
    to.addScaledVector(line, -to.dot(line)).normalize()
    let round = Math.atan2(side.crossVectors(from, to).dot(line), from.dot(to))
    // near half a turn either way is as short: the one it set out on
    if (!Number.isNaN(strike.round)) round += 2 * Math.PI * Math.round((strike.round - round) / (2 * Math.PI))
    strike.round = round
    const mixed = (one: THREE_NS.Vector3, other: THREE_NS.Vector3, one2: THREE_NS.Vector3, other2: THREE_NS.Vector3): number => one.distanceTo(other) + (one2.distanceTo(other2) - one.distanceTo(other)) * share
    reachWrist(from.applyAxisAngle(line, round * share), mixed(strike.from.shoulder, strike.from.elbow, toward.shoulder, toward.elbow), mixed(strike.from.elbow, strike.from.wrist, toward.elbow, toward.wrist))
  }
  const copyJoints = (from: ArmJoints, to: ArmJoints): void => {
    to.shoulder.copy(from.shoulder)
    to.elbow.copy(from.elbow)
    to.wrist.copy(from.wrist)
  }

  /** Keeps the drawn shoulder within `SHOULDER_LEASH` reach shifts of the body's: an elbow placed for a hand far out (a table, the ground) never drags the shoulder off the body, the hand stops short instead. */
  const keepShoulderOnBody = (sign: 1 | -1): void => {
    homeShoulderOf(sign, bodyShoulder)
    const away = shoulder.distanceTo(bodyShoulder)
    const most = rig.reachShift * SHOULDER_LEASH
    if (away > most) shoulder.sub(bodyShoulder).multiplyScalar(most / away).add(bodyShoulder)
  }

  /** Puts `elbowAt` a forearm behind the wrist on the nearest line the wrist allows, and `shoulder` an upper arm from it toward the body's shoulder, the elbow folding no more than an elbow does. */
  const alignForearmToHand = (arm: Arm, pose: Pose): void => {
    wristAllowedForearm(THREE, { forearm: forearmLine.subVectors(wristAt, elbowAt), hand: pose.q, side: arm.side }, forearmLine)
    elbowAt.copy(wristAt).addScaledVector(forearmLine, -rig.fore)
    homeShoulderOf(arm.sign, bodyShoulder)
    upperLine.subVectors(elbowAt, bodyShoulder).normalize()
    // the elbow folds at least as the rig's `reachBend` (a held tool is never at the end of a straight arm) and at most as an elbow does: the upper arm turns, in the plane of the
    // two, away from or toward the forearm's line
    const fold = upperLine.angleTo(forearmLine)
    const least = Math.min(bendOf(role) ?? 0, ARM_JOINT_LIMITS.elbowFlexion)
    const wanted = Math.min(ARM_JOINT_LIMITS.elbowFlexion, Math.max(least, fold))
    if (wanted !== fold) {
      foldAxis.crossVectors(upperLine, forearmLine)
      if (foldAxis.lengthSq() < 1e-10) foldAxis.set(arm.sign, 0, 0).cross(forearmLine)
      upperLine.applyAxisAngle(foldAxis.normalize(), fold - wanted)
    }
    shoulder.copy(elbowAt).addScaledVector(upperLine, -rig.upper)
  }

  /**
   * Where the upper sleeve starts: the shoulder, or, when the shoulder has come into the view (brought toward a far hand, or behind a forearm laid along the hand), the point
   * past it on the upper arm's line where the line leaves the view, its own thickness further. The sleeve then runs out of the view as the arm runs on to the body, never ending
   * on screen in its cut. The view's planes go through the eye (camera space, looking down -z); a line from inside leaves it at the nearest plane it heads out through.
   */
  const sleeveTopOf = (elbow: THREE_NS.Vector3, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    out.copy(shoulder)
    if (!lens) return out
    sleeveLine.subVectors(shoulder, elbow)
    const length = sleeveLine.length()
    if (length < 1e-6) return out
    sleeveLine.divideScalar(length)
    const { x, y, z } = shoulder
    const { x: dx, y: dy, z: dz } = sleeveLine
    const { near, tanH, tanV } = lens
    // each plane as a + b·s along the line, inside below zero: the near plane, then right, left, top and bottom
    if (z + near >= 0 || x + tanH * z >= 0 || -x + tanH * z >= 0 || y + tanV * z >= 0 || -y + tanV * z >= 0) return out
    const leave = Math.min(exitAlong(z + near, dz), exitAlong(x + tanH * z, dx + tanH * dz), exitAlong(-x + tanH * z, -dx + tanH * dz), exitAlong(y + tanV * z, dy + tanV * dz), exitAlong(-y + tanV * z, -dy + tanV * dz))
    return Number.isFinite(leave) ? out.addScaledVector(sleeveLine, leave + rig.radius.shoulder) : out
  }

  /** Puts the hand on the end of the forearm (out of reach, short of the target) and the sleeve on the bones `bone` holds; the hand turns back into the wrist's range where the forearm could not follow it. */
  const finishArm = (arm: Arm, pose: Pose): void => {
    const scale = pose.scale
    palmAt.copy(arm.drawn.p)
    arm.anchor.position.copy(palmAt)
    arm.anchor.quaternion.copy(arm.drawn.q)
    arm.anchor.scale.setScalar(scale)
    arm.hand.setGrip(pose.grip)
    arm.hand.setIndex(indexCurl[arm.side])
    if (hooked[arm.side]) arm.hand.setHook()
    arm.joints.shoulder.copy(shoulder)
    arm.joints.elbow.copy(bone.joint)
    arm.joints.wrist.copy(bone.end)
    place(arm.upper, sleeveTopOf(bone.joint, sleeveTop), bone.joint)
    // the sleeve (forearm and cuff) ends `SLEEVE_GAP` short of the wrist joint: the hand bends at the joint, and its heel swings back past it
    const toWrist = new THREE.Vector3().subVectors(bone.end, bone.joint).normalize()
    const sleeveEnd = new THREE.Vector3().copy(bone.end).addScaledVector(toWrist, -SLEEVE_GAP * pose.scale)
    place(arm.fore, bone.joint, sleeveEnd)
    arm.elbow.position.copy(bone.joint)
    place(arm.cuff, new THREE.Vector3().copy(sleeveEnd).addScaledVector(toWrist, -CUFF_LENGTH), sleeveEnd)
  }

  const footPose = newPose(THREE)
  const footRest = newPose(THREE)
  const ankle = new THREE.Vector3()
  const hipMirrored = new THREE.Vector3(-hip.x, hip.y, hip.z)
  const kneePoleMirrored = new THREE.Vector3(-kneePole.x, kneePole.y, kneePole.z)
  const drawLeg = (pose: Pose, left: boolean): void => {
    const origin = left ? hipMirrored : hip
    solveTwoBone(origin, pose.p, rig.thigh, rig.shin, left ? kneePoleMirrored : kneePole, bone)
    ankle.copy(bone.end)
    place(thigh, origin, bone.joint)
    place(shin, bone.joint, ankle)
    knee.position.copy(bone.joint)
    shoe.position.copy(ankle)
    shoe.quaternion.copy(pose.q)
  }

  /** A hand target further behind the plane of the eye than `BEHIND_EYE` (camera space, the view looks down -z): it has left the view. */
  const behindEye = (pose: Pose): boolean => pose.p.z > BEHIND_EYE
  /** Whether a hand's target is reached for: in front of the eye, or anywhere while it holds a tool in a blow (the hand does not let go of the haft where the eye cannot see it). */
  const reachedFor = (pose: Pose): boolean => !behindEye(pose) || strikeShoulders.weight > 0
  const modeOf = (key: string, arm: Arm): void => {
    if (arm.mode === key) return
    copyPose(arm.from, arm.shown)
    arm.mode = key
    arm.blend = first ? 1 : 0
  }

  return {
    root,
    get playing() {
      return run ? run.clip.id : null
    },
    get stance() {
      return stanceId
    },
    play(id, options) {
      const clip = clips.get(id)
      if (!clip) return false
      run = { clip, time: 0, left: options?.leg === 'left', swap: options?.hand === 'left' }
      fire(clip, -1e-9, 0) // the events at t = 0 fire as the clip starts
      return true
    },
    stop() {
      run = null
    },
    dress(worn) {
      if (worn.gloves !== undefined) wearGloves(worn.gloves)
      const tint = (material: THREE_NS.MeshLambertMaterial, color: number): void => {
        material.color.setHex(color)
        material.emissive.setHex(scaleHex(color, FILL))
      }
      const pick = (value: number | null | undefined, base: number): number | undefined => (value === null ? base : value)
      const skin = pick(worn.skin, colors.skin)
      const sleeve = pick(worn.sleeve, colors.sleeve)
      const cuff = pick(worn.cuff, colors.cuff)
      const trouser = pick(worn.trouser, colors.trouser)
      const shoe = pick(worn.shoe, colors.shoe)
      if (skin !== undefined) tint(materials.skin, skin)
      if (sleeve !== undefined) tint(materials.sleeve, sleeve)
      if (cuff !== undefined) tint(materials.cuff, cuff)
      if (trouser !== undefined) tint(materials.trouser, trouser)
      if (shoe !== undefined) {
        tint(materials.shoe, shoe)
        tint(materials.sole, scaleHex(shoe, 0.55))
      }
    },
    update(dt, state) {
      const { camera } = state
      foam.update(state.foam)
      water.update(state.targets?.water)
      contact = state.contact
      camera.updateWorldMatrix(true, false)
      camera.matrixWorld.decompose(camPosition, camQuaternion, camScale)
      camInverse.copy(camQuaternion).invert()
      const perspective = camera as THREE_NS.PerspectiveCamera
      lens = perspective.isPerspectiveCamera ? Object.assign(lensOf, { tanV: Math.tan((perspective.fov * Math.PI) / 360), near: perspective.near }) : null
      if (lens) lens.tanH = lens.tanV * perspective.aspect
      root.position.copy(camPosition)
      root.quaternion.copy(camQuaternion)
      root.updateMatrixWorld(true)

      // walk bob: the shoulders (and the hands at rest) sway and rise with the stride, more when running, less when still; crouching sinks them
      const speed = state.speed ?? 0
      const target = Math.min(1, speed / bob.fullSpeed) * (state.running ? bob.run : 1)
      swing += (target - swing) * Math.min(1, dt * 8)
      phase += dt * speed * bob.frequency
      sink += ((state.crouch ? 1 : 0) - sink) * Math.min(1, dt * 8)
      bobOffset.set(Math.sin(phase) * bob.x * swing, Math.sin(phase * 2) * bob.y * swing - bob.crouch * sink, 0)

      stanceId = state.stance ?? 'relaxed'
      const stance = stances[stanceId] ?? stances.relaxed
      const targets = state.targets ?? null
      strikeBody = state.body
      readStrikeShoulders(targets, strikeBody)
      strikePlay.track = targets?.strike?.track ?? null
      readSlide(targets)
      // the way of the shaft the support hand slides along, world, for its wrap (`grasp`): only in a blow, where it slides (`slideSupport`)
      if (targets?.slideL && strikeShoulders.weight > 0) {
        for (let i = 0; i < 3; i++) slideWay[i] = targets.slideL.to[i]! - targets.slideL.from[i]!
        slideWayOf = targets.working === 'L' ? 'R' : 'L'
      } else slideWayOf = null

      // where the clip is now
      if (run) {
        const from = run.time
        run.time += dt
        fire(run.clip, from, Math.min(run.time, run.clip.duration))
      }
      const sample = run ? sampleFirstPersonClip(run.clip, Math.min(run.time, run.clip.duration)) : null

      for (const side of ['R', 'L'] as const) {
        const arm = arms[side]
        const target = targets?.[side]
        let mode: string
        if (stance?.follow && target && reachedFor(toCamera(target, (side === 'L' ? targets?.gripL : undefined) ?? targets?.grip ?? 1, targets?.scale ?? 1, desired))) {
          mode = 'target'
        } else if (stance?.follow && target) {
          // a hand that goes behind the eye (to a pouch on the hip, a quiver at the back) leaves the view: the arm is not drawn reaching where the view never sees, from shoulders put
          // where the view frames them, which would fold it double; it hangs at rest until the hand comes back in front
          mode = 'rest:relaxed'
          stanceRest('relaxed', side, desired)
          desired.p.add(bobOffset)
        } else {
          mode = `rest:${stance?.follow ? (stance.fallback ?? 'relaxed') : stanceId}`
          stanceRest(stance?.follow ? (stance.fallback ?? 'relaxed') : stanceId, side, desired)
          desired.p.add(bobOffset)
        }
        modeOf(mode, arm)
        indexCurl[side] = mode === 'target' ? (side === 'R' ? targets?.fingers?.index : targets?.fingersL?.index) : undefined
        hooked[side] = mode === 'target' && (side === 'R' ? targets?.fingers?.hook : targets?.fingersL?.hook) === true
        arm.blend = blendSeconds <= 0 ? 1 : Math.min(1, arm.blend + dt / blendSeconds)
        if (arm.blend >= 1) copyPose(arm.shown, desired)
        else mixPose(THREE, arm.shown, arm.from, desired, ease(arm.blend))
        const from = run?.swap ? (side === 'R' ? 'L' : 'R') : side
        const channel = sample?.[from]
        let pose: Pose
        if (channel && channel.w > 0) {
          fromChannel(channel, side, arm.shown, channelPose, from)
          mixPose(THREE, mixed, arm.shown, channelPose, channel.w)
          pose = mode === 'target' ? mixed : keepOutside(mixed, handReach(mixed))
        } else pose = mode === 'target' ? arm.shown : keepOutside(arm.shown, handReach(arm.shown))
        // nothing to do with the hands (walking, standing): they drop out of the view and are not drawn, as a person's hands do not hang in front of their eyes
        const idle = options.hideWhenIdle === true && mode === 'rest:relaxed' && !(channel && channel.w > 0)
        arm.away = options.hideWhenIdle ? Math.min(1, Math.max(0, arm.away + ((idle ? 1 : 0) - arm.away) * Math.min(1, dt * (idle ? AWAY_OUT : AWAY_IN)))) : 0
        if (arm.away > 0) {
          copyPose(dropped, pose)
          dropped.p.y -= AWAY_DROP * ease(arm.away)
          pose = dropped
        }
        // a left-handed hold (`HandTargets.working` 'L') gives the left arm the working elbow, out to its side in the view, and the right the support's under the tool: with the
        // elbows kept by side, a left hand drawing a bow to the face swung its elbow in, down across the view, and the sleeve hid half of it
        drawArm(arm, pose, mode === 'target' && targets?.elbows !== 'body' ? viewOf(state.camera) : null, mode === 'target' && targets?.working === 'L' ? (-arm.sign as 1 | -1) : arm.sign, dt)
        const shown = arm.away < AWAY_HIDDEN
        for (const part of [arm.anchor, arm.upper, arm.fore, arm.cuff, arm.elbow]) part.visible = shown
      }

      // the leg of a kick
      const foot = sample?.F
      leg.visible = !!foot && foot.w > FOOT_SHOWN
      if (foot && leg.visible) {
        restPose(rig.foot, false, footRest)
        fromChannel(foot, 'R', footRest, footPose)
        mixPose(THREE, mixed, footRest, footPose, foot.w)
        copyPose(footPose, mixed)
        // the left leg is the right one in a mirror
        if (run?.left) {
          footPose.p.x = -footPose.p.x
          footPose.q.copy(mirrorRotation(THREE, footPose.q))
        }
        drawLeg(contact ? keepOutside(footPose, forward(footPose, FOOT_LENGTH)) : footPose, run?.left ?? false)
      }
      if (run && run.time >= run.clip.duration) run = null
      first = false
    },
    on(_type, listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    shell(side) {
      // the two bones fold to their difference and stretch to their sum (`solveTwoBone`), the palm a wrist's length further along the fingers
      const out = shells[side]
      out.near = Math.abs(rig.upper - rig.fore) + TWO_BONE_EPS + rig.wrist
      out.far = rig.upper + rig.fore - TWO_BONE_EPS + rig.wrist
      return out
    },
    joints(side) {
      const { shoulder, elbow, wrist } = arms[side].joints
      return { shoulder: shoulder.clone(), elbow: elbow.clone(), wrist: wrist.clone() }
    },
    grasp(side, held) {
      const arm = arms[side]
      if (!held || run || hooked[side]) return
      arm.anchor.updateWorldMatrix(true, true)
      fingerWrap.wrap(arm.hand.wrap, held, arm.drawn.grip, slideWayOf === side ? slideWay : null)
    },
    trial(targets, camera, body) {
      camera.updateWorldMatrix(true, false)
      camera.matrixWorld.decompose(camPosition, camQuaternion, camScale)
      camInverse.copy(camQuaternion).invert()
      readStrikeShoulders(targets, body ?? strikeBody)
      strikePlay.track = null
      readSlide(targets)
      const view = targets.elbows !== 'body' ? viewOf(camera) : null
      for (const side of ['R', 'L'] as const) {
        const arm = arms[side]
        const target = targets[side]
        const asked = target ? toCamera(target, 1, targets.scale ?? 1, trialAsked) : null
        const landed = asked && reachedFor(asked) ? solveArmInto(arm, asked, view, trialLanded, targets.working === 'L' ? (-arm.sign as 1 | -1) : arm.sign) : arm.drawn
        const out = trialPoses[side]
        trialAt.copy(landed.p).applyQuaternion(camQuaternion).add(camPosition)
        trialTurn.copy(camQuaternion).multiply(landed.q)
        out.position[0] = trialAt.x
        out.position[1] = trialAt.y
        out.position[2] = trialAt.z
        trialTurn.toArray(out.quaternion)
      }
      return trialPoses
    },
    handPose(side) {
      const pose = arms[side].drawn
      return { position: pose.p.clone(), quaternion: pose.q.clone(), grip: pose.grip }
    },
    foam: () => foam.shown(),
    water: () => water.shown(),
    dispose() {
      run = null
      listeners.clear()
      foam.dispose()
      water.dispose()
      for (const arm of Object.values(arms)) arm.hand.dispose()
      for (const geometry of geometries) geometry.dispose()
      for (const material of Object.values(materials)) material.dispose()
      root.removeFromParent()
    },
  }
}
