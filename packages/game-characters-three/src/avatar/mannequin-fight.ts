import { skeleton as pure } from '@adatechnology/game-characters'
import { opensAtOf } from '@adatechnology/game-player'

/**
 * The fighting layer of the player's body in the play mode of the mannequin area: a strike (keys 1 to 5: the duel's strikes) is thrown at once, in the air, from whatever the body is
 * doing; after it the body stays in the fighting guard for a few seconds, then eases back to the rest or the walk. A press once the strike playing opens its window (`opensAtOf` of
 * game-player, the rule the room's clicks follow: its contact) starts the next one at once, from that one's drive (the set-up from the guard is skipped: the hips turn out of the
 * blow coming back), with a short cross-fade from the pose it has; a press before it waits for the window (one slot), and after a kick or a shove for the frame that draws its contact. The layer is a pose and a per-slot mask: the trunk, the neck, the head, the
 * clavicles and the arms always take it, the pelvis and the legs only while the body stands still (walking, the legs keep the gait).
 */

/** The strikes thrown in the air: the catalogue clips of the duel's attacks (`DUEL_ATTACKS`), each starting and ending on the guard. */
export const FIGHT_STRIKES: readonly string[] = pure.interaction.DUEL_ATTACKS
/** The kicks thrown through the same layer (the room's kick): the catalogue's front kick, which starts and ends on the guard and takes the legs even while the body walks. */
export const FIGHT_KICKS: readonly string[] = ['front_kick']
/** Everything the layer throws: the duel's strikes (keys 1 to 5) and the kicks. */
export const FIGHT_MOVES: readonly string[] = [...FIGHT_STRIKES, ...FIGHT_KICKS]
/** A kick of the layer: the catalogue's front kick, or a kick clip made for the body (`pure.KICK_CLIPS`: the front kick, the side kick, the roundhouse and the sweep, of either leg and guard). */
export const isFightKick = (id: string): boolean => FIGHT_KICKS.includes(id) || pure.isKickClip(id)
/** A move the layer throws: `FIGHT_MOVES` or a body's kick clip. */
export const isFightMove = (id: string): boolean => FIGHT_MOVES.includes(id) || pure.isKickClip(id)
/** The idle loop the body stays in after a strike, its first pose is the guard the strikes start and end on. */
export const GUARD_CLIP = 'fight_guard'
/** Seconds the guard is held after the last strike (declared: long enough to throw the next without raising the guard again, short enough not to look stuck). */
export const GUARD_HOLD = 3
/** Seconds the guard stays up once let go (`Fight.guard`): the hands come down at once, not after a strike's `GUARD_HOLD`. */
export const GUARD_RELEASE = 0.15
/** Seconds to blend into a strike from whatever the body does (the rest, the walk, the guard). */
export const FIGHT_BLEND_IN = 0.08
/**
 * Seconds to blend from one strike into the next, thrown in the first one's window (its contact) from its drive: the fist of the first comes back within the measured retraction
 * (0.12 to 0.21 s) while the hips turn for the next, and the blend is over before the next one's throw (its fastest step stays the strike's own).
 */
export const FIGHT_BLEND_CHAIN = 0.15
/** Seconds to ease out of the guard back to the rest or the walk. */
export const FIGHT_BLEND_OUT = 0.4
/** Seconds the legs take to pass between the gait (walking) and the fight pose (standing still). */
export const LEGS_BLEND = 0.15

export type FightState = 'off' | 'guard' | 'strike'

/**
 * Where a strike clip's own clock is: it starts at its `setup` key (the guard before it is the idle), turns the hips at `drive` (the `setup` key's for a clip without one: a kick),
 * makes contact at `contact` and ends on the guard at the clip's end. A strike chained from the one before starts at its `drive`.
 */
export type StrikeTimes = { readonly start: number; readonly drive: number; readonly contact: number; readonly end: number }

