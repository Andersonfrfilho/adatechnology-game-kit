/**
 * The hands of a driver: both on the rim of the steering wheel, turning with it; a hand carried too far round lets go, comes back to its own side and holds
 * again (one hand at a time, the other keeps the wheel); to change gear the hand on the lever's side leaves the rim, takes the knob, moves it and comes back;
 * to work a control (a stalk, the horn, the radio, a switch) a hand leaves the rim, goes to it, works it when it gets there and comes back (CLAUDE.md §18).
 * Engine-agnostic: the host gives the wheel's turn and says when a gear changes; this says where each hand is, as angles on the rim and shares of the way to
 * the lever, and the host turns that into places in its world.
 */

export interface DrivingHandsRules {
  /** A hand carried this far round from its own place lets go to hold again, radians (a quarter turn and a little). */
  readonly regripAt: number
  /** The hand on the side the wheel turns to goes down the rim and lets go sooner, radians: it is the one that reaches back up for more wheel. */
  readonly firstAt: number
  /** While the wheel keeps turning, a hand takes the rim again this far before its own place, radians, so it has wheel to pull. */
  readonly lead: number
  /** Under this the wheel is held still, radians a second: a hand left off its own place goes back to it. */
  readonly stillRate: number
  /** A hand at rest this far from its own place goes back to it, radians. */
  readonly settleAt: number
  /** Past this a hand cannot stay on the rim whatever the other one does, radians. */
  readonly reachLimit: number
  /** Letting go, coming back and holding again, seconds. */
  readonly regripSeconds: number
  /** The hand from the rim to the knob, and back, seconds each way. */
  readonly leverReachSeconds: number
  /** The hand on the knob while the lever moves, seconds. */
  readonly leverHoldSeconds: number
  /** The hand from the rim to a control, and back, seconds each way; and on the control, seconds. */
  readonly controlReachSeconds: number
  readonly controlHoldSeconds: number
}

export const DRIVING_HANDS_DEFAULTS: DrivingHandsRules = { regripAt: 1.75, firstAt: 0.7, lead: 0.9, stillRate: 0.3, settleAt: 0.25, reachLimit: 2.3, regripSeconds: 0.24, leverReachSeconds: 0.22, leverHoldSeconds: 0.26, controlReachSeconds: 0.2, controlHoldSeconds: 0.14 }

export interface DrivingHand {
  /** Where on the rim the hand is, radians from its own place at rest, the way the wheel turns (positive to the left). */
  readonly at: number
  /** 1 holding the rim, down to 0 off it (coming back to hold again, or gone to the lever). */
  readonly hold: number
  /** Share of the way from the rim to the gear lever's knob, 0 on the rim to 1 on the knob. */
  readonly toLever: number
  /** Share of the way from the rim to the control it works, 0 on the rim to 1 on the control; and which control (the host knows where it is). */
  readonly toControl: number
  readonly control: string | null
}

export interface DrivingHands {
  readonly left: DrivingHand
  readonly right: DrivingHand
  /** Share of the lever's throw done in the gear change going on, 0 before the hand moves it to 1 moved; 1 when no change is going on. */
  readonly leverThrow: number
  /** A gear change starts: `hand` the hand on the lever's side. Ignored while one is going on. */
  shift(hand: 'left' | 'right'): void
  /**
   * A hand goes to work a control: one hand always keeps the wheel. While a gear change or another control is going on, a switch (no `held`) waits its
   * turn (up to `MAX_WAITING`; the same hand at the same `place`, a stalk clicked again, stays there for it instead of coming back to the rim first) and a
   * held control answers false, nothing started. `held` (a horn pressed, a washer squirting): the hand stays on the control while it answers true.
   * `place`: where the control is, for the hand to stay (default: the control itself).
   */
  work(hand: 'left' | 'right', control: string, held?: () => boolean, place?: string): boolean
  /** `wheel`: the steering wheel's turn now, radians, positive to the left. Answers the control a hand got to in this step (it is worked now), or null. */
  update(dt: number, wheel: number): string | null
  /** Both hands back on the rim at rest (the driver got in). */
  reset(wheel: number): void
}

type Hand = { at: number; hold: number; toLever: number; toControl: number; control: string | null; regrip: number; from: number; to: number }

const smooth = (k: number): number => k * k * (3 - 2 * k)
/** Switches that wait for a hand at most: what a driver keys ahead; more is a key held down by mistake. */
const MAX_WAITING = 4
const AT_REST: Hand = { at: 0, hold: 1, toLever: 0, toControl: 0, control: null, regrip: -1, from: 0, to: 0 }

