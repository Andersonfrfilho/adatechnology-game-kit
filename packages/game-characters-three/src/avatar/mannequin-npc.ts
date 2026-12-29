import { skeleton as pure } from '@adatechnology/game-characters'

import { yawDelta } from './mannequin-play-logic'

/**
 * The bodies that stand about in the play mode of the mannequin area, as people: where they look (the head first, the body after), what they do when the player strikes at them
 * and what they do once it landed. Plain numbers and the skeleton's own data, no drawing: `mannequin-play.ts` plays it.
 */

const DEG = Math.PI / 180

// ---- who they are -------------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * What a body does when it is struck at (declared: the owner's cast):
 * - `fighter`: trained; puts its guard up when the player near it fights (a blow thrown, the guard held after), dodges or blocks the blow and counters;
 * - `defensive`: blocks when it has the guard up, then steps back;
 * - `untrained`: takes the blow, puts a hand where it hurts, backs away and stays wary.
 */
export type Temperament = 'fighter' | 'defensive' | 'untrained'
/** How a fighter answers first: by taking the head off the line or by covering it. */
export type Style = 'dodge' | 'block'
/** `lead`: the side of the lead fist and foot in its guard (`L` orthodox, the default; `R` southpaw, a left-handed body: the guard, the punches and the kicks in the mirror, `handedAnimationOf`). */
export type Casting = { readonly temperament: Temperament; readonly style: Style; readonly lead?: 'L' | 'R' }

/** The cast of the bodies the area stands about, by grid id (all right-handed: the tests and the prints stand on them; any other body is left-handed one in nine, `castingOf`); any other body is cast from a hash of its id (`castingOf`), the same each time. */
const CAST: Readonly<Record<string, Casting>> = {
  average_f: { temperament: 'fighter', style: 'dodge', lead: 'L' },
  child: { temperament: 'untrained', style: 'block', lead: 'L' },
  elder_m: { temperament: 'defensive', style: 'block', lead: 'L' },
  tall_m: { temperament: 'fighter', style: 'block', lead: 'L' },
  strong_m: { temperament: 'fighter', style: 'block', lead: 'L' },
}
const TEMPERAMENTS: readonly Temperament[] = ['fighter', 'defensive', 'untrained']

