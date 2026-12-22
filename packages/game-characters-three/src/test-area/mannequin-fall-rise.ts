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

/** Fall `request` of a body of `handedness`, as tired as `tiredness` (0 to 1; left out, what the request says). */
export const handedFallOf = (request: pure.FallRequest, handedness: pure.Handedness, tiredness?: number): pure.FallRequest => ({
  ...request,
  handedness,
  ...(tiredness === undefined ? {} : { balance: { base: request.balance?.base ?? 'standing', tiredness } }),
})

/**
 * Whether a body's fall of `cause` (`side`) can be played now: `handed` with its one-leg rises there (`pure.fallClipIdsOf` with the handedness), `firm` with only the fall's own clips (it
 * falls and gets up firm: the rise's clips, asked last, never hold a fall back), null without them.
 */
export const fallReadinessOf = (skeleton: pure.Skeleton, cause: pure.FallCause, side: pure.ShoveSide | undefined, handedness: pure.Handedness): 'handed' | 'firm' | null =>
  pure.fallReady(skeleton, cause, side, handedness) ? 'handed' : pure.fallReady(skeleton, cause, side) ? 'firm' : null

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
}

/**
 * The rise of a body down, chosen as it begins (after the fall and the seconds lying, when its one-leg rises have mostly come): a fall made firm for want of them (`pending`) takes the
 * rise `planOf` gives its handed request (the same seed: the fall itself does not change) if that rise's clip is there now, else it gets up firm. `handed` or `firm` for such a fall
 * (the caller counts the firm ones), null for any other.
 */
export const riseAtLastOf = (
  skeleton: pure.Skeleton,
  down: DownState,
  planOf: (request: pure.FallRequest, seed: number) => pure.FallPlan | null,
): 'handed' | 'firm' | null => {
  const want = down.pending
  if (!want) return null
  delete down.pending
  const plan = planOf(want, down.seed ?? pure.fallSeedOf(want))
  if (!plan || !pure.ground.groundKeysReady(skeleton, plan.up)) return 'firm'
  const { rise: _rise, wobble: _wobble, ...kept } = down.plan
  down.plan = { ...kept, up: plan.up, ...(plan.rise ? { rise: plan.rise } : {}), ...(plan.wobble ? { wobble: true } : {}) }
  return 'handed'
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

/** How far (0 to 1) the way back to the heading of before the fall is at time `t` of a rise: the last `RISE_BACK_SECONDS`, after the turn over on the floor, eased. */
export const risenBackAt = (animation: pure.ground.GroundAnimation, t: number): number => {
  let from = animation.duration - RISE_BACK_SECONDS
  for (const key of animation.keys) if (key.axis !== undefined && key.t > from) from = key.t
  const u = Math.min(1, Math.max(0, (t - from) / Math.max(1e-6, animation.duration - from)))
  return u * u * (3 - 2 * u)
}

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
  return {
    /** One frame of the rise: turns the view, and returns what to take off the body's yaw this frame (its root was set before the view turned). */
    step(animation: pure.ground.GroundAnimation, t: number, dt: number): number {
      const before = applied
      const at = view()
      if (at && (!at.thirdPerson || at.armed)) {
        const home = pure.ground.endHeadingOf(animation) * risenBackAt(animation, t)
        const most = RISE_VIEW_RATE * dt
        back = toward(back, home, most)
        const next = toward(applied, risenTurnAt(animation, t) - home, most)
        if (next !== applied) at.turnBy(0, next - applied)
        applied = next
      }
      return before + back
    },
    /** The rise is over: what is left of its turn, for a body seen from outside to stand with (none from its own eyes: the view is back). */
    end(animation: pure.ground.GroundAnimation): number {
      const at = view()
      let left = pure.ground.endHeadingOf(animation) - applied - back
      if (at && (!at.thirdPerson || at.armed)) {
        if (applied !== 0) at.turnBy(0, -applied)
        left = 0
      }
      applied = 0
      back = 0
      return left
    },
    reset(): void {
      applied = 0
      back = 0
    },
  }
}
