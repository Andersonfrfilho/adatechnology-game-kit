import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The rise after a fall in the rooms (owner, 2026-12-21: "quando estamos cansados, ou pessoas que não têm muita força, usam uma perna depois a outra"): a body's fall is asked with its handedness
 * and its tiredness, so it gets up firm or one leg after the other with the leg of its strong side ahead (`pure.riseFormOf`; a knockout always on one leg). The clips of those rises are asked
 * ahead with the falls' (`pure.fallClipIdsOf` with the handedness).
 */

/** Both hands: a kind of body the street casts as either. */
const HANDS: readonly pure.Handedness[] = ['right', 'left']

/** Every ground clip a fall of `causes` may play for a body of `handedness` (`both`: a skeleton shared by right- and left-handed bodies), the one-leg rises among them. */
export const fallRiseClipIdsOf = (causes: readonly pure.FallCause[], handedness: pure.Handedness | 'both'): readonly string[] => [
  ...new Set(causes.flatMap((cause) => (handedness === 'both' ? HANDS : [handedness]).flatMap((hand) => pure.fallClipIdsOf(cause, undefined, hand)))),
]

/** The clips a body goes down with, of every fall: the ones it needs to fall (4 to 50 ms of solving each; a rise takes 2.5 to 3.6 s). */
const FALL_DOWNS: ReadonlySet<string> = new Set([pure.SWEEP_CLIPS, pure.KNOCKOUT_CLIPS, pure.SHOVE_CLIPS, pure.GROIN_CLIPS, { partial: pure.PARTIAL_CLIPS }].flatMap((clips) => Object.values(clips).map(({ down }) => down)))
export const isFallDown = (clip: string): boolean => FALL_DOWNS.has(clip)

/** Fall `request` of a body of `handedness`, as tired as `tiredness` (0 to 1; left out, what the request says). */
export const handedFallOf = (request: pure.FallRequest, handedness: pure.Handedness, tiredness?: number): pure.FallRequest => ({
  ...request,
  handedness,
  ...(tiredness === undefined ? {} : { balance: { base: request.balance?.base ?? 'standing', tiredness } }),
})

/**
 * Whether a body's fall of `cause` (`side`) can be played now: `handed` with its one-leg rises there (`pure.fallClipIdsOf` with the handedness), `firm` with only the clips it goes down with
 * (`isFallDown`: no rise ever holds a fall back; what it gets up by is seen to at the rise, `riseAtLastOf`), null without them. `way` (its frame): the way it is thrown, when only the clip
 * of that one is needed.
 */
export const fallReadinessOf = (skeleton: pure.Skeleton, cause: pure.FallCause, side: pure.ShoveSide | undefined, handedness: pure.Handedness, way?: readonly [number, number]): 'handed' | 'firm' | null =>
  pure.fallReady(skeleton, cause, side, handedness) ? 'handed' : downsReady(skeleton, way ? [downOf(cause, way)] : pure.fallClipIdsOf(cause, side)) ? 'firm' : null
/** The clip a fall of `cause` thrown `way` goes down with. */
export const downOf = (cause: pure.FallCause, way: readonly [number, number]): string => pure.fallClipsOf({ cause, direction: way })?.down ?? ''
const downsReady = (skeleton: pure.Skeleton, clips: readonly string[]): boolean => clips.length > 0 && clips.every((clip) => !isFallDown(clip) || pure.ground.groundKeysReady(skeleton, clip))

/** `request` as `readiness` lets it be played: without its handedness (a firm rise) when only the fall's own clips are there. */
export const fallRequestFor = (request: pure.FallRequest, readiness: 'handed' | 'firm'): pure.FallRequest => {
  if (readiness === 'handed') return request
  const { handedness: _, ...firm } = request
  return firm
}

/** The player's falls: its handedness and tiredness on every one, and what a check asks of the next (`set`: the tiredness, the one-leg rise made the wobbling one, the rise's form forced). */
export type PlayerFallRise = {
  set(tiredness: number | null, wobble: boolean, form?: pure.RiseForm): void
  /** The plan of `request` (`firm`: its one-leg rises are not there yet, it gets up firm unless they come by the rise: `riseAtLastOf`). */
  planOf(skeleton: pure.Skeleton, request: pure.FallRequest, seed: number, firm?: boolean): pure.FallPlan | null
  clipIds(): readonly string[]
}

