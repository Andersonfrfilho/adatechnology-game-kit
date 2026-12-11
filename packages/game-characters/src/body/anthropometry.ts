import table from '../data/anthropometry.json'

/** Where a length was measured: between joint centres (what a rig uses) or between surface landmarks (acromion, trochanter). `surface-proxy` is a surface difference that stands in for a bone. */
export type LengthLandmark = 'joint-centre' | 'surface' | 'surface-proxy'
export type Population = 'M' | 'F'
/** `reference-normal` is a textbook normal, `mean-passive` and `mean-active` are means of a measured sample, `measured-3d` a 3D measurement of a movement. */
export type RangeKind = 'reference-normal' | 'mean-passive' | 'mean-active' | 'measured-3d'

export type LengthEntry = { readonly id: string; readonly fraction: number; readonly landmark: LengthLandmark; readonly population: Population; readonly source: string; readonly note?: string }
export type InertiaEntry = { readonly segment: string; readonly massFraction: number; readonly comFraction: number; readonly comLandmark: string; readonly population: Population; readonly source: string }
export type RangeEntry = { readonly joint: string; readonly motion: string; readonly valueDeg: number; readonly kind: RangeKind; readonly source: string; readonly sdDeg?: number; readonly observedMaxDeg?: number; readonly note?: string }
export type NoRulerEntry = { readonly id: string; readonly reason: string }

export type AnthropometryTable = {
  readonly note: string
  readonly sources: Readonly<Record<string, string>>
  readonly lengths: readonly LengthEntry[]
  readonly inertia: readonly InertiaEntry[]
  readonly ranges: readonly RangeEntry[]
  readonly noRuler: readonly NoRulerEntry[]
}

/** The cited reference of the human body (spec 027 T0.1): segment lengths as fractions of stature, mass and centre of mass per segment, joint ranges. Every entry names its source. */
export const ANTHROPOMETRY_REFERENCE: AnthropometryTable = table as AnthropometryTable

export type Ruler = { readonly min: number; readonly max: number; readonly sources: readonly string[] }

const rulerOf = (values: readonly number[], sources: readonly string[]): Ruler | undefined =>
  values.length === 0 ? undefined : { min: Math.min(...values), max: Math.max(...values), sources: [...new Set(sources)] }

/** The span of the cited fractions of stature for a length `id` measured at `landmark`, or undefined when no cited number exists. */
export const lengthRuler = (id: string, landmark: LengthLandmark): Ruler | undefined => {
  const rows = ANTHROPOMETRY_REFERENCE.lengths.filter((row) => row.id === id && row.landmark === landmark)
  return rulerOf(rows.map((row) => row.fraction), rows.map((row) => row.source))
}

/** The widest cited range of a joint motion in degrees (`min` is the smallest cited value, `max` the largest; observed extremes of single people are not counted), or undefined without a cited number. */
export const rangeRuler = (joint: string, motion: string): Ruler | undefined => {
  const rows = ANTHROPOMETRY_REFERENCE.ranges.filter((row) => row.joint === joint && row.motion === motion)
  return rulerOf(rows.map((row) => row.valueDeg), rows.map((row) => row.source))
}
