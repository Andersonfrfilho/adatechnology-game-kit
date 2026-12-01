/**
 * The hands of a driver: both on the rim of the steering wheel, turning with it; a hand carried too far round lets go, comes back to its own side and holds
 * again (one hand at a time, the other keeps the wheel); to change gear the hand on the lever's side leaves the rim, takes the knob, moves it and comes back.
 * Engine-agnostic: the host gives the wheel's turn and says when a gear changes; this says where each hand is, as angles on the rim and shares of the way to
 * the lever, and the host turns that into places in its world.
 */

export interface DrivingHandsRules {
  /** A hand carried this far round from its own place lets go to hold again, radians (a quarter turn and a little). */
  readonly regripAt: number
  /** Past this a hand cannot stay on the rim whatever the other one does, radians. */
  readonly reachLimit: number
  /** Letting go, coming back and holding again, seconds. */
  readonly regripSeconds: number
  /** The hand from the rim to the knob, and back, seconds each way. */
  readonly leverReachSeconds: number
  /** The hand on the knob while the lever moves, seconds. */
  readonly leverHoldSeconds: number
}

export const DRIVING_HANDS_DEFAULTS: DrivingHandsRules = { regripAt: 1.75, reachLimit: 2.3, regripSeconds: 0.24, leverReachSeconds: 0.22, leverHoldSeconds: 0.26 }

export interface DrivingHand {
  /** Where on the rim the hand is, radians from its own place at rest, the way the wheel turns (positive to the left). */
  readonly at: number
  /** 1 holding the rim, down to 0 off it (coming back to hold again, or gone to the lever). */
  readonly hold: number
  /** Share of the way from the rim to the gear lever's knob, 0 on the rim to 1 on the knob. */
  readonly toLever: number
}

export interface DrivingHands {
  readonly left: DrivingHand
  readonly right: DrivingHand
  /** Share of the lever's throw done in the gear change going on, 0 before the hand moves it to 1 moved; 1 when no change is going on. */
  readonly leverThrow: number
  /** A gear change starts: `hand` the hand on the lever's side. Ignored while one is going on. */
  shift(hand: 'left' | 'right'): void
  /** `wheel`: the steering wheel's turn now, radians, positive to the left. */
  update(dt: number, wheel: number): void
  /** Both hands back on the rim at rest (the driver got in). */
  reset(wheel: number): void
}

type Hand = { at: number; hold: number; toLever: number; regrip: number; from: number }

const smooth = (k: number): number => k * k * (3 - 2 * k)

export function createDrivingHands(rules: Partial<DrivingHandsRules> = {}): DrivingHands {
  const r = { ...DRIVING_HANDS_DEFAULTS, ...rules }
  const hands: Record<'left' | 'right', Hand> = { left: { at: 0, hold: 1, toLever: 0, regrip: -1, from: 0 }, right: { at: 0, hold: 1, toLever: 0, regrip: -1, from: 0 } }
  let last = 0
  let shifting: { hand: 'left' | 'right'; clock: number } | null = null
  const busy = (h: Hand): boolean => h.regrip >= 0 || h.toLever > 0
  const total = r.leverReachSeconds * 2 + r.leverHoldSeconds
  return {
    left: hands.left,
    right: hands.right,
    get leverThrow() {
      if (!shifting) return 1
      return smooth(Math.max(0, Math.min(1, (shifting.clock - r.leverReachSeconds) / r.leverHoldSeconds)))
    },
    shift(hand) {
      if (shifting) return
      shifting = { hand, clock: 0 }
      hands[hand].regrip = -1
    },
    reset(wheel) {
      last = wheel
      shifting = null
      for (const h of [hands.left, hands.right]) Object.assign(h, { at: 0, hold: 1, toLever: 0, regrip: -1, from: 0 })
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
      for (const side of ['left', 'right'] as const) {
        const h = hands[side]
        const other = hands[side === 'left' ? 'right' : 'left']
        if (h.toLever > 0) continue
        if (h.regrip >= 0) {
          h.regrip += dt
          const k = Math.min(1, h.regrip / r.regripSeconds)
          h.at = h.from * (1 - smooth(k))
          h.hold = Math.abs(2 * k - 1)
          if (k >= 1) {
            h.regrip = -1
            h.at = 0
            h.hold = 1
          }
          continue
        }
        h.at += turned
        const far = Math.abs(h.at)
        if ((far > r.regripAt && !busy(other)) || far > r.reachLimit) {
          h.regrip = 0
          h.from = h.at
        }
      }
    },
  }
}