export const createPlayerFallRise = (options: { readonly handedness: () => pure.Handedness; readonly tiredness: () => number }): PlayerFallRise => {
  let tired: number | null = null
  let wobble = false
  let forced: pure.RiseForm | undefined
  return {
    set(tiredness, wobbles, form) {
      tired = tiredness
      wobble = wobbles
      forced = form
    },
    planOf(skeleton, request, seed, firm) {
      const handed = handedFallOf(request, options.handedness(), tired ?? request.balance?.tiredness ?? options.tiredness())
      const side = options.handedness() === 'left' ? 'l' : 'r'
      if (firm && forced !== 'firm') {
        // its hand's rises are not there yet: the firm rise every body has (`fallReady` without the hand); `riseAtLastOf` takes its hand's at the rise if it came
        const { handedness: _, ...unhanded } = handed
        const plan = pure.fallOf(skeleton, unhanded, seed)
        return plan && { ...plan, request: handed }
      }
      if (forced === 'firm') {
        const { handedness: _, ...unhanded } = handed
        const firm = pure.fallOf(skeleton, unhanded, seed)
        // the firm rise of the body's own hand (from the seat the left-handed one is the mirror)
        return firm && { ...firm, up: pure.ground.firmRiseIdOf(firm.up, side), request: handed, rise: 'firm' }
      }
      const natural = pure.fallOf(skeleton, handed, seed)
      // forced onto one leg: only the rise's form changes, the fall stays as the body's tiredness made it (a rise that has no tired form stays firm)
      const base = natural && pure.ground.TIRED_RISE_BASES.find((id) => pure.ground.firmRiseIdOf(id, side) === natural.up)
      const plan = natural && forced === 'one-leg' && natural.rise !== 'one-leg' && base ? { ...natural, up: pure.ground.tiredRiseIdOf(base, side, false), rise: 'one-leg' as const } : natural
      return plan && wobble && plan.rise === 'one-leg' && !plan.wobble ? { ...plan, up: `${plan.up}_wobble`, wobble: true } : plan
    },
    clipIds: () => fallRiseClipIdsOf(['sweep', 'knockout', 'shove'], options.handedness()),
  }
}

/** A body down: falling, lying or getting up (`t` seconds into the phase), its plan and seed, and the motions made for it (`pure.fallMotionOf`, `pure.createRiseMotion`). */
export type DownState = {
  phase: 'fall' | 'lie' | 'rise'
  t: number
  plan: pure.FallPlan
  readonly seed?: number
  motion?: pure.FallMotion
  rise?: pure.RiseMotion
  /** The fall's request with its handedness, while it was made firm because its one-leg rises were not there (`fallReadinessOf`): its rise's form is chosen at the rise (`riseAtLastOf`). */
  pending?: pure.FallRequest
  /** The fall was joined on its way by a body that was getting up (`pure.fallAgainOf`). */
  readonly again?: pure.FallAgain
  /** The clips of its rise (`risesOf`): how many are on their way, how many failed with none there, and when (the room's clock) they were asked for last. */
  rises?: { readonly clips: readonly string[]; flying: number; fails: number; at: number }
  /** Since when (the room's clock) it lies on for want of any of them. */
  waits?: number
  /** The seconds it has lain on for the blows on their way at it (`lyingFor`). */
  held?: number
  /**
   * It was punched or kicked as it lay: it gets up from where it lies, however long ago the blow was. Not for a shove, nor for one nobody struck there: those still start where the clip of the rise does (62 cm off after
   * a sweep), since with every body rising where it lies the sweep by a wall and the shoves on the floor left legs and palms up to 4 cm in it.
   */
  struck?: boolean
}

/**
 * The rise of a body down, chosen as it begins (after the fall and the seconds lying, when its one-leg rises have mostly come): a fall made firm for want of them (`pending`) takes the
 * rise `planOf` gives its handed request (the same seed: the fall itself does not change) if that rise's clip is there now, else it gets up firm. `handed` or `firm` for such a fall
 * (the caller counts the firm ones), null for any other; `waits` for a body with no rise there yet: it lies on, and asks again here.
 */
