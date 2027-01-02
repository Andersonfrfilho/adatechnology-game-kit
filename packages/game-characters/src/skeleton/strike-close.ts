import type { Side } from './joints'
import { bodyShellOf, depthIn } from './interaction/shell'
import type { BodyShell } from './interaction/shell'
import { createReachSolver } from './interaction/reach'
import type { ReachSolver } from './interaction/reach'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'
import { STRIKE_AIM_CONE, STRIKE_AIM_CONE_ACROSS, aimInConeOf, createStrikeArm } from './strike-arm'
import type { StrikeArm, StrikeShort } from './strike-arm'

/**
 * Blows thrown from too near (owner, 2026-12-22: "se eu chego muito perto o soco atravessa, em vez de ser golpes curtos"). Two parts, for any body that fights:
 * - the short blow: how much of its clip's extension a blow has room for (`strikeRoomOf`) says how short it is thrown (`shortShareOf`: 0 the clip's own arc, 1 the arc shrunk whole between the
 *   guard and the target, elbow bent) and what it keeps of its force (`shortForceOf`); both go smoothly with the distance, and a blow short by nature (a hook, an uppercut) is as long as its clip;
 * - the clearance of the arms (`createArmClearance`): the whole arm and the closed hand stay out of the head and trunk of the bodies near, of their arms, and of the body's own other arm; a hand
 *   asked past a surface stops on it, on the way back to its own shoulder, and the elbow bends.
 */
export type CloseStrikeConfig = {
  /** The room a blow has, as a share of its clip's own extension (shoulder to knuckles at the contact), where it starts being thrown short, and where it is all short. */
  readonly shortFrom: number
  readonly shortFull: number
  /** The share of its force a blow keeps with no room at all; the force goes from it to the whole as the room goes from 0 to `shortFrom`. */
  readonly shortForce: number
  /** The way a short blow's fist has to its target at least (metres): with less, it is drawn back first (`StrikeShort.load`). */
  readonly shortLoad: number
  /** How much the arm that is not striking folds at most (0 to 1) to keep out of the arms of another body: they move and give, so it is drawn aside, not stopped as by a wall. */
  readonly armFold: number
  /** Bodies whose places are farther than this many arm's lengths are not looked at. */
  readonly nearArms: number
  /** The least room a blow is thrown with: a target nearer than that to the shoulder (a guard against it) is pushed past, the clip's way, and what stands in it stops the arm. */
  readonly shortLeast: number
  /** How far the trunk keeps a short blow's shoulder back, drawn back and at the contact (degrees): the turn between the two is what drives it; and how fast it turns (degrees a second). */
  readonly shortTurnBack: number
  readonly shortTurnHit: number
  readonly shortTurnRate: number
  /** The fastest a hand goes as it is drawn (metres a second, the body's frame): the fastest fist of the clips alone (the cross, 7.6 on the average man). It holds whatever moves the hand: drawn back and folded out of what it entered, an aim that changes, the arm that gives way changing. */
  readonly handSpeed: number
  /** How fast a folded arm is let go (its whole fold is 1; a second): the hand does not jump back; and the arm that strikes: held back on its way (an uppercut rising along the chest), it is on its target by the contact. */
  readonly unfoldRate: number
  readonly strikeUnfoldRate: number
}

export const CLOSE_STRIKE_DEFAULTS: CloseStrikeConfig = { shortFrom: 0.95, shortFull: 0.7, shortForce: 0.4, shortLoad: 0.16, shortLeast: 0.45, shortTurnBack: 40, shortTurnHit: 20, shortTurnRate: 500, handSpeed: 8, unfoldRate: 2, strikeUnfoldRate: 8, armFold: 0.5, nearArms: 1.8 }

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))
const smoothstep = (x: number): number => x * x * (3 - 2 * x)

/** How far `aim` is from the blow's `shoulder` as a share of how far its clip takes the knuckles from it at the contact (all in the body's frame as it stands). */
export const strikeRoomOf = (aim: ArrayLike<number>, fist: { readonly shoulder: ArrayLike<number>; readonly knuckle: ArrayLike<number> }): number => {
  const { shoulder: s, knuckle: k } = fist
  return Math.hypot(aim[0]! - s[0]!, aim[1]! - s[1]!, aim[2]! - s[2]!) / Math.max(1e-6, Math.hypot(k[0]! - s[0]!, k[1]! - s[1]!, k[2]! - s[2]!))
}
/** How short a blow with `room` (`strikeRoomOf`) is thrown: 0 its clip's arc, 1 the arc shrunk whole. */
export const shortShareOf = (room: number, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): number => smoothstep(clamp01((config.shortFrom - room) / (config.shortFrom - config.shortFull)))
/** The share of its force a blow with `room` lands with. */
export const shortForceOf = (room: number, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): number => config.shortForce + (1 - config.shortForce) * clamp01(room / config.shortFrom)

/** A body the arms keep out of: as it is posed, where it stands and which way it is turned (world). `arms`: its arms too. `late`: it is posed after the body that fights, so it is a
 * frame behind what is drawn: the arms keep out of where its head and its trunk are going. `over`: it comes down over the fist that struck it, so its arms stop the striking one too. Filled again every frame by who owns it. */
export type ClearanceBody = { skeleton: Skeleton; posed: PosedSkeleton; x: number; y: number; z: number; yaw: number; arms: boolean; late?: boolean; over?: boolean }

/** Segments of an arm and its closed hand between joints, each a capsule: the joints (of side `S`), the radii at the two ends. */
const FINGERS = ['index', 'middle', 'ring', 'little'] as const
const CAPSULE = 4
/** What the drawn skin has past the body's shell (`BodyShell`: an ellipsoid of a head, a trunk that ends at the hips): capsules between two points fixed to joints, 10 numbers each (`skinPlace`). */
const SKIN = 10
/** The first capsule is the head's (the face), the others the trunk's (a woman's bust, the hips and the thighs). */
const FACE = 1
type ArmVolume = { readonly shell: BodyShell; readonly capsules: Readonly<Record<Side, Float64Array>>; readonly skin: Float64Array }
const volumes = new WeakMap<Skeleton, ArmVolume>()
/** The capsules of `ArmVolume.skin`: joint, point off it (reference frame), radius, twice. Their proportions are the drawn skin's (`mannequin/head.ts`, `chest.ts`, `pelvis.ts` of the three.js package). */
const skinRowsOf = (skeleton: Skeleton): Float64Array => {
  const { measures: m, reference, index } = skeleton
  const { head, torso, thigh } = m.sections
  const at = (id: string): number => index.get(id)!
  const chin = m.stature - head.height - reference[at('head') * 3 + 1]!
  const jaw = head.face.mandibular * 0.37
  // the cheeks and the nose, down to the chin
  const rows = [at('head'), 0, 0.066 * head.height, 0.215 * head.length, 0.465 * head.breadth, at('head'), 0, chin + jaw, 0.275 * head.length, jaw]
  if (m.sex === 'female') {
    // one ball a breast, its front the drawn one's (bare wall between the two: a hand goes in there)
    const bust = 0.5 * (torso.chest.depth / 2)
    const y = torso.chest.height - reference[at('thoracic') * 3 + 1]!
    const z = torso.chest.front - bust - reference[at('thoracic') * 3 + 2]!
    for (const x of [0.3 * torso.chest.breadth, -0.3 * torso.chest.breadth]) rows.push(at('thoracic'), x, y, z, bust, at('thoracic'), x, y, z, bust)
  }
  const across = (thigh.proximal.breadth + thigh.proximal.depth) / 4
  const low = (thigh.distal.breadth + thigh.distal.depth) / 4
  for (const side of ['L', 'R']) rows.push(at(`hip${side}`), 0, 0, 0, across, at(`knee${side}`), 0, 0, 0, low)
  return Float64Array.from(rows)
}
/** The capsules of `skin` as `posed` has them (its frame): two points and their radii, 8 numbers each. */
const CAPSULE_AT = 8
const skinPlace = (skin: Float64Array, posed: PosedSkeleton, out: Float64Array): void => {
  const { position: p, orientation: q } = posed
  for (let k = 0, o = 0; k < skin.length; k += SKIN / 2, o += CAPSULE_AT / 2) {
    const j = skin[k]!
    const x = skin[k + 1]!, y = skin[k + 2]!, z = skin[k + 3]!
    const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
    out[o] = p[j * 3]! + x + qw * tx + qy * tz - qz * ty
    out[o + 1] = p[j * 3 + 1]! + y + qw * ty + qz * tx - qx * tz
    out[o + 2] = p[j * 3 + 2]! + z + qw * tz + qx * ty - qy * tx
    out[o + 3] = skin[k + 4]!
  }
}
/** How deep a ball is in the capsules `from` up to `to` of `at` (`skinPlace`). */
const depthInSkin = (at: Float64Array, from: number, to: number, x: number, y: number, z: number, radius: number): number => {
  let deepest = 0
  for (let c = from * CAPSULE_AT; c < to * CAPSULE_AT; c += CAPSULE_AT) {
    const ax = x - at[c]!, ay = y - at[c + 1]!, az = z - at[c + 2]!
    const dx = at[c + 4]! - at[c]!, dy = at[c + 5]! - at[c + 1]!, dz = at[c + 6]! - at[c + 2]!
    const u = clamp01((ax * dx + ay * dy + az * dz) / (dx * dx + dy * dy + dz * dz || 1))
    const ex = ax - dx * u, ey = ay - dy * u, ez = az - dz * u
    deepest = Math.max(deepest, at[c + 3]! + (at[c + 7]! - at[c + 3]!) * u + radius - Math.sqrt(ex * ex + ey * ey + ez * ez))
  }
  return deepest
}
const volumeOf = (skeleton: Skeleton): ArmVolume => {
  const known = volumes.get(skeleton)
  if (known) return known
  const shell = bodyShellOf(skeleton)
  const { hand } = skeleton.measures.sections
  const palm = hand.thickness / 2
  const finger = hand.fingerBreadth / 2
  const thumb = hand.thumbBreadth / 2
  const capsulesOf = (side: Side): Float64Array => {
    const j = (id: string): number => skeleton.index.get(`${id}${side}`)!
    const o = side === 'L' ? 0 : 1
    // the upper arm and the forearm as the shell has them, then the palm's two edges, the fingers' phalanges and the thumb
    const rows: number[] = [...shell.capsules.subarray(o * CAPSULE, (o + 1) * CAPSULE), ...shell.capsules.subarray((2 + o) * CAPSULE, (3 + o) * CAPSULE)]
    rows.push(j('wrist'), j('indexMCP'), palm, palm, j('wrist'), j('littleMCP'), palm, palm)
    for (const f of FINGERS) rows.push(j(`${f}MCP`), j(`${f}PIP`), finger, finger, j(`${f}PIP`), j(`${f}DIP`), finger, finger)
    rows.push(j('thumbMCP'), j('thumbIP'), thumb, thumb)
    return Float64Array.from(rows)
  }
  const made: ArmVolume = { shell, capsules: { L: capsulesOf('L'), R: capsulesOf('R') }, skin: skinRowsOf(skeleton) }
  volumes.set(skeleton, made)
  return made
}

