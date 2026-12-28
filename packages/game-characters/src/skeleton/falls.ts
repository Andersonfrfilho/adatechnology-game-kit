import { BUMP_RULES, bumpOutcomeOf, bumpRecoveryOf, bumpTwistOf } from './bump'
import type { BumpTwist } from './bump'
import { compileSequence, samplePose } from './demo-sequences'
import type { CompiledSequence } from './demo-sequences'
import { createFallMotion, fallProgressBelow, fallSeedOf } from './fall-motion'
import { completeChanceOf, fallOutcomeOf, riseFormOf } from './fall-outcome'
import type { FallOutcome, RiseForm } from './fall-outcome'
import type { FallMotion, FallStyle } from './fall-motion'
import { TIRED_RISE_BASES, firmRiseIdOf, groundAnimationsOf, groundKeysReady, groundOf, placeGroundFrame, tiredRiseIdOf } from './ground/clips'
import type { GroundAnimation } from './ground/clips'
import { shoveOutcomeOf, shoveRecoveryOf } from './shove'
import type { ShoveBalance, ShoveRecovery, ShoveSide } from './shove'
import type { Handedness } from './handedness'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * Falls and staggers (owner, 2026-12-19), one contract for every cause that takes a body off its feet: a sweep (`sweep`, made now), a shove (`shove`, made now: a weak one makes the body stumble, a strong one or a body with no base falls with the hands taking the fall), a
 * knockout (`knockout`: limp, nothing breaks the fall, made now) and a bump (`bump`: shoulder against shoulder walking or running, made now: a light one is a jolt of the trunk the body walks through, a harder one
 * the shove's stumble or fall, `bump.ts`) and a kick in the groin (`groin`: the pain folds the body and it goes down by stages, `groin-kick.ts`). `fallOf` answers how a body goes down and gets up (the ground clips it
 * plays, the rate of the way down, how long it lies); `staggerOf` answers the stumble a body recovers from (a small force, a lucky sweep). A cause not made yet answers null: the caller keeps the
 * body on its feet. Plain data and the body's own ground clips (`skeleton/ground`); no drawing.
 *
 * The fall is held to motion capture (only the numbers are kept): CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), trials 90_17 and 90_18: the pelvis under 45 % of the standing
 * height (the stature) about 0.27 s after the body leaves its feet.
 */

/** What takes a body off its feet. */
export type FallCause = 'sweep' | 'shove' | 'knockout' | 'bump' | 'groin'
/** The causes `fallOf` and `staggerOf` make now (the others are the contract's, still to be made: they answer null). */
export const FALL_CAUSES_MADE: readonly FallCause[] = ['sweep', 'knockout', 'shove', 'bump', 'groin']

/**
 * A fall or a stagger asked for: the way the body is thrown (`direction`, x and z of the body's own frame: +x its left, +z its front; not normalised), the `cause`, and its `energy` (0 to 1: how
 * hard; a shove or a bump below a cause's threshold staggers instead of felling, when those causes are made).
 */
export type FallRequest = {
  readonly direction: readonly [number, number]
  readonly cause: FallCause
  readonly energy: number
  /** How the body stands and how tired it is (a shove's threshold reads it: `shoveOutcomeOf`); at ease and fresh when left out. */
  readonly balance?: ShoveBalance
  /** A bump's turn of the trunk (signed share of `BUMP_RULES.twist`: + the front to the body's left), from the friction at the shoulder (`bumpOf`); none when left out. */
  readonly spin?: number
  /** How loose the trunk of a bumped body was (`BumpBody.give`): a light bump it shrugs off is no jolt; 1 when left out. */
  readonly give?: number
  /**
   * The body's handedness: given, the body rises on one leg most times or firm (`riseFormOf`: `RISE_FORM_RULES.oneLeg`, more when tired, old or weak; a knockout always on one leg), the leg of its strong side ahead
   * (a right-handed body plants its right foot first); left out, every rise is the firm one (a caller that has not asked the one-leg clips ahead: `fallClipIdsOf` with the handedness).
   */
  readonly handedness?: Handedness
}

/** The numbers measured for a fall (CMU 90_17, 90_18): the pelvis under `pelvisBelow` of the stature `within` seconds after the body leaves its feet. */
export const FALL_MEASURED = { pelvisBelow: 0.45, within: 0.27 } as const

/**
 * The ground clips of a sweep's fall by the way it throws the body (`sweepSideOf`) and the rise after each (owner, 2026-12-21: "rasteira tira o pé de apoio"): the feet go out from under it and
 * it drops onto its back or a side, never face first, the arms out to take the floor; up as from a knockout there. No fall plays `lie_down` (a body that lies down on purpose).
 */
