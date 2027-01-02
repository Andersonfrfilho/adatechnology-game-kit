import type { FallPlan } from './falls'

/**
 * The player's stance on the floor (owner, 2026-12-20): C once crouches (the room's own latch), C twice within `PRONE_RULES.doubleTap` lies the body face down (a run into it dives), lying it
 * crawls on the belly under the movement keys, C again gets up. This is the machine of that, as plain numbers (no drawing, no keys: the caller says when C was pressed and whether the body moves);
 * the clips it plays are the ground clips (`lie_down`, `crawl_prone`, `prone_idle`, `get_up`: `skeleton/ground`).
 */
export const PRONE_RULES = {
  /** Two presses of C this close (seconds) are a double press. */
  doubleTap: 0.3,
  /** The belly crawl's ground speed (m/s): the Marine's low crawl goes 0.3 to 0.5 (declared, between the creep's 0.2 and a hands-and-knees crawl). */
  crawlSpeed: 0.35,
  /** The speed a dive keeps at its start (m/s, the run's own is about 3.6) and loses over its length: the body slides to a stop on its chest. */
  diveSpeed: 3.2,
  /** A dive plays `lie_down` this much faster than a body that lies down on purpose (a run into the floor: under a second instead of two). */
  diveRate: 2.2,
} as const

/** Where the body is: on its feet (the room's walk, crouched or not), going down, lying (still or crawling), getting up. */
export type ProneState = 'up' | 'lying' | 'prone' | 'crawling' | 'rising'

/** The seconds of the clips the machine times its states by, at rate 1 (`lie_down`, `get_up`, and `get_up` as far as the half crouch). */
export type ProneTimes = { readonly lie: number; readonly rise: number; readonly riseToCrouch: number }

/** What the caller knows when C is pressed: the body runs (Shift and moving), the room has it crouched. */
export type ProneContext = { readonly running: boolean; readonly crouched: boolean }

export type ProneStance = {
  readonly state: ProneState
  /** The lie-down in progress is a dive. */
  readonly diving: boolean
  /** Seconds into the transition (lying down, getting up) or the hold. */
  readonly t: number
  /** The get-up ends in the half crouch (the room has the body crouched) instead of standing. */
  readonly risesToCrouch: boolean
  /** The state is anything but standing: the room's walk, run and jump give way. */
  readonly active: boolean
  /** The ground speed the body is walked at now (m/s), or null on its feet. */
  readonly speed: number | null
  /** The belly crawl: lying and moving. Never on the feet. */
  readonly crawling: boolean
  /** The share of a dive left (1 at its start, 0 at its end); 0 when not diving. */
  readonly diveLeft: number
  /** A press of C at `now` (seconds, any clock): answers whether the press is the machine's (the caller keeps it from the room) or the room's own crouch. */
  press(now: number, context: ProneContext): { readonly swallow: boolean }
  /** One step: the transitions run their time out, lying turns to crawling and back by whether the body `moves`. */
  step(dt: number, moves: boolean): void
  /** The speed the lie-down plays at (1 on purpose, `PRONE_RULES.diveRate` in a dive). */
  readonly rate: number
  /** The body goes down now, the lie-down played at `rate` (a fall the caller took the body to the hands and knees with: the rest of the way); a dive carries the run into the floor. */
  lay(rate?: number, diving?: boolean): void
  /** The body is down and lying already (a fall the caller played itself): the machine takes over from here. */
  lie(): void
  /** Back on its feet at once (a knockout, leaving the mode). */
  reset(): void
}

export const createProneStance = (times: () => ProneTimes): ProneStance => {
  let state: ProneState = 'up'
  let diving = false
  let t = 0
  let toCrouch = false
  let pace = 1
  let lastTap: { readonly at: number; readonly running: boolean } | null = null
  const lieSeconds = (): number => times().lie / pace
  const machine: ProneStance = {
    get state() {
      return state
    },
    get diving() {
      return diving
    },
    get t() {
      return t
    },
    get risesToCrouch() {
      return toCrouch
    },
    get active() {
      return state !== 'up'
    },
    get speed() {
      if (state === 'up') return null
      if (state === 'crawling') return PRONE_RULES.crawlSpeed
      if (state === 'lying' && diving) return PRONE_RULES.diveSpeed * machine.diveLeft
      return 0
    },
    get crawling() {
      return state === 'crawling'
    },
    get diveLeft() {
      if (state !== 'lying' || !diving) return 0
      return Math.max(0, 1 - t / lieSeconds())
    },
    press(now, context) {
      if (state === 'up') {
        if (lastTap && now - lastTap.at <= PRONE_RULES.doubleTap) {
          const dive = lastTap.running || context.running
          machine.lay(dive ? PRONE_RULES.diveRate : 1, dive)
          return { swallow: true }
        }
        lastTap = { at: now, running: context.running }
        return { swallow: false }
      }
      // lying or getting up, a press is not the room's crouch either: it is kept from it
      if (state === 'prone' || state === 'crawling') {
        toCrouch = context.crouched
        state = 'rising'
        t = 0
      }
      return { swallow: true }
    },
    step(dt, moves) {
      if (state === 'up') return
      t += dt
      if (state === 'lying' && t >= lieSeconds()) {
        state = moves ? 'crawling' : 'prone'
        diving = false
        t = 0
      } else if (state === 'rising' && t >= (toCrouch ? times().riseToCrouch : times().rise)) {
        state = 'up'
        t = 0
        toCrouch = false
      } else if (state === 'prone' && moves) state = 'crawling'
      else if (state === 'crawling' && !moves) state = 'prone'
    },
    get rate() {
      return pace
    },
    lay(rate = 1, dive = false) {
      pace = rate
      diving = dive
      lastTap = null
      state = 'lying'
      t = 0
    },
    lie() {
      state = 'prone'
      diving = false
      t = 0
      lastTap = null
    },
    reset() {
      state = 'up'
      diving = false
      pace = 1
      t = 0
      toCrouch = false
      lastTap = null
    },
  }
  return machine
}

/**
 * The falls that end face down, or on the hands and knees one step from it, by the clip they fall with: a body that falls like that lies where the player can take it from (crawl, get up); the
 * other falls (the seat, the back, a side, a knockout, a sweep) end in the clips' own rises. The value is a posture the fall ends in to go on from to the floor; every fall made ends lying
 * (`null`), none goes on into `lie_down` (owner, 2026-12-21: a fall is not lying down; `tests/fall-not-lie-down.test.ts`).
 */
export const FALL_ENDS_PRONE: Readonly<Record<string, 'all_fours' | null>> = {
  shove_fall_prone: null,
}

/** Whether the fall of `plan` ends where the player takes the body over lying face down (`FALL_ENDS_PRONE`; a partial fall gets straight up: never), and the posture to continue from (null: the fall already ends lying; no fall goes on into `lie_down`). */
export const fallEndsProne = (plan: Pick<FallPlan, 'down' | 'partial'>): { readonly from: 'all_fours' | null } | null => (!plan.partial && plan.down in FALL_ENDS_PRONE ? { from: FALL_ENDS_PRONE[plan.down]! } : null)