/** How deep a ball of `radius` at (x, y, z) is in the arm of `capsules` as `posed` has it (its own frame, metres; 0 outside), past what it may press on each part (`rests`, `PRESSED_SHARE`). */
const depthInArm = (capsules: Float64Array, posed: PosedSkeleton, x: number, y: number, z: number, radius: number, rests = 0): number => {
  const p = posed.position
  let deepest = 0
  for (let c = 0; c < capsules.length; c += CAPSULE) {
    const a = capsules[c]! * 3
    const b = capsules[c + 1]! * 3
    const ax = x - p[a]!, ay = y - p[a + 1]!, az = z - p[a + 2]!
    const dx = p[b]! - p[a]!, dy = p[b + 1]! - p[a + 1]!, dz = p[b + 2]! - p[a + 2]!
    const length2 = dx * dx + dy * dy + dz * dz
    const s = length2 > 0 ? clamp01((ax * dx + ay * dy + az * dz) / length2) : 0
    const ex = ax - dx * s, ey = ay - dy * s, ez = az - dz * s
    const radii = capsules[c + 2]! + (capsules[c + 3]! - capsules[c + 2]!) * s + radius
    const depth = radii - Math.sqrt(ex * ex + ey * ey + ez * ez) - Math.min(rests, PRESSED_SHARE * radii)
    if (depth > deepest) deepest = depth
  }
  return deepest
}

/** The points of an arm that keep out: along the upper arm (its lower half) and the forearm, by their share; then the hand's joints. */
const UPPER_AT = [0.5, 0.75, 1] as const
const FOREARM_AT = [0.2, 0.4, 0.6, 0.8] as const
const HAND_JOINTS = ['wrist', ...FINGERS.flatMap((f) => [`${f}MCP`, `${f}PIP`, `${f}DIP`]), 'thumbMCP', 'thumbIP']
/** The rest of the hand's skin, between two joints and by its share of the way (past one: beyond the second): the palm and its heel, the root of the thumb, the finger tips. */
const HAND_FLESH = [
  ['wrist', 'indexMCP', 0.5, 'palm'],
  ['wrist', 'littleMCP', 0.5, 'palm'],
  ['wrist', 'littleMCP', 0.25, 'palm'],
  ['thumbCMC', 'thumbMCP', 0.2, 'palm'],
  ['thumbCMC', 'thumbMCP', 0.6, 'palm'],
  ['thumbMCP', 'thumbIP', 1.45, 'thumb'],
  ...FINGERS.map((f) => [`${f}PIP`, `${f}DIP`, 1.7, 'finger'] as const),
] as const
const POINTS = UPPER_AT.length + FOREARM_AT.length + HAND_FLESH.length + HAND_JOINTS.length
/** Where a hand is drawn back to: ahead of its shoulder, and below it (shares of the upper arm). */
const HOME_AHEAD = 0.45
const HOME_BELOW = 0.25
/** The ways a hand is drawn back by: the shares of the way down (or up) to that place it takes on the way back to it. */
const HOME_SLOPES = [1, 0.75, 0.5, 0.25, 0] as const
/** The steps of the arm's solve for a hand drawn back, at most. */
const DRAW_ITERATIONS = 8
const PALM_FROM = UPPER_AT.length + FOREARM_AT.length
const ELBOW_POINT = UPPER_AT.length - 1
/** An arm this deep (metres) in the body's own trunk rests on it (the flesh gives); and the steps that take a deeper one out. */
const OWN_TOUCH = 0.005
const OWN_TRIES = 4
/** The elbow goes out by this much of what it lacks: the hand held where it is takes part of it back. */
const OWN_OUT = 2
/** An arm folded against its own side (degrees): the elbow back and all bent, the fist before the shoulder. An arm is drawn back toward it; the forearm's turn and the wrist stay as they are. */
const FOLDED = { flexion: -45, abduction: 15, internalRotation: -5, elbow: 150, protraction: 0 } as const
/** All folded and still in who stands there (a body bent over the hand at 0.5 m): the hand goes down by its own side, to these angles (degrees). */
const LOWERED = { flexion: -50, elbow: 75 } as const
/** How much the elbow leads the shoulder on the way to the folded arm (1: together), and how many of an arm's folding slots are the shoulder's (they come first). */
const FOLD_LEAD = 2
const LOWER_STEPS = 6
const SHOULDER_SLOTS = 3
/** The elbow still in somebody with the hand drawn back out of them swings out to its side, the hand where it is: up to this much off the shoulder's flexion (degrees), in this many steps. */
const SWING = 60
const SWING_STEPS = 4
const SWING_HALVES = 3
/** How much more the hand is drawn back for it, by turns: the shares of the way it has left. */
const SWING_BACK = [0, 0.5, 1] as const
const BACK_HALVES = 3
/** The way to the folded arm is walked in this many steps, the last one halved this many times. */
const FOLD_STEPS = 12
const FOLD_HALVES = 5
/** The joints of an arm whose angles are held to the hand's speed, and the halvings that find how far they go in a frame. */
const ARM_JOINTS = ['clavicle', 'shoulder', 'elbow', 'wrist'] as const
const SPEED_HALVES = 6
const TRUNK = { torso: true, head: false } as const
const HEAD = { torso: false, head: true } as const
const BODY = { torso: true, head: true } as const