export const strikeTimesOf = (animation: { readonly id: string; readonly duration: number; readonly keys: readonly { readonly t: number; readonly label?: string }[]; readonly events?: readonly { readonly t: number; readonly type: string }[] }): StrikeTimes => {
  const at = (label: string): number => {
    const key = animation.keys.find((entry) => entry.label === label)
    if (!key) throw new Error(`strikeTimesOf: ${animation.id} has no ${label} key`)
    return key.t
  }
  // a kick carries no `contact` key: its impact event is where the foot lands
  const impact = animation.events?.find((event) => event.type === 'impact')
  const contact = animation.keys.some((entry) => entry.label === 'contact') ? at('contact') : impact?.t
  if (contact === undefined) throw new Error(`strikeTimesOf: ${animation.id} has no contact key or impact event`)
  const start = at('setup')
  return { start, drive: animation.keys.find((entry) => entry.label === 'drive')?.t ?? start, contact, end: animation.duration }
}

/**
 * The seconds, from the start of a blow's clip, of its stroke, its impact, its recovery and its end back on the guard (`BlowPhases` of the room): the keys labelled `throw` or `strike`, the
 * contact, `retraction` or `recover`, and the clip's end.
 */
export const blowPhasesOf = (animation: Parameters<typeof strikeTimesOf>[0]): { readonly strike: number; readonly impact: number; readonly recover: number; readonly end: number } => {
  const times = strikeTimesOf(animation)
  const labelled = (...labels: string[]): number => animation.keys.find((entry) => entry.label !== undefined && labels.includes(entry.label))?.t ?? times.contact
  return { strike: labelled('throw', 'strike') - times.start, impact: times.contact - times.start, recover: labelled('retraction', 'recover') - times.start, end: times.end - times.start }
}

const LEG_BASES: ReadonlySet<string> = new Set(['pelvis', 'hip', 'knee', 'ankle', 'toes'])

/** The pose slots of the pelvis and the legs (the root translation, the pelvis, the hips, the knees, the ankles, the toes): 1 there, 0 elsewhere. Built once per skeleton. */
export const legSlotsOf = (skeleton: pure.Skeleton): Uint8Array => {
  const legs = new Uint8Array(skeleton.poseSize)
  legs.fill(1, 0, 3)
  skeleton.defs.forEach((def, i) => {
    if (LEG_BASES.has(def.base)) legs.fill(1, skeleton.slot[i]!, skeleton.slot[i]! + skeleton.slotCount[i]!)
  })
  return legs
}

/**
 * How far the strike's hand goes from the feet at its contact, metres: the farthest of the two hands' ends from the middle of the ankles, along the floor. Measured on the posed
 * body (the guard's legs and the strike's trunk), not guessed.
 */
export const strikeReachOf = (skeleton: pure.Skeleton, compiled: pure.CompiledSequence, contact: number): number => {
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.samplePose(compiled, contact, pose)
  pure.poseSkeleton(skeleton, pose, posed, true)
  const [al, ar] = [skeleton.index.get('ankleL')! * 3, skeleton.index.get('ankleR')! * 3]
  const x = (posed.position[al]! + posed.position[ar]!) / 2
  const z = (posed.position[al + 2]! + posed.position[ar + 2]!) / 2
  let reach = 0
  for (const hand of ['wristL', 'wristR']) {
    const j = skeleton.index.get(hand)! * 3
    reach = Math.max(reach, Math.hypot(posed.end[j]! - x, posed.end[j + 2]! - z))
  }
  return reach
}

export type FistOf = {
  readonly hand: 'L' | 'R'
  /** The knuckles at the blow's set-up (the guard) and at its contact. */
  readonly guard: Float64Array
  readonly knuckle: Float64Array
  /** The hand's shoulder at the contact, in the same frame, and how far the knuckles go from it at most (metres). */
  readonly shoulder: Float64Array
  readonly arm: number
  /** The other hand's knuckles at the contact, in a blow thrown with both (`BOTH_HANDS`). */
  readonly other?: Float64Array
}
/** The blows thrown with both hands. */
const BOTH_HANDS: ReadonlySet<string> = new Set(['shove_two_hands'])

/**
 * The hand a strike is thrown with and where its knuckles (the middle finger's knuckle, the point the duel's staging lands a fist with: `KNUCKLE`) are at the contact, in the body's frame as it
 * stands (`poseSkeleton` standing on its sole): the hand whose knuckles travel the farther from the set-up to the contact. Measured on the posed clip.
 */
