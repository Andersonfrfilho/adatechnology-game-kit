import type { BodyCapabilities } from '../damage/wound-capabilities'
import { bodyHurtPlaceOf } from './body-blows'
import { samplePose, standOf } from './demo-sequences'
import type { CompiledSequence } from './demo-sequences'
import type { Side } from './joints'
import { SUPPORT_STRIDE, createPose, createPosedSkeleton, lowestSupport, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'
import { createPlantedLegs } from './strike-stoop'
import data from './wound-gait.json'

/**
 * The gait of a wounded body (owner, 2026-12-27: "it must change how it runs or walks depending on where the wound is"), from what it can still do (`BodyCapabilities`) and the body's own walk or run clip.
 *
 * Limp: the clip is read at a warped phase, so the hurt leg is on the floor for less of the cycle and the good one for more; the stride is shorter, the hurt foot lands flat and barely lifts (a stiffer knee),
 * and the trunk leans over it while it carries. Drag: the hurt leg stays behind, turned out, its foot along the floor. Bent: the trunk folded over the belly. Stagger: the trunk sways and the feet go wide.
 *
 * The feet are placed, not blended: one on the floor goes back by exactly what the body advances, whatever changes in the middle of its step, and every change of the gait goes into the next swing. A body with no
 * wound never comes here: its walk is the clip's, bit by bit. Pure: no drawing.
 */
export type LegGaitRules = {
  /** How far the phase is warped: the larger, the shorter the hurt leg's time on the floor. */
  readonly hurry: number
  /** Share of the healthy stride. */
  readonly stride: number
  /** Shares of the foot's pitch as the heel lands and as it pushes off, and of the height it swings at. */
  readonly strike: number
  readonly push: number
  readonly lift: number
  /** The middle of its time on the floor, ahead of the healthy one's, as a share of the hip height. */
  readonly forward: number
  /** Degrees the foot is turned out. */
  readonly turnOut: number
  /** The pelvis lower all along, and lower still over the hurt leg, as shares of the hip height. */
  readonly lower: number
  readonly dip: number
  /** Degrees the trunk goes over the hurt leg while it carries (negative: off it), and forward. */
  readonly lean: number
  readonly nod: number
  /** Share of the arms' swing. */
  readonly arms: number
}
export type WoundGaitRules = {
  /** Seconds (time constant) a wound takes to show whole, and what is left of the pose before it takes to go. */
  readonly ease: number
  readonly settle: number
  readonly limp: LegGaitRules
  readonly drag: LegGaitRules
  /** Both feet of a wounded body, over the rules of the leg: shares of the pitch it lands and pushes off with, of the height it swings at and of the pelvis' rise and fall (a cautious step, shorter than the clip's own), and the least the foot clears the floor by in the middle of its swing, as a share of the hip height. */
  readonly step: { readonly strike: number; readonly push: number; readonly lift: number; readonly rise: number; readonly clear: number }
  /** Running hurt: share of the stride, shorter still than the walk's, whole from the severity `from` on; and the clearance of its swing. */
  readonly running: { readonly stride: number; readonly from: number; readonly clear: number }
  /** Degrees the toes of the dragged foot point down. */
  readonly dragPitch: number
  readonly bent: { readonly stride: number; readonly lumbar: number; readonly thoracic: number; readonly neck: number; readonly head: number }
  /** Whole while more than `from` seconds of it are left; `wide`: metres each foot lands out of its line; `rate`: sways a second. */
  readonly stagger: { readonly from: number; readonly stride: number; readonly speed: number; readonly sway: number; readonly nod: number; readonly wide: number; readonly rate: number }
  /** Standing: the heel of the hurt leg up (degrees), the pelvis over the good one and lower (shares of the hip height), the trunk with it. */
  readonly stand: { readonly heel: number; readonly shift: number; readonly lower: number; readonly lean: number }
}
export const WOUND_GAIT: WoundGaitRules = data

export type WoundGait = {
  /** It changes the walk or the stance now: while false the caller plays the clip as it is. */
  readonly isActive: boolean
  /** Shares of the healthy speeds, eased; `run` is the walk's when it cannot run. */
  readonly speed: { readonly walk: number; readonly run: number }
  readonly canRun: boolean
  /** Share of the healthy stride a cycle of `clip` covers in this frame. */
  strideOf(clip: CompiledSequence): number
  /** How bent the trunk is, 0 to 1. */
  readonly bent: number
  /** The hand on the belly and how much of it is there; the side stays while it goes. */
  readonly hand: { readonly side: Side; readonly weight: number }
  /** Once a frame, before the pose is read. */
  step(dt: number, body: BodyCapabilities): void
  /** The pose of the gait `clip` (a cycle of `stride` metres on a healthy body) at `phase` of it (0: the left foot lands), which has moved on by the body's advance over `stride` times `strideOf` of it. */
  walk(clip: CompiledSequence, stride: number, phase: number, out: Float64Array): void
  /** The weight off the hurt leg, over a standing pose. */
  stand(pose: Float64Array): void
  /** Folds and sways the trunk, `weight` of it. */
  layTrunk(pose: Float64Array, weight: number): void
  reset(): void
}

/** The navel under the place of a blow to the stomach, as a share of the stature. */
const NAVEL_UNDER = 0.075
/** Where the hand of `side` goes on a wounded belly (`WoundGait.hand`), as `bodyHurtPlaceOf` gives a place. */
export const bellyPlaceOf = (skeleton: Skeleton, side: Side): ReturnType<typeof bodyHurtPlaceOf> => {
  const { joint, at } = bodyHurtPlaceOf(skeleton, 'stomach')
  return { joint, at: [at[0], at[1] - NAVEL_UNDER * skeleton.measures.stature, at[2]], side }
}

const SIDES = ['L', 'R'] as const
const DEG = Math.PI / 180
const TAU = Math.PI * 2
const SAMPLES = 100
const SPREAD = 6
/** A sole this near the floor is on it, metres. */
const ON_FLOOR = 0.004
/** Share of the cycle by which a foot that landed is flat. */
const LANDED = 0.12
/** The step is all cautious from the inverse of this severity on. */
const CAUTION = 2
/** Below this a wound no longer shows. */
const NOTHING = 0.002
/** A phase that moves on by more than this in a frame is another walk. */
const PHASE_JUMP = 0.25
/** How fast a dragged foot on the floor slides to its place, times a cycle. */
const DRAG_CATCHES = 20
/** The pelvis comes down at most this share of the hip height for legs that do not reach. */
const DROP_MOST = 0.08
/** Degrees the knee keeps bent at the leg's full reach. */
const KNEE_LEAST = 3
/** Times each foot is put at its height over the floor. */
const FLOOR_PASSES = 3
const INVERSE_PASSES = 24
/** Shares of a run's swing over which the leg goes from its place to the clip's, and back. */
const SWING_ENTERS = 0.2
const SWING_LEAVES = 0.3

const wrap = (x: number): number => x - Math.floor(x)
const mix = (a: number, b: number, w: number): number => a + (b - a) * w
const smooth = (x: number): number => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}