/** An arm in the last frame: its angles, its middle knuckles (NaN: to be read off the angles). `known` false: there is none. `behind`: the hand has not caught up with where it was to go. */
type ArmMemory = { readonly angles: Float64Array; readonly knuckle: Float64Array; known: boolean; behind: boolean }
const armMemory = (slots: number): ArmMemory => ({ angles: new Float64Array(slots), knuckle: new Float64Array(3).fill(NaN), known: false, behind: false })
/** How long a hand waits for the way it has to go to be clear before it goes anyway (seconds). */
const WAIT = 0.1
/** The shares of a frame's way a hand tries straight toward where it goes when the arm's own way is not clear, and how many ways there are in all (`goBy`). */
const WAY_SHARES = [0.95, 0.5] as const
const ROUND_SHARE = 0.95
/** The ways it goes round what stands in its way, by turns, a frame's way each (the body's frame, x out to the arm's own side): back, back and down, down, out, back and out. */
const ROUND = [[0, 0, -1], [0, -0.7, -0.7], [0, -1, 0], [1, 0, 0], [0.7, 0, -0.7]] as const
const WAYS = WAY_SHARES.length + ROUND.length + 2
/** An arm this deep (metres) in a surface it rests on is still taken as out of it. */
const RESTING = 0.005
/** How deep a hand that strikes may be in somebody's arm in its way (metres, of the two shells): a thin arm is struck on its outer part, the fingers round it. */
const PRESSED = 0.035
/** And never more than this share of the two radii together, which is what holds on a hand or a forearm (about 1 cm): past all of them the hand would be through a thin part (a wrist, a hand) and out on its far side. */
const PRESSED_SHARE = 0.25
/** CHOSEN: how fast the other hand of a blow of both is let go while it rests on an arm in its way, folded less than all it may (its whole fold is 1; a second): at the rate of the hand that leads it was on the far side of a hand in a frame. */
const ROUND_RATE = 3
/** What a body `late` moves in a frame is read off these joints (its arms by their own shoulders: a trunk that turns takes them three times as far as itself); past `LEAD_MOST` (metres) it did not move, it was put there. */
const LEAD_JOINTS = ['head', 'thoracic', 'shoulderL', 'shoulderR'] as const
const LEADS = LEAD_JOINTS.length * 3
const LEAD_MOST = 0.12

type Arm = {
  readonly side: Side
  /** The two joints each point is between and its share of the way from the first; its radius. */
  readonly from: Int32Array
  readonly to: Int32Array
  readonly share: Float64Array
  readonly radii: Float64Array
  /** The slots that fold it and their folded angles. */
  readonly slots: Int32Array
  readonly folded: Float64Array
  /** Puts the middle knuckles somewhere with the shoulder and the elbow. */
  readonly solver: ReachSolver
  /** How far its hand is drawn back toward its shoulder now (0 to 1). */
  drawn: number
  /** How much of the way down to its home it is drawn back by (`HOME_SLOPES`). */
  slope: number
  /** How far its elbow is swung out to its side now (0 to 1: `SWING`). */
  swing: number
  /** How much it is folded now (0 to 1), and whether the elbow leads the shoulder on the way there or follows it. */
  fold: number
  elbowFirst: boolean
  /** How far the hand of an arm all folded is down by its side (0 to 1: `LOWERED`). */
  lowered: number
  /** Every slot of the arm; the arm as it was asked in the last frame and as `clear` left it. */
  readonly all: Int32Array
  readonly asked: ArmMemory
  readonly shown: ArmMemory
  /** Seconds the hand has stood waiting for a clear way. */
  waited: number
  /** A hand of a blow of both that is still in the arms it pressed on. */
  pressed: boolean
}

export type ArmClearance = {
  /**
   * Takes the arms of `pose` (the body stood by `stand` at `place`) out of the first `count` of `others` and of each other: `first` is the arm that keeps its way (the one that strikes), the other
   * gives way to it; null keeps the last one until both arms are let go. Answers how far the middle knuckles of `first` were moved (metres). An arm that enters nothing is left as it is, no hand
   * goes faster than `handSpeed`. `dt` is the frame (seconds), `contactIn` how far the blow of `first` is from landing, when known: whatever still holds that arm back is let go over what is left of it.
   * `both`: the other hand strikes too (a shove): it is let go by the contact as `first` is, and presses on the arms of `others` (`PRESSED`); once the blow is over the one that gives way, either of them, is taken out of them at the rate it is let go by, not at once.
   */
  clear(pose: Float64Array, stand: boolean | 'airborne', place: { readonly x: number; readonly y?: number; readonly z: number; readonly yaw: number }, others: readonly ClearanceBody[], count: number, first: Side | null, dt: number, contactIn?: number, both?: boolean): number
  /** Forgets how the arms were held back: the next `clear` starts from the arms of `pose` as they are drawn now (`drawn`: it posed), or with none from its own pose alone. */
  reset(pose?: Float64Array, drawn?: PosedSkeleton): void
  /** The middle knuckles of a side after the last `clear` (the body's frame as it stands). */
  knuckleOf(side: Side): Float64Array
  /** Whether an arm is still held back: `clear` goes on (with nobody near, `count` 0) until it is not, so the arm is let go little by little. */
  readonly holding: boolean
}

