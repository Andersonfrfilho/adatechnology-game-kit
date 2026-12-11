import { ANTHROPOMETRY_REFERENCE } from '../body/anthropometry'
import estimates from './estimates.json'

export type Sex = 'male' | 'female'
export type SegmentId = 'head' | 'trunk' | 'upperArm' | 'forearm' | 'hand' | 'thigh' | 'shank' | 'foot'
export const SEGMENT_IDS: readonly SegmentId[] = ['head', 'trunk', 'upperArm', 'forearm', 'hand', 'thigh', 'shank', 'foot']
export type GirthId = 'neck' | 'chest' | 'waist' | 'hip' | 'thigh' | 'calf' | 'upperArm' | 'forearm' | 'head'

export type BodyMeasuresInput = {
  /** Standing stature in metres (vertex height). */
  readonly stature: number
  readonly sex: Sex
  /** Years. 18 and over is an adult (no ageing of proportions after that); under 2 is read as 2. */
  readonly age: number
  /** Lateral build factor (default 1): girths and mass only, never a bone length. */
  readonly build?: number
}

export type SegmentInertia = {
  /** Mass in kilograms. */
  readonly mass: number
  /** Centre of mass as a fraction of the segment length from `comFrom`. */
  readonly comFraction: number
  readonly comFrom: string
}

/**
 * The measures of a body, in metres. Lengths are BETWEEN JOINT CENTRES (the rig's definition): `ankleHeight + shank + thigh + trunk + neck + headAboveJoint`
 * stacked from the floor is the stature. Widths and `headHeight` are surface measures (their landmark is in the name or here): `biacromial`, `bideltoid`, `bitrochanteric`.
 */
export type BodyMeasures = {
  readonly stature: number
  readonly sex: Sex
  readonly age: number
  readonly build: number
  // vertical stack, joint centres, floor to vertex
  readonly ankleHeight: number
  readonly shank: number
  readonly thigh: number
  /** Hip joint to C7 (the neck joint). */
  readonly trunk: number
  /** C7 to the head joint. */
  readonly neck: number
  /** Head joint to the vertex. */
  readonly headAboveJoint: number
  // arm, joint centre to joint centre
  readonly upperArm: number
  readonly forearm: number
  readonly handLength: number
  readonly footLength: number
  // widths
  /** Acromion to acromion; the shoulder joints sit this far apart. */
  readonly biacromial: number
  /** Deltoid to deltoid, with the muscle. */
  readonly bideltoid: number
  /** Standing hip breadth over the trochanters (surface). */
  readonly bitrochanteric: number
  /** Femoral head to femoral head. */
  readonly hipJointSpacing: number
  // head, at the real proportion of the age
  /** Vertex to chin (surface). */
  readonly headHeight: number
  readonly headBreadth: number
  readonly headDepth: number
  // reference heights (joint centre unless noted)
  readonly hipHeight: number
  readonly cervicaleHeight: number
  readonly shoulderHeight: number
  readonly headJointHeight: number
  readonly eyeHeight: number
  readonly girths: Readonly<Record<GirthId, number>>
  /** Body mass in kilograms. */
  readonly mass: number
  readonly segments: Readonly<Record<SegmentId, SegmentInertia>>
  /** The measures that rest on a declared estimate (see `estimates.json`), not a cited number. */
  readonly estimated: readonly string[]
}

const { lengths, inertia } = ANTHROPOMETRY_REFERENCE
const pop = (sex: Sex): 'M' | 'F' => (sex === 'male' ? 'M' : 'F')

/** A cited length fraction: the row of `id` at `landmark` and `source` for the sex (the male row when the source has no female one). */
const cited = (id: string, landmark: string, source: string, sex: Sex): number => {
  const rows = lengths.filter((row) => row.id === id && row.landmark === landmark && row.source === source)
  const row = rows.find((candidate) => candidate.population === pop(sex)) ?? rows.find((candidate) => candidate.population === 'M')
  if (!row) throw new Error(`anthropometry.json has no ${id} (${landmark}, ${source})`)
  return row.fraction
}

const lerpKeys = (keys: readonly number[], values: readonly number[], at: number): number => {
  if (at <= keys[0]!) return values[0]!
  for (let i = 1; i < keys.length; i++) {
    if (at <= keys[i]!) return values[i - 1]! + ((values[i]! - values[i - 1]!) * (at - keys[i - 1]!)) / (keys[i]! - keys[i - 1]!)
  }
  return values[values.length - 1]!
}

/** The joint-centre fractions of the male adult (de Leva, S3) and the female/male ratio of the ANSUR II surface proxies (S4); upper arm and thigh are equal in S4. */
const femaleRatio = (id: string): number => {
  const f = lengths.find((row) => row.id === id && row.source === 'S4' && row.population === 'F' && row.landmark !== 'joint-centre')
  const m = lengths.find((row) => row.id === id && row.source === 'S4' && row.population === 'M' && row.landmark !== 'joint-centre')
  return f && m ? f.fraction / m.fraction : 1
}

const inertiaRow = (segment: string, sex: Sex, landmarkPart?: string): { massFraction: number; comFraction: number; comLandmark: string } => {
  const row = inertia.find((entry) => entry.segment === segment && entry.source === 'S3' && entry.population === pop(sex) && (landmarkPart === undefined || entry.comLandmark.includes(landmarkPart)))
  if (!row) throw new Error(`anthropometry.json has no inertia row for ${segment}`)
  return row
}