/** A 32-bit FNV-1a hash of `text` (the seed of a body that is not in the cast). */
const hashOf = (text: string): number => {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

export const castingOf = (id: string, seed = 0, leftShare: number = pure.LEFT_HANDED_SHARE): Casting => {
  // the hand: left-handed (a southpaw guard) for about one body in nine, drawn from the id and the seed, the same each time (the cast's own `lead` wins)
  const lead = pure.leadOfHandedness(pure.handednessOfSeed(`${id}:${seed}`, leftShare))
  const known = CAST[id]
  if (known) return { lead, ...known }
  const h = hashOf(`${id}:${seed}`)
  return { temperament: TEMPERAMENTS[h % TEMPERAMENTS.length]!, style: (h >>> 8) % 2 === 0 ? 'dodge' : 'block', lead }
}

/** The skill a temperament fights at (`duel-timing.json` has a reaction time for each). */
export const skillOf = (temperament: Temperament): pure.SkillLevel => (temperament === 'fighter' ? 'trained' : 'untrained')

// ---- the look ---------------------------------------------------------------------------------------------------------------------------------------------------------

/** The head leads: it reaches a new look in about this long (seconds to 95 % of the way; a head saccade of 60 degrees takes 0.2 to 0.4 s at 200 to 400 degrees a second). */
export const GAZE_SETTLE = 0.3
/** What the trunk helps the neck and the head with when the look is past their range: this share of the trunk's own range. */
export const TRUNK_HELP = 0.4
/** The body turns when the look is past the neck, the head and the trunk's help, and stops when the head is back within this of the front (degrees). */
export const TURN_LEFTOVER = 30
/** The turns the body makes (degrees, a step-turn each): the least that brings the head back within `TURN_LEFTOVER`, then the larger; a bigger look is turns one after the other. */
export const TURN_ANGLES: readonly number[] = [45, 90]
/**
 * A body in a fight (struck at, in guard, fighting) faces its opponent (owner, 2026-12-19: "pode ser suave em outro momento mas, no ataque é crítico"): it does not wait for the head to pass its
 * limit, it pivots as soon as the opponent is more than this off its front (degrees).
 */
export const FIGHT_TURN_OVER = 15
/** The pivots a body in a fight makes (degrees, `fightPivotOf`): the nearest to the opponent's bearing, at least the first; a bearing past 100 degrees is the largest and then the next ones, one after the other (`pivotFor`). */
export const PIVOT_ANGLES: readonly number[] = [30, 60, 90, 100]
/** How long a body stays in the fight after the player struck at it and it saw it, or after a blow of the player landed (seconds): it keeps facing the player. */
export const ENGAGED_FOR = 3
/**
 * A body hears and feels a blow being thrown at it from behind (the step in, the breath, the swish of the arm) when the player throws it within this of it (metres; the owner's "uns 1,5 m":
 * close enough to hear the feet and the cloth): it is in the fight, and turns to the player, without seeing it.
 */
export const HEAR_DISTANCE = 1.5
/**
 * The time from that sound to the start of the turn (seconds). Chosen, not measured: a simple reaction to a sound is 0.14 to 0.16 s and to a startle-and-orient about 0.2 to 0.3 s; a turn to a
 * threat at the back is a choice (which way, how far), so the middle of the owner's 0.2 to 0.3 s. A blow quicker than this and the pivot lands on the back still.
 */
export const HEAR_REACTION = 0.25
/** A body sees what is within this angle of where its head points (radians, +-60 degrees: the central field of the eyes with the eyes' own turn). */
export const VIEW_CONE = 60 * DEG

/** The state of a look, degrees from the body's front: yaw to the left, pitch down, and their speeds. */
export type GazeState = { yaw: number; pitch: number; yawSpeed: number; pitchSpeed: number }
export const newGaze = (): GazeState => ({ yaw: 0, pitch: 0, yawSpeed: 0, pitchSpeed: 0 })

/** A critically damped step of `value` toward `target`: the head reaches 95 % of the way in `GAZE_SETTLE`. */
const damped = (value: number, speed: number, target: number, dt: number): [number, number] => {
  const omega = 4.74 / GAZE_SETTLE
  const x = value - target
  const e = Math.exp(-omega * dt)
  const carry = speed + omega * x
  return [target + (x + carry * dt) * e, (speed - omega * carry * dt) * e]
}

export const stepGaze = (gaze: GazeState, want: { readonly yaw: number; readonly pitch: number }, dt: number): void => {
  ;[gaze.yaw, gaze.yawSpeed] = damped(gaze.yaw, gaze.yawSpeed, want.yaw, dt)
  ;[gaze.pitch, gaze.pitchSpeed] = damped(gaze.pitch, gaze.pitchSpeed, want.pitch, dt)
}

/** How far the look goes before the body has to turn: the neck's and the head's range and what the trunk helps with, to each side (degrees, read from the skeleton's joints). */
export const lookLimitsOf = (range: pure.GazeRange): { readonly left: number; readonly right: number } => ({
  left: range.yaw.left + TRUNK_HELP * range.trunk.left,
  right: range.yaw.right + TRUNK_HELP * range.trunk.right,
})

/** The look wanted for a target `yaw` degrees to the left of the body's front and `pitch` degrees below: as far as the limits let the head go. */
export const lookWanted = (range: pure.GazeRange, yaw: number, pitch: number): { readonly yaw: number; readonly pitch: number; readonly trunk: number } => {
  const limits = lookLimitsOf(range)
  const clamped = Math.max(-limits.right, Math.min(limits.left, yaw))
  const own = clamped >= 0 ? range.yaw.left : range.yaw.right
  const past = Math.max(0, Math.abs(clamped) - own)
  return { yaw: clamped, pitch: Math.max(-range.pitch.up, Math.min(range.pitch.down, pitch)), trunk: Math.sign(clamped) * past }
}

/**
 * The turn of the body a look asks for (degrees, positive to the left): none while the target is within the look's limits; past them, the one of `TURN_ANGLES` that brings the head
 * nearest to `TURN_LEFTOVER` of the front, to the side of the target. A body that is `catching` up (it turned and the head is still off the front) goes on turning while a turn brings the
 * head nearer to its leftover than it is, and stops when none does: the head is then within `TURN_LEFTOVER` and half the smallest turn of the front.
 */
export const turnFor = (range: pure.GazeRange, yaw: number, catching = false): number => {
  const limits = lookLimitsOf(range)
  if (!catching && yaw <= limits.left && yaw >= -limits.right) return 0
  const need = Math.abs(yaw) - TURN_LEFTOVER
  if (need < TURN_ANGLES[0]! / 2) return 0
  let angle = TURN_ANGLES[0]!
  for (const candidate of TURN_ANGLES) if (Math.abs(candidate - need) < Math.abs(angle - need)) angle = candidate
  return Math.sign(yaw) * angle
}

/**
 * The pivot a body in a fight makes toward an opponent `yaw` degrees to its left (negative: right): none within `FIGHT_TURN_OVER` of its front, else the one of `PIVOT_ANGLES` nearest to it,
 * to its side. A pivot turns the body about the middle of its base (`fightPivotOf`: the pelvis moves 8 cm at a quarter turn), so the opponent ends where the angle puts it: a bearing of 90 is a
 * pivot of 90. A bearing past the largest pivot is the largest, and the next call, once it is done, the rest.
 */
export const pivotFor = (yaw: number): number => {
  if (Math.abs(yaw) <= FIGHT_TURN_OVER) return 0
  let angle = PIVOT_ANGLES[0]!
  for (const candidate of PIVOT_ANGLES) if (Math.abs(candidate - Math.abs(yaw)) < Math.abs(angle - Math.abs(yaw))) angle = candidate
  return Math.sign(yaw) * angle
}

/** The bearing of a point from a body at (x, z), as the room's yaw (0 looks +z, positive toward +x). */
export const bearingTo = (from: { readonly x: number; readonly z: number }, to: { readonly x: number; readonly z: number }): number => Math.atan2(to.x - from.x, to.z - from.z)

/** Whether a body whose head points along `headYaw` sees a thing at `bearing` (both the room's yaw, radians). */
export const sees = (headYaw: number, bearing: number): boolean => Math.abs(yawDelta(headYaw, bearing)) <= VIEW_CONE

// ---- the answer to a blow -------------------------------------------------------------------------------------------------------------------------------------------

/**
 * A body with its hands down needs this much longer to answer with a block or a dodge than the data says (seconds; declared: `duel-timing.json` times the defence from the guard,
 * and the hands going up from the sides to the guard overlap the reaction time but not all of it).
 */
export const UNARMED_EXTRA = 0.15
/** The guard comes up in this long when the body expects a blow (seconds to 95 %, declared: a hand covers 0.3 m in a quarter of a second). */
export const GUARD_UP = 0.25
/** A body expects a blow, and holds its guard up, when the player is within this of it (metres), seen, and in guard (a blow thrown or the guard held after it): walking up to it is no blow. */
export const GUARD_DISTANCE: Readonly<Record<Temperament, number>> = { fighter: 2.2, defensive: 1.6, untrained: 0 }

export type Defence = 'dodge' | 'block' | 'receive'
export type BlowNews = {
  readonly attack: string
  /** Seconds from the set-up of the blow (the first thing the defender sees) to its contact. */
  readonly toContact: number
  /** The guard is up already. */
  readonly armed: boolean
  /** The blow is seen: the head points within `VIEW_CONE` of the player. */
  readonly sees: boolean
  /** The blow reaches the body: it is within the strike's reach (and the margin). */
  readonly inReach: boolean
}

/**
 * What the body answers a blow with. It answers only a blow it sees, that reaches it, and that is slower than its reaction time (`duelReactionOf` for its skill: 0.15 s
 * trained, 0.22 s untrained); then the defence it can have in place before the contact (reaction, the hands going up when the guard is not up, the move: `duelMoveOf`, 0.2 s the block
 * and 0.32 s the dodge): a fighter by its style first, the other when only that one is in time; a defensive body blocks; an untrained one takes it, and takes every kick as well (decision of the
 * 2026-12-20 review: hands down, no guard, it reads neither; `DEFENCE_READING.untrained` is the defensive body's skill).
 */
export const defenceOf = (casting: Casting, news: BlowNews): Defence => {
  if (!news.sees || !news.inReach) return 'receive'
  const skill = skillOf(casting.temperament)
  const reaction = pure.interaction.duelReactionOf(skill)
  if (reaction >= news.toContact) return 'receive'
  const spent = reaction + (news.armed ? 0 : UNARMED_EXTRA)
  const fits = (defence: 'block' | 'dodge'): boolean => spent + pure.interaction.duelMoveOf(defence) <= news.toContact
  if (casting.temperament === 'untrained') return 'receive'
  if (casting.temperament === 'defensive') return fits('block') ? 'block' : 'receive'
  const order: ('block' | 'dodge')[] = casting.style === 'dodge' ? ['dodge', 'block'] : ['block', 'dodge']
  return order.find(fits) ?? 'receive'
}

/** The strike a fighter counters with, by how it answered. */
export const counterOf = (defence: Defence): string => (defence === 'dodge' ? 'punch_right' : 'jab')

// ---- where it hurts -----------------------------------------------------------------------------------------------------------------------------------------------------

/** Where a blow landed on the body, as a point carried by a joint: the hand goes there. */
export type HurtPlace = { readonly joint: string; readonly at: readonly [number, number, number]; readonly side: 'L' | 'R' }

/**
 * The place on the body's own skin a blow to `target` hurts, from its measures: the cheek under the eye for the face, the jaw's side for the hook (the hand on the side of the
 * jaw's far from the fist: the left), under the lip for the chin, the breastbone for the chest. Offsets are from the carrying joint's reference position, which the joint's frame follows.
 */
export const hurtPlaceOf = (skeleton: pure.Skeleton, target: pure.interaction.StrikeTarget): HurtPlace => {
  const ref = (id: string): [number, number, number] => {
    const j = skeleton.index.get(id)!
    return [skeleton.reference[j * 3]!, skeleton.reference[j * 3 + 1]!, skeleton.reference[j * 3 + 2]!]
  }
  const head = ref('head')
  const eyeL = ref('eyeL')
  const eyeR = ref('eyeR')
  const eye: [number, number, number] = [(eyeL[0] + eyeR[0]) / 2, (eyeL[1] + eyeR[1]) / 2, (eyeL[2] + eyeR[2]) / 2]
  // the face's front is a little ahead of the eyes: the palm lies on it, half a thumb's thickness out
  const front = eye[2] + 0.02
  const offset = (p: [number, number, number], joint: [number, number, number]): [number, number, number] => [p[0] - joint[0], p[1] - joint[1], p[2] - joint[2]]
  if (target === 'chest') {
    const thoracic = ref('thoracic')
    return { joint: 'thoracic', at: offset([0, skeleton.measures.suprasternaleHeight - 0.1, thoracic[2] + 0.1], thoracic), side: 'R' }
  }
  if (target === 'jaw') return { joint: 'head', at: offset([skeleton.measures.headBreadth / 2 - 0.01, eye[1] - 0.09, front - 0.03], head), side: 'L' }
  if (target === 'chin') return { joint: 'head', at: offset([0, eye[1] - 0.12, front - 0.01], head), side: 'R' }
  return { joint: 'head', at: offset([0, eye[1] - 0.05, front], head), side: 'R' }
}

/** The pose slots of the arm of `side` that reach for a place on the body: the clavicle, the shoulder, the elbow, the forearm and the wrist. */
export const ARM_SLOTS = (side: 'L' | 'R'): string[] => [`clavicle${side}.elevation`, `clavicle${side}.protraction`, `shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`, `forearm${side}.pronation`, `wrist${side}.flexion`, `wrist${side}.radialDeviation`]

/** The angles of the flinch of a blow taken (degrees, declared: the trunk folds around it, the neck drops and the shoulders come up); scaled by how far into it the body is. */
export const FLINCH: Readonly<Record<string, number>> = { 'lumbar.flexion': 12, 'thoracic.flexion': 9, 'neck.flexion': 8, 'clavicleL.elevation': 8, 'clavicleR.elevation': 8 }

/** How the hurt hand rises and falls with the seconds from the contact: up over `HAND_UP` from `HAND_AT`, held to `HAND_HELD`, down over `HAND_DOWN`. */
export const HAND_AT = 0.12
export const HAND_UP = 0.3
export const HAND_HELD = 2.4
export const HAND_DOWN = 0.7
/** The body backs away this long after the contact (seconds), by one or two steps by how hard it was hit (a hit this hard or harder, 2). */
export const BACK_AT = 0.8
export const BACK_STEP = 0.3
/** How long a body stays wary after (seconds), its guard half up. */
export const WARY_FOR = 4

const smooth = (x: number): number => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}

