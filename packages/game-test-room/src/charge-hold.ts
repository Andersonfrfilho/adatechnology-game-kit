/**
 * Hold to charge (owner, 2026-12-08): G or the right button held winds up a throw, the left button held draws a bow; the longer it is held the stronger and farther it goes, up to
 * a cap (`chargeShareOf` of game-weapons), and letting go throws or looses. The charge is what the body shows (the arm back, the string drawn: `HostTool.charge`) and what the HUD's
 * bar reads.
 */
import { BOW_CHARGE, bowShotOf, chargeShareOf, THROW_CHARGE, throwSpeedOf } from '@adatechnology/game-weapons'
import type { Shot } from '@adatechnology/game-weapons'

export type ChargeKind = 'throw' | 'bow'

const RULES = { throw: THROW_CHARGE, bow: BOW_CHARGE } as const

export type ChargeHold = {
  /** What is being charged, undefined with nothing held. */
  readonly kind: ChargeKind | undefined
  /** Starts charging at `at` (s); a charge already under way goes on. */
  begin(kind: ChargeKind, at: number): void
  /** How charged it is at `at`, 0..1 (0 with nothing held): how far the arm is back, the string drawn. */
  share(at: number): number
  /** Lets go at `at`: the seconds it was held, or undefined when nothing of `kind` was being charged. */
  end(kind: ChargeKind, at: number): number | undefined
}

export const createChargeHold = (): ChargeHold => {
  let kind: ChargeKind | undefined
  let since = 0
  return {
    get kind() {
      return kind
    },
    begin(next, at) {
      if (kind === next) return
      kind = next
      since = at
    },
    share: (at) => (kind ? chargeShareOf(at - since, RULES[kind]) : 0),
    end(which, at) {
      if (kind !== which) return undefined
      kind = undefined
      return Math.max(0, at - since)
    },
  }
}

/** The speed (m/s) a thing of `massKg` is thrown at after the wind-up was held `seconds`. */
export const chargedThrowSpeed = (massKg: number, seconds: number): number => throwSpeedOf(massKg, seconds)

/** The shots of a bow loosed after drawing `seconds`: the string gives the arrow its share of the full draw's energy, and the speed that energy carries. */
export const chargedBowShots = (shots: readonly Shot[], seconds: number): Shot[] => {
  const drawn = bowShotOf(seconds)
  return shots.map((shot) => ({ ...shot, energy: shot.energy * drawn.energy, speed: shot.speed * drawn.speed, energyAt: (distance: number) => shot.energyAt(distance) * drawn.energy }))
}