export const riseAtLastOf = (
  skeleton: pure.Skeleton,
  down: DownState,
  planOf: (request: pure.FallRequest, seed: number) => pure.FallPlan | null,
): 'handed' | 'firm' | 'waits' | null => {
  const want = down.pending
  const planned = pure.ground.groundKeysReady(skeleton, down.plan.up)
  if (!want) return planned ? null : 'waits'
  const plan = planOf(want, down.seed ?? pure.fallSeedOf(want))
  const handed = plan !== null && pure.ground.groundKeysReady(skeleton, plan.up)
  if (!handed && !planned) return 'waits'
  delete down.pending
  if (!handed) return 'firm'
  const { rise: _rise, wobble: _wobble, ...kept } = down.plan
  down.plan = { ...kept, up: plan.up, ...(plan.rise ? { rise: plan.rise } : {}), ...(plan.wobble ? { wobble: true } : {}) }
  return 'handed'
}

/** The clips a body down may get up by, the one it would rather first (`riseAtLastOf`). */
export const risesOf = (down: DownState, planOf: (request: pure.FallRequest, seed: number) => pure.FallPlan | null): readonly string[] => {
  const handed = down.pending && planOf(down.pending, down.seed ?? pure.fallSeedOf(down.pending))
  return handed ? [handed.up, down.plan.up] : [down.plan.up]
}

/** Every rise from where rise `up` begins: firm and on one leg, of either hand (`up` alone, for one that has no other form). */
export const risesLikeOf = (up: string): readonly string[] => {
  for (const base of pure.ground.TIRED_RISE_BASES) {
    const all = (['l', 'r'] as const).flatMap((side) => [pure.ground.firmRiseIdOf(base, side), pure.ground.tiredRiseIdOf(base, side, false), pure.ground.tiredRiseIdOf(base, side, true)])
    if (all.includes(up)) return all
  }
  return [up]
}

/**
 * The seeds of a room's falls: with who fell and the count so far (`pure.fallSeedOf`, `pure.fallOutcomeOf`: on the hands and knees or all the way down), so two sweeps of a body differ and every
 * run is alike. `want` (the test hooks) takes the next count that gives that outcome.
 */
export const createFallSeeds = (): ((id: string, request: pure.FallRequest, want?: pure.FallOutcome) => number) => {
  let falls = 0
  return (id, request, want) => {
    let seed = pure.fallSeedOf(request, `${id}#${++falls}`)
    for (let i = 0; want && i < 64 && pure.fallOutcomeOf(request, seed) !== want; i++) seed = pure.fallSeedOf(request, `${id}#${++falls}`)
    return seed
  }
}

/** How fast whoever stands nearer than the separation to a body that gets up steps back until there is all of it, over what the body itself comes at (metres per second): a slow walk. */
const ROOM_TO_RISE = 0.8
/** The last metres before the separation over which a body that comes near is given way to, from none of its speed to all of it: the player is not taken from standing to its speed in a frame. */
const ROOM_TO_RISE_EASE = 0.1

export type RoomToRiseParams = {
  /** From the hips drawn now to who gives way, metres on the floor. */
  readonly distance: number
  readonly separation: number
  /** How much nearer the hips came this frame, metres (negative: they went away). */
  readonly closing: number
  readonly dt: number
}
/**
 * How far (metres, this frame) one stands off a body that gets up: as much as its hips came, so the separation holds however fast the rise takes them (up to 1.65 m/s as it rolls over or stands
 * from both feet, 0.6 to 1.2 one leg after the other), and what was missing of it already at `ROOM_TO_RISE`.
 */
export const roomToRiseOf = ({ distance, separation, closing, dt }: RoomToRiseParams): number => {
  const came = Math.max(0, closing)
  const share = Math.min(1, Math.max(0, (separation + ROOM_TO_RISE_EASE - distance) / ROOM_TO_RISE_EASE))
  return Math.max(came * share, Math.min(separation - distance, came + ROOM_TO_RISE * dt))
}

type ClipOf = (skeleton: pure.Skeleton, id: string) => { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence }

/**
 * Writes the pose of a body down into `pose` as the SDK moves it (`pure.fallMotionOf`: the joints in sequence, the descent accelerating, the rebound and the rock at the impact; the limp arms of
 * a knockout falling from `from`, the pose it had standing; `pure.createRiseMotion` getting up, the hip first and the head last) and returns the clip and its time to place the frame at.
 */
export const sampleDownOf =
  (clipOf: ClipOf) =>
  (skeleton: pure.Skeleton, down: DownState, pose: Float64Array, from: Float64Array | null): { readonly animation: pure.ground.GroundAnimation; readonly t: number } => {
    if (down.phase !== 'rise') {
      const fall = clipOf(skeleton, down.plan.down)
      const motion = (down.motion ??= pure.fallMotionOf(skeleton, down.plan, fall.compiled, true, down.seed))
      return { animation: fall.animation, t: motion.sample(down.phase === 'fall' ? down.t : motion.duration + down.t, pose, from) }
    }
    const up = clipOf(skeleton, down.plan.up)
    const rise = (down.rise ??= pure.createRiseMotion(skeleton, up.compiled, up.animation))
    return { animation: up.animation, t: rise.sample(down.t, pose) }
  }