/** How much of the hurt (the hand on the place, the flinch) shows `t` seconds after the contact: 0 to 1. */
export const hurtWeightOf = (t: number): number => smooth((t - HAND_AT) / HAND_UP) * (1 - smooth((t - HAND_HELD) / HAND_DOWN))

/**
 * Looking back over the shoulder while stepping back (owner, 2026-12-18): a body that walks backwards turns its head toward where it is going for part of the time, step by step, and looks at
 * what it is walking away from in between. Measured on the 100STYLE Dataset (Ian Mason, CC BY 4.0, "The 100STYLE Dataset - Ian Mason": ONE actor, the Neutral style; the other nine looked back
 * 0 to 0.84 of the time, the median over the styles 0.00, since some walk backwards looking where they step from the start): in the Neutral backward walk the head is turned more than 30 degrees
 * from the trunk 0.69 of the time at a median of 44.6 degrees (BW; BR 0.84 of the time). A backward step here is a swing of 0.3 to 0.4 s, so the look goes over the shoulder from `GLANCE_FROM`
 * of each step to `GLANCE_TO` of it and comes back to the player in between, `GLANCE_YAW` degrees to the shoulder on the side away from the player. The head takes 0.3 s to settle (`GAZE_SETTLE`), so
 * a glance that lasts 0.85 of each step has the head more than 30 degrees off the front about 0.6 of the time, which is what the data has.
 */
