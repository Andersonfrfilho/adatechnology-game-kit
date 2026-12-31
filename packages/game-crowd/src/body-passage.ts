import type { Region } from './types'

/**
 * What a body takes from a round that goes through it, and what the round has left as it comes out: Poncelet's law, the drag of the flesh plus what its strength holds
 * (`F = A (c rho v^2 / 2 + s)`), which along a path of `x` metres leaves `E = (E0 + e) exp(-a x) - e`, with `a = c rho A / m` and `e = s A / a`.
 */
const FLESH = {
  /** kg/m3 of soft tissue and of 10 % ordnance gelatine. */
  density: 1040,
  /** Drag of a blunt nose that does not open, and what the flesh holds, Pa. Design values, no source: fitted so a 9 mm ball goes some 65 to 75 cm into soft tissue and a 00 pellet some 40. */
  drag: 0.33,
  strength: 3.5e6,
} as const
/** Metres of a body the round crosses by region (head, trunk, arms, legs) when nobody measured it on the body drawn. Design values, an adult's. */
const THICKNESS: readonly number[] = [0.18, 0.23, 0.09, 0.09, 0.14, 0.14]
/** How much more than flesh each centimetre holds, for the bone in the way (the skull twice): design values. */
const BONE: readonly number[] = [1.5, 1.15, 1.2, 1.2, 1.2, 1.2]
/** Under these joules it stays under the skin of the far side (design value). */
const LEAVES_WITH = 12
/** A path measured on the body drawn counts up to this many times the region's own: an arm hanging before the trunk is no solid body. */
const LONGEST = 1.6
const DEFAULT_GRAMS = 7.5
const DEFAULT_MM = 9

/** Metres of region `region` a round crosses: `measured`, on the body as it is drawn, when there is one. */
export const pathThrough = (region: Region, measured?: number): number => {
  const usual = THICKNESS[region]!
  return measured === undefined || !(measured > 0) ? usual : Math.min(measured, usual * LONGEST)
}

/** The joules a round of `joules` has left past `metres` of region `region`; 0: it stays in the body. `grams` and `caliberMm` are the projectile's (default a 9 mm's). */
export const energyPast = (joules: number, region: Region, metres: number, grams: number = DEFAULT_GRAMS, caliberMm: number = DEFAULT_MM): number => {
  const area = Math.PI * (caliberMm / 2000) ** 2
  const slows = (FLESH.drag * FLESH.density * area) / (grams / 1000)
  const holds = (FLESH.strength * area) / slows
  const left = (joules + holds) * Math.exp(-slows * metres * BONE[region]!) - holds
  return left > LEAVES_WITH ? left : 0
}