/** The clearance of the arms of one body (`ArmClearance`). Made once per body; `clear` still makes small objects each call (3 to 13 KB a frame and body, measured in Node on 2026-12-23). */
export const createArmClearance = (skeleton: Skeleton, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): ArmClearance => {
  const volume = volumeOf(skeleton)
  const referenceOf = (id: string): [number, number, number] => {
    const j = skeleton.index.get(id)! * 3
    return [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!]
  }
  const armOf = (side: Side): Arm => {
    const joint = (id: string): number => skeleton.index.get(`${id}${side}`)! * 3
    const c = volume.capsules[side]
    const { hand, upperArm, forearm } = skeleton.measures.sections
    // the elbow as wide as its hinge is drawn
    const elbow = 0.46 * Math.min(upperArm.distal.breadth, forearm.proximal.breadth)
    const rows = [
      ...UPPER_AT.map((share) => [joint('shoulder'), joint('elbow'), share, share === 1 ? elbow : c[2]! + (c[3]! - c[2]!) * share]),
      ...FOREARM_AT.map((share) => [joint('elbow'), joint('wrist'), share, c[CAPSULE + 2]! + (c[CAPSULE + 3]! - c[CAPSULE + 2]!) * share]),
      ...HAND_FLESH.map(([from, to, share, part]) => [joint(from), joint(to), share, (part === 'palm' ? hand.thickness : part === 'thumb' ? hand.thumbBreadth : hand.fingerBreadth) / 2]),
      ...HAND_JOINTS.map((id) => [joint(id), joint(id), 0, id === 'wrist' ? c[CAPSULE + 3]! : (id.startsWith('thumb') ? hand.thumbBreadth : hand.fingerBreadth) / 2]),
    ]
    const all = Int32Array.from(ARM_JOINTS.flatMap((id) => {
      const i = skeleton.index.get(`${id}${side}`)!
      return Array.from({ length: skeleton.slotCount[i]! }, (_, k) => skeleton.slot[i]! + k)
    }))
    return {
      side,
      from: Int32Array.from(rows, (row) => row[0]!),
      to: Int32Array.from(rows, (row) => row[1]!),
      share: Float64Array.from(rows, (row) => row[2]!),
      radii: Float64Array.from(rows, (row) => row[3]!),
      slots: Int32Array.from([poseSlot(skeleton, `shoulder${side}`, 'flexion'), poseSlot(skeleton, `shoulder${side}`, 'abduction'), poseSlot(skeleton, `shoulder${side}`, 'internalRotation'), poseSlot(skeleton, `elbow${side}`, 'flexion'), poseSlot(skeleton, `clavicle${side}`, 'protraction')]),
      folded: Float64Array.from([FOLDED.flexion, FOLDED.abduction, FOLDED.internalRotation, FOLDED.elbow, FOLDED.protraction]),
      solver: createReachSolver(skeleton, [`shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`], [{ joint: `middleMCP${side}`, at: referenceOf(`middleMCP${side}`) }], [], false),
      drawn: 0,
      slope: 1,
      swing: 0,
      fold: 0,
      elbowFirst: true,
      lowered: 0,
      all,
      asked: armMemory(all.length),
      shown: armMemory(all.length),
      waited: 0,
      pressed: false,
    }
  }
  const arms: Readonly<Record<Side, Arm>> = { L: armOf('L'), R: armOf('R') }
  const posed = createPosedSkeleton(skeleton)
  const asked = new Float64Array(5)
  const wanted = new Float64Array(arms.L.all.length)
  const toFolded = new Float64Array(arms.L.all.length)
  /** The arm before it folds or swings its elbow out, and as the fold leaves it. */
  const unfolded = new Float64Array(arms.L.all.length)
  const byFold = new Float64Array(arms.L.all.length)
  const handAt = new Float64Array(3)
  let leading: Side = 'L'
  const holding = (): boolean => arms.L.drawn > 0 || arms.R.drawn > 0 || arms.L.swing > 0 || arms.R.swing > 0 || arms.L.fold > 0 || arms.R.fold > 0 || arms.L.lowered > 0 || arms.R.lowered > 0 || arms.L.shown.behind || arms.R.shown.behind || arms.L.asked.behind || arms.R.asked.behind
  const reach = config.nearArms * (skeleton.measures.upperArm + skeleton.measures.forearm + skeleton.measures.handLength)

  // the bodies near, in this body's frame: the turn and the shift that take a point of it to each of them
  let bodies: readonly ClearanceBody[] = []
  const near: number[] = []
  /** The skin past the shell of each body near (`skinPlace`, its own frame), and of this one as it is posed. */
  const skins: Float64Array[] = []
  const ownSkin = new Float64Array((volume.skin.length / SKIN) * CAPSULE_AT)
  const turn: number[] = []
  /** What the head, the trunk and the shoulders of each body near moved in the last frame (its own frame), and where they were (world), by the body. */
  const lead: number[] = []
  const places = new WeakMap<PosedSkeleton, { at: number; readonly was: Float64Array }>()
  let calls = 0
  const readLead = (n: number, body: ClearanceBody): void => {
    let place = places.get(body.posed)
    if (!place) places.set(body.posed, (place = { at: -1, was: new Float64Array(LEADS) }))
    const c = Math.cos(body.yaw), s = Math.sin(body.yaw)
    const p = body.posed.position
    for (let k = 0; k < LEAD_JOINTS.length; k++) {
      const j = body.skeleton.index.get(LEAD_JOINTS[k]!)! * 3
      const x = body.x + p[j]! * c + p[j + 2]! * s, y = body.y + p[j + 1]!, z = body.z - p[j]! * s + p[j + 2]! * c
      const dx = x - place.was[k * 3]!, dy = y - place.was[k * 3 + 1]!, dz = z - place.was[k * 3 + 2]!
      const moved = body.late === true && place.at === calls - 1 && Math.hypot(dx, dy, dz) < LEAD_MOST ? 1 : 0
      lead[n * LEADS + k * 3] = moved * (dx * c - dz * s)
      lead[n * LEADS + k * 3 + 1] = moved * dy
      lead[n * LEADS + k * 3 + 2] = moved * (dx * s + dz * c)
      place.was[k * 3] = x
      place.was[k * 3 + 1] = y
      place.was[k * 3 + 2] = z
    }
    place.at = calls
  }

  /** The way from the knuckles of the arm being cleared to where its hand is drawn back to. */
  const home = new Float64Array(3)
  const target = new Float64Array(3)
  const drawnTo = new Float64Array(3)
  const way = new Float64Array(3)
  const rest = new Float64Array(skeleton.poseSize)
  const one = Float64Array.of(1)

  /** How deep a ball at a point of this body's frame is in the head and the trunk of the near body `n`, where they are going (`readLead`). */
  const depthInBody = (n: number, x: number, y: number, z: number, radius: number): number => {
    const body = bodies[near[n]!]!
    const { shell } = volumeOf(body.skeleton)
    const skin = skins[n]!
    const c = turn[n * 5]!, s = turn[n * 5 + 1]!, l = n * LEADS
    const lx = x * c + z * s + turn[n * 5 + 2]!, ly = y + turn[n * 5 + 3]!, lz = z * c - x * s + turn[n * 5 + 4]!
    const hx = lx - lead[l]!, hy = ly - lead[l + 1]!, hz = lz - lead[l + 2]!
    const tx = lx - lead[l + 3]!, ty = ly - lead[l + 4]!, tz = lz - lead[l + 5]!
    const { L, R } = volumeOf(body.skeleton).capsules
    return Math.max(
      body.over ? Math.max(depthInArm(L, body.posed, lx - lead[l + 6]!, ly - lead[l + 7]!, lz - lead[l + 8]!, radius), depthInArm(R, body.posed, lx - lead[l + 9]!, ly - lead[l + 10]!, lz - lead[l + 11]!, radius)) : 0,
      depthIn(shell, body.posed, hx, hy, hz, HEAD, radius),
      depthInSkin(skin, 0, FACE, hx, hy, hz, radius),
      depthIn(shell, body.posed, tx, ty, tz, TRUNK, radius),
      depthInSkin(skin, FACE, skin.length / CAPSULE_AT, tx, ty, tz, radius),
    )
  }
  /** How deep the arm, as it is posed now, is in the heads and trunks near (metres). */
  const sunkOf = (arm: Arm): number => {
    const p = posed.position
    let deepest = 0
    for (let k = 0; k < POINTS; k++) {
      const a = arm.from[k]!, b = arm.to[k]!, u = arm.share[k]!
      for (let n = 0; n < near.length; n++) deepest = Math.max(deepest, depthInBody(n, p[a]! + (p[b]! - p[a]!) * u, p[a + 1]! + (p[b + 1]! - p[a + 1]!) * u, p[a + 2]! + (p[b + 2]! - p[a + 2]!) * u, arm.radii[k]!))
    }
    return deepest
  }

  /** Whether the arm, as it is posed now (its points from `from` on, moved `shift` of the way `home`), is out of the heads and trunks near and of `other` (the body's own other arm), or (`theirs`) pressed no more than `rests` on the arms of the bodies near. */
  const isClear = (arm: Arm, other: Float64Array | null, theirs: boolean, from = 0, shift = 0, rests = 0): boolean => {
    const p = posed.position
    for (let k = from; k < POINTS; k++) {
      const a = arm.from[k]!, b = arm.to[k]!, u = arm.share[k]!
      const x = p[a]! + (p[b]! - p[a]!) * u + home[0]! * shift, y = p[a + 1]! + (p[b + 1]! - p[a + 1]!) * u + home[1]! * shift, z = p[a + 2]! + (p[b + 2]! - p[a + 2]!) * u + home[2]! * shift
      const radius = arm.radii[k]!
      if (other && depthInArm(other, posed, x, y, z, radius) > 0) return false
      for (let n = 0; n < near.length; n++) {
        if (!theirs) {
          if (depthInBody(n, x, y, z, radius) > 0) return false
          continue
        }
        const body = bodies[near[n]!]!
        if (!body.arms) continue
        const c = turn[n * 5]!, s = turn[n * 5 + 1]!
        const lx = x * c + z * s + turn[n * 5 + 2]!, ly = y + turn[n * 5 + 3]!, lz = z * c - x * s + turn[n * 5 + 4]!
        const its = volumeOf(body.skeleton)
        if (depthInArm(its.capsules.L, body.posed, lx, ly, lz, radius, rests) > 0 || depthInArm(its.capsules.R, body.posed, lx, ly, lz, radius, rests) > 0) return false
      }
    }
    return true
  }

  /** The first clear share of the way `home` from `from` on (1 with none). */
  const nextDrawn = (arm: Arm, from: number): number => {
    let drawn = from
    if (isClear(arm, null, false, PALM_FROM, drawn)) return drawn
    let step = (1 - drawn) / FOLD_STEPS
    for (let tries = 0; tries < FOLD_STEPS; tries++) {
      drawn += step
      if (isClear(arm, null, false, PALM_FROM, drawn)) break
    }
    for (let half = 0; half < FOLD_HALVES; half++) {
      step /= 2
      if (isClear(arm, null, false, PALM_FROM, drawn - step)) drawn -= step
    }
    return drawn
  }
  /** A hand asked inside a head or a trunk is drawn straight back toward its own shoulder until all of it is out, the elbow bending. */
  const drawBack = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', letGo: number, dt: number): void => {
    const p = posed.position
    const { side, solver } = arm
    const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
    const shoulder = skeleton.index.get(`shoulder${side}`)! * 3
    const across = skeleton.index.get(`shoulder${side === 'L' ? 'R' : 'L'}`)! * 3
    const sign = side === 'L' ? 1 : -1
    const wx = (p[shoulder]! - p[across]!) * sign, wz = (p[shoulder + 2]! - p[across + 2]!) * sign
    const width = Math.hypot(wx, wz) || 1
    const upper = skeleton.measures.upperArm
    home[0] = p[shoulder]! - (wz / width) * HOME_AHEAD * upper - p[knuckle]!
    home[1] = p[shoulder + 1]! - HOME_BELOW * upper - p[knuckle + 1]!
    home[2] = p[shoulder + 2]! + (wx / width) * HOME_AHEAD * upper - p[knuckle + 2]!
    const down = home[1]!
    const least = Math.max(0, arm.drawn - letGo * dt)
    home[1] = down * arm.slope
    let drawn = least
    if (!isClear(arm, null, false, PALM_FROM, least)) {
      // of the ways back, from the one down to its home to a level one, the first clear place the nearest to where the hand was: down along a chest it would be out only at the end, too far for a frame
      const was = Number.isNaN(arm.shown.knuckle[0]!) ? p.slice(knuckle, knuckle + 3) : arm.shown.knuckle
      let nearest = Infinity
      let slope = 1
      drawn = 1
      for (const by of HOME_SLOPES) {
        home[1] = down * by
        const share = nextDrawn(arm, least)
        if (share >= 1 && !isClear(arm, null, false, PALM_FROM, 1)) continue
        const far = Math.hypot(p[knuckle]! + home[0]! * share - was[0]!, p[knuckle + 1]! + home[1]! * share - was[1]!, p[knuckle + 2]! + home[2]! * share - was[2]!)
        if (far >= nearest) continue
        nearest = far
        slope = by
        drawn = share
      }
      arm.slope = slope
    }
    home[1] = down * arm.slope
    arm.drawn = drawn
    if (drawn <= 0) return
    solver.pointsOf(pose, target)
    for (let c = 0; c < 3; c++) target[c] = target[c]! + home[c]! * drawn
    rest.set(pose)
    solver.solve(pose, target, one, rest, undefined, DRAW_ITERATIONS)
    poseSkeleton(skeleton, pose, posed, stand)
  }

  /**
   * The elbow still in somebody swings out to its side with the hand where it is, or drawn back a little more (`SWING_BACK`); left as it was where that does not take all of the arm out (it folds then).
   * An arm swung out may rest on who is there (`RESTING`), its elbow no deeper in the body's own trunk than it was.
   */
  const swingElbow = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', back: number): void => {
    const least = Math.max(0, arm.swing - back)
    arm.swing = 0
    if (least === 0 && isClear(arm, null, false)) return
    const { all, solver, drawn } = arm
    const flexion = arm.slots[0]!
    for (let s = 0; s < all.length; s++) wanted[s] = pose[all[s]!]!
    solver.pointsOf(pose, drawnTo)
    const own = Math.max(OWN_TOUCH, inOwnBody(arm, ELBOW_POINT, PALM_FROM))
    /** The arm with the hand `more` of the way left to its home and the elbow `swing` out: whether it is out. */
    const go = (more: number, swing: number): boolean => {
      for (let s = 0; s < all.length; s++) pose[all[s]!] = wanted[s]!
      pose[flexion] = pose[flexion]! - SWING * swing
      if (more > 0 || swing > 0) {
        for (let c = 0; c < 3; c++) target[c] = drawnTo[c]! + home[c]! * (1 - drawn) * more
        rest.set(pose)
        solver.solve(pose, target, one, rest, undefined, DRAW_ITERATIONS)
      }
      poseSkeleton(skeleton, pose, posed, stand)
      return sunkOf(arm) <= RESTING && inOwnBody(arm, ELBOW_POINT, PALM_FROM) <= own
    }
    let held = 0
    for (const share of SWING_BACK) {
      let more = share
      let swing = least
      let out = go(more, swing)
      while (!out && swing < 1) {
        swing = Math.min(1, swing + 1 / SWING_STEPS)
        out = go(more, swing)
      }
      if (!out) {
        held = share
        continue
      }
      // no further back than it takes
      for (let step = (more - held) / 2, half = 0; half < BACK_HALVES && step > 0; half++, step /= 2) if (go(more - step, swing)) more -= step
      for (let step = Math.min(swing - least, 1 / SWING_STEPS) / 2, half = 0; half < SWING_HALVES && step > 0; half++, step /= 2) if (go(more, swing - step)) swing -= step
      go(more, swing)
      arm.swing = swing
      arm.drawn = drawn + (1 - drawn) * more
      return
    }
    go(0, 0)
  }

  /** How far the middle knuckles are from where the last frame left them, squared. */
  const strideOf = (arm: Arm, last: ArmMemory): number => {
    const j = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    const p = posed.position
    return (p[j]! - last.knuckle[0]!) ** 2 + (p[j + 1]! - last.knuckle[1]!) ** 2 + (p[j + 2]! - last.knuckle[2]!) ** 2
  }
  /** The arm `share` of the way from the angles of the `last` frame to those of `to`. */
  const goToward = (arm: Arm, last: ArmMemory, pose: Float64Array, stand: boolean | 'airborne', to: Float64Array, share: number): void => {
    for (let s = 0; s < arm.all.length; s++) pose[arm.all[s]!] = last.angles[s]! + (to[s]! - last.angles[s]!) * share
    poseSkeleton(skeleton, pose, posed, stand)
  }
  /** Takes the arm toward `to` as far as keeps the knuckles within `most` (squared) of where they were; answers the share. */
  const shareWithin = (arm: Arm, last: ArmMemory, pose: Float64Array, stand: boolean | 'airborne', to: Float64Array, most: number): number => {
    let low = 0
    let step = 1
    for (let half = 0; half < SPEED_HALVES; half++) {
      step /= 2
      goToward(arm, last, pose, stand, to, low + step)
      if (strideOf(arm, last) <= most) low += step
    }
    goToward(arm, last, pose, stand, to, low)
    return low
  }
  /** One of the ways (`WAYS`) a hand held to its speed goes on by: 0 the arm's own angles (`low` of the way), then the hand straight toward its place by `WAY_SHARES`, round what is in its way (`ROUND`), the arm toward its folded pose, and where it was. */
  const goBy = (arm: Arm, last: ArmMemory, pose: Float64Array, stand: boolean | 'airborne', by: number, low: number, most: number): void => {
    if (by === WAYS - 1) {
      for (let s = 0; s < arm.all.length; s++) toFolded[s] = last.angles[s]!
      for (let s = 0; s < arm.slots.length; s++) toFolded[arm.all.indexOf(arm.slots[s]!)] = arm.folded[s]!
      shareWithin(arm, last, pose, stand, toFolded, most)
      return
    }
    goToward(arm, last, pose, stand, wanted, low)
    if (by === 0) return
    const round = by === WAYS ? undefined : ROUND[by - 1 - WAY_SHARES.length]
    const share = by === WAYS || round ? 0 : WAY_SHARES[by - 1]!
    const j = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    arm.solver.pointsOf(pose, target)
    for (let c = 0; c < 3; c++) target[c] = target[c]! + last.knuckle[c]! + way[c]! * share - posed.position[j + c]!
    if (round) for (let c = 0; c < 3; c++) target[c] = target[c]! + round[c]! * (c === 0 && arm.side === 'R' ? -1 : 1) * ROUND_SHARE * Math.sqrt(most)
    rest.set(pose)
    arm.solver.solve(pose, target, one, rest, undefined, DRAW_ITERATIONS)
    poseSkeleton(skeleton, pose, posed, stand)
  }
  /**
   * The one ceiling of the hand's speed: the arm goes from the angles of the `last` frame toward the ones asked only as far as takes the knuckles `handSpeed * dt` from where they were. Held so on the way
   * out (`waits`), it stays where it was rather than go through a head or a trunk, for `WAIT` at most.
   */
  const holdSpeed = (arm: Arm, last: ArmMemory, pose: Float64Array, stand: boolean | 'airborne', dt: number, waits: boolean): void => {
    const { all } = arm
    const j = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    const goTo = (share: number): void => goToward(arm, last, pose, stand, wanted, share)
    for (let s = 0; s < all.length; s++) wanted[s] = pose[all[s]!]!
    if (last.known && Number.isNaN(last.knuckle[0]!)) {
      goTo(0)
      for (let c = 0; c < 3; c++) last.knuckle[c] = posed.position[j + c]!
      goTo(1)
    }
    const most = (config.handSpeed * dt) ** 2
    last.behind = last.known && strideOf(arm, last) > most
    if (last.behind) {
      // a frame's way toward where the hand goes
      const far = Math.sqrt(strideOf(arm, last))
      for (let c = 0; c < 3; c++) way[c] = ((posed.position[j + c]! - last.knuckle[c]!) * config.handSpeed * dt) / far
      const low = shareWithin(arm, last, pose, stand, wanted, most)
      if (waits) {
        const pass = arm.waited >= WAIT
        let least = sunkOf(arm)
        if (least > RESTING) {
          // no way round goes deeper in the body's own trunk and head than the arm as it is asked
          goTo(1)
          const ownHand = Math.max(OWN_TOUCH, inOwnBody(arm, PALM_FROM, POINTS)), ownElbow = Math.max(OWN_TOUCH, inOwnBody(arm, ELBOW_POINT, PALM_FROM))
          // through a head or a trunk: straight on in the body's frame (its trunk's own turn carries the arm), back toward the folded arm, or where the hand was, the one that goes in least
          let best = 0
          for (let by = 1; by <= WAYS && least > RESTING; by++) {
            if (pass && by === WAYS) break
            goBy(arm, last, pose, stand, by, low, most)
            const sunk = strideOf(arm, last) <= most ? sunkOf(arm) : Infinity
            if (sunk < least && inOwnBody(arm, PALM_FROM, POINTS) <= ownHand && inOwnBody(arm, ELBOW_POINT, PALM_FROM) <= ownElbow) {
              least = sunk
              best = by
            }
          }
          goBy(arm, last, pose, stand, best, low, most)
          arm.waited += dt
        }
      }
    } else if (waits) arm.waited = 0
    for (let s = 0; s < all.length; s++) last.angles[s] = pose[all[s]!]!
    for (let c = 0; c < 3; c++) last.knuckle[c] = posed.position[j + c]!
    last.known = true
  }

  /** How deep the arm, as it is posed now, is in the body's own trunk, thighs and head (metres): its points from `from` up to `to`. */
  const inOwnBody = (arm: Arm, from: number, to: number): number => {
    const p = posed.position
    skinPlace(volume.skin, posed, ownSkin)
    let deepest = 0
    for (let k = from; k < to; k++) {
      const a = arm.from[k]!, b = arm.to[k]!, u = arm.share[k]!
      const x = p[a]! + (p[b]! - p[a]!) * u, y = p[a + 1]! + (p[b + 1]! - p[a + 1]!) * u, z = p[a + 2]! + (p[b + 2]! - p[a + 2]!) * u
      deepest = Math.max(deepest, depthIn(volume.shell, posed, x, y, z, BODY, arm.radii[k]!), depthInSkin(ownSkin, 0, ownSkin.length / CAPSULE_AT, x, y, z, arm.radii[k]!))
    }
    return deepest
  }
  /** The arm out of the body's own trunk: the hand forward of the chest, the elbow out to its side with the hand where it is. Left as it was where that takes it into another body. */
  const clearOwn = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne'): void => {
    let hand = inOwnBody(arm, PALM_FROM, POINTS)
    let elbow = inOwnBody(arm, ELBOW_POINT, PALM_FROM)
    if (hand <= OWN_TOUCH && elbow <= OWN_TOUCH) return
    const p = posed.position
    const l = skeleton.index.get('shoulderL')! * 3, r = skeleton.index.get('shoulderR')! * 3
    const wx = p[l]! - p[r]!, wz = p[l + 2]! - p[r + 2]!
    const width = Math.hypot(wx, wz) || 1
    const sunk = near.length > 0 ? sunkOf(arm) : 0
    for (let s = 0; s < arm.all.length; s++) wanted[s] = pose[arm.all[s]!]!
    for (let tries = 0; tries < OWN_TRIES && (hand > OWN_TOUCH || elbow > OWN_TOUCH); tries++) {
      arm.solver.pointsOf(pose, target)
      target[0] = target[0]! - (wz / width) * hand
      target[2] = target[2]! + (wx / width) * hand
      if (elbow > OWN_TOUCH) pose[arm.slots[1]!] = pose[arm.slots[1]!]! + ((OWN_OUT * elbow) / skeleton.measures.upperArm) * (180 / Math.PI)
      rest.set(pose)
      arm.solver.solve(pose, target, one, rest, undefined, DRAW_ITERATIONS)
      poseSkeleton(skeleton, pose, posed, stand)
      hand = inOwnBody(arm, PALM_FROM, POINTS)
      elbow = inOwnBody(arm, ELBOW_POINT, PALM_FROM)
    }
    if (near.length === 0 || sunkOf(arm) <= Math.max(sunk, RESTING)) return
    for (let s = 0; s < arm.all.length; s++) pose[arm.all[s]!] = wanted[s]!
    poseSkeleton(skeleton, pose, posed, stand)
  }

  /** An arm folded all the way and not out yet: its hand down by its side as far as it takes, let go by `back` a frame at most. */
  const putDown = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', back: number): void => {
    let lowered = Math.max(0, arm.lowered - back)
    const flexion = arm.slots[0]!, elbow = arm.slots[3]!
    const fromFlexion = pose[flexion]!, fromElbow = pose[elbow]!
    const go = (to: number): void => {
      pose[flexion] = fromFlexion + (LOWERED.flexion - fromFlexion) * to
      pose[elbow] = fromElbow + (LOWERED.elbow - fromElbow) * to
      poseSkeleton(skeleton, pose, posed, stand)
    }
    if (lowered > 0) go(lowered)
    if (arm.fold > 1 - 1e-6 && sunkOf(arm) > RESTING) {
      let best = lowered
      let least = sunkOf(arm)
      for (let k = 1; k <= LOWER_STEPS && least > RESTING; k++) {
        const to = lowered + ((1 - lowered) * k) / LOWER_STEPS
        go(to)
        const sunk = sunkOf(arm)
        if (sunk >= least) continue
        least = sunk
        best = to
      }
      lowered = best
      go(lowered)
    }
    arm.lowered = lowered
  }
  /** The arm folded as far as it takes from where it is, let go by `back` a frame at most (`Arm.fold`). */
  const foldAway = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', other: Float64Array | null, back: number, strikes: boolean): void => {
    const { slots, folded } = arm
    for (let s = 0; s < slots.length; s++) asked[s] = pose[slots[s]!]!
    const foldTo = (fold: number): void => {
      // the elbow bends first and the upper arm comes down after it: the fist goes straight back to its shoulder, it does not swing down and out
      const ahead = 1 - (1 - fold) ** FOLD_LEAD
      const after = fold ** FOLD_LEAD
      const bend = arm.elbowFirst ? ahead : after
      const drop = arm.elbowFirst ? after : ahead
      for (let s = 0; s < slots.length; s++) pose[slots[s]!] = asked[s]! + (folded[s]! - asked[s]!) * (s < SHOULDER_SLOTS ? drop : bend)
      poseSkeleton(skeleton, pose, posed, stand)
    }
    /** The first clear fold from `from` on, up to `most`: the arm goes on from where it was, so it stops on the surface it met and does not leap to another. */
    const nextFold = (from: number, most: number, theirs: boolean, rests = 0): number => {
      if (from >= most) return from
      foldTo(from)
      if (isClear(arm, other, theirs, 0, 0, rests) || (arm.swing > 0 && !other && !theirs && sunkOf(arm) <= RESTING)) return from
      let step = (most - from) / FOLD_STEPS
      let fold = from
      for (let tries = 0; tries < FOLD_STEPS; tries++) {
        fold += step
        foldTo(fold)
        if (isClear(arm, other, theirs, 0, 0, rests)) break
      }
      for (let half = 0; half < FOLD_HALVES; half++) {
        step /= 2
        foldTo(fold - step)
        if (isClear(arm, other, theirs, 0, 0, rests)) fold -= step
      }
      return fold
    }
    // folded as far as it takes (`holdSpeed` keeps the hand from leaping), let go no faster than the rate
    const least = Math.max(0, arm.fold - back)
    const knuckle = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    const p = posed.position
    const x = p[knuckle]!, y = p[knuckle + 1]!, z = p[knuckle + 2]!
    let fold = nextFold(least, 1, false)
    if (least === 0 && fold > 0) {
      // it starts to fold: the way (elbow first or shoulder first) that takes the fist less far
      foldTo(fold)
      const far = Math.hypot(p[knuckle]! - x, p[knuckle + 1]! - y, p[knuckle + 2]! - z)
      arm.elbowFirst = !arm.elbowFirst
      const otherway = nextFold(0, 1, false)
      foldTo(otherway)
      if (Math.hypot(p[knuckle]! - x, p[knuckle + 1]! - y, p[knuckle + 2]! - z) < far) fold = otherway
      else arm.elbowFirst = !arm.elbowFirst
    }
    if (other && strikes) fold = nextFold(fold, config.armFold, true, PRESSED)
    else if (other) {
      const out = nextFold(fold, config.armFold, true)
      const most = arm.pressed ? Math.max(fold, arm.fold + back) : 1
      arm.pressed = out > most
      fold = Math.min(out, most)
    }
    arm.fold = fold
    foldTo(fold)
    // the arm that keeps its way goes through theirs by itself
    if (!other && arm.pressed) arm.pressed = !isClear(arm, null, true)
  }
  /** How far the middle knuckles are from where the hand was drawn back to (`unfolded`), metres; Infinity with the arm still in somebody. */
  const farOf = (arm: Arm): number => {
    const j = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    const p = posed.position
    return sunkOf(arm) > RESTING ? Infinity : Math.hypot(p[j]! - handAt[0]!, p[j + 1]! - handAt[1]!, p[j + 2]! - handAt[2]!)
  }
  /** An arm still in somebody folds or swings its elbow out: the one that leaves the hand the nearest to where it goes. */
  const foldOrSwing = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', other: Float64Array | null, back: number, strikes: boolean): void => {
    const { all, drawn, swing, fold, elbowFirst, pressed } = arm
    const j = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    for (let s = 0; s < all.length; s++) unfolded[s] = pose[all[s]!]!
    for (let c = 0; c < 3; c++) handAt[c] = posed.position[j + c]!
    const free = swing === 0 && isClear(arm, null, false)
    arm.swing = 0
    foldAway(arm, pose, stand, other, back, strikes)
    if (free) return
    const far = farOf(arm)
    const foldedBy = arm.fold
    const foldedFirst = arm.elbowFirst
    const foldedPressed = arm.pressed
    for (let s = 0; s < all.length; s++) {
      byFold[s] = pose[all[s]!]!
      pose[all[s]!] = unfolded[s]!
    }
    arm.swing = swing
    arm.fold = fold
    arm.elbowFirst = elbowFirst
    arm.pressed = pressed
    poseSkeleton(skeleton, pose, posed, stand)
    swingElbow(arm, pose, stand, back)
    if (arm.swing > 0 || arm.drawn > drawn) {
      foldAway(arm, pose, stand, other, back, strikes)
      if (farOf(arm) < far) return
    }
    arm.swing = 0
    arm.drawn = drawn
    arm.fold = foldedBy
    arm.elbowFirst = foldedFirst
    arm.pressed = foldedPressed
    for (let s = 0; s < all.length; s++) pose[all[s]!] = byFold[s]!
    poseSkeleton(skeleton, pose, posed, stand)
  }
  const clearArm = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', other: Float64Array | null, dt: number, contactIn = -Infinity, strikes = other === null): void => {
    // held back late in its way, at the rate alone the fist was still short of the body as the blow landed: all of it goes by the contact
    const due = contactIn > -dt ? Math.max(arm.drawn, arm.fold, arm.lowered) / (Math.max(0, contactIn) + dt) : 0
    // (the other hand of a blow of both no faster than that, and on an arm in its way no faster than it goes round it: `ROUND_RATE`)
    const letGo = other ? Math.max(config.unfoldRate, arm.fold < config.armFold ? Math.min(due, ROUND_RATE) : due) : Math.max(config.strikeUnfoldRate, due)
    holdSpeed(arm, arm.asked, pose, stand, dt, false)
    drawBack(arm, pose, stand, letGo, dt)
    foldOrSwing(arm, pose, stand, other, letGo * dt, strikes)
    putDown(arm, pose, stand, letGo * dt)
    clearOwn(arm, pose, stand)
    holdSpeed(arm, arm.shown, pose, stand, dt, true)
  }
  const forget = (arm: Arm, pose: Float64Array | undefined, drawn: PosedSkeleton | undefined): void => {
    const j = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    arm.waited = 0
    arm.pressed = false
    for (let k = 0; k < 2; k++) {
      const last = k === 0 ? arm.asked : arm.shown
      last.behind = false
      last.known = pose !== undefined
      for (let c = 0; c < 3; c++) last.knuckle[c] = drawn ? drawn.position[j + c]! : NaN
      if (pose) for (let s = 0; s < arm.all.length; s++) last.angles[s] = pose[arm.all[s]!]!
    }
  }
  return {
    knuckleOf: (side) => arms[side].shown.knuckle,
    get holding() {
      return holding()
    },
    reset(pose, drawn) {
      arms.L.drawn = arms.R.drawn = arms.L.swing = arms.R.swing = arms.L.fold = arms.R.fold = arms.L.lowered = arms.R.lowered = 0
      forget(arms.L, pose, drawn)
      forget(arms.R, pose, drawn)
    },
    clear(pose, stand, place, others, count, striking, dt, contactIn = -Infinity, both = false) {
      const first = (leading = striking ?? (holding() ? leading : 'L'))
      bodies = others
      near.length = 0
      calls++
      for (let k = 0; k < count; k++) {
        const body = others[k]!
        const dx = place.x - body.x
        const dz = place.z - body.z
        const c = Math.cos(body.yaw)
        const s = Math.sin(body.yaw)
        // by its pelvis: a body down, or getting up, is drawn a step or more from the place it stood in
        const hips = body.skeleton.index.get('pelvis')! * 3
        if (Math.hypot(dx * c - dz * s - body.posed.position[hips]!, dx * s + dz * c - body.posed.position[hips + 2]!) > reach) continue
        const n = near.length
        turn[n * 5] = Math.cos(place.yaw - body.yaw)
        turn[n * 5 + 1] = Math.sin(place.yaw - body.yaw)
        turn[n * 5 + 2] = dx * c - dz * s
        turn[n * 5 + 3] = (place.y ?? 0) - body.y
        turn[n * 5 + 4] = dx * s + dz * c
        readLead(n, body)
        const { skin } = volumeOf(body.skeleton)
        if (skins[n]?.length !== (skin.length / SKIN) * CAPSULE_AT) skins[n] = new Float64Array((skin.length / SKIN) * CAPSULE_AT)
        skinPlace(skin, body.posed, skins[n]!)
        near.push(k)
      }
      poseSkeleton(skeleton, pose, posed, stand)
      const j = skeleton.index.get(`middleMCP${first}`)! * 3
      const x = posed.position[j]!, y = posed.position[j + 1]!, z = posed.position[j + 2]!
      clearArm(arms[first], pose, stand, null, dt, contactIn)
      clearArm(arms[first === 'L' ? 'R' : 'L'], pose, stand, volume.capsules[first], dt, both ? contactIn : undefined, both)
      // either of them may be the one that gives way once the blow is over
      if (both) arms.L.pressed = arms.R.pressed = true
      return Math.hypot(arms[first].shown.knuckle[0]! - x, arms[first].shown.knuckle[1]! - y, arms[first].shown.knuckle[2]! - z)
    },
  }
}

