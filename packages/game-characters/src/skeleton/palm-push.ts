import type { AimBody, AimRegion } from './aim-region'
import { createBodySkin } from './body-skin'
import type { BodySkin } from './body-skin'
import { EMPTY_HAND_ULNAR, steadyWrist } from './empty-hand'
import { palmOfWrist } from './hand-grip'
import { createReachSolver } from './interaction/reach'
import type { ReachPoint, ReachSolver } from './interaction/reach'
import type { Side } from './joints'
import type { KickerFrame } from './planted-kick'
import { createPose, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A shove with both palms on the part of the body it is aimed at (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"): the shoulders, the chest or the belly, or the back at the same heights
 * when the body has its back turned. The trunk leans and the arms go until each palm is flat on the skin; the legs stay as the clip has them. What is laid on the pose is the difference from the clip's own
 * contact by the weight of the moment, so the clip's timing and its way stay.
 */
export type PushPlace = 'shoulders' | 'chest' | 'belly'

/** The regions the aim picks a shove's place among; an aim elsewhere (the head, a leg) goes to the nearest of them. */
export const PUSH_REGIONS: readonly AimRegion[] = ['upperArmL', 'upperArmR', 'chest', 'ribsL', 'ribsR', 'stomach', 'pelvis']
export const pushPlaceOf = (region: AimRegion): PushPlace => (region === 'upperArmL' || region === 'upperArmR' ? 'shoulders' : region === 'stomach' || region === 'pelvis' ? 'belly' : 'chest')

/** How far to each side of the middle the palms land, as a share of half the breadth of the shoulders (shoulder joint to shoulder joint), and of the way from the hips up to the shoulders how high. All CHOSEN. */
export const PUSH_PLACES: Readonly<Record<PushPlace, { readonly across: number; readonly height: number }>> = {
  shoulders: { across: 0.82, height: 0.94 },
  chest: { across: 0.5, height: 0.74 },
  belly: { across: 0.45, height: 0.38 },
}

/** How the posture of the contact is found. All CHOSEN. */
export type PalmPushConfig = {
  /** The steps of the solve as the shove begins, and each frame it is followed. */
  readonly planSteps: number
  readonly frameSteps: number
  /** How much the turn of the hand counts against the place of the palm: flat on the skin, the fingers up. */
  readonly flat: number
  readonly upright: number
  /** What is left between the palm and the skin, metres. */
  readonly skin: number
}
export const PALM_PUSH_DEFAULTS: PalmPushConfig = { planSteps: 24, frameSteps: 6, flat: 0.2, upright: 0.06, skin: 0.002 }

/** Where a palm may meet the skin first: its middle, the knuckles at its two ends and its heel. By the hand's points of the solve. */
const SPOTS = { middle: 0, index: 6, little: 10, heel: 11 } as const
export type PalmSpot = keyof typeof SPOTS
export const PALM_SPOTS = Object.keys(SPOTS) as readonly PalmSpot[]

export type PalmPush = {
  /** A shove starts: `contactPose` is its clip's whole pose at the contact (copied). */
  begin(contactPose: Float64Array): void
  /**
   * How far the farther palm stays from `place` of `other` (its `skin` read by the caller), the body that shoves standing at `frame` as at the contact (metres): the posture found, some milliseconds. `keep`
   * makes it the shove's.
   */
  attempt(place: PushPlace, other: AimBody, skin: BodySkin, frame: KickerFrame): number
  keep(): void
  /**
   * Takes the shove of `pose` to `place` of `other` (its `skin` read by the caller) by `weight` (0 the clip's, 1 the palms on it), the body that shoves standing at `frame`. `follow` false (after the contact)
   * goes back from the posture it had. Answers how far the farther palm is from where it was asked to be (metres).
   */
  lay(pose: Float64Array, place: PushPlace, other: AimBody, skin: BodySkin, frame: KickerFrame, weight: number, follow?: boolean): number
  /**
   * The same down on a body on the floor or getting up: both palms on its skin about `point` (world), met on the way there from between the shoulders of `pose`, the body that shoves gone down for it. `then` is
   * that body's skin as it is by the contact, `now` as it is this frame: the palms come down on the first from over it, the arms out of the second. With `point` null (after the contact) they leave the place they
   * had the way they came. `weight` as in `lay`; `begin` starts it. Answers how far the farther palm is from where it was asked to be (metres), Infinity with no skin there for both.
   */
  press(pose: Float64Array, point: ArrayLike<number> | null, then: BodySkin, now: BodySkin, frame: KickerFrame, weight: number): number
  /**
   * The middle of the palm's skin of `side` on the body posed as `posed` (its own frame), into `out`; or another `spot` of the palm, inside the hand. Answers how far under the hand's skin what it wrote is, metres
   * (0 for the middle).
   */
  palmAt(posed: PosedSkeleton, side: Side, out: Float64Array, spot?: PalmSpot): number
}

const SIDES = ['L', 'R'] as const
/** The points of a hand the solve reads: the palm's skin, one behind it (the palm flat), one toward the fingers (the hand upright), and the ones only kept out of the other body (the last five, the hand's edges, its heel under the little finger and the end of its longest finger, by `press`). */
const PER_HAND = 12
const ELBOW = 5
/** How far past its last joint a finger ends, of the bone before that one. */
const TIP = 0.8
/** The frame of who shoves, in itself. */
const HERE: KickerFrame = { x: 0, y: 0, z: 0, yaw: 0 }
/** From the palm to the point behind it, metres. */
const BEHIND = 0.1
/** The search for the skin ahead of a palm: from this far before the middle of the other body to this far past it, and how near counts as on it (metres). */
const BEFORE = 0.5
const PAST = 0.15
const TOUCH = 5e-4
/** How much of the distance read is gone at a time along the way down: beside a flat part it says up to two and a half times what there is, and the way would go through the body. */
const SURE = 0.4
/** Down on a body on the floor: how far each palm is from the middle of the two, how much nearer to who shoves than the point that middle is tried (metres), and the turns of the pair tried (degrees: beside each other as who shoves sees them, then one past the other). */
const APART = 0.09
const NEARER: readonly number[] = [0, 0.08, 0.16]
/** The same past the point, only where nothing nearer has skin for both: a body lying on its side is met at its near edge, and the palms would come down before it. */
const FARTHER: readonly number[] = [-0.08, -0.16]
const MIDDLES = [...NEARER, ...FARTHER]
const PAIR_TURNS: readonly number[] = [0, 30, -30, 60, -60, 90]
/** How far from the middle of a palm the hand is felt for in what rises beside it, metres, and the ways. */
const HAND_ROUND = 0.045
const ACROSS_WAYS: readonly (readonly [number, number, number])[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
/** A pair is looked for again every so many frames, until this much of the weight; one asked for later in the lists has to spare the farther arm this much each (metres). */
const LOOKED = 5
const PAIRED = 0.9
const LATER = 0.004
/** The pair the palms are on their way to is left only for one better by this much, metres. */
const HELD = 0.015
/** What the bend of the wrist takes off the arm held straight, metres; the posture is looked for afresh when it is left farther than `ASTRAY` from the palms' places. */
const WRIST_BENT = 0.06
const ASTRAY = 0.02
/** A posture found anew is gone over to until this much of the weight (at once from there on), and what the arms still lack to it is this much of it a frame later. */
const GONE_OVER = 0.92
const LEFT_EACH = 0.55
/** What is left of that way under this is nothing (degrees), and how much of it is gone at a time where it goes through the body. */
const PASSES = 0.05
const PASSED = 0.25
/** From how far over the skin the palms of `press` come down on it, and how much of the weight has the arms wholly laid on their way there. */
const OVER = 0.22
const LAID = 0.4
/** From this much of the weight on they go to the skin as it is that frame. */
const LANDS = 0.97
/**
 * What `press` leaves between the palm and the skin, and round the rest of the hand, metres: the flesh drawn is fuller than the skin the palms are laid on. Round the fingers no less than under the palm: at the
 * end of the arms' reach the hand is not flat, and they went 3.5 cm into the breast (its flesh is up to 2.8 cm over that skin).
 */
const FLESH = 0.012
/** The same once they have landed: the body struck comes up under them as they leave it. */
const LEAVING = 0.03
const ROUND = 0.014
/** How deep a hand may go on its way over to a posture found, past what is kept round it, or past that posture's own depth, metres. */
const PASSING = 0.008
/** A place of `press` in the body as it is this frame goes back out of it the way it came, in so many goes at most. */
const BACK_OUT = 8
/** How much less the turn of the hand counts where nothing else gets the palm to its place. */
const LOOSE = 0.25
/** How much more than on a body standing the place of the palms counts against their turn, in `press`: the arms are near their end there. */
const PLACED = 3
/** With no skin ahead the palm goes in toward the middle by this share, this many times. */
const INWARD = 0.6
const TRIES = 5
/** A posture this near is taken as it is (metres). */
const ENOUGH = 0.008
/** The elbows bent back, to look for a posture from (degrees). */
const FOLDED: Readonly<Record<string, number>> = { 'shoulder.flexion': 10, 'shoulder.abduction': 35, 'elbow.flexion': 125, 'wrist.flexion': -60 }
/** How much further the trunk is bowed over a body on the floor, to look from there too (degrees). */
const BOWED: Readonly<Record<string, number>> = { 'lumbar.flexion': 20, 'thoracic.flexion': 15 }

export const createPalmPush = (skeleton: Skeleton, config: PalmPushConfig = PALM_PUSH_DEFAULTS): PalmPush => {
  const reference = (id: string): readonly [number, number, number] => {
    const j = skeleton.index.get(id)! * 3
    return [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!]
  }
  const tipOf = (side: Side): readonly [number, number, number] => {
    const last = reference(`middleDIP${side}`), before = reference(`middlePIP${side}`)
    return [last[0] + (last[0] - before[0]) * TIP, last[1] + (last[1] - before[1]) * TIP, last[2] + (last[2] - before[2]) * TIP]
  }
  const half = skeleton.measures.sections.hand.thickness / 2
  /** From the middle of the hand to its edge under the little finger, half its thickness in. */
  const rim = skeleton.measures.sections.hand.breadth / 2 - half
  // in the reference pose the arms hang with the palms to the thighs
  const pointsOf = (side: Side): readonly ReachPoint[] => {
    const wrist = reference(`wrist${side}`)
    const inward = side === 'L' ? -1 : 1
    const palm = palmOfWrist(skeleton, side)
    const at = (x: number, y: number): ReachPoint => ({ joint: `wrist${side}`, at: [wrist[0] + inward * x, wrist[1] - y, wrist[2]] })
    return [at(half, palm), at(half - BEHIND, palm), at(half, 2 * palm), { joint: `middleDIP${side}`, at: reference(`middleDIP${side}`) }, { joint: `wrist${side}`, at: wrist }, { joint: `elbow${side}`, at: reference(`elbow${side}`) }, { joint: `indexMCP${side}`, at: reference(`indexMCP${side}`) }, { joint: `littlePIP${side}`, at: reference(`littlePIP${side}`) }, { joint: `thumbIP${side}`, at: reference(`thumbIP${side}`) }, { joint: `middleDIP${side}`, at: tipOf(side) }, { joint: `littleMCP${side}`, at: reference(`littleMCP${side}`) }, { joint: `wrist${side}`, at: [wrist[0], wrist[1] - palm / 2, wrist[2] - rim] }]
  }
  const points = SIDES.flatMap(pointsOf)
  const finger = skeleton.measures.sections.hand.fingerBreadth / 2
  const radii = [half, half, half, finger, half, half * 2, half, finger, finger, 0, half, half]
  const names = [
    ...['lumbar.flexion', 'lumbar.twist', 'thoracic.flexion', 'thoracic.twist'],
    ...SIDES.flatMap((side) => [`clavicle${side}.protraction`, `shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`, `forearm${side}.pronation`, `wrist${side}.flexion`, `wrist${side}.radialDeviation`]),
  ]
  const keptOf = (of: readonly number[]): readonly number[] => SIDES.flatMap((_, k) => of.map((n) => k * PER_HAND + n))
  const solver = createReachSolver(steadyWrist(skeleton, EMPTY_HAND_ULNAR), names, points, keptOf([3, 4, 5, 6]))
  const keptLow = keptOf([3, 4, 5, 6, 7, 8, 9, 10, 11])
  const HANDS = keptOf([0, 3, 4, 6, 7, 8, 9, 10, 11])
  const { slots } = solver
  /** The solver of `press`, made at the first one: the trunk bends to a side too, and the shoulders go up, so that both arms get as far down. */
  let low: ReachSolver | null = null
  const lowSolver = (): ReachSolver => (low ??= createReachSolver(steadyWrist(skeleton, EMPTY_HAND_ULNAR), [...names, 'lumbar.lateralFlexion', 'thoracic.lateralFlexion', 'clavicleL.elevation', 'clavicleR.elevation'], points, keptLow))
  const weights = Float64Array.from(points, (_, k) => [1, config.flat, config.upright][k % PER_HAND] ?? 0)
  const targets = new Float64Array(points.length * 3)
  const placed = new Float64Array(points.length * 3)
  const clip = createPose(skeleton)
  const goal = createPose(skeleton)
  const trial = createPose(skeleton)
  const best = createPose(skeleton)
  const free = weights.map((w, k) => (k % PER_HAND === 0 ? w : 0))
  /** The weights of `press`, and the palm on its place before it is flat there: where the wrist does not bend that far. */
  const placing = weights.map((w, k) => (k % PER_HAND === 0 ? w * PLACED : w))
  const loose = placing.map((w, k) => (k % PER_HAND === 0 ? w : w * LOOSE))
  let volume: BodySkin | null = null
  let c = 1, s = 0, fx = 0, fy = 0, fz = 0
  const distance = (x: number, y: number, z: number): number => volume!.distance(fx + x * c + z * s, fy + y, fz - x * s + z * c)
  /** `ROUND` while `press` solves. */
  let round = 0
  /** The thighs and the shins of who shoves: gone down, its hands pass by its own knees. Kept out of while `press` solves. */
  const legs = createBodySkin((region) => /^(thigh|shin)/.test(region))
  const depthOf = (x: number, y: number, z: number, point: number): number => {
    const keeps = radii[point % PER_HAND]! + round
    const depth = Math.max(0, keeps - distance(x, y, z))
    return round > 0 && point % PER_HAND !== ELBOW ? Math.max(depth, keeps - legs.distance(x, y, z, keeps)) : depth
  }
  const middle = new Float64Array(9)
  /** The palms of `press`: the way each goes (the frame of who shoves), what the posture found adds to the pose, and the pair that met skin last. */
  const down = new Float64Array(3)
  const added = createPose(skeleton)
  const left = createPose(skeleton)
  const raised = new Float64Array(points.length * 3)
  let pair = 0
  /** A way down that goes past the body ends on the skin nearest to it: no pair meets the skin with both. */
  let beside = false
  /** The shove began with no pair on the skin at the point or nearer: the edge of a body lying on its side. */
  let edge = false
  const met = new Float64Array(6)
  /** Where a place in `met` was before the skin went from under it. */
  const was = new Float64Array(3)
  let frames = 0
  let pressing = false
  let reached = false
  /** The frame of the contact itself is past. */
  let landed = false

  /** The middle of the hips and of the shoulders of `other` in the frame of who shoves, and the way across its shoulders. */
  const readTrunk = (other: AimBody): void => {
    const p = other.posed.position
    const oc = Math.cos(other.frame.yaw), os = Math.sin(other.frame.yaw)
    const write = (l: number, r: number, wl: number, wr: number, at: number): void => {
      const x = p[l]! * wl + p[r]! * wr, y = p[l + 1]! * wl + p[r + 1]! * wr, z = p[l + 2]! * wl + p[r + 2]! * wr
      // a place (the weights add up to 1) is moved with the body, a way (to 0) only turned
      const share = wl + wr
      const wx = x * oc + z * os + (other.frame.x - fx) * share, wz = -x * os + z * oc + (other.frame.z - fz) * share
      middle[at] = wx * c - wz * s
      middle[at + 1] = y + (other.frame.y - fy) * share
      middle[at + 2] = wx * s + wz * c
    }
    const j = (id: string): number => other.skeleton.index.get(id)! * 3
    write(j('hipL'), j('hipR'), 0.5, 0.5, 0)
    write(j('shoulderL'), j('shoulderR'), 0.5, 0.5, 3)
    write(j('shoulderL'), j('shoulderR'), 0.5, -0.5, 6)
  }
  /** The way out of the skin at (`x`, `y`, `z`), unit, into `normal`; `steep`, how much `distance` grows a metre that way (more than one beside a flat part). */
  let steep = 1
  const normal = new Float64Array(3)
  const normalAt = (x: number, y: number, z: number): void => {
    const e = 0.004
    normal[0] = distance(x + e, y, z) - distance(x - e, y, z)
    normal[1] = distance(x, y + e, z) - distance(x, y - e, z)
    normal[2] = distance(x, y, z + e) - distance(x, y, z - e)
    const length = Math.hypot(...normal) || 1
    steep = length / (2 * e)
    for (let n = 0; n < 3; n++) normal[n] = normal[n]! / length
  }
  /** How far a hand laid flat on the skin at (`x`, `y`, `z`) is in what rises beside it (an arm over the chest, a thigh), metres: each way it reaches, half its thickness over the skin. */
  const crowdedAt = (x: number, y: number, z: number): number => {
    normalAt(x, y, z)
    const [nx, ny, nz] = [normal[0]!, normal[1]!, normal[2]!]
    let deepest = 0
    for (const [dx, dy, dz] of ACROSS_WAYS) {
      const out = dx * nx + dy * ny + dz * nz
      const tx = dx - out * nx, ty = dy - out * ny, tz = dz - out * nz
      const length = Math.hypot(tx, ty, tz)
      if (length < 0.3) continue
      const go = HAND_ROUND / length
      deepest = Math.max(deepest, half - distance(x + nx * half * 2 + tx * go, y + ny * half * 2 + ty * go, z + nz * half * 2 + tz * go))
    }
    return deepest
  }
  /** The palm of side `k` flat on the skin at (`px`, `y`, `pz`), the fingers up along it, and where it is level toward (`ahead`, `aheadZ`). */
  const palmTo = (k: number, px: number, y: number, pz: number, ahead: number, aheadZ: number, skin = config.skin): void => {
    normalAt(px, y, pz)
    const [nx, ny, nz] = [normal[0]!, normal[1]!, normal[2]!]
    const o = k * PER_HAND * 3
    const palm = palmOfWrist(skeleton, SIDES[k]!)
    const at = [px + nx * skin, y + ny * skin, pz + nz * skin] as const
    targets.set(at, o)
    targets.set([at[0] + nx * BEHIND, at[1] + ny * BEHIND, at[2] + nz * BEHIND], o + 3)
    // up along the skin
    const level = Math.abs(ny)
    const wx = ahead * level, wy = 1 - (ahead || aheadZ ? level : 0), wz = aheadZ * level
    const out = wx * nx + wy * ny + wz * nz
    const ux = wx - out * nx, uy = wy - out * ny, uz = wz - out * nz
    const up = Math.max(1e-3, Math.hypot(ux, uy, uz))
    targets.set([at[0] + (ux * palm) / up, at[1] + (uy * palm) / up, at[2] + (uz * palm) / up], o + 6)
  }
  /** Where each palm goes on `place`: straight ahead of who shoves, on each side of the middle of the other body, the skin that is met there. */
  const readTargets = (place: PushPlace): void => {
    const { across, height } = PUSH_PLACES[place]
    const [x, y, z] = [0, 1, 2].map((k) => middle[k]! + (middle[3 + k]! - middle[k]!) * height) as [number, number, number]
    const far = Math.hypot(x, z) || 1
    const dx = x / far, dz = z / far
    // the breadth it shows: all of it from the front, its depth from the side
    const breadth = Math.max(Math.abs(middle[6]! * dz - middle[8]! * dx), 0.45 * Math.hypot(middle[6]!, middle[8]!))
    SIDES.forEach((side, k) => {
      let off = (side === 'L' ? 1 : -1) * across * breadth
      for (let turn = 0; turn < TRIES; turn++, off *= INWARD) {
        const sx = x + dz * off, sz = z - dx * off
        let along = -Math.min(BEFORE, far)
        let d = Infinity
        while (along < PAST && d > TOUCH) {
          d = distance(sx + dx * along, y, sz + dz * along)
          along += Math.max(d, TOUCH)
        }
        if (d > TOUCH && turn < TRIES - 1) continue
        palmTo(k, sx + dx * along, y, sz + dz * along, 0, 0)
        break
      }
    })
  }
  /** How far along `down` from (`x`, `y`, `z`) the skin is, metres; Infinity with none by `most`, and `passed` where it was nearest. */
  let passed = 0
  const skinAlong = (x: number, y: number, z: number, most: number): number => {
    let along = 0
    let nearest = Infinity
    while (along < most) {
      const d = distance(x + down[0]! * along, y + down[1]! * along, z + down[2]! * along)
      if (d < TOUCH) return along
      if (d < nearest) [nearest, passed] = [d, along]
      along += Math.max(d * SURE, TOUCH)
    }
    return Infinity
  }
  /** The palm of side `k` in `met` taken to the skin nearest to it, in `turns` goes. */
  const toSkin = (k: number, turns: number): void => {
    for (let turn = 0; turn < turns; turn++) {
      const [x, y, z] = [met[k * 3]!, met[k * 3 + 1]!, met[k * 3 + 2]!]
      normalAt(x, y, z)
      const off = distance(x, y, z) / Math.max(1, steep)
      for (let n = 0; n < 3; n++) met[k * 3 + n] = met[k * 3 + n]! - normal[n]! * off
    }
  }
  const [upperL, upperR] = SIDES.map((side) => skeleton.index.get(`shoulder${side}`)! * 3) as [number, number]
  const long = Math.hypot(...skeleton.offset.subarray(skeleton.index.get('elbowL')! * 3, skeleton.index.get('elbowL')! * 3 + 3)) + Math.hypot(...skeleton.offset.subarray(skeleton.index.get('wristL')! * 3, skeleton.index.get('wristL')! * 3 + 3)) + palmOfWrist(skeleton, 'L') - WRIST_BENT
  /** How much the arm of side `k` of the body the solver has posed lacks to its place in `met`, metres. */
  const lackOf = (k: number): number => {
    const p = solver.posed.position, o = k === 0 ? upperL : upperR
    return Math.hypot(met[k * 3]! - p[o]!, met[k * 3 + 1]! - p[o + 1]!, met[k * 3 + 2]! - p[o + 2]!) - long
  }
  /** The palms of `press` about `point` (world), seen from between the shoulders of `pose`. `look`: whether another pair may be taken. */
  const readPressed = (pose: Float64Array, point: ArrayLike<number>, look: boolean): void => {
    solver.pointsOf(pose, placed)
    const p = solver.posed.position
    const from = [0, 1, 2].map((n) => (p[upperL + n]! + p[upperR + n]!) / 2) as [number, number, number]
    const wx = point[0]! - fx, wz = point[2]! - fz
    const to = [wx * c - wz * s - from[0], point[1]! - fy - from[1], wx * s + wz * c - from[2]] as const
    const flat = Math.hypot(to[0], to[2])
    // who shoves is turned to it: with the point right under the shoulders, its own front
    const [ax, az] = flat > 0.05 ? [to[0] / flat, to[2] / flat] : [0, 1]
    let best = -1
    let least = Infinity
    /** Where the pair `tried` meets the skin, into `met`; how much the farther arm lacks to get there, metres. */
    const meet = (tried: number): number => {
      const nearer = Math.min(flat, MIDDLES[Math.floor(tried / PAIR_TURNS.length)]!)
      const turn = (PAIR_TURNS[tried % PAIR_TURNS.length]! * Math.PI) / 180
      down.set([to[0] - ax * nearer, to[1], to[2] - az * nearer])
      const far = Math.hypot(...down) || 1
      for (let n = 0; n < 3; n++) down[n] = down[n]! / far
      // the left's way from the middle: across, or by the turn along what is seen from above
      const across = Math.cos(turn) * APART, on = Math.sin(turn) * APART
      let lacks = 0
      for (let k = 0; k < 2; k++) {
        const way = k === 0 ? 1 : -1
        const x = from[0] + way * (az * across + ax * on), z = from[2] + way * (az * on - ax * across)
        let along = skinAlong(x, from[1], z, far + PAST)
        const past = along === Infinity
        if (past && !beside) return Infinity
        if (past) along = passed
        met.set([x + down[0]! * along, from[1] + down[1]! * along, z + down[2]! * along], k * 3)
        if (past) toSkin(k, TRIES)
        lacks = Math.max(lacks, lackOf(k))
      }
      return lacks
    }
    const choose = (first: number, end: number): void => {
      for (let tried = first * PAIR_TURNS.length; tried < end * PAIR_TURNS.length; tried++) {
        let cost = Math.max(0, meet(tried)) + LATER * tried - (tried === pair && pressing ? HELD : 0)
        // (taken to the skin nearest to them the two may end on the same place, or far apart)
        if (beside) cost += Math.abs(2 * APART - Math.hypot(met[0]! - met[3]!, met[1]! - met[4]!, met[2]! - met[5]!))
        if (cost >= least) continue
        for (let k = 0; k < 2; k++) cost += Math.max(0, crowdedAt(met[k * 3]!, met[k * 3 + 1]!, met[k * 3 + 2]!))
        if (cost < least) [least, best] = [cost, tried]
      }
    }
    // (at an edge asked every frame: once the trunk is down far enough a pair has skin for both)
    if (look || edge || meet(pair) === Infinity) {
      beside = false
      choose(0, NEARER.length)
      edge = best < 0 && (edge || !pressing)
      if (best < 0 && edge) choose(NEARER.length, MIDDLES.length)
      // no two ways down to it end on it
      beside = best < 0 && edge
      if (best < 0 && !beside) {
        // the way down goes past it by now: each to the skin nearest to where it was last looked for
        for (let k = 0; k < 2; k++) toSkin(k, 1)
        // both on the same place is out of the arms' reach, and the shove missed: apart, on the skin nearest to them
        beside = Math.hypot(met[0]! - met[3]!, met[1]! - met[4]!, met[2]! - met[5]!) < APART / 2
      }
      if (beside) choose(0, NEARER.length)
      if (best >= 0) {
        pair = best
        meet(pair)
      }
    }
    for (let k = 0; k < 2; k++) {
      const at = [met[k * 3]!, met[k * 3 + 1]!, met[k * 3 + 2]!] as const
      normalAt(...at)
      palmTo(k, ...at, ax, az, FLESH / Math.max(1, steep))
    }
  }
  /** The places in `raised` taken back up the way they came, and out along the skin's own way, until they are over the skin read now: the body is not where it will be by the contact, and moves on after it. */
  const backOut = (off: number): void => {
    for (let k = 0; k < 2; k++) {
      const o = k * PER_HAND * 3
      for (let turn = 0; turn < BACK_OUT; turn++) {
        const [x, y, z] = [raised[o]!, raised[o + 1]!, raised[o + 2]!]
        normalAt(x, y, z)
        const inside = off - distance(x, y, z)
        if (inside <= TOUCH) break
        const way = [0, 1, 2].map((n) => normal[n]! - down[n]!)
        const long = Math.hypot(...way) || 1
        for (let n = 0; n < 9; n++) raised[o + n] = raised[o + n]! + (way[n % 3]! / long) * (inside / Math.max(1, steep))
      }
    }
  }
  const stand = (skin: BodySkin, frame: KickerFrame): void => {
    volume = skin
    round = 0
    c = Math.cos(frame.yaw)
    s = Math.sin(frame.yaw)
    fx = frame.x
    fy = frame.y
    fz = frame.z
  }
  /** How far the farther palm of `pose` is from its place in `goals`, metres. */
  const farOf = (pose: Float64Array, goals: Float64Array): number => {
    solver.pointsOf(pose, placed)
    let far = 0
    for (let o = 0; o < placed.length; o += PER_HAND * 3) far = Math.max(far, Math.hypot(placed[o]! - goals[o]!, placed[o + 1]! - goals[o + 1]!, placed[o + 2]! - goals[o + 2]!))
    return far
  }
  /** How deep the deepest of the hands and elbows in `placed` is in the body read last, metres. */
  const deepestOf = (of: readonly number[]): number => {
    let deepest = 0
    for (const k of of) deepest = Math.max(deepest, depthOf(placed[k * 3]!, placed[k * 3 + 1]!, placed[k * 3 + 2]!, k))
    return deepest
  }
  /** The same of the hands of `pose`, their palms too. */
  const inOf = (pose: Float64Array): number => {
    solver.pointsOf(pose, placed)
    return deepestOf(HANDS)
  }
  /** `farOf` to `goals`, and how deep the deepest of its hands and elbows is in the body read last. */
  const costOf = (pose: Float64Array, goals: Float64Array): number => farOf(pose, goals) + deepestOf(keptLow)
  const shortOf = (pose: Float64Array): number => farOf(pose, targets)
  const BOWED_SLOTS = Object.entries(BOWED).map(([axis, angle]) => {
    const [joint, name] = axis.split('.') as [string, string]
    return [poseSlot(skeleton, joint, name), angle] as const
  })
  const FOLDED_SLOTS = SIDES.flatMap((side) => Object.entries(FOLDED).map(([axis, angle]) => {
    const [joint, name] = axis.split('.') as [string, string]
    return [poseSlot(skeleton, `${joint}${side}`, name), angle] as const
  }))
  return {
    begin(contactPose) {
      clip.set(contactPose)
      added.fill(0)
      left.fill(0)
      goal.set(contactPose)
      pair = frames = 0
      pressing = reached = landed = beside = edge = false
    },
    attempt(place, other, skin, frame) {
      stand(skin, frame)
      readTrunk(other)
      readTargets(place)
      let least = Infinity
      // from the clip's own arms, then from the elbows bent back: near a body the way to it is not the straight one
      for (const folded of [false, true]) {
        trial.set(clip)
        if (folded) for (const [slot, angle] of FOLDED_SLOTS) trial[slot] = angle
        // the palms' place first, then flat on it and the arms out of the body
        solver.solve(trial, targets, free, clip, undefined, config.planSteps)
        solver.solve(trial, targets, weights, clip, depthOf, config.planSteps)
        const short = shortOf(trial)
        if (short >= least) continue
        least = short
        best.set(trial)
        if (short < ENOUGH) break
      }
      return least
    },
    keep: () => void goal.set(best),
    lay(pose, place, other, skin, frame, weight, follow = true) {
      stand(skin, frame)
      if (follow) {
        readTrunk(other)
        readTargets(place)
        solver.solve(goal, targets, weights, clip, depthOf, config.frameSteps)
      }
      for (const slot of slots) pose[slot] = pose[slot]! + weight * (goal[slot]! - clip[slot]!)
      return shortOf(goal)
    },
    press(pose, point, then, now, frame, weight) {
      // (as they land, on the body as it is: what it does by the contact is not to the centimetre)
      stand(weight < LANDS ? then : now, frame)
      // (with no skin there any more, the place they had)
      if (point) {
        readPressed(pose, point, weight < PAIRED && frames++ % LOOKED === 0)
        reached = true
      }
      if (!reached) return Infinity
      // the skin that goes away from under them as it is struck is followed (an arm does by 3 cm a frame, and the palm was left 14 cm in the air)
      if (!point) {
        volume = now
        solver.pointsOf(best, placed)
        for (let k = 0; k < 2; k++) {
          const at = k * 3
          // (the arm at its end too: the trunk and the shoulder give it some more, and left where it was the second palm hung up to 16 cm over a chest that curls up)
          if (distance(met[at]!, met[at + 1]!, met[at + 2]!) <= 0) continue
          for (let n = 0; n < 3; n++) was[n] = met[at + n]!
          toSkin(k, 1)
          for (let n = 0; n < 9; n++) targets[k * PER_HAND * 3 + n] = targets[k * PER_HAND * 3 + n]! + met[at + (n % 3)]! - was[n % 3]!
        }
      }
      // over the skin by what the way still lacks, at an even speed
      const lacking = Math.sqrt(Math.max(1e-6, 1 - weight))
      const over = OVER * lacking
      for (let o = 0; o < targets.length; o++) raised[o] = targets[o]! - down[o % 3]! * over
      const { slots: moved, solve } = lowSolver()
      trial.set(pose)
      if (pressing) for (const slot of moved) trial[slot] = pose[slot]! + added[slot]!
      volume = now
      round = ROUND
      solver.pointsOf(pose, placed)
      legs.read({ skeleton, posed: solver.posed, frame: HERE })
      backOut(landed ? LEAVING : FLESH)
      // (the frame of the contact lays the palms twice, and looks for a posture afresh once at most: the second search took up to 60 ms more of that frame)
      const again = !point && !landed
      landed ||= !point
      solve(trial, raised, placing, pose, depthOf, pressing && weight < GONE_OVER ? 2 * config.frameSteps : config.planSteps)
      for (const slot of moved) left[slot] = left[slot]! * LEFT_EACH
      if (pressing && !again && costOf(trial, raised) > ASTRAY) {
        // held back by the other body, or by a joint at its end: the palms' places first and then out of that body, from where the arms are, from the elbows bent back, the trunk bowed further too, and from the clip's own, and last with the hands less flat; they go over to it in some frames
        for (const from of ['here', 'folded', 'bowed', 'clip', 'loose'] as const) {
          best.set(from === 'here' || from === 'loose' ? trial : pose)
          if (from === 'bowed') for (const [slot, angle] of BOWED_SLOTS) best[slot] = best[slot]! + angle
          if (from === 'folded' || from === 'bowed') for (const [slot, angle] of FOLDED_SLOTS) best[slot] = angle
          const asked = from === 'loose' ? loose : placing
          solve(best, raised, asked, pose, from === 'clip' || from === 'loose' ? depthOf : undefined, config.planSteps)
          solve(best, raised, asked, pose, depthOf, from === 'clip' ? config.planSteps : config.frameSteps)
          if (costOf(best, raised) >= costOf(trial, raised) - ASTRAY / 2) continue
          // (by the contact there is no frame left to go over in)
          if (weight < GONE_OVER) for (const slot of moved) left[slot] = left[slot]! + (trial[slot]! - best[slot]!) / lacking
          trial.set(best)
        }
      }
      pressing = true
      best.set(pose)
      const laid = Math.min(1, weight / LAID)
      for (const slot of moved) added[slot] = trial[slot]! - pose[slot]!
      const share = laid * laid * (3 - 2 * laid)
      // not through the body: as much of the way over to a posture found anew is gone at once as that takes
      const most = Math.max(ROUND, inOf(trial)) + PASSING
      let kept = moved.some((slot) => Math.abs(left[slot]!) > PASSES) ? 1 : 0
      for (;;) {
        for (const slot of moved) best[slot] = pose[slot]! + share * (added[slot]! + kept * lacking * left[slot]!)
        if (kept <= 0 || inOf(best) <= most) break
        kept = Math.max(0, kept - PASSED)
      }
      for (const slot of moved) {
        left[slot] = left[slot]! * kept
        pose[slot] = best[slot]!
      }
      return shortOf(trial)
    },
    palmAt(posed, side, out, spot = 'middle') {
      const { joint, at } = points[SIDES.indexOf(side) * PER_HAND + SPOTS[spot]]!
      const w = skeleton.index.get(joint)!
      const q = posed.orientation
      const qx = q[w * 4]!, qy = q[w * 4 + 1]!, qz = q[w * 4 + 2]!, qw = q[w * 4 + 3]!
      const x = at[0] - skeleton.reference[w * 3]!, y = at[1] - skeleton.reference[w * 3 + 1]!, z = at[2] - skeleton.reference[w * 3 + 2]!
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
      out[0] = posed.position[w * 3]! + x + qw * tx + qy * tz - qz * ty
      out[1] = posed.position[w * 3 + 1]! + y + qw * ty + qz * tx - qx * tz
      out[2] = posed.position[w * 3 + 2]! + z + qw * tz + qx * ty - qy * tx
      return spot === 'middle' ? 0 : radii[SPOTS[spot]]!
    },
  }
}