export const SWEEP_CLIPS = {
  back: { down: 'sweep_fall_back', up: 'knockout_get_up_back' },
  left: { down: 'sweep_fall_left', up: 'knockout_get_up_left' },
  right: { down: 'sweep_fall_right', up: 'knockout_get_up_right' },
} as const
/** The side a sweep throws a body to (`SWEEP_CLIPS`): back when it goes mostly backwards, else the side it goes to (+x the body's left; thrown forward, the side it leans to: never face first). */
export const sweepSideOf = (direction: readonly [number, number]): keyof typeof SWEEP_CLIPS => {
  const [x, z] = direction
  if (z < 0 && -z >= Math.abs(x)) return 'back'
  return x >= 0 ? 'left' : 'right'
}

/** Seconds a felled body lies before it gets up (declared: long enough to read as down, short enough not to stall a fight). */
export const FALL_LIE = 1.2

/**
 * A knockout (owner, 2026-12-19): the body goes limp where it stands, so it drops a little slower than a body whose legs were taken (CMU 90_17, 90_18): the knees have to give first. The pelvis of
 * a 1.76 m man falls from about 53 % to 45 % of the stature (14 cm) in 0.17 s under gravity alone (sqrt(2 x 0.14 / 9.81)); with the knees folding before it, chosen 0.32 s, 0.05 s past the measured
 * sweep.
 */
export const FALL_MEASURED_KNOCKOUT = { pelvisBelow: FALL_MEASURED.pelvisBelow, within: 0.32 } as const
/**
 * The ground clips of a knockout, by the way the blow throws the body (`skeleton/ground`): flat on its back (`back`) or on its left or right side, each with the rise from there. A blow from
 * behind (the body thrown forward) lays it on the side it leans to: there is no limp face-first clip yet.
 */
export const KNOCKOUT_CLIPS = {
  back: { down: 'knockout_back', up: 'knockout_get_up_back' },
  left: { down: 'knockout_left', up: 'knockout_get_up_left' },
  right: { down: 'knockout_right', up: 'knockout_get_up_right' },
} as const
/**
 * A shove's fall (owner, 2026-12-20): the body keeps its tone, so it goes down slower than a swept or a limp one: it leans away, the feet shuffle, the hands go out and the body sits (or goes
 * to the side, onto its hands and knees) over about 0.45 s (chosen: 0.18 s past a sweep's measured 0.27, the time the arms take to reach the floor).
 */
export const FALL_MEASURED_SHOVE = { pelvisBelow: FALL_MEASURED.pelvisBelow, within: 0.45 } as const
/** The ground clips of a shove's fall and the rise after each (`skeleton/ground`): seated with the hands behind (`back`), flat on the back after the seat (`flat`: a hard shove), the hip and a hand to a side, from behind onto the hands and knees and on down onto the belly (`forward`; caught on the hands and knees and up from there it is `PARTIAL_CLIPS`). */
export const SHOVE_CLIPS = {
  back: { down: 'shove_fall_back', up: 'shove_get_up_back' },
  flat: { down: 'shove_fall_flat', up: 'knockout_get_up_back' },
  left: { down: 'shove_fall_left', up: 'shove_get_up_left' },
  right: { down: 'shove_fall_right', up: 'shove_get_up_right' },
  forward: { down: 'shove_fall_prone', up: 'get_up' },
} as const
/** Seconds a body shoved down sits or lies before it gets up (chosen: a moment to find its feet, shorter than a knockout's). */
export const SHOVE_LIE = 0.9
/** The clips of a shove's fall by the way it throws the body and whether it is hard (`shoveOutcomeOf`): `flat` only goes on from the back. */
export const shoveClipKeyOf = (side: ShoveSide, hard: boolean): keyof typeof SHOVE_CLIPS => (side === 'back' && hard ? 'flat' : side)

/** Seconds a body knocked out lies before it comes to (chosen: "fica no chão desacordado alguns segundos"; the rise after it is 3.7 to 3.8 s, `KNOCKOUT_CLIPS`). */
export const KNOCKOUT_LIE = 4
/** The side a knockout throws a body to (`KNOCKOUT_CLIPS`): back when the push goes mostly backwards, else the side it goes to (+x the body's left). */
export const knockoutSideOf = (direction: readonly [number, number]): keyof typeof KNOCKOUT_CLIPS => {
  const [x, z] = direction
  if (z < 0 && -z >= Math.abs(x)) return 'back'
  return x >= 0 ? 'left' : 'right'
}