export const GLANCE_YAW = 44
export const GLANCE_FROM = 0
export const GLANCE_TO = 0.85
/** Whether a body stepping back by `plan` looks over its shoulder `t` seconds into it: inside the glance window of one of its steps. */
export const glancingAt = (plan: pure.Stepping, t: number): boolean =>
  plan.moves.some((move) => {
    const u = (t - move.from) / (move.to - move.from)
    return u >= GLANCE_FROM && u <= GLANCE_TO
  })

// ---- the steps ---------------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * The plans of the steps a body makes, by name: the cache key of the clip solved for a body. `turn:<degrees>` turns by two steps, `back:<count>` backs away by `BACK_STEP` steps,
 * `step:<centimetres>` goes that far straight ahead (negative: back) in the fewest steps of at most `BACK_STEP`; `aside:<centimetres>` steps out to the left (negative: the right); `pivot:<degrees>:<lead>` is a fighter's pivot (`fightPivotOf`) in the stance with
 * its lead on that side; `stance:<key>` is a plan given with it (the feet to a stance).
 */
export type StepPlanId = `turn:${number}` | `pivot:${number}:${'L' | 'R'}` | `back:${number}` | `step:${number}` | `aside:${number}` | `stance:${string}`
export const planOf = (id: StepPlanId, skeleton: pure.Skeleton): pure.Stepping => {
  const hip = Math.abs(skeleton.reference[skeleton.index.get('ankleL')! * 3]!)
  const [kind, value, side] = id.split(':') as ['turn' | 'pivot' | 'back' | 'step' | 'aside' | 'stance', string, 'L' | 'R' | undefined]
  // `aside:<cm>`: a step out to the body's left (positive) or right (negative), out of a kick's line
  if (kind === 'aside') return pure.stepAsideOf(Number(value) >= 0 ? 1 : -1, Math.abs(Number(value)) / 100)
  if (kind === 'pivot') return pure.fightPivotOf(Number(value) * DEG, hip, side === 'R' ? 'R' : 'L')
  if (kind === 'stance') throw new Error(`the steps of ${id} are given with it (StepClips.want)`)
  if (kind === 'turn') return pure.stepTurnOf(Number(value) * DEG, hip)
  if (kind === 'back') return pure.stepBackOf(Number(value), BACK_STEP)
  const metres = Number(value) / 100
  const count = Math.max(1, Math.ceil(Math.abs(metres) / BACK_STEP - 1e-9))
  return pure.stepBackOf(count, -metres / count)
}

/** A step clip of a body: the plan, its legs compiled, and the slots they write. */
export type StepClip = { readonly plan: pure.Stepping; readonly compiled: pure.CompiledSequence }

/**
 * The step clips of a body, solved a sample at a time (`work()` a few times a frame: a sample is a millisecond or a few once the solver is warm): `want(id)` asks for one, `clip(id)` has
 * it when it is done. Plans that are asked for are solved in the order they were asked; `later(id)` asks for one that waits for every clip asked with `want` (of this body and, as `work(true)` is
 * called after the others' `work()`, of the others), and `want` of a clip that waits so jumps it to the front (the body needs it now).
 * One asked for later and already being solved gives way to a wanted one and starts over afterwards: a pivot nobody needs yet never holds the one a blow asks for.
 */
