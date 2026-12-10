/**
 * Smoke out of a damaged engine bay as a plume: many small, see-through puffs that leave the top of the bay, climb, widen, drift with the
 * wind and thin out. The colour says the cause (`SMOKE_COLOR_OF_CAUSE` of game-contracts, the one table every smoke of the kit reads): coolant
 * steam is white, oil burning on the hot block is black, a fire's smoke is dark grey. Pure numbers: `particles.ts` turns each puff into a sprite (or a request to the host's effects world).
 */

import { SMOKE_COLOR_OF_CAUSE, SmokeCause } from '@adatechnology/game-contracts'

export { SmokeCause }

/** Colour and peak opacity of one puff of a cause. */
export interface SmokeLook {
  readonly color: number
  readonly alpha: number
}

export const SMOKE_LOOKS: Readonly<Record<SmokeCause, SmokeLook>> = {
  [SmokeCause.STEAM]: { color: SMOKE_COLOR_OF_CAUSE.steam, alpha: 0.18 },
  [SmokeCause.OIL]: { color: SMOKE_COLOR_OF_CAUSE.oil, alpha: 0.2 },
  [SmokeCause.FIRE]: { color: SMOKE_COLOR_OF_CAUSE.fire, alpha: 0.3 },
}

/** The emitter kinds of `kit.addEmitter` that are smoke, and the cause each one draws. */
const CAUSE_OF_EMITTER: Readonly<Record<string, SmokeCause>> = { white: SmokeCause.STEAM, oil: SmokeCause.OIL, black: SmokeCause.FIRE }

export const smokeCauseOfEmitter = (kind: string): SmokeCause | undefined => CAUSE_OF_EMITTER[kind]

/** Light emission at the first damage, full emission at a wreck: puffs a second grow with the damage (0 intact, 1 wrecked). */
const RATE_AT_NO_DAMAGE = 0.25
const RATE_AT_WRECK = 1

export function smokeRate(baseRate: number, damage: number): number {
  const level = Math.min(1, Math.max(0, damage))
  return baseRate * (RATE_AT_NO_DAMAGE + (RATE_AT_WRECK - RATE_AT_NO_DAMAGE) * level)
}

/** Puffs born per emission: a plume is many faint puffs overlapping, never a few dense ones. */
export const PLUME_PUFFS = 3

/** The wind the plume leans with, metres a second (the same wind the kit's own puffs drift to). */
export const SMOKE_WIND: readonly [number, number, number] = [-0.45, 0, 0.16]

/** Upward pull of hot smoke (m/s², as negative gravity) and the air drag that slows it: together a steady climb of about a metre a second. */
const LIFT: Readonly<Record<SmokeCause, number>> = { [SmokeCause.STEAM]: 0.5, [SmokeCause.OIL]: 0.45, [SmokeCause.FIRE]: 0.6 }
const DRAG = 0.4

/** How far over the top of the bay the puffs are born, and how far apart over the opening. */
const VENT_CLEARANCE = 0.08
const VENT_SPREAD = 0.18

/** The numbers of one puff, in the emitter's frame (offset from the vent, velocity) and as the sprite reads them. */
export interface SmokePuff {
  readonly offset: readonly [number, number, number]
  readonly velocity: readonly [number, number, number]
  /** Start size in metres and end size as a multiple of it. */
  readonly size: number
  readonly growth: number
  readonly life: number
  readonly color: number
  readonly alpha: number
  /** Upward pull (m/s²) and drag (1/s) the effects world applies over the life. */
  readonly lift: number
  readonly drag: number
}

export interface SmokePuffParams {
  readonly cause: SmokeCause
  /** Size of the source (1 a car's engine bay). */
  readonly scale: number
  /** Uniform random numbers in [0, 1). */
  readonly random: () => number
  /** Wind in the emitter's frame (default `SMOKE_WIND`). */
  readonly wind?: readonly [number, number, number]
}

const jitter = (random: () => number, span: number): number => (random() - 0.5) * 2 * span

/** One puff of the plume: small and see-through at birth, rising and leaning with the wind, several times wider when it fades. */
export function smokePuff(params: SmokePuffParams): SmokePuff {
  const { cause, scale, random } = params
  const wind = params.wind ?? SMOKE_WIND
  const look = SMOKE_LOOKS[cause]
  const isFire = cause === SmokeCause.FIRE
  return {
    offset: [jitter(random, VENT_SPREAD * scale), random() * 0.05, jitter(random, VENT_SPREAD * scale)],
    velocity: [wind[0] + jitter(random, 0.22), 0.55 + random() * 0.5, wind[2] + jitter(random, 0.22)],
    size: (isFire ? 0.2 : 0.14) * scale * (0.8 + random() * 0.4),
    growth: (isFire ? 6 : 5) + random() * 2,
    life: (isFire ? 3.4 : 2.6) + random() * 1.2,
    color: look.color,
    alpha: look.alpha * (0.8 + random() * 0.4),
    lift: LIFT[cause],
    drag: DRAG,
  }
}