/**
 * A kick in the groin (owner, 2026-12-27): nobody throws the body, it folds and goes down by stages, so its pelvis is under the measured height only as the first knee nears the floor (chosen:
 * the clip's own pace on an adult, 0.55 s).
 */
export const FALL_MEASURED_GROIN = { pelvisBelow: FALL_MEASURED.pelvisBelow, within: 0.55 } as const
/** The ground clips of a man kicked in the groin, by the side he goes down on, and the slow rise from there (`ground/groin-fall.ts`). */
export const GROIN_CLIPS = {
  left: { down: 'groin_fall_left', up: 'groin_get_up_left' },
  right: { down: 'groin_fall_right', up: 'groin_get_up_right' },
} as const
/** Nobody under this age ever kicks there, is kicked there or falls by it, whatever a rule says (years; `groin-kick.ts`). */
export const GROIN_KICK_ADULT_AGE = 18
/** Seconds he lies curled up before he gets up (chosen: twice an ordinary fall's and more, short of a knockout's). */
export const GROIN_LIE = 2.6

/**
 * How a body goes down and gets up: the clip it falls with played at `rate` (its own time over the measured fall), the seconds it lies (`lie`), the clip it gets up with at its own pace, and the
 * request it answers.
 */
export type FallPlan = {
  readonly down: string
  readonly up: string
  readonly rate: number
  readonly lie: number
  readonly request: FallRequest
  /** The body caught itself on the hands and knees and gets straight up from there (`fallOutcomeOf`); left out, it went all the way down. */
  readonly partial?: boolean
  /** How it gets up (`riseFormOf`): on one leg its `up` is the tired form of the rise (`tiredRiseIdOf`); `wobble`, the front knee gives for a moment on the way. Firm when left out. */
  readonly rise?: RiseForm
  readonly wobble?: boolean
}

/** The ground clips of a fall the body catches on its hands and knees (`fallOutcomeOf`: `partial`): down onto them keeping its tone, and up from them (the forward shove's). */
export const PARTIAL_CLIPS = { down: 'shove_fall_forward', up: 'shove_get_up_forward' } as const
/** Seconds a body that caught itself on the hands and knees stays there before it gets up (chosen: a breath, then up). */
export const PARTIAL_LIE = 0.25

/**
 * The stumble a body recovers from: the leg that goes (`leg`, the body's own side), the angles laid over its pose (degrees, by `joint.axis` for the leg that goes `hit`, the other `other`, and the
 * trunk), how long it lasts, and the request it answers.
 */
export type StaggerPlan = {
  readonly leg: 'L' | 'R'
  readonly hit: Readonly<Record<string, number>>
  readonly other: Readonly<Record<string, number>>
  readonly trunk: Readonly<Record<string, number>>
  readonly seconds: number
  readonly request: FallRequest
  /** A shove's stumble (and a bump's that steps): the steps to take, the arms and the trunk laid over the pose (`shoveRecoveryOf`); none for a sweep's. */
  readonly recovery?: ShoveRecovery
  /** A bump's jolt (a light bump: the body walks through it, no steps): the trunk's turn and lean over the pose and its timing (`bumpTwistOf`). */
  readonly twist?: BumpTwist
}

/**
 * The ground clips a fall for `request` plays, by cause (`SWEEP_CLIPS` and `KNOCKOUT_CLIPS` by side, `SHOVE_CLIPS` by the shove's outcome; a bump as a shove), or null for a cause not made
 * yet or a push that does not fell: the API any body that falls uses (the room's player and bodies, the street's), with `fallClipIdsOf` for the clips to ask ahead.
 */
export const fallClipsOf = (request: Pick<FallRequest, 'cause' | 'direction'> & Partial<Pick<FallRequest, 'energy' | 'balance'>>): { readonly down: string; readonly up: string } | null => {
  if (request.cause === 'knockout') return KNOCKOUT_CLIPS[knockoutSideOf(request.direction)]
  if (request.cause === 'shove' || request.cause === 'bump') {
    // a bump that fells goes down as a shove does (the same threshold: `bumpOutcomeOf` reads `shoveOutcomeOf`)
    const outcome = shoveOutcomeOf(request.energy ?? 1, request.direction, request.balance)
    return outcome.kind === 'fall' ? SHOVE_CLIPS[shoveClipKeyOf(outcome.side, outcome.hard)] : null
  }
  if (request.cause === 'groin') return GROIN_CLIPS[request.direction[0] >= 0 ? 'left' : 'right']
  return request.cause === 'sweep' ? SWEEP_CLIPS[sweepSideOf(request.direction)] : null
}

