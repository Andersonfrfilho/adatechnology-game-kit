/**
 * Hold to charge (owner, 2026-12-08): G or the right button held winds up a throw, the left button held draws a bow; the longer it is held the stronger and farther it goes, up to
 * a cap (`chargeShareOf` of game-weapons), and letting go throws or looses. The charge is what the body shows (the arm back, the string drawn: `HostTool.charge`) and what the HUD's
 * bar reads.
 *
 * A bow held drawn tires the arm (`createDrawHold` of game-player, owner 2026-12-08): after a few steady seconds the bore wanders, the view turning with it (`turn`, in
 * both cameras, and the body's aim), and held past what the arm gives the string creeps forward, the draw the body shows and the arrow's energy going with it.
 */
import { createDrawHold } from '@adatechnology/game-player'
import { BOW_CHARGE, bowHoldingN, bowShotOf, chargeShareOf, THROW_CHARGE, throwSpeedOf } from '@adatechnology/game-weapons'
import type { BowDraw, Shot } from '@adatechnology/game-weapons'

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
  /** One step of `dt` seconds of the arm holding the bow `draw` (when a bow is being drawn), turning the view by the sway. */
  step(dt: number, draw: BowDraw | undefined): void
  /** Looses the bow being drawn at `at`: `fire` runs while the loose is under way, its shots charged by `bowShots`; false when no bow was being drawn. */
  loose(at: number, fire: () => void): boolean
  /** The shots of the bow being loosed, charged with the time it was drawn and the draw the arm kept; any other shots as they are. */
  bowShots(shots: Shot[]): Shot[]
}

export interface ChargeHoldOptions {
  /** Turns the view by the bore's sway (rad). */
  readonly turn?: (pitch: number, yaw: number) => void
  readonly seed?: number
}

export const createChargeHold = (options: ChargeHoldOptions = {}): ChargeHold => {
  let kind: ChargeKind | undefined
  let since = 0
  let loosing: { readonly seconds: number; readonly kept: number } | undefined
  const arm = createDrawHold({ seed: options.seed ?? 1 })
  const end = (which: ChargeKind, at: number): number | undefined => {
    if (kind !== which) return undefined
    kind = undefined
    return Math.max(0, at - since)
  }
  return {
    get kind() {
      return kind
    },
    step(dt, draw) {
      arm.step(dt, kind === 'bow' ? bowHoldingN(draw) : 0)
      if (arm.turnPitch !== 0 || arm.turnYaw !== 0) options.turn?.(arm.turnPitch, arm.turnYaw)
    },
    begin(next, at) {
      if (kind === next) return
      kind = next
      since = at
    },
    share: (at) => (kind ? chargeShareOf(at - since, RULES[kind]) * (kind === 'bow' ? arm.draw : 1) : 0),
    end,
    loose(at, fire) {
      const kept = arm.draw
      const seconds = end('bow', at)
      if (seconds === undefined) return false
      loosing = { seconds, kept }
      try {
        fire()
      } finally {
        loosing = undefined
      }
      return true
    },
    bowShots: (shots) => (loosing ? chargedBowShots(shots, loosing.seconds, loosing.kept) : shots),
  }
}

/** The speed (m/s) a thing of `massKg` is thrown at after the wind-up was held `seconds`. */
export const chargedThrowSpeed = (massKg: number, seconds: number): number => throwSpeedOf(massKg, seconds)

/** The shots of a bow loosed after drawing `seconds` and keeping `kept` of the full draw: the string gives the arrow its share of the full draw's energy, and the speed that energy carries. */
export const chargedBowShots = (shots: readonly Shot[], seconds: number, kept = 1): Shot[] => {
  const drawn = bowShotOf(seconds, BOW_CHARGE, kept)
  return shots.map((shot) => ({ ...shot, energy: shot.energy * drawn.energy, speed: shot.speed * drawn.speed, energyAt: (distance: number) => shot.energyAt(distance) * drawn.energy }))
}