const INERTIA_LANDMARK: Readonly<Record<SegmentId, string | undefined>> = {
  head: 'vertex to cervicale',
  trunk: undefined,
  upperArm: undefined,
  forearm: undefined,
  hand: 'dactylion 3',
  thigh: undefined,
  shank: undefined,
  foot: undefined,
}

const GIRTHS: readonly GirthId[] = ['neck', 'chest', 'waist', 'hip', 'thigh', 'calf', 'upperArm', 'forearm', 'head']

/**
 * The body's measures from a table, not a scale: each length is a cited fraction of the stature (joint-centre rows for bones, surface rows for widths), the
 * head and limbs follow the age by declared estimates, the trunk takes the remainder so the stack closes on the stature, and `build` moves girths and mass only.
 */
export const bodyMeasuresOf = ({ stature, sex, age, build = 1 }: BodyMeasuresInput): BodyMeasures => {
  if (!Number.isFinite(stature) || stature <= 0) throw new RangeError(`stature ${String(stature)} must be a positive number of metres`)
  if (!Number.isFinite(age) || age < 0) throw new RangeError(`age ${String(age)} must be a non-negative number of years`)
  if (!Number.isFinite(build) || build <= 0) throw new RangeError(`build ${String(build)} must be a finite positive number`)
  const H = stature
  const at = (series: { readonly values: readonly (number | null)[] }, adult: number): number =>
    lerpKeys(estimates.age.keys, series.values.map((v) => v ?? adult), age)
  const isAdult = age >= 18
  const female = sex === 'female'
  const leg = isAdult ? 1 : at(estimates.age.legFactor, 1)
  const arm = isAdult ? 1 : at(estimates.age.armFactor, 1)
  const headHeight = (isAdult ? cited('headHeight', 'surface', 'S1', sex) : at(estimates.age.headHeight, 0)) * H
  const headAboveJoint = headHeight * (1 - estimates.fractions.headJointBelowVertex.value)
  const neck = (female ? estimates.fractions.neck.female : estimates.fractions.neck.male) * H
  const limb = (id: string, factor: number): number => cited(id, 'joint-centre', 'S3', 'male') * (female ? femaleRatio(id) : 1) * factor * H
  const ankleHeight = cited('ankleHeight', 'surface', 'S4', sex) * H
  const shank = limb('shank', leg)
  const thigh = limb('thigh', leg)
  const upperArm = limb('upperArm', arm)
  const forearm = limb('forearm', arm)
  const hipHeight = ankleHeight + shank + thigh
  const cervicaleHeight = H - headAboveJoint - neck
  const trunk = cervicaleHeight - hipHeight
  const biacromial = cited('biacromialBreadth', 'surface', 'S4', sex) * H
  const bitrochanteric = cited('hipBreadth', 'surface', 'S4', sex) * H
  const headJointHeight = H - headAboveJoint
  // adult index: ANSUR II mean mass over mean stature squared (S4: 85.5 kg at 1.756 m, 67.8 kg at 1.628 m)
  const adultBmi = female ? 67.8 / 1.628 ** 2 : 85.5 / 1.756 ** 2
  const massBmi = isAdult ? adultBmi : lerpKeys(estimates.age.keys, estimates.age.bmi.values.map((v) => v ?? adultBmi), age)
  const mass = massBmi * H * H * build ** estimates.buildMassExponent.value
  const girthTable = female ? estimates.girths.female : estimates.girths.male
  const girths = {} as Record<GirthId, number>
  for (const id of GIRTHS) girths[id] = girthTable[id] * H * build
  const segments = {} as Record<SegmentId, SegmentInertia>
  for (const id of SEGMENT_IDS) {
    const row = inertiaRow(id, sex, INERTIA_LANDMARK[id])
    segments[id] = { mass: row.massFraction * mass, comFraction: row.comFraction, comFrom: row.comLandmark }
  }
  const estimated = ['neck', 'headJointHeight', 'hipJointSpacing', 'eyeHeight', 'girths', 'headBreadth', 'headDepth']
  if (!isAdult) estimated.push('headHeight', 'shank', 'thigh', 'upperArm', 'forearm', 'mass')
  return {
    stature: H,
    sex,
    age,
    build,
    ankleHeight,
    shank,
    thigh,
    trunk,
    neck,
    headAboveJoint,
    upperArm,
    forearm,
    handLength: cited('hand', 'surface', 'S4', sex) * H,
    footLength: cited('footLength', 'surface', 'S4', sex) * H,
    biacromial,
    bideltoid: cited('shoulderBreadth', 'surface', 'S4', sex) * H,
    bitrochanteric,
    hipJointSpacing: bitrochanteric * estimates.fractions.hipJointSpacing.value,
    headHeight,
    headBreadth: headHeight * estimates.fractions.headBreadthOfHeadHeight.value,
    headDepth: headHeight * estimates.fractions.headDepthOfHeadHeight.value,
    hipHeight,
    cervicaleHeight,
    shoulderHeight: cited('shoulderHeight', 'surface', 'S4', sex) * H,
    headJointHeight,
    eyeHeight: H - headHeight * estimates.fractions.eyeBelowVertexOfHeadHeight.value,
    girths,
    mass,
    segments,
    estimated,
  }
}

/** The stature the stacked segments give: ankle height, shank, thigh, trunk, neck, head above its joint. */
export const stackedStature = (m: BodyMeasures): number => m.ankleHeight + m.shank + m.thigh + m.trunk + m.neck + m.headAboveJoint