export type StepClips = {
  /** Asks for the clip `id`: of its plan by name (`planOf`), or of `plan` when one is given (a plan that is not a name: `id` is then only its key). `now`: before every other one waiting (the body steps with a blow it just took). */
  want(id: StepPlanId, plan?: pure.Stepping, now?: boolean): void
  /** Asks for the clip `id` once nothing else is asked for (`work(true)`): a clip the body may need, not one it needs to start. */
  later(id: StepPlanId): void
  clip(id: StepPlanId): StepClip | null
  /** Forgets the clip `id`, done or not: its next plan is another one. */
  forget(id: StepPlanId): void
  /** Solves the next sample of the plan being solved (starting the next plan asked for when none is, and with `later` one asked for later when none is); answers whether it did any work. */
  work(later?: boolean): boolean
  /** The clips asked for that are not done yet (being solved, asked, asked for later). */
  readonly waiting: number
}

export const createStepClips = (skeleton: pure.Skeleton): StepClips => {
  const done = new Map<StepPlanId, StepClip>()
  type Entry = { readonly id: StepPlanId; readonly plan: pure.Stepping | undefined }
  const queue: Entry[] = []
  const waits: Entry[] = []
  let job: { readonly id: StepPlanId; readonly plan: pure.Stepping; readonly solver: pure.SteppingSolver; readonly keys: pure.SequenceKey[]; next: number; later: boolean } | null = null
  const asked = (id: StepPlanId): boolean => done.has(id) || job?.id === id || queue.some((entry) => entry.id === id)
  return {
    want(id, plan, now = false) {
      if (job?.id === id) job.later = false
      const waiting = waits.findIndex((entry) => entry.id === id)
      if (waiting >= 0) queue.unshift(...waits.splice(waiting, 1))
      else if (!asked(id)) queue.push({ id, plan })
      if (now) {
        const queued = queue.findIndex((entry) => entry.id === id)
        if (queued > 0) queue.unshift(...queue.splice(queued, 1))
      }
    },
    later(id) {
      if (!asked(id) && !waits.some((entry) => entry.id === id)) waits.push({ id, plan: undefined })
    },
    clip: (id) => done.get(id) ?? null,
    forget(id) {
      done.delete(id)
      if (job?.id === id) job = null
      const queued = queue.findIndex((entry) => entry.id === id)
      if (queued >= 0) queue.splice(queued, 1)
    },
    get waiting() {
      return queue.length + waits.length + (job ? 1 : 0)
    },
    work(later = false) {
      if (job?.later && queue.length > 0) {
        waits.unshift({ id: job.id, plan: undefined })
        job = null
      }
      if (!job) {
        const wanted = queue.shift()
        const next = wanted ?? (later ? waits.shift() : undefined)
        if (!next) return false
        const plan = next.plan ?? planOf(next.id, skeleton)
        job = { id: next.id, plan, solver: pure.steppingSolverOf(skeleton, plan), keys: [], next: 0, later: wanted === undefined }
      }
      job.keys.push(job.solver.solve(job.next++))
      if (job.next > job.solver.samples) {
        const sequence: pure.DemoSequence = { id: job.id, name: { en: job.id, 'pt-BR': job.id }, duration: job.plan.duration, keys: job.keys, continuous: true, loop: false }
        done.set(job.id, { plan: job.plan, compiled: pure.compileSequence(skeleton, sequence) })
        job = null
      }
      return true
    },
  }
}

/** The world position of the point `at` (an offset in the joint's own frame, aligned with the world in the reference pose) carried by joint `j` of a posed skeleton, into `out`. */
export const carriedPoint = (posed: pure.PosedSkeleton, j: number, at: readonly [number, number, number], out: Float64Array): void => {
  const q = posed.orientation
  const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
  const [x, y, z] = at
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[0] = posed.position[j * 3]! + x + qw * tx + qy * tz - qz * ty
  out[1] = posed.position[j * 3 + 1]! + y + qw * ty + qz * tx - qx * tz
  out[2] = posed.position[j * 3 + 2]! + z + qw * tz + qx * ty - qy * tx
}

/** The level of the guard a wary body keeps (a share of the guard clip). */
export const WARY_LEVEL = 0.4

/** Lays the flinch of a blow taken (`FLINCH`) over `pose`, `weight` of it (`hurtWeightOf`). */
export const layFlinch = (skeleton: pure.Skeleton, pose: Float64Array, weight: number): void => {
  if (weight <= 0) return
  for (const [name, value] of Object.entries(FLINCH)) {
    const [joint, axis] = name.split('.') as [string, string]
    const slot = pure.poseSlot(skeleton, joint, axis)
    if (slot >= 0) pose[slot] = pose[slot]! + value * weight
  }
}

/** The hand of a body hurt on the place it was hit, any body's (the ones standing about and the player's): `reach` and how far the hand is from the place after it. */
export type HurtHand = {
  /**
   * Takes the arm of the side of `place` in `pose` (the body as it is drawn, `posed` its posed skeleton, filled here) to the place carried by its joint, eased in by `w`; `rest` is what the arm
   * is held near. Answers the distance of the hand from the place (metres). A solve that stops more than `SEED_ABOVE` short, from a hanging arm that cannot get round the trunk, is made again from `seed` (the
   * body's guard: the arm raised, which reaches every place), and the nearer of the two stays. With `dt`, the seconds of the frame, an arm that finds another way
   * round goes over to it in `SWITCH_SECONDS`, not in the frame (the distance answered is of where it goes).
   */
  reach(pose: Float64Array, posed: pure.PosedSkeleton, rest: Float64Array, place: HurtPlace, w: number, seed?: Float64Array | null, dt?: number): number
  /** Forgets the last solve (a new blow). */
  reset(): void
}