export const strikeFistOf = (skeleton: pure.Skeleton, compiled: pure.CompiledSequence, times: StrikeTimes, both = false): FistOf => {
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const knuckles = [skeleton.index.get('middleMCPL')! * 3, skeleton.index.get('middleMCPR')! * 3]
  pure.samplePose(compiled, times.start, pose)
  pure.poseSkeleton(skeleton, pose, posed, true)
  const before = knuckles.map((j) => [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!])
  pure.samplePose(compiled, times.contact, pose)
  pure.poseSkeleton(skeleton, pose, posed, true)
  const travel = knuckles.map((j, k) => Math.hypot(posed.position[j]! - before[k]![0]!, posed.position[j + 1]! - before[k]![1]!, posed.position[j + 2]! - before[k]![2]!))
  const k = travel[0]! > travel[1]! ? 0 : 1
  const hand = k === 0 ? 'L' : 'R'
  const shoulder = skeleton.index.get(`shoulder${hand}`)! * 3
  const r = skeleton.reference
  const rest = Math.hypot(r[knuckles[k]!]! - r[shoulder]!, r[knuckles[k]! + 1]! - r[shoulder + 1]!, r[knuckles[k]! + 2]! - r[shoulder + 2]!)
  // the shoulder at the contact is the clip's (the trunk turns in the blow); the arm reaches as far as `armReachOf` of the avatar lets the aimed fist go: the arm straight, a hair short
  return { hand, guard: Float64Array.from(before[k]!), knuckle: posed.position.slice(knuckles[k]!, knuckles[k]! + 3), shoulder: posed.position.slice(shoulder, shoulder + 3), arm: 0.99 * rest, ...(both ? { other: posed.position.slice(knuckles[1 - k]!, knuckles[1 - k]! + 3) } : {}) }
}

/** The leg a body's kick clip is thrown with, the kind, and its striking point at the contact (`pure.kickPointOf`), in the body's frame as it stands. */
export type FootOf = { readonly leg: 'L' | 'R'; readonly kind: pure.KickKind; readonly point: Float64Array }

/** The striking point of kick clip `id` at its contact (`FootOf`), measured on the posed clip; null for an id that is not a kick clip. */
export const kickFootOf = (skeleton: pure.Skeleton, id: string, compiled: pure.CompiledSequence, contact: number): FootOf | null => {
  const kick = pure.kickOfClip(id)
  if (!kick) return null
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.samplePose(compiled, contact, pose)
  pure.poseSkeleton(skeleton, pose, posed, true)
  const point = new Float64Array(3)
  pure.carriedPointOf(skeleton, posed, pure.kickPointOf(skeleton, kick.kind, kick.side), point)
  return { leg: kick.side, kind: kick.kind, point }
}

