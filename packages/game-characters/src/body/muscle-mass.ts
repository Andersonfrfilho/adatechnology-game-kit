/**
 * How thick a body's muscles are next to BodyParts3D's man (spec 027, niveis-musculos-orgaos.md), region by region: by sex (Janssen 2000), by age (sarcopenia, Mitchell 2012,
 * from the end of the fifth decade) and by muscularity (the sourced strong-over-normal girths). The muscle's length goes with the skeleton; this is the factor on its section's
 * radius about the bone, the square root of the mass factor (a muscle's mass is its section times its length).
 */
import table from '../data/muscle-mass.json'
import estimates from '../skeleton/estimates.json'
import type { Muscularity, Sex } from '../skeleton/measures'
import { ANTHROPOMETRY_REFERENCE } from './anthropometry'

/** The limbs, whose muscles wrap a long bone; the trunk's lie over the ribs and the pelvis and follow them (anatomy/register.ts). */
export type MuscleRegion = 'upperArm' | 'forearm' | 'thigh' | 'shank'
export const MUSCLE_REGIONS: readonly MuscleRegion[] = ['upperArm', 'forearm', 'thigh', 'shank']
const UPPER: Readonly<Record<MuscleRegion, boolean>> = { upperArm: true, forearm: true, thigh: false, shank: false }

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x))

/** Muscle per kilogram of body of a woman over a man's, in the upper or the lower body (Janssen 2000, the abstract's numbers; see muscle-mass.json `sex.reason`). */
const femaleMassOf = (upper: boolean): number => {
  const { muscleKg, shareOfBodyMass, femaleShortfall } = table.sex
  const bodyMass = muscleKg.female / shareOfBodyMass.female / (muscleKg.male / shareOfBodyMass.male)
  return (1 - (upper ? femaleShortfall.upper : femaleShortfall.lower)) / bodyMass
}

/** The muscle left at `age` of its peak (Mitchell 2012's rates from Janssen's onset). */
export const muscleLeftAt = (sex: Sex, age: number): number => {
  const { onsetAge, ratePerYear, lateAge, lateRatePerYear } = table.age
  const middle = Math.max(0, Math.min(age, lateAge) - onsetAge)
  const late = Math.max(0, age - lateAge)
  return Math.max(0, 1 - ratePerYear[sex] * middle - lateRatePerYear[sex] * late)
}

/** The factor on the radius of each region's muscles of a body over BodyParts3D's man. */
export const muscleScaleOf = ({ sex, age, muscularity }: { readonly sex: Sex; readonly age: number; readonly muscularity: Muscularity }): Readonly<Record<MuscleRegion, number>> => {
  const grown = clamp01((age - 12) / 6)
  const step = estimates.sections.muscularity[muscularity] * grown
  const girths = ANTHROPOMETRY_REFERENCE.body.muscle[sex] as Readonly<Record<string, number>>
  const left = muscleLeftAt(sex, age)
  const scaleOf = (region: MuscleRegion): number => {
    const sexMass = sex === 'female' ? 1 + (femaleMassOf(UPPER[region]) - 1) * grown : 1
    const girth = girths[table.muscularity.girthOf[region]] ?? 1
    return Math.sqrt(sexMass * left) * (1 + (girth - 1) * step)
  }
  return Object.fromEntries(MUSCLE_REGIONS.map((region) => [region, scaleOf(region)])) as Record<MuscleRegion, number>
}