/** Every ground clip a fall of `cause` may play (a knockout: each side's): what a caller asks off the frame ahead of the fall. */
export const fallClipIdsOf = (cause: FallCause, side?: ShoveSide, handedness?: Handedness): readonly string[] => {
  const ids = firmFallClipIdsOf(cause, side)
  // a body that names its handedness may rise on one leg: its strong side's tired rises, with and without the wobble
  if (!handedness) return ids
  const lead = handedness === 'left' ? 'l' : 'r'
  const tired = ids.filter((id) => (TIRED_RISE_BASES as readonly string[]).includes(id)).flatMap((id) => [firmRiseIdOf(id, lead), tiredRiseIdOf(id, lead, false), tiredRiseIdOf(id, lead, true)])
  return [...new Set([...ids, ...tired])]
}
const firmFallClipIdsOf = (cause: FallCause, side?: ShoveSide): readonly string[] => {
  if (cause === 'knockout') return Object.values(KNOCKOUT_CLIPS).flatMap((clips) => [clips.down, clips.up])
  if (cause === 'shove' || cause === 'bump') {
    // one way's clips (a back shove's are the seat and the flat fall), or every way's
    const keys = side === undefined ? (Object.keys(SHOVE_CLIPS) as (keyof typeof SHOVE_CLIPS)[]) : side === 'back' ? (['back', 'flat'] as const) : [side]
    // a push from behind may also end on the hands and knees (`PARTIAL_CLIPS`)
    const partial = side === undefined || side === 'forward' ? [PARTIAL_CLIPS.down, PARTIAL_CLIPS.up] : []
    return [...new Set([...keys.flatMap((key) => [SHOVE_CLIPS[key].down, SHOVE_CLIPS[key].up]), ...partial])]
  }
  if (cause === 'groin') return Object.values(GROIN_CLIPS).flatMap((clips) => [clips.down, clips.up])
  // a sweep is always complete (`completeChanceOf`): on its back or a side, never on the hands and knees
  return cause === 'sweep' ? Object.values(SWEEP_CLIPS).flatMap((clips) => [clips.down, clips.up]) : []
}

/** Whether a body's fall clips are there (solved, or seeded from a worker: `groundKeysKind`): `fallOf` reads them. `cause` defaults to the sweep's. A body that names its `handedness` needs its one-leg rises too (`fallClipIdsOf`). */
export const fallReady = (skeleton: Skeleton, cause: FallCause = 'sweep', side?: ShoveSide, handedness?: Handedness): boolean => {
  const ids = fallClipIdsOf(cause, side, handedness)
  return ids.length > 0 && ids.every((id) => groundKeysReady(skeleton, id))
}

/** The style a cause falls in (`fall-motion.ts`): a bump that fells goes down as a shove does. */
export const fallStyleOf = (cause: FallCause): FallStyle => (cause === 'bump' ? 'shove' : cause)
/** The style of a fall clip by its id (the sweep's, a shove's, else a knockout's). */
const styleOfClip = (clip: string): FallStyle => (clip.startsWith('sweep_') ? 'sweep' : clip.startsWith('groin_') ? 'groin' : clip.startsWith('shove_') ? 'shove' : 'knockout')

const RATES = new WeakMap<Skeleton, Map<string, number>>()
/**
 * The rate a body plays its fall clip at (the clip's time over the real time): the one that puts its pelvis under `FALL_MEASURED.pelvisBelow` of the stature `FALL_MEASURED.within` s after it
 * leaves its balance (a sweep's; `FALL_MEASURED_KNOCKOUT`, `FALL_MEASURED_SHOVE` for a knockout's and a shove's clips) as the fall is played: with the joints in sequence and the descent
 * accelerating (`createFallMotion`). Reads the ground clip's keys (solved on first use, or seeded): ask once they are ready (`fallReady`). Kept per body and clip.
 */