/** The layers held over a body's pose that a knockout lets go of (`loseToneOf`). */
export type ToneLayers = { armed: number; low: number; check: number; stanceWeight: number; kickMet: unknown; hurt: unknown; kicked: unknown; fight: unknown }

/**
 * A body knocked out loses its tone (owner, 2026-12-20: "no nocaute as mãos ficam levantadas"): the layers held over its pose (the guard, the low guard, the check, the fighter's stance, the
 * hurt) go to nothing in `pure.KNOCKOUT_TONE_LOSS` s (`dt` the frame's seconds; all of it at once when left out) and its fight lets go of the guard: its arms fall from where they were
 * (`pure.fallMotionOf` reads them).
 */
export const loseToneOf = (body: ToneLayers, dt: number = pure.KNOCKOUT_TONE_LOSS): void => {
  const step = dt / pure.KNOCKOUT_TONE_LOSS
  body.armed = Math.max(0, body.armed - step)
  body.low = Math.max(0, body.low - step)
  body.check = Math.max(0, body.check - step)
  body.stanceWeight = Math.max(0, body.stanceWeight - step)
  body.kickMet = null
  body.hurt = null
  body.kicked = null
  body.fight = null
}

/** The rise a seated body with no leg to stand on goes over onto its belly by (the rise from the seat never lies on it), and the seconds it takes to come into it: CHOSEN. */
export const ROLL_FROM_SEAT = { up: 'shove_get_up_left', into: 0.4 } as const
/** Seconds from a rise's hands and knees in which a body goes on to the crawl. */
const FOURS_FOR = 0.2
/** Where in a rise a body with no leg to stand on goes on to the crawl (`t` to `until`): flat on its belly, or on its hands and knees (`from`) in a rise that never lies on it; null: neither. */
export const crawlFromOf = ({ keys }: Pick<pure.ground.GroundAnimation, 'keys'>): { readonly t: number; readonly until: number; readonly from: 'all_fours' | null } | null => {
  const at = (posture: pure.ground.GroundPostureId): number | undefined => keys.find((key) => key.posture === posture && !key.between)?.t
  const belly = at('prone_rest'), fours = at('all_fours')
  if (belly !== undefined) return { t: belly, until: fours ?? belly + FOURS_FOR, from: null }
  return fours === undefined ? null : { t: fours, until: fours + FOURS_FOR, from: 'all_fours' }
}

/** How far (radians) a rise has turned the body about the vertical at time `t`: from none to `pure.ground.endHeadingOf`, eased over the turn over on the floor (the keys with an `axis`). */
export const risenTurnAt = (animation: pure.ground.GroundAnimation, t: number): number => {
  const heading = pure.ground.endHeadingOf(animation)
  if (heading === 0) return 0
  let from = 0
  let to = 0
  let turning = false
  for (const key of animation.keys) {
    if (key.axis !== undefined) {
      turning = true
      to = key.t
    } else if (!turning) from = key.t
  }
  const u = Math.min(1, Math.max(0, (t - from) / Math.max(1e-6, to - from)))
  return heading * u * u * (3 - 2 * u)
}

/** The seconds at the end of the rise over which the view from the player's eyes comes back to where it looked before the fall, the body turning with it. */
export const RISE_BACK_SECONDS = 1.5
/**
 * The fastest the rise turns the view and the body back (rad/s): above the peaks of the turn over on the floor and of the way back (180 degrees in 1.2 s or more, eased: under 230 degrees a
 * second), so it only bites when the view comes into the first person in the middle of the rise: no jump of the whole turn in a frame.
 */
export const RISE_VIEW_RATE = 2 * Math.PI

/** CHOSEN: how fast (per second) the view goes the rest of the way back for a player put on its feet by a blow before its rise was over. */
const RISE_SETTLE = 4

/** The turn left (radians) that a rise may end with: less than a frame of its own turning. */
const RISE_TURN_LEFT = (2 * Math.PI) / 180

