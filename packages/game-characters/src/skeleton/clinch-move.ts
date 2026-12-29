import { createBodySkin } from './body-skin'
import { createClinch } from './clinch'
import type { Clinch, ClinchEvent, ClinchPlan, ClinchRules } from './clinch'
import { createClinchPose, skinPointsOf } from './clinch-pose'
import type { ClinchPose, ClinchRole } from './clinch-pose'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'
import { createPlantedLegs } from './strike-stoop'

/**
 * A standing clinch as it moves (`clinch.ts` its clock, `clinch-pose.ts` its posture): where the two bodies stand each frame and their whole poses. The pair turns and shuffles together by small real steps
 * (a planted foot stays where it was put), the one held twists, the knee goes up over the other foot, and the two part by steps to a fighting distance. Pure: the host draws the poses at the places.
 */
export const CLINCH_MOVE = Object.freeze({
  /** How fast the pair shuffles and turns while it holds, metres and radians a second. */
  drift: 0.26,
  turn: 0.65,
  /** How far apart the two end, after a shove and after anything else, and how much nearer the holds pull the two for a knee, metres. */
  shoved: 1.2,
  parted: 1,
  kneePull: 0.07,
  /** How much narrower than its own stance each stands while it holds: no leg of one between the other's. */
  stance: 0.62,
  /** How far the weight goes from a foot to the other in the struggle, metres, and how far the one held gets a hand off to pull it free. */
  shifts: 0.035,
  tug: 0.09,
  /** How far back the one shoved goes over, degrees. */
  reels: 16,
  /** The share of the way out made by the one that pushes (the other makes the rest). */
  pusher: 0.12,
  /** A foot steps once it is this far from under its body (metres, radians), in so many seconds, so high. */
  stray: 0.055,
  strayTurn: 0.2,
  swing: 0.24,
  quick: 0.17,
  stamps: 0.08,
  lift: 0.035,
  /** How much lower the hips are than standing, a share of their height. */
  crouch: 0.025,
  /** Once the feet are back under the body, it stands up in so many seconds. */
  settles: 0.12,
  /** Over at the latest so many seconds after the two have parted, though a foot is not back under its body (what it stands in goes on changing). */
  latest: 0.6,
  /**
   * The arms on their way in, past the guard of the other: both draw their hands back and open their elbows before they go to each other (shoulder flexion, abduction and turn, elbow; degrees),
   * there at `opened` of the time; the trunks come together from `closes` of it on. Looked for among many: the way that keeps the hands out of each other for bodies of any two sizes.
   */
  open: [[-30, 81, -37, 140], [-33, 31, 2, 148]] as readonly (readonly [number, number, number, number])[],
  opened: 0.48,
  /** They go on to the other from here. */
  goes: 0.22,
  closes: 0.3,
  /** The palms come to the other from this far off its skin (metres), laid on it from `lays` of the way in on, and leave it so in `lifts` seconds. */
  off: 0.1,
  lays: 0.7,
  lifts: 0.15,
  /** The fingers open from here of the way in on. */
  fingers: 0.7,
  /** The palms that push stay on for so many seconds of the way out. */
  pushes: 0.3,
  /** The fingers close again in so many seconds once the palm is off. */
  fists: 0.35,
  /** How far by the same open posture the arms go back as the two part (0 straight to the guard), the holder's and the held one's. */
  back: [0, 0] as readonly [number, number],
  /** The struggle: how far the trunks twist and bend to a side, the held one's and the holder's, degrees. */
  twist: [16, -10] as readonly [number, number],
  bend: 7,
  /** One drives in and the other gives, then the other way round: how far the hips go, metres, how much the trunks lean with it, degrees, and how fast (radians a second). */
  drives: 0.04,
  leans: 7,
  beat: 6.1,
  /** The knee: how bent, how far the hips go over the standing foot (a share of half the width of the hips) and how far ahead at most (metres). */
  kneeBent: 112,
  over: 0.8,
  ahead: 0.14,
  /** How far off the skin read the knee stops: the flesh drawn is fuller, metres. */
  short: 0.04,
  /** How the one kneed folds (degrees) and for how long (seconds). */
  fold: 4,
  folds: 0.45,
})
export type ClinchMoveRules = typeof CLINCH_MOVE