/** Points along a capsule the hurt hand reads for skin in the trunk, and how many passes it pushes the place out by what it finds, and how deep it may leave (metres). */
const SAMPLES = 6
const REPAIR_PASSES = 6
const REPAIR_WITHIN = 0.0005
/** A hand that stops this far from the place (metres) tries again from the guard's arm. */
const SEED_ABOVE = 0.03
/**
 * A solve this far from the last one (degrees of any joint in a frame of 1/60 s) went over to another way round (the elbow out instead of in), and the seconds the arm takes to follow: at once, the
 * shoulder jumped up to 7 cm in a frame, three or four times a blow; in a quarter of a second, the hands were late to the face for the next blow.
 */
const SWITCH_OVER = 8
const SWITCH_SECONDS = 0.1

/** The fingers' joints that keep out of the skin too, after the palm, the elbow and the forearm. */
const OVER_FACE = ['indexPIP', 'indexDIP', 'middlePIP', 'middleDIP', 'littleDIP', 'thumbIP'] as const
const POINTS = 5 + OVER_FACE.length
/** What the hurt hand lies on: the trunk and the head (the fingers over the cheek, never in it). */
const SKIN = { torso: true, head: true } as const

/** `shrugs` false: the girdle is not lifted to get the hand there (the solver takes the clavicle to its end, 30 degrees, and the shoulder goes up 7.5 cm). */
export const createHurtHand = (skeleton: pure.Skeleton, shrugs = true): HurtHand => {
  const solvers: { L?: pure.interaction.ReachSolver; R?: pure.interaction.ReachSolver } = {}
  const shell = pure.interaction.bodyShellOf(skeleton)
  const finger = skeleton.measures.sections.hand.fingerBreadth / 2
  const target = new Float64Array(3)
  const targets = new Float64Array(POINTS * 3)
  const weights = new Float64Array(POINTS)
  weights[0] = 1
  const points = new Float64Array(POINTS * 3)
  const first = new Float64Array(POINTS * 3)
  let solved: Float64Array | null = null
  /** The arm as it was laid last, and how far it was from the solve it went over to, `switched` seconds ago. */
  let laid: Float64Array | null = null
  let off: Float64Array | null = null
  let switched = 0
  /** The arm all of these are of. */
  let side: 'L' | 'R' | null = null
  const ref = (id: string): [number, number, number] => {
    const j = skeleton.index.get(id)!
    return [skeleton.reference[j * 3]!, skeleton.reference[j * 3 + 1]!, skeleton.reference[j * 3 + 2]!]
  }
  const armPosed = pure.createPosedSkeleton(skeleton)
  const wanted = new Float64Array(3)
  const outward = new Float64Array(3)
  /** How deep the sphere of `radius` at `at` lies in the trunk, and in `outward` the unit way out of it there. */
  const outOf = (sh: pure.interaction.BodyShell, trunk: pure.PosedSkeleton, at: Float64Array, radius: number): number => {
    const d = pure.interaction.depthIn(sh, trunk, at[0]!, at[1]!, at[2]!, SKIN, radius)
    if (d <= 0) return 0
    for (let axis = 0; axis < 3; axis++) {
      const lo = [at[0]!, at[1]!, at[2]!]
      const hi = [at[0]!, at[1]!, at[2]!]
      lo[axis] = lo[axis]! - 0.003
      hi[axis] = hi[axis]! + 0.003
      outward[axis] = pure.interaction.depthIn(sh, trunk, lo[0]!, lo[1]!, lo[2]!, SKIN, radius) - pure.interaction.depthIn(sh, trunk, hi[0]!, hi[1]!, hi[2]!, SKIN, radius)
    }
    const length = Math.hypot(outward[0]!, outward[1]!, outward[2]!)
    if (length < 1e-9) outward.set([0, 0, 1])
    else for (let axis = 0; axis < 3; axis++) outward[axis] = outward[axis]! / length
    return d
  }
  /** The deepest skin of the forearm and the hand of `side` in the trunk of `trunk` (the arm posed in `arm`): its depth and the unit way out of the trunk there. */
  const deepestOf = (side: 'L' | 'R', arm: pure.PosedSkeleton, trunk: pure.PosedSkeleton): { depth: number; out: Float64Array } => {
    const o = side === 'L' ? 0 : 1
    const c = shell.capsules
    let depth = 0
    for (const capsule of [2 + o, 4 + o]) {
      const from = c[capsule * 4]!, to = c[capsule * 4 + 1]!
      for (let k = 0; k <= SAMPLES; k++) {
        const u = k / SAMPLES
        const x = arm.position[from * 3]! + (arm.position[to * 3]! - arm.position[from * 3]!) * u
        const y = arm.position[from * 3 + 1]! + (arm.position[to * 3 + 1]! - arm.position[from * 3 + 1]!) * u
        const z = arm.position[from * 3 + 2]! + (arm.position[to * 3 + 2]! - arm.position[from * 3 + 2]!) * u
        const r = c[capsule * 4 + 2]! + (c[capsule * 4 + 3]! - c[capsule * 4 + 2]!) * u
        const d = pure.interaction.depthIn(shell, trunk, x, y, z, SKIN, r)
        if (d <= depth) continue
        depth = d
        // the way out: against the gradient of the depth
        for (let axis = 0; axis < 3; axis++) {
          const e = [0, 0, 0]
          e[axis] = 0.003
          outward[axis] = pure.interaction.depthIn(shell, trunk, x - e[0]!, y - e[1]!, z - e[2]!, SKIN, r) - pure.interaction.depthIn(shell, trunk, x + e[0]!, y + e[1]!, z + e[2]!, SKIN, r)
        }
      }
    }
    const length = Math.hypot(outward[0]!, outward[1]!, outward[2]!)
    if (length < 1e-9) outward.set([0, 0, 1])
    else for (let axis = 0; axis < 3; axis++) outward[axis] = outward[axis]! / length
    return { depth, out: outward }
  }
  /** The skin radius of the elbow and of the middle of the forearm of `side`, read from the shell's capsules (upper arms L, R, forearms L, R, hands L, R). */
  const radiiOf = (side: 'L' | 'R'): [number, number, number, number, number] => {
    const o = side === 'L' ? 0 : 1
    const c = shell.capsules
    return [c[(4 + o) * 4 + 3]!, c[o * 4 + 3]!, (c[(2 + o) * 4 + 2]! + c[(2 + o) * 4 + 3]!) / 2, (c[(4 + o) * 4 + 2]! + c[(4 + o) * 4 + 3]!) / 2, c[(2 + o) * 4 + 2]! + (c[(2 + o) * 4 + 3]! - c[(2 + o) * 4 + 2]!) * 0.85]
  }
  return {
    reset: () => {
      solved = laid = off = null
    },
    reach(pose, posed, rest, place, w, seed, dt) {
      if (place.side !== side) {
        solved = laid = off = null
        side = place.side
      }
      let solver = solvers[place.side]
      if (!solver) {
        const side = place.side
        const elbow = ref(`elbow${side}`)
        const wrist = ref(`wrist${side}`)
        const palm = ref(`middleMCP${side}`)
        // the palm goes to the place, resting ON the skin (its own skin's radius kept out of the trunk); the elbow, the middle of the forearm and of the hand keep their skin out of it too (the elbow closed over the ribs, the forearm across the stomach, never through it)
        // the wrist of an empty hand: with the range of a tool's grip a child's arm folds the hand aside and the palm stops 13 cm from the belly
        solver = pure.interaction.createReachSolver(
          pure.interaction.steadyWrist(skeleton, pure.interaction.EMPTY_HAND_ULNAR),
          ARM_SLOTS(side).filter((slot) => shrugs || slot !== `clavicle${side}.elevation`),
          [
            { joint: `wrist${side}`, at: palm },
            { joint: `elbow${side}`, at: elbow },
            { joint: `elbow${side}`, at: [(elbow[0] + wrist[0]) / 2, (elbow[1] + wrist[1]) / 2, (elbow[2] + wrist[2]) / 2] },
            { joint: `elbow${side}`, at: [elbow[0] + (wrist[0] - elbow[0]) * 0.85, elbow[1] + (wrist[1] - elbow[1]) * 0.85, elbow[2] + (wrist[2] - elbow[2]) * 0.85] },
            { joint: `wrist${side}`, at: [(wrist[0] + palm[0]) / 2, (wrist[1] + palm[1]) / 2, (wrist[2] + palm[2]) / 2] },
            ...OVER_FACE.map((id) => ({ joint: `${id}${side}`, at: ref(`${id}${side}`) })),
          ],
          Array.from({ length: POINTS }, (_, k) => k),
        )
        solvers[side] = solver
      }
      const radii = radiiOf(place.side)
      pure.poseSkeleton(skeleton, pose, posed)
      carriedPoint(posed, skeleton.index.get(place.joint)!, place.at, target)
      // the place on the skin as the shell draws it (the trunk's rings): the palm's own skin lies on it, not in it
      for (let pass = 0; pass < REPAIR_PASSES; pass++) {
        const d = outOf(shell, posed, target, radii[0]!)
        if (d <= REPAIR_WITHIN) break
        for (let c = 0; c < 3; c++) target[c] = target[c]! + outward[c]! * (d + REPAIR_WITHIN)
      }
      // `w` of the way from where the palm is to the place (not the angles blended: the blend of a guard arm and a hand on the belly passes through the trunk)
      solver.pointsOf(pose, points)
      for (let c = 0; c < 3; c++) targets[c] = points[c]! + (target[c]! - points[c]!) * w
      wanted.set(targets.subarray(0, 3))
      const slots = Array.from(solver.slots)
      // the trunk is the pose's (the arm's angles do not move it): its rings read the posed skeleton as it is now
      const depthOf: pure.interaction.DepthOf = (x, y, z, k) => pure.interaction.depthIn(shell, posed, x, y, z, SKIN, radii[k] ?? finger)
      /** One solve from the arm as it is in `pose`, then the passes that push the place out of what skin of the arm still lies in the trunk; answers how far the palm stopped from the wanted place. */
      const attempt = (): number => {
        targets.set(first)
        solver.solve(pose, targets, weights, rest, depthOf, 80)
        // what skin of the forearm or the hand still lies in the trunk pushes the place out, along the way out of the trunk there, until the arm lies on it (a few passes)
        for (let pass = 0; pass < REPAIR_PASSES; pass++) {
          pure.poseSkeleton(skeleton, pose, armPosed)
          const deepest = deepestOf(place.side, armPosed, posed)
          if (deepest.depth <= REPAIR_WITHIN) break
          for (let c = 0; c < 3; c++) targets[c] = targets[c]! + deepest.out[c]! * (deepest.depth + REPAIR_WITHIN)
          solver.solve(pose, targets, weights, rest, depthOf, 80)
        }
        solver.pointsOf(pose, points)
        return Math.hypot(points[0]! - wanted[0]!, points[1]! - wanted[1]!, points[2]! - wanted[2]!)
      }
      first.set(targets)
      // warm start: the arm where the last solve left it
      if (solved) slots.forEach((slot, i) => (pose[slot] = solved![i]!))
      let miss = attempt()
      if (seed && miss > SEED_ABOVE) {
        const kept = slots.map((slot) => pose[slot]!)
        slots.forEach((slot) => (pose[slot] = seed[slot]!))
        const again = attempt()
        if (again < miss) miss = again
        else slots.forEach((slot, i) => (pose[slot] = kept[i]!))
      }
      if (dt !== undefined && solved && laid && slots.some((slot, i) => Math.abs(pose[slot]! - solved![i]!) > SWITCH_OVER * Math.max(1, dt * 60))) {
        off = laid.map((angle, i) => angle - pose[slots[i]!]!)
        switched = 0
      }
      solved = Float64Array.from(slots.map((slot) => pose[slot]!))
      switched += dt ?? 0
      if (off && switched < SWITCH_SECONDS) {
        const u = switched / SWITCH_SECONDS
        const left = 1 - u * u * (3 - 2 * u)
        slots.forEach((slot, i) => (pose[slot] = pose[slot]! + off![i]! * left))
      } else off = null
      if (dt !== undefined) laid = Float64Array.from(slots.map((slot) => pose[slot]!))
      return miss
    },
  }
}