/** When (seconds into the rise) the way back to the heading of before the fall starts: the last `RISE_BACK_SECONDS`, after the turn over on the floor. */
const backFromOf = (animation: pure.ground.GroundAnimation): number => {
  let from = animation.duration - RISE_BACK_SECONDS
  for (const key of animation.keys) if (key.axis !== undefined && key.t > from) from = key.t
  return from
}

/** How far (0 to 1) the way back to the heading of before the fall is at time `t` of a rise, eased (`backFromOf`). */
export const risenBackAt = (animation: pure.ground.GroundAnimation, t: number): number => {
  const from = backFromOf(animation)
  const u = Math.min(1, Math.max(0, (t - from) / Math.max(1e-6, animation.duration - from)))
  return u * u * (3 - 2 * u)
}

/**
 * How far (0 to 1) the player's place has come to its hips at time `t` of a rise: all of it by `by` seconds, before the way back starts (`backFromOf`) unless told, so the body turns about its own hips, eased.
 */
export const carriedAt = (animation: pure.ground.GroundAnimation, t: number, by = backFromOf(animation)): number => {
  const u = Math.min(1, Math.max(0, t / Math.max(1e-6, by)))
  return u * u * (3 - 2 * u)
}

/**
 * The player's place brought under its hips as it gets up. The clips of the ground move the hips away from where the body fell (half a metre from the back), and the body stands, and turns, about its
 * place: left behind, the hips swung round it with the turn and jumped back to it standing. The room moves the player there (`moveBy`: as a walk, stopped by what is in the way) a little each frame
 * and the hips stay where the clip has them in the world; what a wall does not let the place cover, the body comes back over the same seconds, so it never stands up inside it.
 * With no `moveBy` (a room that cannot) the clip is drawn as it is.
 */
export const createRiseCarry = (view: () => { moveBy?(dx: number, dz: number): void } | null) => {
  /** The hips from the place, in the world; the clip's own in the body's frame the frame before. */
  let offX = 0
  let offZ = 0
  let lastX = 0
  let lastZ = 0
  let begun = false
  /** The hips are where the body lay already: the first frame of the rise does not move them. */
  let rested = false
  let share = 0
  let next = 0
  /** Gone back down as it got up: where its clips are drawn from now, from the place (world), and where they had the hips last. */
  let fallen: { readonly x: number; readonly z: number } | null = null
  const lay = { x: 0, z: 0 }
  const out = { x: 0, z: 0 }
  return {
    /** The rise is at `t`: how much of the way the place has to have come by now. */
    at(animation: pure.ground.GroundAnimation, t: number, by?: number): void {
      if (fallen) {
        // it rises from where it lies, wherever the clip of the rise begins
        fallen = null
        offX = lay.x
        offZ = lay.z
        rested = true
      }
      next = carriedAt(animation, t, by)
    },
    /** The clip has the hips at (`x`, `z`) of the body's frame, from where they stand at rest, the body turned `yaw`: where to draw them (the same object every frame), the place moved on. */
    hips(x: number, z: number, yaw: number): { readonly x: number; readonly z: number } {
      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      if (fallen) {
        out.x = x + fallen.x * c - fallen.z * s
        out.z = z + fallen.x * s + fallen.z * c
        lay.x = out.x * c + out.z * s
        lay.z = out.z * c - out.x * s
        return out
      }
      const dx = begun ? x - lastX : rested ? 0 : x
      const dz = begun ? z - lastZ : rested ? 0 : z
      begun = true
      rested = false
      lastX = x
      lastZ = z
      offX += dx * c + dz * s
      offZ += dz * c - dx * s
      out.x = offX * c - offZ * s
      out.z = offX * s + offZ * c
      const room = view()
      if (room?.moveBy && next > share) {
        // what is left goes down as the share does; once it is all there the place goes with the hips
        const by = (next - share) / (1 - share)
        const goX = offX * by
        const goZ = offZ * by
        offX -= goX
        offZ -= goZ
        if (next < 1) share = next
        room.moveBy(goX, goZ)
      }
      return out
    },
    /** It gets up from where it lies, its hips (`x`, `z`) metres of the world from its place, wherever the clip of the rise begins: a rise is made from where one fall ends, and others share it (a sweep's ended 62 cm off). */
    liesAt(x: number, z: number): void {
      this.reset()
      offX = x
      offZ = z
      rested = true
    },
    /** The body goes back down, its clips drawn from (`x`, `z`), world metres from its place, until it rises again. */
    fall(x: number, z: number): void {
      this.reset()
      fallen = { x, z }
    },
    reset(): void {
      offX = 0
      offZ = 0
      fallen = null
      rested = false
      begun = false
      share = 0
      next = 0
    },
  }
}
export type RiseCarry = ReturnType<typeof createRiseCarry>

