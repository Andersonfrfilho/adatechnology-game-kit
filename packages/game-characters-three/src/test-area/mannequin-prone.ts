import { skeleton as pure } from '@adatechnology/game-characters'

import type { AvatarDownSource } from './mannequin-avatar'

/**
 * The player's body on the floor under its own keys (owner, 2026-12-20): the stance machine of the SDK (`pure.createProneStance`: C twice lies it down, a run into it dives, lying it crawls,
 * C again gets up) played with the ground clips of the SDK (`lie_down`, `prone_idle`, `crawl_prone`, `get_up`). This is the body's side: which clip at which time for the state the machine is in,
 * the cross-fade between them, the pelvis kept over the place the room walks, and what the room is told (`MannequinAvatar.setProne`: the crawl's speed and the eye's height).
 */

/** The ground clips the stance plays; the caller has their keys solved (`PRONE_CLIPS`) before the machine is let to take a press. */
export const PRONE_CLIPS = { lie: 'lie_down', rise: 'get_up', idle: 'prone_idle', crawl: 'crawl_prone' } as const
/** The clips a press of C needs: lying down, the breath and getting up (the crawl's cycle takes longer to solve and is only needed once the body moves). */
export const PRONE_PRESS_CLIPS: readonly string[] = [PRONE_CLIPS.lie, PRONE_CLIPS.rise, PRONE_CLIPS.idle]

/** Seconds a clip takes to blend in over the one before (the lie-down into the crawl, the crawl into the rise). */
export const PRONE_BLEND = 0.25
/** The eye's height over the floor lying face down (metres, for a stature of `PRONE_EYE_STATURE`): the head raised off the floor a hand's breadth to look ahead. */
export const PRONE_EYE = 0.3
export const PRONE_EYE_STATURE = 1.76
const smooth = (x: number): number => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}

export type ProneDriverOptions = {
  readonly skeleton: pure.Skeleton
  readonly animationOf: (id: string) => pure.ground.GroundAnimation | undefined
  /** The ground speed of the body now (m/s): what the crawl's cycle plays at. */
  readonly speed: () => number
  /** Whether a key of the walk is held (the room walks the body only once the machine says it crawls). */
  readonly moves: () => boolean
  /** Tells the room what it walks the body with every frame (`ProneDriver.view`; null on its feet). */
  readonly tell: (view: ProneView | null) => void
  /** The clips a press needs are solved (default: `pure.ground.groundKeysReady` of `PRONE_PRESS_CLIPS`). */
  readonly ready?: () => boolean
  /** The crawl's cycle is solved (default: `pure.ground.groundKeysReady` of `PRONE_CLIPS.crawl`); until it is, a body that moves lies still. */
  readonly crawlReady?: () => boolean
  /** The rise it gets up with (default `PRONE_CLIPS.rise`): a body's own hand's (`pure.ground.firmRiseIdOf`: a right-handed body's right knee first; owner, 2026-12-22). Its keys solved with the press clips. */
  readonly riseClip?: () => string
}

/** What the room is told of the body on the floor (`RoomAvatar.prone`). */
export type ProneView = { readonly speed: number; readonly eye: number; readonly depth: number; readonly crouched: boolean; /** How far the view pitches from there, radians. */ readonly pitch?: { readonly down: number; readonly up: number } }

export type ProneDriver = {
  readonly stance: pure.ProneStance
  /** The clips are solved (`PRONE_CLIPS`): the machine takes no press before. */
  ready(): boolean
  /** The ground clip the body plays now and its time, or null on its feet: what the checks read. */
  readonly playing: { readonly clip: string; readonly t: number } | null
  /** The pose of the body lying (`AvatarDownSource`): null on its feet. */
  readonly source: AvatarDownSource
  /** A press of C: whether the machine keeps it from the room. */
  press(now: number, context: pure.ProneContext): { readonly swallow: boolean }
  /** A fall the body was taken to the hands and knees (`from: 'all_fours'`) or to the floor by: lies from there, the player's from here on. */
  takeOver(from: 'all_fours' | null): void
  /** What the room is told: the speed the body is walked at and the eye's height; null on its feet. */
  view(): ProneView | null
  reset(): void
}