/** `value` a `share` of the way nearer to `target`. */
const eased = (value: number, target: number, share: number): number => (Math.abs(target - value) < NOTHING / 4 ? target : value + (target - value) * share)

/** The left leg of a clip over its cycle, evenly spread: where the foot is under the pelvis (its place flat on the floor), its pitch (radians, toes up), its ball's height and its sole's, and the pelvis' height. */
type LegTable = { readonly along: Float64Array; readonly across: number; readonly pitch: Float64Array; readonly ball: Float64Array; readonly sole: Float64Array; readonly pelvis: Float64Array; readonly highest: number; readonly toeOff: number; /** A run: the heel goes up behind in the swing, which stays the clip's. */ readonly isRun: boolean }
/** The mean over `SPREAD` samples to each side: the keys of a clip turn a foot faster than a placed one can go. */
const mean = (values: Float64Array, k: number): number => {
  let sum = 0
  for (let n = -SPREAD; n <= SPREAD; n++) sum += values[(k + n + SAMPLES) % SAMPLES]!
  return sum / (2 * SPREAD + 1)
}
const readAt = (values: Float64Array, phase: number): number => {
  const x = wrap(phase) * SAMPLES, i = Math.floor(x), u = x - i
  const a = values[(i + SAMPLES - 1) % SAMPLES]!, b = values[i % SAMPLES]!, c = values[(i + 1) % SAMPLES]!, d = values[(i + 2) % SAMPLES]!
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))
}