const toward = (from: number, to: number, most: number): number => from + Math.max(-most, Math.min(most, to - from))

/**
 * The player's view as its body gets up facing another way than it fell. Seen from its own eyes (or armed: the body follows the view) the view turns with the body as it rolls over (left where it
 * was it looked back into its own trunk) and comes back over the last part of the rise, the body turning with it: it stands looking where it looked before the fall (and where the mouse took it).
 * From outside the camera stays and the body keeps its facing (`ThirdFree.turned`). The body's root has the view's yaw every frame: what the view turned by is taken back from it.
 */
export const createRiseView = (view: () => { readonly thirdPerson: boolean; readonly armed: boolean; turnBy(pitch: number, yaw: number): void } | null) => {
  /** What the view is turned by, and how far the body has turned back. */
  let applied = 0
  let back = 0
  /** Gone back down as it got up: what the view and the body were turned by then (both none otherwise). */
  let from = { applied: 0, back: 0 }
  /** Where the view ends: where it looked before the first fall, the short way round. */
  const endOf = (heading: number): number => (from.applied === 0 ? 0 : 2 * Math.PI * Math.round((from.applied + heading) / (2 * Math.PI)))
  const follows = (at: { readonly thirdPerson: boolean; readonly armed: boolean }): boolean => !at.thirdPerson || at.armed
  return {
    /** One frame of the rise: turns the view, and returns what to take off the body's yaw this frame (its root was set before the view turned). */
    step(animation: pure.ground.GroundAnimation, t: number, dt: number): number {
      const before = applied
      const at = view()
      if (at && follows(at)) {
        const heading = pure.ground.endHeadingOf(animation)
        const share = risenBackAt(animation, t)
        const end = endOf(heading)
        const most = RISE_VIEW_RATE * dt
        back = toward(back, from.back + (heading - end - from.back) * share, most)
        const next = toward(applied, from.applied + risenTurnAt(animation, t) + (end - from.applied - heading) * share, most)
        if (next !== applied) at.turnBy(0, next - applied)
        applied = next
      }
      return before + back
    },
    /** Whether the view and the body are still turning back at the end of a rise (the view came into the first person in its last instants): the body stands at the clip's end until they are there. */
    turning(animation: pure.ground.GroundAnimation): boolean {
      const at = view()
      const heading = pure.ground.endHeadingOf(animation)
      const end = endOf(heading)
      return at !== null && follows(at) && Math.max(Math.abs(end - applied), Math.abs(heading - end - back)) > RISE_TURN_LEFT
    },
    /** The rise is over: what is left of its turn, for a body seen from outside to stand with (none from its own eyes: the view is back). */
    end(animation: pure.ground.GroundAnimation): number {
      const at = view()
      let left = pure.ground.endHeadingOf(animation) - applied - back
      if (at && follows(at)) {
        const end = endOf(pure.ground.endHeadingOf(animation))
        if (applied !== end) at.turnBy(0, end - applied)
        left = 0
      }
      this.reset()
      return left
    },
    /** Gone back down, the body's frame turned by `turned` (radians: what its rise had rolled it over by): the view and the body keep what they were turned by (`held`) until it rises again. */
    fall(turned: number): void {
      back -= turned
      from = { applied, back }
    },
    /** What to take off the body's yaw while it is back down. */
    get held(): number {
      return applied + back
    },
    /** On its feet before the end of the rise, which had rolled it over by `turned`: what is left of that for the body to stand with. The view goes on back to where it looked (`settle`). */
    stand(turned: number): number {
      const left = turned - applied - back
      from = { applied: 0, back: 0 }
      back = 0
      applied -= 2 * Math.PI * Math.round(applied / (2 * Math.PI))
      return left
    },
    /** One frame on its feet: what is left of the view's way back, the body following it. */
    settle(dt: number): void {
      if (applied === 0) return
      const at = view()
      const next = Math.abs(applied) < 1e-3 || !at || !follows(at) ? 0 : toward(applied, applied * Math.exp(-RISE_SETTLE * dt), RISE_VIEW_RATE * dt)
      if (at && follows(at)) at.turnBy(0, next - applied)
      applied = next
    },
    reset(): void {
      applied = 0
      back = 0
      from = { applied: 0, back: 0 }
    },
  }
}