// ---- the blows a body throws first ---------------------------------------------------------------------------------------------------------------------------------------

/** A fighter strikes first at a player in guard near it after this many seconds of it, drawn for each body and each blow (`leadWaitOf`; declared: the owner's 1.5 to 3 s). */
export const LEAD_WAIT = { min: 1.5, max: 3 } as const
/** The wait before the `n`th blow body `id` throws first: within `LEAD_WAIT`, the same every time for the same body and count (a hash, no random). */
export const leadWaitOf = (id: string, n: number): number => LEAD_WAIT.min + (LEAD_WAIT.max - LEAD_WAIT.min) * (hashOf(`${id}:lead:${n}`) / 0x100000000)
/** The blows a fighter throws first: the jab when the player is within its reach, the cross (the rear hand, the farther one) when only that reaches. */
export const LEAD_STRIKES: readonly string[] = ['jab', 'punch_right']
/** A fighter strikes first at a player within its strike's reach and this much more (metres): one step in, never more (it does not chase). */
export const STEP_IN = 0.3
/** A defensive body blocking with the player within its arm's reach this long (seconds) is cornered: it strikes (a jab) to get out. */
export const CORNERED_FOR = 2
/**
 * The fist follows the face it is thrown at until this long before the contact, then goes where the face was (seconds; declared: a correction guided by the eyes takes 0.1 to 0.15 s): a player
 * who moves out in the last of it is missed.
 */