type Leg = {
  readonly side: Side
  readonly sign: number
  readonly hip: number
  readonly ankle: number
  readonly toes: number
  /** How hurt and how dragged it is, eased. */
  limp: number
  drag: number
  isDown: boolean
  /** Where it is ahead of the pelvis, metres, and what its swing goes from and to. */
  along: number
  from: number
  to: number
  /** Metres out of its line: now, and at the ends of its swing. */
  out: number
  outFrom: number
}

export const createWoundGait = (skeleton: Skeleton, rules: WoundGaitRules = WOUND_GAIT): WoundGait => {
  const joint = (id: string): number => skeleton.index.get(id)!
  const slot = (id: string, axis: string): number => poseSlot(skeleton, id, axis)
  const hipHeight = skeleton.measures.hipHeight
  const pelvis = joint('pelvis')
  const plantLegs = createPlantedLegs(skeleton)
  const base = createPosedSkeleton(skeleton)
  const now = createPosedSkeleton(skeleton)
  const none = new Float64Array(2)
  const hips = Int32Array.of(pelvis, joint('hipL'), joint('hipR'))
  const legJoints = Int32Array.from([pelvis, ...SIDES.flatMap((side) => ['hip', 'knee', 'ankle', 'toes'].map((name) => joint(`${name}${side}`)))])
  const legs = SIDES.map((side): Leg => ({ side, sign: side === 'L' ? 1 : -1, hip: joint(`hip${side}`), ankle: joint(`ankle${side}`), toes: joint(`toes${side}`), limp: 0, drag: 0, isDown: false, along: 0, from: 0, to: 0, out: 0, outFrom: 0 })) as [Leg, Leg]
  const slots = {
    lumbar: slot('lumbar', 'flexion'), thoracic: slot('thoracic', 'flexion'), neck: slot('neck', 'flexion'), head: slot('head', 'flexion'),
    lumbarSide: slot('lumbar', 'lateralFlexion'), thoracicSide: slot('thoracic', 'lateralFlexion'), neckSide: slot('neck', 'lateralFlexion'), headSide: slot('head', 'lateralFlexion'),
    shoulders: SIDES.map((side) => slot(`shoulder${side}`, 'flexion')), toes: SIDES.map((side) => slot(`toes${side}`, 'extension')),
  }
  /** The heel behind the ball and the ball over the floor, metres, the foot flat. */
  const heelBack = ((): number => {
    let back = 0
    for (let r = 0; r < skeleton.support.length; r += SUPPORT_STRIDE) if (skeleton.support[r] === legs[0].ankle) back = Math.min(back, skeleton.support[r + 3]!)
    return skeleton.offset[legs[0].toes * 3 + 2]! - back
  })()
  /** From the hip to the ankle, the leg all but straight, metres. */
  const legLength = ((): number => {
    const [thighAt, shankAt] = [joint('kneeL'), legs[0].ankle].map((j) => [0, 1, 2].map((n) => skeleton.offset[j * 3 + n]!)) as [number[], number[]]
    const c = Math.cos(KNEE_LEAST * DEG), sin = Math.sin(KNEE_LEAST * DEG)
    return Math.hypot(thighAt[0]! + shankAt[0]!, thighAt[1]! + shankAt[1]! * c - shankAt[2]! * sin, thighAt[2]! + shankAt[1]! * sin + shankAt[2]! * c)
  })()
  const ballHigh = skeleton.reference[legs[0].toes * 3 + 1]!
  /** How far the ball is ahead of its flat place with the foot pitched on its heel. */
  const rockOf = (pitch: number): number => (pitch > 0 ? heelBack * (Math.cos(pitch) - 1) - ballHigh * Math.sin(pitch) : 0)
  const bare = createPose(skeleton)
  /** The way of a bend to the body's left. */
  const leftward = ((): number => {
    bare[slots.lumbarSide] = 5
    poseSkeleton(skeleton, bare, base, false)
    bare.fill(0)
    return base.position[joint('head') * 3]! > 0 ? 1 : -1
  })()

  const tables = new Map<CompiledSequence, LegTable>()
  const tableOf = (clip: CompiledSequence): LegTable => {
    const known = tables.get(clip)
    if (known) return known
    const [along, pitch, ball, sole, height] = [0, 1, 2, 3, 4].map(() => new Float64Array(SAMPLES)) as [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array]
    const pose = createPose(skeleton)
    let across = 0
    const { ankle, toes } = legs[0]
    for (let k = 0; k < SAMPLES; k++) {
      samplePose(clip, (k / SAMPLES) * clip.sequence.duration, pose)
      poseSkeleton(skeleton, pose, base, standOf(clip.sequence))
      const [x, y, z, w] = [0, 1, 2, 3].map((n) => base.orientation[ankle * 4 + n]!) as [number, number, number, number]
      pitch[k] = Math.atan2(2 * (y * z - w * x), 1 - 2 * (x * x + y * y))
      along[k] = base.position[toes * 3 + 2]! - base.position[pelvis * 3 + 2]! - rockOf(pitch[k]!)
      ball[k] = base.position[toes * 3 + 1]!
      sole[k] = Math.max(0, lowestSupport(skeleton, base, 'L'))
      height[k] = base.position[pelvis * 3 + 1]!
      across += (base.position[toes * 3]! - base.position[pelvis * 3]!) / SAMPLES
    }
    // a clip's foot may come a few millimetres off just after it lands
    let last = Math.round(SAMPLES * LANDED)
    while (last < SAMPLES && sole[last]! < ON_FLOOR) last++
    const made: LegTable = { along, across, pitch: pitch.map((_, k) => mean(pitch, k)), ball, sole, pelvis: height, highest: Math.max(...height), toeOff: last / SAMPLES, isRun: standOf(clip.sequence) === 'airborne' }
    tables.set(clip, made)
    return made
  }

  let bent = 0
  let sway = 0
  let clock = 0
  let handWeight = 0
  let handSide: Side = 'R'
  let stride = 1
  let canRun = true
  const speed = { walk: 1, run: 1 }
  const hand = { get side() { return handSide }, get weight() { return handWeight } }
  /** The clip walked last and its phase; null: the feet are where a new walk has them. */
  let clipNow: CompiledSequence | null = null
  let phaseNow = 0
  let isWounded = false
  /** What the pose before had over this one, and since when. */
  const left = createPose(skeleton)
  let since = Infinity
  const lastPose = createPose(skeleton)

  /** How the leg `rule` is changed by its wound. */
  const ruleOf = (leg: Leg, rule: keyof LegGaitRules, healthy: number): number => mix(mix(healthy, rules.limp[rule], leg.limp), rules.drag[rule], leg.drag)
  const warpOf = (phase: number): number => {
    const c = Math.cos(TAU * phase)
    return phase + ruleOf(legs[0], 'hurry', 0) * (1 - c) + ruleOf(legs[1], 'hurry', 0) * (1 + c)
  }
  /** The phase that is warped to `target`. */
  const phaseOf = (target: number): number => {
    let low = target - 0.5, high = target + 0.5
    for (let k = 0; k < INVERSE_PASSES; k++) {
      const at = (low + high) / 2
      if (warpOf(at) < target) low = at
      else high = at
    }
    return (low + high) / 2
  }
  /** The most any wound shows, 0 to 1. */
  const wholeOf = (): number => Math.min(1, Math.max(legs[0].limp, legs[1].limp, legs[0].drag, legs[1].drag, bent, sway))
  /** The cautious step comes in with the wound. */
  const cautious = (share: number): number => mix(1, share, smooth(wholeOf() * CAUTION))
  const isShown = (): boolean => legs[0].limp + legs[1].limp + legs[0].drag + legs[1].drag + bent + sway > NOTHING
  /** How much a leg carries at `phase` of its own cycle: 1 in the middle of its time on the floor, 0 half a cycle away. */
  const carryOf = (phase: number, toeOff: number): number => 0.5 + 0.5 * Math.cos(TAU * (phase - toeOff / 2))
  const leanTo = (pose: Float64Array, degrees: number): void => {
    const bend = degrees * leftward
    pose[slots.lumbarSide] = pose[slots.lumbarSide]! + bend * 0.45
    pose[slots.thoracicSide] = pose[slots.thoracicSide]! + bend * 0.55
    pose[slots.neckSide] = pose[slots.neckSide]! - bend * 0.35
    pose[slots.headSide] = pose[slots.headSide]! - bend * 0.2
  }
  const nod = (pose: Float64Array, degrees: number): void => {
    pose[slots.lumbar] = pose[slots.lumbar]! + degrees * 0.55
    pose[slots.thoracic] = pose[slots.thoracic]! + degrees * 0.45
    pose[slots.neck] = pose[slots.neck]! - degrees * 0.45
    pose[slots.head] = pose[slots.head]! - degrees * 0.25
  }

  const soles = new Float64Array(2)
  /** How much of each leg is the clip's own (the swing of a run). */
  const inSwing = new Float64Array(2)
  const keyedLegs = createPose(skeleton)
  const legSlots = SIDES.map((side) => ['hip', 'knee', 'ankle', 'toes'].flatMap((name) => Array.from({ length: skeleton.slotCount[joint(`${name}${side}`)]! }, (_, k) => skeleton.slot[joint(`${name}${side}`)]! + k)))
  /** Lays the legs with the pelvis at `height`. */
  const under = (pose: Float64Array, height: number): void => {
    pose[1] = height - skeleton.reference[pelvis * 3 + 1]!
    poseJoints(skeleton, pose, now, hips, 0, hips.length)
    plantLegs(pose, base, now, none, none)
  }
  /** How much lower than it is in `now` the pelvis has to be for both legs to reach their feet. */
  const shortBy = (): number => {
    let drop = 0
    for (const leg of legs) {
      const q = leg.ankle * 4, o = leg.toes * 3
      const x = base.orientation[q]!, y = base.orientation[q + 1]!, z = base.orientation[q + 2]!, w = base.orientation[q + 3]!
      const ox = skeleton.offset[o]!, oy = skeleton.offset[o + 1]!, oz = skeleton.offset[o + 2]!
      const tx = 2 * (y * oz - z * oy), ty = 2 * (z * ox - x * oz), tz = 2 * (x * oy - y * ox)
      const ax = ox + w * tx + y * tz - z * ty, ay = oy + w * ty + z * tx - x * tz, az = oz + w * tz + x * ty - y * tx
      const dx = base.position[leg.toes * 3]! - ax - now.position[leg.hip * 3]!, dz = base.position[leg.toes * 3 + 2]! - az - now.position[leg.hip * 3 + 2]!
      const down = Math.sqrt(Math.max(0, legLength * legLength - dx * dx - dz * dz))
      drop = Math.max(drop, now.position[leg.hip * 3 + 1]! - (base.position[leg.toes * 3 + 1]! - ay) - down)
    }
    return Math.min(drop, DROP_MOST * hipHeight)
  }
  /** Puts both feet where `base` has them, each sole at its height in `soles`, the pelvis at `height` or as much lower as the legs ask. */
  const plant = (pose: Float64Array, height: number): void => {
    under(pose, height)
    const lowest = height - DROP_MOST * hipHeight
    let at = height - shortBy()
    for (let pass = 0; pass < FLOOR_PASSES; pass++) {
      under(pose, at)
      poseJoints(skeleton, pose, now, legJoints, 0, legJoints.length)
      for (let k = 0; k < 2; k++) {
        const ball = legs[k]!.toes * 3 + 1
        // by how deep the foot is under its ball: a leg at its range leaves the foot elsewhere, and its height says nothing
        base.position[ball] = soles[k]! + now.position[ball]! - lowestSupport(skeleton, now, legs[k]!.side)
      }
      // a foot put lower may be out of reach again: left there, the leg would snap straight and drag the foot down
      at = Math.max(lowest, at - shortBy())
    }
    under(pose, at)
    pose[1] = Math.max(0, Math.min(soles[0]!, soles[1]!))
  }
  /** The foot of `leg` in `base`: its ball at `along` and `across` from the pelvis and `high`, pitched and turned out. */
  const placeFoot = (leg: Leg, across: number, along: number, high: number, pitch: number, turnOut: number): void => {
    const at = leg.toes * 3
    base.position[at] = base.position[pelvis * 3]! + leg.sign * across
    base.position[at + 1] = high
    base.position[at + 2] = base.position[pelvis * 3 + 2]! + along
    const q = leg.ankle * 4, half = -pitch / 2, turned = (leg.sign * turnOut * DEG) / 2
    base.orientation[q] = Math.cos(turned) * Math.sin(half)
    base.orientation[q + 1] = Math.sin(turned) * Math.cos(half)
    base.orientation[q + 2] = -Math.sin(turned) * Math.sin(half)
    base.orientation[q + 3] = Math.cos(turned) * Math.cos(half)
  }

  /** Where the foot of `leg` is at `own` of its warped cycle, the phase having moved on by `moved`; its swing's share `through`. */
  const advance = (leg: Leg, table: LegTable, own: number, moved: number, metres: number, isNew: boolean): void => {
    const { toeOff } = table
    const offset = leg.side === 'L' ? 0 : -0.5
    const lands = phaseOf(offset), lifts = phaseOf(offset + toeOff)
    const middle = (readAt(table.along, 0) + readAt(table.along, toeOff)) / 4 + readAt(table.along, toeOff / 2) / 2 + ruleOf(leg, 'forward', 0) * hipHeight
    const half = (metres * (lifts - lands)) / 2
    const isDown = own < toeOff
    if (isNew) {
      leg.from = middle - half
      leg.to = middle + half
      leg.out = leg.outFrom = 0
      // the healthy walk's own place while no wound shows yet
      const share = Math.min(1, wholeOf() * 10)
      leg.along = mix(readAt(table.along, own), middle + half - metres * wrap(phaseNow - lands), share)
    } else if (isDown) {
      // it lands at the end of its swing; one that had only begun to lift (the wound turned its cycle back) comes down where it is
      const isLanding = !leg.isDown && moved >= 0 === own < toeOff / 2
      if (isLanding) leg.along = moved >= 0 ? middle + half : middle - half
      else {
        leg.along -= metres * moved
        // a dragged foot slides to where its healing leg wants it: left behind, no ankle would keep it flat
        if (leg.drag > NOTHING) leg.along = mix(leg.along, middle + half - metres * (phaseNow - lands - Math.round(phaseNow - lands - toeOff / 2)), -Math.expm1(-Math.abs(moved) * leg.drag * DRAG_CATCHES))
      }
    } else if (leg.isDown) {
      if (moved >= 0) leg.from = leg.along
      else leg.to = leg.along
      leg.outFrom = leg.out
    }
    leg.isDown = isDown
    if (isDown) return
    if (moved >= 0) leg.to = middle + half
    else leg.from = middle - half
    const u = (own - toeOff) / (1 - toeOff)
    const slope = -metres * (1 - (lifts - lands))
    const u2 = u * u, u3 = u2 * u
    leg.along = leg.from * (2 * u3 - 3 * u2 + 1) + leg.to * (3 * u2 - 2 * u3) + slope * (u3 - 2 * u2 + u + (u3 - u2))
    leg.out = mix(leg.outFrom, sway * rules.stagger.wide * (1 + Math.sin(clock * 5 + leg.sign)), smooth(moved >= 0 ? u : 1 - u))
  }

  const strideOf = (clip: CompiledSequence): number => {
    if (!tableOf(clip).isRun) return stride
    return stride * mix(1, rules.running.stride, smooth(wholeOf() / rules.running.from))
  }

  const walkWounded = (clip: CompiledSequence, metres: number, phase: number, out: Float64Array): void => {
    const table = tableOf(clip)
    let moved = phase - phaseNow
    moved -= Math.round(moved)
    const isNew = clipNow !== clip || Math.abs(moved) > PHASE_JUMP
    clipNow = clip
    phaseNow = phase
    const warped = warpOf(phase)
    samplePose(clip, wrap(warped) * clip.sequence.duration, out)
    let lean = 0, forward = 0, lower = 0, swing = 1
    for (const leg of legs) {
      const own = wrap(warped + (leg.side === 'L' ? 0 : 0.5))
      const carries = carryOf(own, table.toeOff)
      const hurt = Math.max(leg.limp, leg.drag)
      advance(leg, table, own, moved, metres * strideOf(clip), isNew)
      lean += leg.sign * ruleOf(leg, 'lean', 0) * (leg.drag > leg.limp ? 1 - 0.4 * carries : 0.15 + 0.85 * carries)
      forward += ruleOf(leg, 'nod', 0) * (0.35 + 0.65 * carries)
      lower += ruleOf(leg, 'lower', 0) + ruleOf(leg, 'dip', 0) * carries
      if (hurt > 0) swing *= ruleOf(leg, 'arms', 1)
    }
    leanTo(out, lean)
    nod(out, forward)
    for (const at of slots.shoulders) out[at] = out[at]! * swing
    poseSkeleton(skeleton, out, base, standOf(clip.sequence))
    for (let k = 0; k < 2; k++) {
      const leg = legs[k]!
      const own = wrap(warped + (k === 0 ? 0 : 0.5))
      const keyed = readAt(table.pitch, own)
      const down = ((leg.drag * rules.dragPitch) * DEG) * (leg.isDown ? 0.6 : 1)
      const push = ruleOf(leg, 'push', 1) * cautious(rules.step.push)
      const pitch = keyed * (keyed > 0 ? ruleOf(leg, 'strike', 1) * cautious(rules.step.strike) : push) - down
      // the toes lie on the floor under a foot whose heel is up, and are still bent as it comes level
      base.angles[slots.toes[k]!] = base.angles[slots.toes[k]!]! * push + down / DEG
      // up to `ON_FLOOR` as the toes leave: a leg at its reach turns millimetres into degrees at the knee
      const sole = leg.isDown && own < table.toeOff / 2 ? 0 : Math.max(0, readAt(table.sole, own))
      const through = leg.isDown ? 0 : (own - table.toeOff) / (1 - table.toeOff)
      const clear = (table.isRun ? rules.running.clear : rules.step.clear) * hipHeight * (1 - leg.drag) * 4 * through * (1 - through)
      const clips = table.isRun ? smooth(through / SWING_ENTERS) * smooth((1 - through) / SWING_LEAVES) : 0
      inSwing[k] = clips
      soles[k] = mix(sole * ruleOf(leg, 'lift', 1) * cautious(rules.step.lift), sole, clips) + clear
      const high = readAt(table.ball, own) - sole + soles[k]!
      const tilt = mix(pitch, keyed, clips)
      placeFoot(leg, table.across + leg.out, mix(leg.along, readAt(table.along, own), clips) + rockOf(tilt), high, tilt, ruleOf(leg, 'turnOut', 0) * (1 - clips))
    }
    if (table.isRun) keyedLegs.set(out)
    plant(out, table.highest - (table.highest - readAt(table.pelvis, warped)) * (table.isRun ? 1 : cautious(rules.step.rise)) - lower * hipHeight)
    if (table.isRun) for (let k = 0; k < 2; k++) for (const at of legSlots[k]!) out[at] = mix(out[at]!, keyedLegs[at]!, inSwing[k]!)
  }

  return {
    get isActive() {
      return isWounded || isShown() || since < rules.settle
    },
    speed,
    get canRun() {
      return canRun
    },
    strideOf,
    get bent() {
      return bent
    },
    hand,
    step(dt, body) {
      since += dt
      clock = sway > NOTHING ? clock + dt : 0
      const share = dt > 0 ? -Math.expm1(-dt / rules.ease) : 0
      const { walk, run, trunk } = body
      for (const leg of legs) {
        const isHurt = walk.side === leg.side
        const isDragged = isHurt && (walk.gait === 'drag' || walk.gait === 'crawl')
        leg.limp = eased(leg.limp, isHurt && !isDragged ? walk.severity : 0, share)
        leg.drag = eased(leg.drag, isDragged ? 1 : 0, share)
      }
      bent = eased(bent, trunk.bent, share)
      sway = eased(sway, Math.min(1, body.stagger / rules.stagger.from), share)
      if (trunk.hand) handSide = handWeight < 0.05 ? trunk.hand : handSide
      handWeight = eased(handWeight, trunk.hand === handSide && trunk.bent > 0 ? 1 : 0, share)
      canRun = run.isAllowed
      const dazed = mix(1, rules.stagger.speed, sway)
      speed.walk = eased(speed.walk, walk.speed * dazed, share)
      speed.run = eased(speed.run, run.isAllowed ? run.speed * dazed : 0, share)
      stride = mix(1, rules.bent.stride, bent) * mix(1, rules.stagger.stride, sway) * ruleOf(legs[0], 'stride', 1) * ruleOf(legs[1], 'stride', 1)
    },
    walk(clip, metres, phase, out) {
      const shows = isShown()
      if (shows !== isWounded) {
        // what the walk had up to here goes little by little, over the feet as they are now
        if (shows) {
          const isSame = clipNow === null
          samplePose(clip, wrap(phase) * clip.sequence.duration, lastPose)
          if (isSame) phaseNow = phase
          walkWounded(clip, metres, phase, out)
          for (let k = 0; k < left.length; k++) left[k] = lastPose[k]! - out[k]!
        } else {
          samplePose(clip, wrap(phase) * clip.sequence.duration, out)
          for (let k = 0; k < left.length; k++) left[k] = lastPose[k]! - out[k]!
          clipNow = null
        }
        isWounded = shows
        since = 0
      } else if (shows) walkWounded(clip, metres, phase, out)
      else samplePose(clip, wrap(phase) * clip.sequence.duration, out)
      if (since < rules.settle) {
        const w = 1 - smooth(since / rules.settle)
        for (let k = 0; k < out.length; k++) out[k] = out[k]! + left[k]! * w
      }
      lastPose.set(out)
    },
    stand(pose) {
      isWounded = isShown()
      since = Infinity
      clipNow = null
      const [a, b] = legs
      const hurtL = Math.max(a.limp, a.drag), hurtR = Math.max(b.limp, b.drag)
      const most = Math.max(hurtL, hurtR)
      if (most <= NOTHING) return
      const { stand } = rules
      poseSkeleton(skeleton, pose, base, true)
      const height = base.position[pelvis * 3 + 1]!
      for (const leg of legs) {
        const hurt = leg.side === 'L' ? hurtL : hurtR
        const at = leg.toes * 3
        const pitch = -stand.heel * DEG * hurt
        const across = leg.sign * (base.position[at]! - base.position[pelvis * 3]!), along = base.position[at + 2]! - base.position[pelvis * 3 + 2]!
        placeFoot(leg, across, along, base.position[at + 1]!, pitch, 0)
      }
      soles.fill(0)
      const over = (hurtR - hurtL) * stand.shift * hipHeight
      pose[0] = pose[0]! + over
      leanTo(pose, (hurtR - hurtL) * stand.lean)
      plant(pose, height - most * stand.lower * hipHeight)
      pose[1] = 0
    },
    layTrunk(pose, weight) {
      const fold = bent * weight, dazed = sway * weight
      if (fold <= NOTHING && dazed <= NOTHING) return
      const swing = TAU * rules.stagger.rate * clock
      pose[slots.lumbar] = pose[slots.lumbar]! + fold * rules.bent.lumbar + dazed * rules.stagger.nod * (0.5 + 0.3 * Math.sin(swing * 0.7))
      pose[slots.thoracic] = pose[slots.thoracic]! + fold * rules.bent.thoracic + dazed * rules.stagger.nod * 0.5
      pose[slots.neck] = pose[slots.neck]! - fold * rules.bent.neck + dazed * rules.stagger.nod * 0.5
      pose[slots.head] = pose[slots.head]! - fold * rules.bent.head
      const side = dazed * rules.stagger.sway * leftward * (Math.sin(swing) + 0.4 * Math.sin(swing * 1.7))
      pose[slots.lumbarSide] = pose[slots.lumbarSide]! + side
      pose[slots.thoracicSide] = pose[slots.thoracicSide]! + side * 0.6
      pose[slots.headSide] = pose[slots.headSide]! + side * 0.5
    },
    reset() {
      for (const leg of legs) leg.limp = leg.drag = 0
      bent = sway = clock = handWeight = 0
      stride = 1
      speed.walk = speed.run = 1
      canRun = true
      isWounded = false
      since = Infinity
      clipNow = null
    },
  }
}