export const createProneDriver = (options: ProneDriverOptions): ProneDriver => {
  const { skeleton } = options
  const riseClip = options.riseClip ?? ((): string => PRONE_CLIPS.rise)
  const compiled = new Map<string, { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence }>()
  const clipOf = (id: string): { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence } => {
    let clip = compiled.get(id)
    if (!clip) {
      const animation = options.animationOf(id)
      if (!animation) throw new Error(`prone stance: no ground clip ${id} for this body (its keys are not solved)`)
      compiled.set(id, (clip = { animation, compiled: pure.compileSequence(skeleton, animation) }))
    }
    return clip
  }
  /** Where in `lie_down` the body starts lying (0: from its feet; the all-fours key: from the hands and knees of a fall). */
  let start = 0
  /** The time of the first key of `clip` in `posture`, or 0. */
  const timeOf = (id: string, posture: pure.ground.GroundPostureId): number => clipOf(id).animation.keys.find((key) => key.posture === posture && !key.between)?.t ?? 0
  const times = (): pure.ProneTimes => {
    const lie = clipOf(PRONE_CLIPS.lie).animation.duration
    const id = riseClip()
    const rise = clipOf(id).animation
    return { lie: Math.max(0.1, lie - start), rise: rise.duration, riseToCrouch: timeOf(id, 'squat_flat') || timeOf(id, 'crouch_half') || timeOf(id, 'kneel_one_hand') || rise.duration }
  }
  const stance = pure.createProneStance(times)
  const hip = skeleton.measures.hipHeight
  const natural = (pure.ground.CRAWL_PRONE.stride * hip) / (pure.ground.CRAWL_PRONE.duty * pure.ground.CRAWL_PRONE.duration)
  const eye = PRONE_EYE * (skeleton.measures.stature / PRONE_EYE_STATURE)
  const from = pure.createPose(skeleton)
  let current: string | null = null
  let blend = PRONE_BLEND
  let cycle = 0
  let crouchedAtStart = false
  let at: { clip: string; t: number } | null = null
  let rise: { readonly animation: pure.ground.GroundAnimation; readonly motion: pure.RiseMotion } | null = null
  // lying, the breath and getting up are enough to take a press; the crawl's cycle takes longer to solve and until it is there a body that moves lies still
  const ready = options.ready ?? ((): boolean => [...PRONE_PRESS_CLIPS, riseClip()].every((id) => pure.ground.groundKeysReady(skeleton, id)))
  const crawlReady = options.crawlReady ?? ((): boolean => pure.ground.groundKeysReady(skeleton, PRONE_CLIPS.crawl))

  const view = (): ProneView | null => {
    const state = stance.state
    if (state === 'up') return null
    // a body that cannot crawl yet (the cycle is not solved) is drawn lying still: the room does not walk it
    const speed = state === 'crawling' && !crawlReady() ? 0 : (stance.speed ?? 0)
    const crouched = crouchedAtStart
    if (state === 'lying') {
      const duration = clipOf(PRONE_CLIPS.lie).animation.duration
      return { speed, eye, crouched, depth: smooth(((at?.t ?? start) - start) / Math.max(1e-6, duration - start)) }
    }
    if (state === 'rising') {
      const total = stance.risesToCrouch ? times().riseToCrouch : times().rise
      return { speed, eye, crouched, depth: 1 - smooth(stance.t / total) }
    }
    return { speed, eye, crouched, depth: 1 }
  }

  const source: AvatarDownSource = (pose, dt) => {
    if (stance.state !== 'up') stance.step(dt, options.moves())
    if (stance.state === 'up') {
      current = null
      at = null
      options.tell(null)
      return null
    }
    const state = stance.state
    const crawling = state === 'crawling' && crawlReady()
    const wanted = state === 'lying' ? PRONE_CLIPS.lie : state === 'rising' ? riseClip() : crawling ? PRONE_CLIPS.crawl : PRONE_CLIPS.idle
    if (wanted !== current) {
      from.set(pose)
      blend = 0
      current = wanted
      cycle = 0
    }
    const clip = clipOf(wanted)
    const duration = clip.animation.duration
    let t: number
    if (state === 'lying') t = Math.min(duration - 1e-6, start + stance.t * stance.rate)
    else if (state === 'rising') t = Math.min((stance.risesToCrouch ? times().riseToCrouch : duration) - 1e-6, stance.t)
    else {
      // the cycles loop; the crawl's goes by the speed the body really moves at, so its hands and knees stay where they are on the floor
      cycle += crawling ? dt * Math.min(2, options.speed() / natural) : dt
      t = cycle % duration
    }
    // getting up: the SDK's rise (the hands push, the hip leads, the head comes last: `pure.createRiseMotion`); the rest as the clips have it
    if (state === 'rising') (rise = rise?.animation === clip.animation ? rise : { animation: clip.animation, motion: pure.createRiseMotion(skeleton, clip.compiled, clip.animation) }).motion.sample(t, pose)
    else pure.samplePose(clip.compiled, t, pose)
    blend += dt
    if (blend < PRONE_BLEND) {
      const w = smooth(blend / PRONE_BLEND)
      for (let k = 3; k < pose.length; k++) pose[k] = from[k]! + (pose[k]! - from[k]!) * w
    }
    at = { clip: wanted, t }
    options.tell(view())
    return { animation: clip.animation, t, lids: 0, pin: true }
  }

  return {
    stance,
    ready,
    get playing() {
      return at
    },
    source,
    press(now, context) {
      if (!ready()) return { swallow: false }
      if (stance.state === 'up') {
        start = 0
        crouchedAtStart = context.crouched
      }
      return stance.press(now, context)
    },
    takeOver(origin) {
      start = origin === null ? 0 : timeOf(PRONE_CLIPS.lie, origin)
      crouchedAtStart = false
      if (origin === null) stance.lie()
      else stance.lay(1, false)
    },
    view,
    reset() {
      stance.reset()
      current = null
      at = null
      options.tell(null)
    },
  }
}