/** A box of the vehicle frame: centre and full size. */
export interface BayBox {
  readonly center: readonly [number, number, number]
  readonly size: readonly [number, number, number]
}

/**
 * Where the smoke leaves the bay: just over the top of the engine, and towards the front of it (`+x` is forward in the vehicle frame), so the
 * plume rises off the hood and not through the windshield behind it.
 */
export function engineBayVent(box: BayBox): [number, number, number] {
  const [cx, cy, cz] = box.center
  const [sx, sy] = box.size
  return [cx + sx * 0.15, cy + sy / 2 + VENT_CLEARANCE, cz]
}

/** The engine bay a vehicle with a hood records (`meta.bay` of `kit.engineBay`), in the vehicle's own space: x along it (`x0` the firewall, `x1` the front), the floor and the free height under the hood, `zw` the inner half width. */
export interface EngineBay {
  readonly x0: number
  readonly x1: number
  readonly floor: number
  readonly top: number
  readonly zw: number
}

/** How far under the hood the smoke and the flames of the bay are born, metres: a puff's own scatter (`smokePuff`: 5 cm up) stays under the lid. */
export const UNDER_LID = 0.08
/** How far over the lid a source still belongs to the bay (the kit puts the smoke of an engine fire up to 0.9 m over the engine), metres. */
const OVER_LID = 1.2
/** How far ahead of the bay's front a source is still the bay's (the radiator's steam, which the kit gives off at the nose), metres. */
const NOSE = 0.45
/** How far a puff of a plume is born from its source at most, sideways, metres: the spread over the vent and the emitter's own. */
const PLUME_SCATTER = VENT_SPREAD + 0.08

/**
 * Where a source of smoke or fire at `point` (vehicle space) gives it off: a source over the engine bay, or over the nose just ahead of it, is the
 * engine's, and what the engine gives off is born under the hood, never over it (it leaves the bay by the gaps, or straight up once the hood is open or
 * gone: `bayEnclosure`). Writes the place to give it off at into `out` and answers `true`, or answers `false` when the source is not the bay's (it stays
 * where it is). `body` is the size the thing is born with, metres across.
 */
export function underLid(
  bay: EngineBay | null | undefined,
  point: { readonly x: number; readonly y: number; readonly z: number },
  out: { x: number; y: number; z: number },
  body = 0,
): boolean {
  if (!bay || !(bay.x1 > bay.x0) || !(bay.top > bay.floor)) return false
  if (point.x < bay.x0 || point.x > bay.x1 + NOSE || Math.abs(point.z) > bay.zw) return false
  // what is born with a body (a flame is born at its full size; smoke is born small and grows) is born with all of it under the lid
  const lid = bay.top - UNDER_LID - body / 2
  if (point.y <= lid || point.y > bay.top + OVER_LID) return false
  // off the bay's walls by the scatter of a plume (`smokePuff`, and the emitter's own), so every puff of it is born inside
  const alongRoom = Math.max(0, (bay.x1 - bay.x0) / 2 - PLUME_SCATTER)
  const acrossRoom = Math.max(0, bay.zw - PLUME_SCATTER)
  const middle = (bay.x0 + bay.x1) / 2
  out.x = Math.min(middle + alongRoom, Math.max(middle - alongRoom, point.x))
  out.y = Math.max(bay.floor, lid)
  out.z = Math.min(acrossRoom, Math.max(-acrossRoom, point.z))
  return true
}

/**
 * How long a burnt-out shell keeps burning, seconds: what is left of the fuel, the oil and the trim goes on as a low fire for a few minutes (the one over
 * the engine a little longer than the one in the cabin), dies down over its last half minute, and the shell smoulders some minutes more. A fire burns
 * what it has and goes out: a wreck that burnt for ever was smoke, flames and their cost for ever (owner's decision, 2026-12-01).
 */
export const SHELL_FIRE = { engineSeconds: 180, cabinSeconds: 150, smokeSeconds: 300, dieDownSeconds: 30 } as const

/** The share of its full rate a source with `left` seconds of fuel gives off: all of it, then less and less over the last `SHELL_FIRE.dieDownSeconds`. */
export function burnShare(left: number): number {
  return Math.min(1, Math.max(0, left / SHELL_FIRE.dieDownSeconds))
}