export type ClinchPlace = { readonly x: number; readonly z: number; readonly yaw: number }
export type ClinchMove = {
  readonly clinch: Clinch
  /** Where the two stand (the holder, the one held). */
  readonly places: readonly [ClinchPlace, ClinchPlace]
  /** Over, and every foot is back under its body. */
  readonly over: boolean
  /** `dt` seconds on. `lets`: whether both may stand there (walls, other bodies): what it does not let is not gone to. */
  step(dt: number, lets?: (places: readonly [ClinchPlace, ClinchPlace]) => boolean): readonly ClinchEvent[]
  /** Writes the two whole poses into `out` from what each would be in without the clinch (`bases`, standing on its soles): drawn as they are at `places`. */
  lay(bases: readonly [Float64Array, Float64Array], out: readonly [Float64Array, Float64Array]): void
  /** The body of `role` was taken by something else (a fall, a knockout, gone): the other lets go of where it was, alone. */
  lose(role: ClinchRole): void
}

const SIDES = ['L', 'R'] as const
/** The leg of the knee: the heads are each to its own left, so the body goes over its left foot. */
const KNEE = 1
const DEG = Math.PI / 180
const TICK = 1 / 60
/** The arms stay on the other until the grip is under this. */
const HOLDS = 0.98
/** The most a joint of an arm turns to stay on what it holds, degrees a second. */
const FASTEST = 420
/** A foot in the air picks its place until this much of its step. */
const LANDS = 0.6
/** By this much of it the foot is over its place, and comes down. */
const OVER_FLOOR = 0.92
/** A foot this near its place is back, metres. */
const HOME = 0.012
/** The goes the knee's place is looked for in. */
const AIMS = 8
const smooth = (x: number): number => {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}
const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))

type Foot = { x: number; z: number; yaw: number; from: readonly [number, number, number]; to: readonly [number, number, number]; /** 0 to 1 in the air; 1 on the floor. */ u: number; seconds: number }
type Body = {
  readonly skeleton: Skeleton
  /** The hips' own turns with it: a fighter's guard has them bladed and bent, and the heads would go into each other. */
  readonly trunk: Int32Array
  /** How bent the hips are without the knee, degrees. */
  tip: number
  readonly arms: Int32Array
  /** Of those, the fingers' and the thumbs'. */
  readonly digits: ReadonlySet<number>
  /** The arms' open posture on the way in. */
  readonly open: Float64Array
  /** The arms on the other as they were solved last, and the other as they were solved to. */
  readonly on: Float64Array
  readonly other: Float64Array
  readonly legs: ReturnType<typeof createPlantedLegs>
  readonly base: PosedSkeleton
  readonly now: PosedSkeleton
  readonly toes: readonly [number, number]
  /** Where each foot is under the body: the ball, its own frame. */
  readonly home: readonly [[number, number, number], [number, number, number]]
  readonly feet: readonly [Foot, Foot]
}