export type FightOptions = {
  readonly skeleton: pure.Skeleton
  /** The animation of the catalogue for this body by id. */
  readonly animationOf: (id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
  /** Called when a strike reaches its contact (once a strike). */
  readonly onContact?: (id: string) => void
  /** The side that leads in the body's guard (`L` orthodox, the default; `R` southpaw: the guard, the punches and the front kick play in their mirror, `pure.handedAnimationOf`). Read as each clip is compiled; a change drops the compiled clips. */
  readonly lead?: () => pure.Side
  /** Called when the change of hands that waited for a blow to end takes place: the body asks for its clips of the new side again (as it did when the change was asked). */
  readonly onLeadChange?: () => void
}

export type Fight = {
  readonly state: FightState
  /** The strike playing (also in the guard after it: the last one), null before the first. */
  readonly strike: string | null
  /** Strikes started and contacts reached since the layer was made. */
  readonly started: number
  readonly contacts: number
  /** How much of the layer the body takes, 0 to 1, eased. */
  readonly weight: number
  /** The layer's pose, and its per-slot mask (1 the layer, below 1 where the legs keep the gait). */
  readonly pose: Float64Array
  readonly mask: Float64Array
  /** The strike pressed while another plays, kept to begin once that one has landed; null with none. */
  readonly waiting: string | null
  /** Lets go of the one kept: it is not thrown. */
  unwait(): void
  /** Throws strike or kick `id` now, or after the contact of the one playing: answers the seconds until its contact; null for an id that is not thrown here or whose clip is missing. */
  press(id: string): number | null
  /** Advances the layer; `moving` is whether the body walks. The clips' own clock goes on by `run` (default `dt`): 0 holds a blow at its start while the body steps in for it. */
  step(dt: number, moving: boolean, run?: number): void
  /** Compiles the next clip not compiled yet (one per call) and answers whether one was left; `kicks: false` leaves the kick clips out (compiled as they come, or when first thrown). */
  prepare(kicks?: boolean): boolean
  /** The reach of strike `id` (`strikeReachOf`), or 0 before its clip is compiled. */
  reachOf(id: string): number
  /** The hand strike `id` is thrown with and its knuckles at the contact (`strikeFistOf`), or null for a kick or before its clip is compiled. */
  fistOf(id: string): FistOf | null
  /** The whole pose of strike or kick `id` at its contact, or null before its clip is compiled. */
  contactPoseOf(id: string): Float64Array | null
  /** The leg kick clip `id` is thrown with and its striking point at the contact (`kickFootOf`), or null for a strike or before its clip is compiled. */
  footOf(id: string): FootOf | null
  /**
   * Turns the kick playing into kick `id` before its contact (a second press of the kick key: the front kick becomes the side kick), from the same share of the way to the contact. False when no
   * kick plays, its contact is past, or `id`'s clip is not there.
   */
  morph(id: string): boolean
  /** The stroke, impact, recovery and end seconds of move `id` from its start (`blowPhasesOf`), or null for an id that is not thrown here or whose clip is missing. */
  phasesOf(id: string): ReturnType<typeof blowPhasesOf> | null
  /**
   * Holds the guard up (`on`) for as long as it is held, from whatever the body does (a strike playing ends on it); let go, it eases back after `GUARD_RELEASE` s. The player's guard
   * on the right button with bare hands.
   */
  guard(on: boolean): void
  /** The guard is held (`guard(true)`). */
  readonly guarding: boolean
  /** Lets go of everything, the guard and the blows playing and kept: what was played eases out and lands nothing. */
  drop(): void
  /** The clock of the strike playing and its times, for the measures. */
  readonly timeline: { readonly time: number; readonly times: StrikeTimes } | null
}

const smoothstep = (x: number): number => x * x * (3 - 2 * x)

export const createFight = (options: FightOptions): Fight => {
  const { skeleton } = options
  const compiled = new Map<string, pure.CompiledSequence>()
  const reaches = new Map<string, number>()
  const fists = new Map<string, FistOf>()
  const feet = new Map<string, FootOf>()
  const contactPoses = new Map<string, Float64Array>()
  let leading: pure.Side = options.lead?.() ?? 'L'
  let deferred = false
  /** The clips compiled for the side that leads now: a body that changed hands starts its clips again (once its blow is over). */
  const leadNow = (): pure.Side => {
    const now = options.lead?.() ?? 'L'
    // a blow in flight is thrown to its end with the clips it started with: the change of hands waits for the guard
    if (now !== leading && state === 'strike') {
      deferred = true
      return leading
    }
    if (now !== leading) {
      leading = now
      compiled.clear()
      reaches.clear()
      fists.clear()
      feet.clear()
      contactPoses.clear()
      if (deferred) {
        deferred = false
        options.onLeadChange?.()
      }
    }
    return now
  }
  const compiledOf = (id: string): pure.CompiledSequence | null => {
    const lead = leadNow()
    const hit = compiled.get(id)
    if (hit) return hit
    const found = options.animationOf(id)
    if (!found || pure.ground.isGroundAnimation(found)) return null
    const animation = pure.handedAnimationOf(found, lead)
    const made = pure.compileSequence(skeleton, animation)
    compiled.set(id, made)
    if (FIGHT_STRIKES.includes(id)) {
      reaches.set(id, strikeReachOf(skeleton, made, strikeTimesOf(animation).contact))
      fists.set(id, strikeFistOf(skeleton, made, strikeTimesOf(animation), BOTH_HANDS.has(id)))
    }
    const foot = pure.isKickClip(id) ? kickFootOf(skeleton, id, made, strikeTimesOf(animation).contact) : null
    if (foot) feet.set(id, foot)
    return made
  }
  const legs = legSlotsOf(skeleton)
  const pose = pure.createPose(skeleton)
  const from = pure.createPose(skeleton)
  const target = pure.createPose(skeleton)
  const mask = new Float64Array(skeleton.poseSize).fill(1)
  let state: FightState = 'off'
  let strike: string | null = null
  let times: StrikeTimes | null = null
  let clip: pure.CompiledSequence | null = null
  let time = 0
  let contacted = false
  let buffered: string | null = null
  let hold = 0
  let leaving = false
  let raw = 0
  let fade = 1
  let fadeLength = FIGHT_BLEND_IN
  let legsWeight = 1
  let started = 0
  let contacts = 0
  let guarding = false
  /** The strike a chained one blends from, still playing its way back (its own arc back to the guard, not a straight line from the pose it had), and its clock; null otherwise. */
  let prev: pure.CompiledSequence | null = null
  let prevAt = 0
  let prevEnd = 0

  /** The second of the strike playing (on its own clock, from its `setup`) its window opens at: the next one may start. */
  const opens = (): number => opensAtOf(times!.contact - times!.start, times!.end - times!.start)
  const begin = (id: string): void => {
    const made = compiledOf(id)!
    // thrown in the window of the one playing, it starts from its drive: the hips turn out of the blow coming back, not from a set-up in the guard
    const chained = state === 'strike'
    // from whatever the body does: the layer's own pose when it is on, else the weight's rise does the blending
    if (raw > 0.001) {
      from.set(pose)
      // chained from a strike fully its own (no blend left in it), the blend is from that strike going on with its retraction: the hand that struck goes back the clip's way
      prev = chained && fade >= 1 && clip && times ? clip : null
      prevAt = times ? times.start + time : 0
      prevEnd = times ? times.end : 0
      fade = 0
      fadeLength = state === 'strike' ? FIGHT_BLEND_CHAIN : FIGHT_BLEND_IN
    } else {
      fade = 1
      prev = null
    }
    clip = made
    times = strikeTimesOf(made.sequence)
    time = chained ? times.drive - times.start : 0
    contacted = false
    buffered = null
    leaving = false
    state = 'strike'
    strike = id
    started++
  }
  const sample = (): void => {
    if (clip) {
      const t = state === 'strike' ? times!.start + Math.min(time, times!.end - times!.start - 1e-6) : time
      pure.samplePose(clip, t, target)
    }
    if (prev) pure.samplePose(prev, Math.min(prevAt, prevEnd - 1e-6), from)
    const w = smoothstep(fade)
    for (let k = 0; k < pose.length; k++) pose[k] = from[k]! + (target[k]! - from[k]!) * w
  }

  return {
    get state() {
      return state
    },
    get strike() {
      return strike
    },
    get waiting() {
      return buffered
    },
    unwait() {
      buffered = null
    },
    get started() {
      return started
    },
    get contacts() {
      return contacts
    },
    get weight() {
      return smoothstep(raw)
    },
    pose,
    mask,
    press(id) {
      const made = isFightMove(id) ? compiledOf(id) : null
      if (!made || !compiledOf(GUARD_CLIP)) return null
      const own = strikeTimesOf(made.sequence)
      if (state === 'strike' && (!contacted || time < opens())) {
        buffered = id
        return opens() - time + own.contact - own.drive
      }
      const chained = state === 'strike'
      begin(id)
      return own.contact - (chained ? own.drive : own.start)
    },
    step(dt, walking, run = dt) {
      // a kick is thrown with the legs: they are the layer's even while the body walks
      const moving = walking && !(state === 'strike' && strike !== null && isFightKick(strike))
      legsWeight = Math.min(1, Math.max(0, legsWeight + (moving ? -dt : dt) / LEGS_BLEND))
      const legsShare = smoothstep(legsWeight)
      for (let k = 0; k < mask.length; k++) mask[k] = legs[k] ? legsShare : 1
      if (state === 'off') return
      time += run
      prevAt += run
      fade = Math.min(1, fade + dt / fadeLength)
      if (fade >= 1) prev = null
      raw = Math.min(1, Math.max(0, raw + (leaving ? -dt / FIGHT_BLEND_OUT : dt / FIGHT_BLEND_IN)))
      if (state === 'strike') {
        const lands = !contacted && time >= times!.contact - times!.start
        if (lands) {
          contacted = true
          contacts++
          options.onContact?.(strike!)
        }
        // a foot or both palms are laid on who they go to after this step: what they landed on is known once that frame is drawn, and the blow kept behind them begins in the next one
        const drawnFirst = lands && buffered !== null && (pure.isKickClip(strike!) || BOTH_HANDS.has(strike!))
        if (buffered && contacted && !drawnFirst && time >= opens()) begin(buffered)
        else if (!drawnFirst && time >= times!.end - times!.start) {
          // the strike ends on the guard, which is where the guard idle begins
          state = 'guard'
          clip = compiledOf(GUARD_CLIP)
          time -= times!.end - times!.start
          hold = GUARD_HOLD
        }
      } else if (guarding) {
        hold = GUARD_HOLD
        leaving = false
      } else if (!leaving) {
        hold -= dt
        if (hold <= 0) leaving = true
      }
      if (leaving && raw <= 0) {
        state = 'off'
        leaving = false
        return
      }
      sample()
    },
    prepare(kicks = true) {
      // the kick clips made for the body come as their keys are solved (off the frame): each is compiled once it is there
      leadNow()
      const next = [...FIGHT_MOVES, GUARD_CLIP, ...(kicks ? pure.KICK_CLIPS : [])].find((id) => !compiled.has(id) && options.animationOf(id))
      if (next === undefined) return false
      compiledOf(next)
      return true
    },
    phasesOf(id) {
      const made = isFightMove(id) ? compiledOf(id) : null
      return made ? blowPhasesOf(made.sequence) : null
    },
    guard(on) {
      if (on === guarding) return
      guarding = on
      if (!on) {
        hold = Math.min(hold, GUARD_RELEASE)
        return
      }
      const clipOfGuard = compiledOf(GUARD_CLIP)
      if (!clipOfGuard) return
      leaving = false
      if (state !== 'off') return
      // up from the rest or the walk: the weight's rise blends it in
      state = 'guard'
      clip = clipOfGuard
      time = 0
      fade = 1
      hold = GUARD_HOLD
    },
    get guarding() {
      return guarding
    },
    drop() {
      guarding = false
      buffered = null
      if (state === 'off') return
      const clipOfGuard = compiledOf(GUARD_CLIP)
      if (!clipOfGuard) return
      // from the pose it is in, back to the guard as the layer fades out
      from.set(pose)
      prev = null
      fade = 0
      fadeLength = FIGHT_BLEND_OUT
      state = 'guard'
      clip = clipOfGuard
      strike = null
      time = 0
      hold = 0
      leaving = true
    },
    reachOf: (id) => (leadNow(), reaches.get(id) ?? 0),
    fistOf: (id) => (leadNow(), fists.get(id) ?? null),
    contactPoseOf(id) {
      leadNow()
      const made = fists.has(id) || feet.has(id) ? compiled.get(id) : undefined
      if (!made) return null
      let at = contactPoses.get(id)
      if (!at) {
        at = pure.createPose(skeleton)
        pure.samplePose(made, strikeTimesOf(made.sequence).contact, at)
        contactPoses.set(id, at)
      }
      return at
    },
    footOf: (id) => (leadNow(), feet.get(id) ?? null),
    morph(id) {
      if (state !== 'strike' || contacted || strike === null || !isFightKick(strike) || !pure.isKickClip(id) || id === strike) return false
      const made = compiledOf(id)
      if (!made || !times) return false
      const share = time / Math.max(1e-6, times.contact - times.start)
      clip = made
      times = strikeTimesOf(made.sequence)
      time = share * (times.contact - times.start)
      strike = id
      buffered = null
      return true
    },
    get timeline() {
      return state === 'strike' && times ? { time, times } : null
    },
  }
}