/** The fist of a blow as its clip has it (the body's frame as it stands): the hand, its middle knuckles at the set-up (`guard`) and at the contact, and its shoulder at the contact. */
export type StrikeFist = {
  readonly hand: Side
  readonly guard: ArrayLike<number>
  readonly knuckle: ArrayLike<number>
  readonly shoulder: ArrayLike<number>
  /** The knuckles of the other hand at the contact, in a blow thrown with both (a shove): it goes to the aim beside this one. */
  readonly other?: ArrayLike<number>
  /** How much of the contact is read off the pose as it is drawn (`StrikeShort.settled`). */
  readonly settled?: number
}

export type FightArms = {
  /** A blow starts with `fist` (null: one no fist is aimed with, a kick). The fist of an aimed one still out goes on coming back from where it was aimed at, not from where its clip has it. */
  begin(fist: StrikeFist | null): void
  /**
   * Takes the fist of the blow playing toward `aim` (the body's frame as it stands; null: thrown in the air) by `weight` (`StrikeArm.aim`), short when it has no room, and the one before it back to the
   * guard; `layer` is how much of the blow the body takes. `down` is the fist of the same blow with the body gone down for it (`StrikeStoop`), the pose that is drawn: its room and its way are measured
   * there; null with the body standing. `beside` moves the place of the other hand of a blow of both (the body's frame, written over) onto what it lands on: as far from the first as the clip has it, it
   * is off a skin that turns away. Answers how far the knuckles stopped from where they were asked to go (metres).
   */
  aim(pose: Float64Array, stand: boolean | 'airborne', aim: ArrayLike<number> | null, weight: number, layer: number, dt: number, down?: StrikeFist | null, beside?: ((goal: Float64Array) => void) | null): number
  /** Between blows (the guard): what a short one left turned of the trunk goes back. */
  settle(pose: Float64Array, layer: number, dt: number): void
  /** Forgets the blows thrown (the body fell): no fist left to bring back, no turn of the trunk to undo. */
  reset(): void
  /** The room of the blow playing at its last aim (`strikeRoomOf`; 1 with none). */
  readonly room: number
  /** The middle knuckles of the blow playing after its last aim (the body's frame as it stands). */
  readonly knuckle: Float64Array
}