export const fallRateOf = (skeleton: Skeleton, clip: string = SWEEP_CLIPS.back.down): number => {
  let rates = RATES.get(skeleton)
  if (!rates) RATES.set(skeleton, (rates = new Map()))
  let rate = rates.get(clip)
  if (rate === undefined) {
    const style = styleOfClip(clip)
    const measured = style === 'sweep' ? FALL_MEASURED : style === 'shove' ? FALL_MEASURED_SHOVE : style === 'groin' ? FALL_MEASURED_GROIN : FALL_MEASURED_KNOCKOUT
    const animation = groundClipOf(skeleton, clip)
    const compiled = compileSequence(skeleton, animation)
    const posed = createPosedSkeleton(skeleton)
    const volume = groundOf(skeleton).volume
    const pelvis = skeleton.index.get('pelvis')! * 3
    const share = fallProgressBelow(skeleton, compiled, animation, style, measured.pelvisBelow * skeleton.measures.stature, (pose, t) => {
      poseSkeleton(skeleton, pose, posed, false)
      placeGroundFrame(volume, animation, t, posed)
      return posed.position[pelvis + 1]!
    })
    rates.set(clip, (rate = (animation.duration * share) / measured.within))
  }
  return rate
}

/** The motion of a planned fall (`createFallMotion`): its clip played at the plan's rate, in its cause's style, varied by its request (`fallSeedOf`, or `seed`: a game salts it with who fell and the count). `compiled` when the caller has it; `rocks` as `createFallMotion`. */
export const fallMotionOf = (skeleton: Skeleton, plan: FallPlan, compiled?: CompiledSequence, rocks = true, seed = fallSeedOf(plan.request)): FallMotion => {
  const animation = groundClipOf(skeleton, plan.down)
  // a body that catches itself on its hands keeps its tone: it goes down as a shove does, whatever took it off its feet, and holds there (no roll left over)
  return createFallMotion(skeleton, compiled ?? compileSequence(skeleton, animation), animation, plan.partial ? 'shove' : fallStyleOf(plan.request.cause), plan.rate, seed, rocks && !plan.partial)
}

/** The height of the pelvis (metres) `seconds` after a planned fall began, as it is played (`fallMotionOf`): for tests and probes. */
export const fallPelvisHeightAt = (skeleton: Skeleton, plan: FallPlan, seconds: number): number => {
  const animation = groundClipOf(skeleton, plan.down)
  const motion = fallMotionOf(skeleton, plan)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const t = motion.sample(seconds, pose)
  poseSkeleton(skeleton, pose, posed, false)
  placeGroundFrame(groundOf(skeleton).volume, animation, t, posed)
  return posed.position[skeleton.index.get('pelvis')! * 3 + 1]!
}

/**
 * How body `skeleton` falls for `request`, or null for a cause not made yet (`FALL_CAUSES_MADE`) and for a kick in the groin of anybody under `GROIN_KICK_ADULT_AGE`. A sweep fells the body onto its back or a side (`sweepSideOf`) at the measured fall; a knockout lays it limp on its back or a
 * side, the way the blow throws it (`knockoutSideOf`), a little slower (`FALL_MEASURED_KNOCKOUT`), and it lies `KNOCKOUT_LIE` s before it gets up. A fall that is not a knockout may end on the
 * hands and knees (`fallOutcomeOf` with `seed`, the request's by default: a game salts it with who fell and the count; `outcome` sets it, a test that
 * measures one of them; a knockout, a sweep or a body thrown back or to a side is never partial), the body up again from there (`PARTIAL_CLIPS`).
 */
export const fallOf = (skeleton: Skeleton, request: FallRequest, seed = fallSeedOf(request), outcome: FallOutcome = fallOutcomeOf(request, seed)): FallPlan | null => {
  const clips = fallClipsOf(request)
  if (!clips || !FALL_CAUSES_MADE.includes(request.cause)) return null
  // a child or a teenager never falls by that kick, whoever asks for it
  if (request.cause === 'groin' && skeleton.measures.age < GROIN_KICK_ADULT_AGE) return null
  // caught on the hands and knees (`fallOutcomeOf`: by the energy, the balance and `seed`), up again from there
  const plan: FallPlan =
    outcome === 'partial' && completeChanceOf(request) < 1
      ? { down: PARTIAL_CLIPS.down, up: PARTIAL_CLIPS.up, rate: fallRateOf(skeleton, PARTIAL_CLIPS.down), lie: PARTIAL_LIE, request, partial: true }
      : { down: clips.down, up: clips.up, rate: fallRateOf(skeleton, clips.down), lie: request.cause === 'knockout' ? KNOCKOUT_LIE : request.cause === 'groin' ? GROIN_LIE : request.cause === 'shove' || request.cause === 'bump' ? SHOVE_LIE : FALL_LIE, request }
  if (!request.handedness || !(TIRED_RISE_BASES as readonly string[]).includes(plan.up)) return plan
  // the rise: firm, or on one leg with the strong side's leg ahead (`riseFormOf`)
  const rise = riseFormOf(request, skeleton.measures, seed)
  const lead = request.handedness === 'left' ? 'l' : 'r'
  // firm the strong knee comes up first too, from the seat or off the belly (`firmRiseIdOf`)
  if (rise.form === 'firm') return { ...plan, up: firmRiseIdOf(plan.up, lead), rise: 'firm' }
  return { ...plan, up: tiredRiseIdOf(plan.up, lead, rise.wobble), rise: 'one-leg', ...(rise.wobble ? { wobble: true } : {}) }
}