export function createDrivingHands(rules: Partial<DrivingHandsRules> = {}): DrivingHands {
  const r = { ...DRIVING_HANDS_DEFAULTS, ...rules }
  const hands: Record<'left' | 'right', Hand> = { left: { ...AT_REST }, right: { ...AT_REST } }
  let last = 0
  let shifting: { hand: 'left' | 'right'; clock: number } | null = null
  let working: { hand: 'left' | 'right'; clock: number; acted: boolean; held: (() => boolean) | undefined; place: string } | null = null
  const waiting: Array<{ hand: 'left' | 'right'; control: string; place: string }> = []
  const busy = (h: Hand): boolean => h.regrip >= 0 || h.toLever > 0 || h.toControl > 0
  const total = r.leverReachSeconds * 2 + r.leverHoldSeconds
  const workTotal = r.controlReachSeconds * 2 + r.controlHoldSeconds
  return {
    left: hands.left,
    right: hands.right,
    get leverThrow() {
      if (!shifting) return 1
      return smooth(Math.max(0, Math.min(1, (shifting.clock - r.leverReachSeconds) / r.leverHoldSeconds)))
    },
    work(hand, control, held, place = control) {
      const other = hands[hand === 'left' ? 'right' : 'left']
      if (shifting || working || busy(other)) {
        if (held || waiting.length >= MAX_WAITING) return false
        waiting.push({ hand, control, place })
        return true
      }
      working = { hand, clock: 0, acted: false, held, place }
      hands[hand].regrip = -1
      hands[hand].control = control
      return true
    },
    shift(hand) {
      if (shifting || working) return
      shifting = { hand, clock: 0 }
      hands[hand].regrip = -1
    },
    reset(wheel) {
      last = wheel
      shifting = null
      working = null
      waiting.length = 0
      for (const h of [hands.left, hands.right]) Object.assign(h, AT_REST)
    },
    update(dt, wheel) {
      const turned = wheel - last
      last = wheel
      if (shifting) {
        shifting.clock += dt
        const h = hands[shifting.hand]
        const c = shifting.clock
        const out = smooth(Math.min(1, c / r.leverReachSeconds))
        const back = smooth(Math.max(0, Math.min(1, (c - r.leverReachSeconds - r.leverHoldSeconds) / r.leverReachSeconds)))
        h.toLever = out * (1 - back)
        h.hold = 1 - h.toLever
        // back on the rim at its own place, wherever the wheel went meanwhile
        h.at = 0
        if (c >= total) {
          h.toLever = 0
          h.hold = 1
          shifting = null
        }
      }
      let acted: string | null = null
      if (working) {
        working.clock += dt
        // a control that is held keeps the hand on it
        if (working.acted && working.held?.()) working.clock = Math.min(working.clock, r.controlReachSeconds)
        const h = hands[working.hand]
        const c = working.clock
        const out = smooth(Math.min(1, c / r.controlReachSeconds))
        const back = smooth(Math.max(0, Math.min(1, (c - r.controlReachSeconds - r.controlHoldSeconds) / r.controlReachSeconds)))
        h.toControl = Math.max(out * (1 - back), 1e-6)
        h.hold = 1 - h.toControl
        h.at = 0
        // the hand got there: the control is worked now, not when the key went down
        if (!working.acted && c >= r.controlReachSeconds) {
          working.acted = true
          acted = h.control
        }
        // worked, and the next one waiting is at the same place for the same hand: it stays there and works it
        const next = waiting[0]
        if (working.acted && acted === null && !working.held?.() && c >= r.controlReachSeconds + r.controlHoldSeconds && next && next.hand === working.hand && next.place === working.place) {
          waiting.shift()
          h.control = next.control
          working.clock = r.controlReachSeconds
          working.acted = false
          working.held = undefined
        } else if (c >= workTotal) {
          h.toControl = 0
          h.control = null
          h.hold = 1
          working = null
        }
      }
      // both hands on the rim again: the next control waiting gets its hand
      if (!working && !shifting && waiting.length > 0 && !busy(hands.left) && !busy(hands.right)) {
        const next = waiting.shift()!
        working = { hand: next.hand, clock: 0, acted: false, held: undefined, place: next.place }
        hands[next.hand].regrip = -1
        hands[next.hand].control = next.control
      }
      for (const side of ['left', 'right'] as const) {
        const h = hands[side]
        const other = hands[side === 'left' ? 'right' : 'left']
        if (h.toLever > 0 || h.toControl > 0) continue
        if (h.regrip >= 0) {
          h.regrip += dt
          const k = Math.min(1, h.regrip / r.regripSeconds)
          h.at = h.from + (h.to - h.from) * smooth(k)
          h.hold = Math.abs(2 * k - 1)
          if (k >= 1) {
            h.regrip = -1
            h.at = h.to
            h.hold = 1
          }
          continue
        }
        h.at += turned
        const far = Math.abs(h.at)
        const rate = dt > 0 ? turned / dt : 0
        const turning = Math.abs(rate) > r.stillRate
        // turning to the left the left hand goes down the rim (to the right, the right one): that hand lets go first and reaches back for more wheel
        const goesDown = turning && (side === 'left') === rate > 0 && Math.sign(h.at) === Math.sign(rate)
        const wants = far > (goesDown ? r.firstAt : r.regripAt) || (!turning && far > r.settleAt)
        if ((wants && !busy(other)) || far > r.reachLimit) {
          h.regrip = 0
          h.from = h.at
          h.to = turning ? -Math.sign(rate) * r.lead : 0
        }
      }
      return acted
    },
  }
}