export const createClinchMove = (params: {
  readonly bodies: readonly [{ readonly skeleton: Skeleton; readonly stand: Float64Array; readonly place: ClinchPlace }, { readonly skeleton: Skeleton; readonly stand: Float64Array; readonly place: ClinchPlace }]
  readonly plan: ClinchPlan
  /** The posture, solved ahead (`createClinchPose` of the same bodies); left out, it is solved here. */
  readonly pose?: ClinchPose
  /** Which way the pair goes: -1 to 1 along the way the holder faces, and round. */
  readonly drift?: readonly [number, number]
  readonly rules?: ClinchRules
  readonly moves?: ClinchMoveRules
}): ClinchMove => {
  const { moves = CLINCH_MOVE, drift = [0.6, 0.6] } = params
  const clinch = createClinch(params.plan, params.rules)
  const pose = params.pose ?? createClinchPose(params.bodies)
  while (pose.work());
  pose.reset()
  const places = params.bodies.map(({ place }) => ({ ...place })) as [{ x: number; z: number; yaw: number }, { x: number; z: number; yaw: number }]
  const bodies = params.bodies.map(({ skeleton }, role): Body => {
    const slots = (test: (joint: string) => boolean): Int32Array => Int32Array.from(skeleton.defs.flatMap((def, j) => (test(def.id) ? Array.from({ length: skeleton.slotCount[j]! }, (_, k) => skeleton.slot[j]! + k) : [])))
    const foot = (): Foot => ({ x: 0, z: 0, yaw: 0, from: [0, 0, 0], to: [0, 0, 0], u: 1, seconds: 1 })
    const open = Float64Array.from(pose.poseOf(role as ClinchRole))
    const [flexion, abduction, internalRotation, elbow] = moves.open[role]!
    for (const side of SIDES) {
      for (const joint of [`clavicle${side}`, `forearm${side}`, `wrist${side}`]) open.fill(0, skeleton.slot[skeleton.index.get(joint)!]!, skeleton.slot[skeleton.index.get(joint)!]! + skeleton.slotCount[skeleton.index.get(joint)!]!)
      open[poseSlot(skeleton, `shoulder${side}`, 'flexion')] = flexion
      open[poseSlot(skeleton, `shoulder${side}`, 'abduction')] = abduction
      open[poseSlot(skeleton, `shoulder${side}`, 'internalRotation')] = internalRotation
      open[poseSlot(skeleton, `elbow${side}`, 'flexion')] = elbow
    }
    return {
      skeleton,
      open,
      on: Float64Array.from(pose.poseOf(role as ClinchRole)),
      other: createPose(params.bodies[1 - role]!.skeleton),
      trunk: slots((id) => /^(pelvis|lumbar|thoracic|neck|head)$/.test(id)),
      tip: 0,
      arms: slots((id) => /^(clavicle|shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)/.test(id)),
      digits: new Set(slots((id) => /^(thumb|index|middle|ring|little)/.test(id))),
      legs: createPlantedLegs(skeleton),
      base: createPosedSkeleton(skeleton),
      now: createPosedSkeleton(skeleton),
      toes: [skeleton.index.get('toesL')! * 3, skeleton.index.get('toesR')! * 3],
      home: [[0, 0, 0], [0, 0, 0]],
      feet: [foot(), foot()],
    }
  }) as [Body, Body]
  const readHome = (role: number, base: Float64Array): void => {
    const body = bodies[role]!
    poseSkeleton(body.skeleton, base, body.base)
    body.toes.forEach((at, k) => {
      for (let n = 0; n < 3; n++) body.home[k]![n] = body.base.position[at + n]!
    })
  }
  /** How much of the narrow stance of the hold is on. */
  const stood = (): number => (clinch.phase === 'reach' ? smooth((clinch.t / clinch.reaches) * 1.5) : clinch.phase === 'leave' || clinch.phase === 'over' ? 0 : 1)
  const homeOf = (role: number, k: number): [number, number, number] => {
    const { x, z, yaw } = places[role]!
    const narrow = 1 - (1 - moves.stance) * stood()
    const [hx, hz] = [bodies[role]!.home[k]![0] * narrow, bodies[role]!.home[k]![2] * narrow]
    const c = Math.cos(yaw), s = Math.sin(yaw)
    return [x + hx * c + hz * s, z - hx * s + hz * c, yaw]
  }
  params.bodies.forEach(({ stand }, role) => {
    readHome(role, stand)
    for (let k = 0; k < 2; k++) {
      const [x, z, yaw] = homeOf(role, k)
      Object.assign(bodies[role]!.feet[k]!, { x, z, yaw })
    }
  })
  /** The middle of the pair, the way the holder faces along the line, and how far apart: what `places` are made of. */
  const pair = { x: 0, z: 0, yaw: 0, d: 0 }
  {
    const [a, b] = places
    pair.x = (a.x + b.x) / 2
    pair.z = (a.z + b.z) / 2
    pair.d = Math.hypot(b.x - a.x, b.z - a.z)
    pair.yaw = pair.d > 1e-6 ? Math.atan2(b.x - a.x, b.z - a.z) : a.yaw
  }
  const startApart = pair.d
  const offs = [wrap(places[0].yaw - pair.yaw), wrap(places[1].yaw - pair.yaw - Math.PI)] as const
  let clock = 0
  /** Who drives in now: 1 the holder, -1 the other. */
  const drive = (): number => going * Math.sin(clock * moves.beat)
  /** How much of the shuffle is on. */
  let going = 0
  let leftAt = 0
  let foldAt = -1
  let gone: ClinchRole | null = null
  /** How far ahead the hips of the one that knees go to have it on the other, metres. */
  let ahead = 0
  const knees = bodies.map(({ skeleton }) => skinPointsOf(skeleton, (region) => region === 'shinR').slice(0, 16))
  const skin = createBodySkin((region) => /^(stomach|pelvis|ribs|chest|thigh)/.test(region))

  const placesOf = (at: typeof pair, straight: number): [ClinchPlace, ClinchPlace] => {
    const sx = Math.sin(at.yaw) * at.d / 2, sz = Math.cos(at.yaw) * at.d / 2
    return [{ x: at.x - sx, z: at.z - sz, yaw: at.yaw + offs[0] * (1 - straight) }, { x: at.x + sx, z: at.z + sz, yaw: at.yaw + Math.PI + offs[1] * (1 - straight) }]
  }
  const stepFeet = (dt: number, before: readonly ClinchPlace[]): void => {
    for (const role of [0, 1] as const) {
      if (role === gone) continue
      const { feet } = bodies[role]
      const place = places[role]
      const vx = (place.x - before[role]!.x) / dt, vz = (place.z - before[role]!.z) / dt, w = wrap(place.yaw - before[role]!.yaw) / dt
      const kneels = role === clinch.by && clinch.knee > 0
      const leaving = clinch.phase === 'leave' || clinch.phase === 'over'
      const off = feet.map((foot, k) => {
        const [x, z, yaw] = homeOf(role, k)
        return Math.hypot(foot.x - x, foot.z - z) + Math.abs(wrap(foot.yaw - yaw)) * (moves.stray / moves.strayTurn)
      }) as [number, number]
      const still = clinch.phase === 'over' ? HOME * 0.8 : moves.stray
      if (kneels) {
        off[KNEE] = 0
        const foot = feet[KNEE]
        const [x, z, yaw] = homeOf(role, KNEE)
        // the knee's foot comes down by a step from under its body, on the floor as the knee is down
        if (clinch.phase === 'knee') Object.assign(foot, { x: foot.x + (x - foot.x) * clinch.knee, z: foot.z + (z - foot.z) * clinch.knee, yaw: foot.yaw + wrap(yaw - foot.yaw) * clinch.knee, u: 1 })
        else if (foot.u >= 1) Object.assign(foot, { from: [foot.x, foot.z, foot.yaw], u: 0, seconds: clinch.lowers })
      }
      if (feet[0].u >= 1 && feet[1].u >= 1 && !(kneels && clinch.phase === 'knee')) {
        const k = off[0] >= off[1] ? 0 : 1
        if (off[k]! > still && !(kneels && k !== KNEE)) {
          const foot = feet[k]
          foot.from = [foot.x, foot.z, foot.yaw]
          foot.u = 0
          foot.seconds = leaving ? moves.quick : moves.swing
        }
      }
      for (const [k, foot] of feet.entries()) {
        if (foot.u >= 1) continue
        // (the one the knee stands on is put down at once)
        foot.u = Math.min(1, foot.u + dt / (kneels && clinch.phase === 'knee' ? Math.min(moves.stamps, foot.seconds) : foot.seconds))
        const [x, z, yaw] = homeOf(role, k)
        // ahead of where the body will be as it lands, so it is not behind again at once
        const left = (1 - foot.u) * foot.seconds + 0.5 * foot.seconds * (leaving ? 0.6 : 1)
        // (near the floor it goes where it was going: put down on the run it would slide)
        if (foot.u < LANDS) foot.to = [x + vx * left, z + vz * left, yaw + w * left]
        const e = smooth(foot.u / OVER_FLOOR)
        foot.x = foot.from[0] + (foot.to[0] - foot.from[0]) * e
        foot.z = foot.from[1] + (foot.to[1] - foot.from[1]) * e
        foot.yaw = foot.from[2] + wrap(foot.to[2] - foot.from[2]) * e
      }
    }
  }
  const events: ClinchEvent[] = []
  const tick = (dt: number, lets?: (places: readonly [ClinchPlace, ClinchPlace]) => boolean): void => {
    clock += dt
    const parted = clinch.parted
    for (const event of clinch.step(dt)) {
      events.push(event)
      if (event === 'parted') leftAt = pair.d
      if (event === 'knee') foldAt = clock
    }
    const before = places.map((place) => ({ ...place }))
    if (gone === null) {
      const { phase } = clinch
      const next = { ...pair }
      going += ((phase === 'hold' ? 1 : 0) - going) * (1 - Math.exp(-dt / 0.15))
      const go = moves.drift * drift[0] * going * dt
      next.x += Math.sin(pair.yaw) * go
      next.z += Math.cos(pair.yaw) * go
      next.yaw += moves.turn * drift[1] * going * dt
      if (phase === 'reach') next.d = startApart + (pose.apart - startApart) * clinch.grip
      else if (phase === 'hold') next.d += (pose.apart - pair.d) * (1 - Math.exp(-dt / 0.1))
      else if (phase === 'knee') next.d = Math.min(pair.d, pose.apart - moves.kneePull * clinch.knee)
      // who makes the way out: the one pushed; with no floor behind it, the other
      let share = clinch.ending === 'release' ? 0.5 : clinch.by === 0 ? 1 - moves.pusher : moves.pusher
      const out = phase === 'leave' || phase === 'over' ? (Math.max(leftAt, clinch.ending === 'shove' || clinch.ending === 'broken' ? moves.shoved : moves.parted) - leftAt) * (clinch.parted - parted) : 0
      const straight = phase === 'reach' ? smooth(clinch.t / 0.25) : 1
      const tried = (at: number): [typeof pair, [ClinchPlace, ClinchPlace]] => {
        const way = out * (at - 0.5)
        const to = { ...next, x: next.x + Math.sin(next.yaw) * way, z: next.z + Math.cos(next.yaw) * way, d: next.d + out }
        return [to, placesOf(to, straight)]
      }
      let [to, stand] = tried(share)
      if (lets && !lets(stand)) {
        for (share of out > 0 ? [0.5, 0, 1] : []) {
          const other = tried(share)
          if (!lets(other[1])) continue
          ;[to, stand] = other
          share = -1
          break
        }
        // nowhere to go: the pair stays on its spot, no nearer each other than it was
        if (share !== -1) {
          to = { ...pair }
          stand = placesOf(to, straight)
        }
      }
      Object.assign(pair, to)
      Object.assign(places[0], stand[0])
      Object.assign(places[1], stand[1])
    }
    stepFeet(dt, before)
    if (clinch.phase === 'over') ended += dt
    if (clinch.phase === 'over' && (ended >= moves.latest - moves.settles || bodies.every(({ feet }, role) => role === gone || feet.every((foot, k) => foot.u >= 1 && Math.hypot(foot.x - homeOf(role, k)[0], foot.z - homeOf(role, k)[1]) < HOME)))) settled += dt
  }

  const heights = new Float64Array(3)
  const raise = new Float64Array(2)
  const pivot = new Float64Array(2)
  const slotOf = (role: number, joint: string, axis: string): number => poseSlot(bodies[role]!.skeleton, joint, axis)
  const layLegs = (role: ClinchRole, base: Float64Array, out: Float64Array, knee = role === clinch.by ? clinch.knee : 0): void => {
    const body = bodies[role]
    const { skeleton, now } = body
    readHome(role, base)
    const pelvis = skeleton.index.get('pelvis')! * 3
    const posed = body.base
    // the root where it stands on its soles
    for (let n = 0; n < 3; n++) out[n] = posed.position[pelvis + n]! - skeleton.reference[pelvis + n]!
    const place = places[role]
    const c = Math.cos(place.yaw), s = Math.sin(place.yaw)
    body.feet.forEach((foot, k) => {
      const at = body.toes[k]!
      const dx = foot.x - place.x, dz = foot.z - place.z
      const x = dx * c - dz * s, z = dx * s + dz * c
      const home = body.home[k]!
      const air = foot.u < 1 ? Math.sin(Math.PI * foot.u) : 0
      posed.position[at] = x
      posed.position[at + 1] = home[1] + moves.lift * air
      posed.position[at + 2] = z
      raise[k] = 14 * DEG * air
      pivot[k] = wrap(foot.yaw - place.yaw)
    })
    out[1] = out[1]! - moves.crouch * skeleton.measures.hipHeight * (clinch.phase === 'reach' ? clinch.grip : 1 - smooth(settled / moves.settles))
    out[0] = out[0]! + (role === 0 ? 1 : -1) * moves.shifts * clinch.struggle
    out[2] = out[2]! + (role === 0 ? 1 : -1) * moves.drives * drive()
    if (knee > 0) {
      const hip = skeleton.reference[skeleton.index.get('hipL')! * 3]!
      out[0] = out[0]! + hip * moves.over * smooth(knee * 1.6)
      out[2] = out[2]! + ahead * knee
      // the hips go ahead under a chest that stays: the pelvis tips back
      const tip = slotOf(role, 'pelvis', 'flexion')
      out[tip] = body.tip - (Math.atan2(ahead, 0.5) / DEG) * knee
    }
    poseSkeleton(skeleton, out, now, false)
    body.legs(out, posed, now, raise, pivot)
    if (knee > 0) {
      const side = SIDES[KNEE]
      const other = bodies[1 - role]!
      const thigh = skeleton.reference[skeleton.index.get(`hip${side}`)! * 3 + 1]! - skeleton.reference[skeleton.index.get(`knee${side}`)! * 3 + 1]!
      const belly = other.skeleton.measures.hipHeight * 1.03
      const high = Math.max(62, Math.min(102, Math.acos(Math.max(-1, Math.min(1, (skeleton.measures.hipHeight - belly) / thigh))) / DEG))
      const set = (joint: string, axis: string, degrees: number, share = knee): void => {
        const slot = slotOf(role, `${joint}${side}`, axis)
        out[slot] = out[slot]! + (degrees - out[slot]!) * share
      }
      set('hip', 'flexion', high)
      set('hip', 'abduction', -2)
      set('hip', 'internalRotation', 0)
      // (the heel up behind first: the foot stays off the other's shins)
      set('knee', 'flexion', moves.kneeBent, 1 - (1 - knee) ** 3)
      set('ankle', 'dorsiflexion', -15)
      set('ankle', 'inversion', 0)
      set('toes', 'extension', 0)
    }
  }
  let aimed = false
  /** Seconds since every foot is back under its body, the clinch over. */
  let settled = 0
  /** Seconds since the two have parted. */
  let ended = 0
  /** The clock when the arms were laid last. */
  let laid = 0
  /** How far ahead the hips go for the knee to be, once in, on the other's skin as it is posed in `out`: looked for once, as the knee starts. */
  const aimKnee = (out: readonly [Float64Array, Float64Array], base: Float64Array): void => {
    const { by } = clinch
    aimed = true
    const raised = Float64Array.from(out[by])
    const other = bodies[1 - by]!, self = bodies[by]!
    poseSkeleton(other.skeleton, out[1 - by]!, other.now, false)
    skin.read({ skeleton: other.skeleton, posed: other.now, frame: { x: 0, y: 0, z: pose.apart - moves.kneePull, yaw: Math.PI } })
    for (let turn = 0; turn < AIMS; turn++) {
    layLegs(by, base, raised, 1)
    poseSkeleton(self.skeleton, raised, self.now, false)
    const { position: p, orientation: q } = self.now
    let gap = Infinity
    for (const { joint, at } of knees[by]!) {
      const j = self.skeleton.index.get(joint)!
      const [x, y, z] = [0, 1, 2].map((n) => at[n]! - self.skeleton.reference[j * 3 + n]!) as [number, number, number]
      const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
      heights.set([p[j * 3]! + x + qw * tx + qy * tz - qz * ty, p[j * 3 + 1]! + y + qw * ty + qz * tx - qx * tz, p[j * 3 + 2]! + z + qw * tz + qx * ty - qy * tx])
      gap = Math.min(gap, skin.distance(heights[0]!, heights[1]!, heights[2]!))
    }
    ahead = Math.max(-0.08, Math.min(moves.ahead, ahead + (gap - moves.short) * 0.8))
    }
  }
  return {
    clinch,
    places,
    get over() {
      return settled >= moves.settles
    },
    step(dt, lets) {
      events.length = 0
      for (let left = dt; left > 1e-9; left -= TICK) tick(Math.min(left, TICK), lets)
      return events
    },
    lose(role) {
      gone = role
      clinch.letGo()
    },
    lay(bases, out) {
      const { grip, struggle, phase, by } = clinch
      const push = phase === 'leave' && clinch.ending !== 'release' && gone === null
      const reaching = clinch.t / clinch.reaches
      for (const role of [0, 1] as const) {
        if (role === gone) continue
        const body = bodies[role]
        const to = pose.poseOf(role)
        const mine = out[role]
        mine.set(bases[role])
        // the one pushed off goes back upright before the palms leave it
        const trunk = phase === 'reach' ? smooth((reaching - moves.closes) / (1 - moves.closes)) : push && role !== by ? grip * (1 - smooth(clinch.parted * 1.4)) : grip
        for (const slot of body.trunk) mine[slot] = mine[slot]! + (to[slot]! - mine[slot]!) * trunk
        body.tip = mine[slotOf(role, 'pelvis', 'flexion')]!
        const add = (joint: string, axis: string, degrees: number): void => {
          const slot = slotOf(role, joint, axis)
          mine[slot] = mine[slot]! + degrees
        }
        const [held, holder] = moves.twist
        add('thoracic', 'twist', (role === 1 ? held : holder) * struggle)
        add('lumbar', 'lateralFlexion', (role === 1 ? 1 : -1) * moves.bend * struggle)
        add('lumbar', 'flexion', (role === 0 ? 1 : -1) * moves.leans * drive())
        if (foldAt >= 0 && role !== by) {
          const u = (clock - foldAt) / moves.folds
          const fold = moves.fold * (u < 1 ? Math.sin(Math.PI * Math.sqrt(u)) : 0)
          add('lumbar', 'flexion', fold)
          add('neck', 'flexion', fold * 0.5)
        }
        if (push && role !== by) {
          // thrown back by the shove: the trunk goes over behind the hips, and comes up again
          const reeling = Math.min(1, clinch.t / clinch.leaves)
          // (it comes with the push, not in one frame)
          const reel = moves.reels * Math.sin(Math.PI * reeling ** 0.7) * smooth(reeling * 5)
          add('lumbar', 'flexion', -reel)
          add('thoracic', 'flexion', -reel * 0.4)
          add('neck', 'flexion', reel * 0.6)
        }
        layLegs(role, bases[role], mine)
      }
      if (gone === null && phase === 'knee' && !aimed) {
        aimKnee(out, bases[by])
        layLegs(by, bases[by], out[by])
      }
      // the holder first: the palms of the other go on its arms
      for (const role of [0, 1] as const) {
        if (role === gone) continue
        const body = bodies[role]
        const mine = out[role]
        const other = (1 - role) as ClinchRole
        // the palms that push leave the other last
        const lets = push && role === by ? moves.pushes : 0
        // once it lets go, only the one that pushes keeps its palms on the other; any other arm goes back from where it was
        if (gone === null && (phase === 'reach' || phase === 'hold' || phase === 'knee' || (phase === 'leave' && grip > HOLDS) || (push && role === by))) {
          const off = phase === 'reach' ? moves.off * (1 - smooth((reaching - moves.lays) / (1 - moves.lays))) : phase === 'leave' ? moves.off * smooth((clinch.t - lets) / moves.lifts) : 0
          // the one held gets a hand off, then the other
          const pulls = role === 1 && phase === 'hold' ? struggle : 0
          pose.hold(role, mine, role === 1 && phase === 'reach' ? body.other : out[other], pair.d, push ? smooth(clinch.parted * 2.5) : 0, [off + moves.tug * smooth(pulls * 1.6 - 0.4), off + moves.tug * smooth(-pulls * 1.6 - 0.4)], body.on, Math.max(1, (clock - laid) * FASTEST))
        }
        if (role === 0 && gone === null && phase === 'reach') {
          // the arms the other's palms go to: where they will be, while they are still on their way
          bodies[1].other.set(mine)
          for (const slot of body.arms) bodies[1].other[slot] = body.on[slot]!
        }
        for (const slot of body.arms) {
          const to = body.on[slot]!
          // the fingers open last, and close once the hand is off the other: straight, they would sweep through its arms on the way in
          if (body.digits.has(slot)) mine[slot] = mine[slot]! + (to - mine[slot]!) * (phase === 'reach' ? smooth((reaching - moves.fingers) / (1 - moves.fingers)) : phase === 'leave' ? 1 - smooth((clinch.t - lets - moves.lifts * 0.6) / moves.fists) : phase === 'over' ? 0 : 1)
          else if (phase !== 'reach') {
            const straight = mine[slot]! + (to - mine[slot]!) * grip
            mine[slot] = straight + (body.open[slot]! - straight) * moves.back[role]! * 4 * grip * (1 - grip)
          } else {
            // by the open posture: in and out of it without a stop
            const via = mine[slot]! + (body.open[slot]! - mine[slot]!) * smooth(reaching / moves.opened)
            mine[slot] = via + (to - via) * smooth((reaching - moves.goes) / (1 - moves.goes))
          }
        }
      }
      laid = clock
    },
  }
}