/**
 * The stumble of a sweep that did not fell: the swept leg carried out ahead and across, the other knee bent, the trunk back to catch the fall (degrees, declared), over 0.75 s. The leg that goes is
 * the one on the side the sweep comes from: `direction` x positive throws the body to its left, so its right leg was swept (it goes out to the left under it).
 */
const SWEEP_STAGGER = {
  // across: inward, away from the leg that swept it
  hit: { 'hip.flexion': 30, 'hip.abduction': -12, 'knee.flexion': 10, 'ankle.dorsiflexion': -15 },
  other: { 'knee.flexion': 20, 'ankle.dorsiflexion': 10 },
  trunk: { 'lumbar.flexion': -8, 'thoracic.flexion': -6 },
  seconds: 0.75,
} as const

/** The stumble a body recovers from for `request` (`StaggerPlan`), or null for a cause not made yet (a knockout never staggers: the body is down or not; a shove staggers when it is under the body's margin and over a braced body's standing firm: `shoveOutcomeOf`; a bump under `BUMP_RULES.twistBelow` of the margin is a jolt, `twist`, above it the shove's steps). `leg` names the leg that goes when the caller knows it (the swept foot). */
export const staggerOf = (request: FallRequest, leg?: 'L' | 'R'): StaggerPlan | null => {
  if (request.cause === 'bump') {
    // a bump: a jolt the body walks through (no steps), the shove's stumble, or nothing (a fall, or not felt)
    const outcome = bumpOutcomeOf(request.energy, request.direction, request.balance, request.spin ?? 0, BUMP_RULES, undefined, request.give ?? 1)
    if (outcome.kind === 'twist') {
      const twist = bumpTwistOf(request.direction, outcome)
      return { leg: request.direction[0] >= 0 ? 'R' : 'L', hit: {}, other: {}, trunk: twist.angles, seconds: twist.seconds, request, twist }
    }
    if (outcome.kind !== 'stagger') return null
    const steps = shoveRecoveryOf(request.direction, { kind: 'stagger', ratio: outcome.ratio, margin: outcome.margin, steps: outcome.steps, hard: false, side: outcome.side })
    if (!steps) return null
    // the shove's steps with the bump's chest and arms (by the body; from behind the jolt in the back): the shove's open arms are never a bump's
    const recovery = bumpRecoveryOf(steps, request.direction, outcome)
    return { leg: recovery.first, hit: {}, other: {}, trunk: recovery.trunk, seconds: recovery.end, request, recovery }
  }
  if (request.cause === 'shove') {
    // a shove that fells or that the body stands firm against is not a stumble
    const recovery = shoveRecoveryOf(request.direction, shoveOutcomeOf(request.energy, request.direction, request.balance))
    if (!recovery) return null
    return { leg: recovery.first, hit: {}, other: {}, trunk: recovery.trunk, seconds: recovery.end, request, recovery }
  }
  if (request.cause !== 'sweep') return null
  return { leg: leg ?? (request.direction[0] >= 0 ? 'R' : 'L'), ...SWEEP_STAGGER, request }
}

const groundClipOf = (skeleton: Skeleton, id: string): GroundAnimation => {
  const animation = groundAnimationsOf(skeleton).find((a) => a.id === id)
  if (!animation) throw new Error(`falls: no ground clip ${id}`)
  return animation
}

/** The height of the pelvis (metres) of a ground clip at time `t` (its own pace): for tests and probes. */
export const groundPelvisHeightAt = (skeleton: Skeleton, id: string, t: number): number => {
  const animation = groundClipOf(skeleton, id)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  samplePose(compileSequence(skeleton, animation), t, pose)
  poseSkeleton(skeleton, pose, posed, false)
  placeGroundFrame(groundOf(skeleton).volume, animation, t, posed)
  return posed.position[skeleton.index.get('pelvis')! * 3 + 1]!
}
