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

/** A sourced body measure of one sex in millimetres: mean, SD, the percentiles the source gives, the four BMI class means (<18.5, 18.5-25, 25-30, >=30) and the normal-class value. */
export type BodyRow = { readonly mean: number; readonly sd: number; readonly p1?: number; readonly p5?: number; readonly p50?: number; readonly p95?: number; readonly p99?: number; readonly byBmi?: readonly number[]; readonly normal?: number }
/** Stature of a whole survey sample in millimetres: mean, SD and the percentiles the variants read. */
export type StatureRow = { readonly mean: number; readonly sd: number; readonly p5: number; readonly p50: number; readonly p95: number }
export type BodyEntry = { readonly def: string; readonly source: string; readonly male: BodyRow; readonly female: BodyRow }
export type BodyTable = {
  readonly note: string
  readonly bmi: { readonly classCentres: Readonly<Record<'male' | 'female', readonly number[]>>; readonly floor: Readonly<Record<'male' | 'female', number>>; readonly reason: string }
  readonly referenceStatureMm: { readonly male: number; readonly female: number }
  /** The sourced statures the body variants of the mannequin area are made from (short and tall ends, adolescent, the loss of stature of an elder) and the muscle loss that goes with age. */
  readonly variants: {
    readonly statureMm: { readonly source: string; readonly male: StatureRow; readonly female: StatureRow }
    readonly adolescent: { readonly source: string; readonly ageYears: number; readonly statureMm: Readonly<Record<'male' | 'female', number>> }
    readonly heightLoss: { readonly source: string; readonly ages: readonly number[]; readonly male: readonly number[]; readonly female: readonly number[] }
    readonly muscleLoss: { readonly source: string; readonly def: string }
  }
  readonly adult: Readonly<Record<string, BodyEntry>>
  readonly child: { readonly ages: readonly number[]; readonly statureM: readonly number[]; readonly bmi: { readonly ages: readonly number[]; readonly p5: readonly number[]; readonly p50: readonly number[]; readonly p95: readonly number[]; readonly source: string }; readonly values: Readonly<Record<string, readonly (number | null)[]>> }
  /** The face of the young by sex: per age band (its mean age and mean stature) each measure's [mean, SD] in millimetres. */
  readonly face: {
    readonly source: string
    readonly reason: string
    readonly ages: Readonly<Record<'male' | 'female', readonly number[]>>
    readonly statureMm: Readonly<Record<'male' | 'female', readonly number[]>>
    readonly values: Readonly<Record<string, Readonly<Record<'male' | 'female', readonly (readonly number[])[]>>>>
  }
  /** Sourced shapes of the face and throat: the adult soft-tissue profile angles (degrees), the thyroid cartilage ([mean, SD], degrees and mm) the eyeball's axial length by age (mm) and the lips' protrusion over Sn-Pg' ([mean, SD], mm). */
  readonly faceShape: {
    readonly angles: { readonly source: string; readonly reason: string } & Readonly<Record<'nasofrontal' | 'nasolabial' | 'mentolabial', Readonly<Record<'male' | 'female', number>>>>
    readonly thyroid: { readonly source: string; readonly reason: string } & Readonly<Record<'angle' | 'breadth' | 'height', Readonly<Record<'male' | 'female', readonly number[]>>>>
    readonly lipProtrusion: { readonly source: string; readonly reason: string; readonly upper: readonly number[]; readonly lower: readonly number[] }
    readonly eyeAxialLength: { readonly sources: readonly string[]; readonly reason: string; readonly ages: readonly number[]; readonly mm: readonly number[] }
  }
  /**
   * The jaw line measured on one body (BodyParts3D, BP3D): the mandible's lower border from the menton round to the gonion and up the ramus behind it, each point [across, up,
   * back] over the mandible's landmarks (`def`), so a body puts it on its own gonion, menton and condyle.
   */
  readonly jawLine: {
    readonly source: string
    readonly measured: boolean
    readonly def: string
    readonly script: string
    readonly gonion: readonly number[]
    readonly border: readonly (readonly number[])[]
  }
  /**
   * The neck measured on one body (BodyParts3D, BP3D): on sections leaning between its landmarks (`s` 0 the neck's base from the sternal notch to C7, 1 from the menton to the
   * skull-base joint, `station` the laryngeal prominence's), the skin's distance from the neck's joint line along `directions` (degrees from straight ahead), over the station's
   * half breadth and half depth along it (`def`).
   */
  readonly neckSections: {
    readonly source: string
    readonly measured: boolean
    readonly def: string
    readonly script: string
    readonly station: number
    readonly s: readonly number[]
    readonly directions: readonly number[]
    readonly radius: readonly (readonly number[])[]
  }
  /**
   * The upper arm measured on one body (BodyParts3D, BP3D): the skin's lateral and medial distance from the joint line (glenohumeral centre to elbow centre) at shares `t` of it,
   * over the same length; the glenohumeral centre under the skin of the acromion and the elbow centre over the radiale, over the same length.
   */
  readonly armSections: {
    readonly source: string
    readonly measured: boolean
    readonly def: string
    readonly script: string
    readonly jointBelowAcromionOfUpperArm: number
    readonly elbowAboveRadialeOfUpperArm: number
    readonly medialLayerOfUpperArm: number
    readonly t: readonly number[]
    readonly lateral: readonly number[]
    readonly medial: readonly number[]
    readonly medialFromSkin: readonly boolean[]
    readonly shaftLateral: readonly number[]
  }
  readonly muscle: { readonly male: Readonly<Record<string, number>>; readonly female: Readonly<Record<string, number>>; readonly massOfBmi: Readonly<Record<'male' | 'female', number>> }
}

export type AnthropometryTable = {
  readonly note: string
  readonly sources: Readonly<Record<string, string>>
  readonly lengths: readonly LengthEntry[]
  readonly inertia: readonly InertiaEntry[]
  readonly ranges: readonly RangeEntry[]
  readonly noRuler: readonly NoRulerEntry[]
  readonly body: BodyTable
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