/** A short blow has its shoulder all kept back once its weight is a share of one over this. */
const SHORT_RISE = 4
/** A blow coming back is let go once its fist is this near its guard (the share of the way to its contact). */
const BACK_IN_GUARD = 0.02
/** CHOSEN: a blow of both hands goes ahead up to this far to a side, degrees; past it its hands come to either side of the aim, each this far from it at the cone's edge, metres. */
const ASIDE_FROM = 30
const PALM_ASIDE = 0.1

/** The two fists of one body in a fight: the blow playing and the one before it, thrown short from near. Made once per body. */
export const createFightArms = (skeleton: Skeleton, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): FightArms => {
  const arms: Readonly<Record<Side, StrikeArm>> = { L: createStrikeArm(skeleton, 'L'), R: createStrikeArm(skeleton, 'R') }
  const goal = new Float64Array(3)
  const lastGoal = new Float64Array(3)
  /** Where the same hand's blow before this one was aimed, while its goal goes from there to its own: the weight this one began with, and how far it has gone (1: there). */
  const oldGoal = new Float64Array(3)
  let weightAtFirst = 0
  let gone = 1
  const none = new Float64Array(3)
  /** The other hand of a blow of both: where it goes, and what the trunk was turned for the first. */
  const besideGoal = new Float64Array(3)
  /** Where a blow of both goes, before its hands come to either side of it. */
  const blow = new Float64Array(3)
  const beside: StrikeShort = { guard: none, share: 0, weight: 1, load: 0, turn: 0, along: 0, still: true }
  const twists = [poseSlot(skeleton, 'thoracic', 'twist'), poseSlot(skeleton, 'lumbar', 'twist')] as const
  const twistOf = (pose: Float64Array): number => pose[twists[0]]! + pose[twists[1]]!
  /** How much a blow of both hands goes to a side: 0 ahead, 1 at the edge of the cone. */
  const asideOf = (blow: ArrayLike<number>): number => clamp01(((Math.abs(Math.atan2(blow[0]!, blow[2]!)) * 180) / Math.PI - ASIDE_FROM) / (STRIKE_AIM_CONE - ASIDE_FROM))
  /** Whether the first hand of `of` is the one away from the side `blow` goes to. */
  const isInner = (of: StrikeFist, blow: ArrayLike<number>): boolean => blow[0]! * (of.hand === 'L' ? 1 : -1) < 0
  /** Turns `hand` round the body to `share` of the way from where it is to `by` radians round from `blow`, on the side `outer` (1 farther round, -1 less). */
  const placeRound = (blow: ArrayLike<number>, hand: Float64Array, outer: 1 | -1, share: number): void => {
    const way = Math.atan2(blow[0]!, blow[2]!)
    const at = Math.atan2(hand[0]!, hand[2]!)
    const length = Math.hypot(hand[0]!, hand[2]!)
    const to = way + (outer * Math.sign(way) * PALM_ASIDE) / Math.max(PALM_ASIDE, length)
    const round = at + share * Math.atan2(Math.sin(to - at), Math.cos(to - at))
    hand[0] = length * Math.sin(round)
    hand[2] = length * Math.cos(round)
  }
  /** The other hand of `of` beside the first at `goal`, as far from it as the clip has the two, turned to where the blow goes. */
  const aimBeside = (pose: Float64Array, stand: boolean | 'airborne', of: StrikeFist, other: ArrayLike<number>, weight: number, turned: number, onSkin: ((goal: Float64Array) => void) | null): void => {
    const turn = Math.atan2(goal[0]!, goal[2]!) - Math.atan2(of.knuckle[0]!, of.knuckle[2]!)
    const c = Math.cos(turn), s = Math.sin(turn)
    const x = other[0]! - of.knuckle[0]!, z = other[2]! - of.knuckle[2]!
    besideGoal[0] = goal[0]! + x * c + z * s
    besideGoal[1] = goal[1]! + other[1]! - of.knuckle[1]!
    besideGoal[2] = goal[2]! - x * s + z * c
    if (isInner(of, blow)) placeRound(blow, besideGoal, 1, asideOf(blow))
    onSkin?.(besideGoal)
    beside.turn = turned
    // no farther round than the chest already faces: the trunk's turn is the first hand's
    const across = of.hand === 'L' ? 1 : -1
    aimInConeOf(besideGoal, besideGoal, STRIKE_AIM_CONE, twistOf(pose), across, STRIKE_AIM_CONE_ACROSS)
    arms[of.hand === 'L' ? 'R' : 'L'].aim(pose, stand, besideGoal, weight, other, beside, true)
  }
  const short: StrikeShort = { guard: none, share: 0, weight: 1, load: 0, turn: 0, along: 0 }
  /** The blow's fist as it is thrown now: its clip's, or with the body down. */
  let fist: StrikeFist | null = null
  let last: StrikeFist | null = null
  let aimed = false
  let room = 1
  /** How far along its way the blow playing had its fist last frame, and what the trunk is turned for a short one now (degrees, left positive). */
  let along = 0
  let turn = 0
  const turnTo = (to: number, dt: number): void => {
    const most = config.shortTurnRate * dt
    turn += Math.min(most, Math.max(-most, to - turn))
  }
  /** `aim` into `goal`, no nearer to the shoulder of `of` than `shortLeast` of its clip's extension: from there in, it turns to the way the clip throws the fist. */
  const holdOut = (aim: ArrayLike<number>, of: StrikeFist): void => {
    const lack = 1 - room / config.shortLeast
    let length = 0
    let extension = 0
    for (let c = 0; c < 3; c++) extension += (of.knuckle[c]! - of.shoulder[c]!) ** 2
    extension = Math.sqrt(extension)
    for (let c = 0; c < 3; c++) {
      goal[c] = aim[c]! - of.shoulder[c]!
      if (lack > 0) goal[c] = goal[c]! + lack * (of.knuckle[c]! - of.shoulder[c]!)
      length += goal[c]! ** 2
    }
    const scale = lack > 0 ? Math.max(1, (config.shortLeast * extension) / Math.max(1e-6, Math.sqrt(length))) : 1
    for (let c = 0; c < 3; c++) goal[c] = of.shoulder[c]! + goal[c]! * scale
  }
  return {
    get room() {
      return room
    },
    get knuckle() {
      return fist ? arms[fist.hand].knuckle : none
    },
    begin(next) {
      const out = fist && aimed ? fist : null
      last = out?.hand !== next?.hand ? out : null
      if (last) lastGoal.set(goal)
      // the same hand again: its fist is still by the last goal
      gone = out && !last ? 0 : 1
      weightAtFirst = -1
      if (gone === 0) oldGoal.set(blow)
      fist = next
      aimed = false
      room = 1
      along = 0
      if (next) arms[next.hand].reset()
      if (next?.other) arms[next.hand === 'L' ? 'R' : 'L'].reset()
    },
    reset() {
      fist = null
      last = null
      aimed = false
      gone = 1
      room = 1
      along = 0
      turn = 0
    },
    settle(pose, layer, dt) {
      turnTo(0, dt)
      arms.L.turn(pose, turn * layer)
    },
    aim(pose, stand, aim, weight, layer, dt, down = null, onSkin = null) {
      if (down) fist = down
      const share = fist && aim ? shortShareOf((room = strikeRoomOf(aim, fist)), config) : 0
      const straight = twistOf(pose)
      turnTo(share * Math.min(1, weight * SHORT_RISE) * (fist?.hand === 'R' ? -1 : 1) * (config.shortTurnBack + (config.shortTurnHit - config.shortTurnBack) * along), dt)
      short.turn = arms.L.turn(pose, turn * layer)
      if (last) {
        short.guard = last.guard
        short.share = 1
        short.weight = layer
        short.load = 0
        short.settled = 0
        // no turn of the trunk for it (weight 0): the trunk is the new blow's
        arms[last.hand].aim(pose, stand, lastGoal, 0, last.knuckle, short, last.other !== undefined)
        if (short.along <= BACK_IN_GUARD) last = null
      }
      if (!fist) return 0
      const arm = arms[fist.hand]
      if (!aim) {
        arm.lock(pose, stand)
        return 0
      }
      short.guard = fist.guard
      short.share = share
      short.weight = layer
      short.load = config.shortLoad
      short.settled = fist.settled ?? 0
      if (weight < 1e-3 && short.share <= 0) return 0
      holdOut(aim, fist)
      if (gone < 1) {
        if (weightAtFirst < 0) weightAtFirst = weight
        gone = Math.max(gone, clamp01((weight - weightAtFirst) / Math.max(1e-6, 1 - weightAtFirst)))
        for (let c = 0; c < 3; c++) goal[c] = oldGoal[c]! + (goal[c]! - oldGoal[c]!) * smoothstep(gone)
      }
      aimed = true
      blow.set(goal)
      if (fist.other && isInner(fist, blow)) placeRound(blow, goal, -1, asideOf(blow))
      const off = arm.aim(pose, stand, goal, weight, fist.knuckle, short, fist.other !== undefined)
      along = share > 0 ? short.along : 0
      if (fist.other) aimBeside(pose, stand, fist, fist.other, weight, twistOf(pose) - straight, onSkin)
      return off
    },
  }
}