export const AIM_COMMIT = 0.15

// ---- the fighting distance ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * The fighting distance a fighter keeps (owner, 2026-12-19: "a distância de luta"): the punching range is where its jab lands at full extension (the arm straight from the shoulder as the
 * clip turns it at the contact, `FistOf.arm`, to the face where the duel's staging lands the fist), read off the two bodies as they stand. Boxers throw the jab from about 1.2 arm lengths
 * between the toes and the target down to about 0.45 (Hristovski R, Davids K, Araujo D, Button C. How boxers decide to punch a target: emergent behaviour in nonlinear dynamical movement
 * systems. J Sports Sci Med 2006;5(CSSI):60-73, PMC3863932: the jab first appears at a scaled distance of 1.2 and is gone by 0.45; hooks come in at 0.9, uppercuts at 0.8 and 0.65): the
 * full-extension range here is the long end of that, and a player who comes inside `CROWDED` of it is too close for the long punches: a fighter steps back to it (declared: the owner's
 * 70 %, the middle of the scaled band where the jab gives way to the hooks).
 */
export const CROWDED = 0.7
/** The lengths a fighter steps back by to keep its range (centimetres, the step clips it has solved): the nearest to what it needs, at most a step (`BACK_STEP`). */
export const RANGE_STEPS: readonly number[] = [10, 20, 30]
/**
 * The step back a fighter takes standing `distance` from the player whose punching range is `range` (metres): none outside `CROWDED` of the range, else the step of `RANGE_STEPS` nearest
 * to what brings it back to the range (`step:-<cm>`, straight back along its front).
 */
export const rangeStepOf = (distance: number, range: number): StepPlanId | null => {
  if (!(range > 0) || distance >= CROWDED * range) return null
  return stepBackBy(range - distance)
}
/** The step back of `RANGE_STEPS` nearest to `metres`. */
export const stepBackBy = (metres: number): StepPlanId => {
  const need = metres * 100
  let best = RANGE_STEPS[0]!
  for (const cm of RANGE_STEPS) if (Math.abs(cm - need) < Math.abs(best - need)) best = cm
  return `step:${-best}`
}
