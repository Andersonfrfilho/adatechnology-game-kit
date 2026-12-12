import { ANTHROPOMETRY_REFERENCE } from '../body/anthropometry'
import estimates from './estimates.json'

export type Sex = 'male' | 'female'
export type SegmentId = 'head' | 'trunk' | 'upperArm' | 'forearm' | 'hand' | 'thigh' | 'shank' | 'foot'
export const SEGMENT_IDS: readonly SegmentId[] = ['head', 'trunk', 'upperArm', 'forearm', 'hand', 'thigh', 'shank', 'foot']
export type GirthId = 'neck' | 'chest' | 'waist' | 'hip' | 'thigh' | 'calf' | 'upperArm' | 'forearm' | 'head'
/** The strength step of the people catalogue (fraco, medio, forte): muscle on shoulders, chest, arm, thigh and calf, never a bone length. */
export type Muscularity = 'weak' | 'medium' | 'strong'
export const MUSCULARITIES: readonly Muscularity[] = ['weak', 'medium', 'strong']

export type BodyMeasuresInput = {
  /** Standing stature in metres (vertex height). */
  readonly stature: number
  readonly sex: Sex
  /** Years. 18 and over is an adult (no ageing of proportions after that); under 2 is read as 2. */
  readonly age: number
  /** Lateral build factor (default 1): girths and mass only, never a bone length. */
  readonly build?: number
  /** Muscle (default 'medium'): adds to shoulders, chest, upper arm, thigh and calf; bone lengths and bone-end breadths do not move. */
  readonly muscularity?: Muscularity
}

export type SegmentInertia = {
  /** Mass in kilograms. */
  readonly mass: number
  /** Centre of mass as a fraction of the segment length from `comFrom`. */
  readonly comFraction: number
  readonly comFrom: string
}

/**
 * The cross-section of a body part by a horizontal plane, in metres: breadth is left-right, depth front-back, girth the perimeter of the section's shape. The shape is a
 * superellipse `|2x/breadth|^shape + |2y/depth|^shape = 1`: `shape` 2 is an ellipse, larger is boxier (the limit is the rectangle of the breadth and depth). The torso
 * levels whose caliper breadth, depth and girth are all sourced take the exponent in `SHAPE_RANGE` that makes the perimeter equal the sourced girth (`superellipsePerimeter`), and
 * when even the boxiest allowed shape is short of the girth, the surface breadth grows past the caliper one (`solveSection`); the others are ellipses.
 */
export type Cross = {
  readonly breadth: number
  readonly depth: number
  readonly girth: number
  readonly shape: number
  /** The sourced caliper breadth of the level (chest, waist, hips): bone and tissue between the caliper's arms, which does not include the soft tissue the girth goes around. `breadth` is the surface breadth solved from the girth, never less than this. */
  readonly caliperBreadth?: number
}
export type TorsoLevelId = 'neckBase' | 'shoulders' | 'chest' | 'underbust' | 'waist' | 'iliacCrest' | 'hips'
export const TORSO_LEVEL_IDS: readonly TorsoLevelId[] = ['neckBase', 'shoulders', 'chest', 'underbust', 'waist', 'iliacCrest', 'hips']
/** A torso level: `height` is the level above the floor. `shoulders` is the acromion level (breadth = biacromial, bone), `chest` the nipple line, `underbust` the lower ribs, `hips` the trochanters. */
export type TorsoSection = Cross & {
  readonly height: number
  /** Only the `neckBase`: the neck base is inclined, its back at `height` (cervicale, C7) and its front at `frontHeight` (suprasternale, the sternal notch), lower. */
  readonly frontHeight?: number
}
export type LimbId = 'upperArm' | 'forearm' | 'thigh' | 'shank'
export const LIMB_IDS: readonly LimbId[] = ['upperArm', 'forearm', 'thigh', 'shank']
/** Stations of a limb from its proximal joint: `proximal` just past that joint (shoulder end, below the elbow, crotch, below the knee), `mid`, `distal` just before the next joint (the shank `mid` is the calf). */
export type LimbStationId = 'proximal' | 'mid' | 'distal'
export const LIMB_STATION_IDS: readonly LimbStationId[] = ['proximal', 'mid', 'distal']
/** `at` is the station's position along the joint-centre to joint-centre length, from the proximal joint (0 to 1). */
export type LimbSection = Cross & { readonly at: number }
export type JointSizeId = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'knuckle'
export const JOINT_SIZE_IDS: readonly JointSizeId[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'knuckle']

/**
 * The frame each section's `breadth` and `depth` are expressed in: the segment's own joint frame in the REFERENCE pose (standing, palms to the thighs, looking to +z,
 * left = +x), the axis `breadth` runs along; `depth` runs along the other horizontal axis. Everything is across the body (x) but the forearm and the hand: the table
 * numbers of those (radial-ulnar breadth, palm breadth) were taken in the anatomical position (palms forward, breadth left-right), and the reference pose has the
 * forearm turned a quarter, so their breadth runs front-back (z). `extentsOf` converts a section to the extents along x and z, which is what a skin reads.
 */
export type SectionPart = 'torso' | 'neck' | 'upperArm' | 'forearm' | 'hand' | 'thigh' | 'shank'
export const SECTION_BREADTH_AXIS: Readonly<Record<SectionPart, 'x' | 'z'>> = { torso: 'x', neck: 'x', upperArm: 'x', forearm: 'z', hand: 'z', thigh: 'x', shank: 'x' }
/** Extent of a section along x (across the body) and along z (front-back) in the reference pose; `breadth` and `depth` are those of the part. */
export const extentsOf = (part: SectionPart, section: { readonly breadth: number; readonly depth: number }): { readonly x: number; readonly z: number } =>
  SECTION_BREADTH_AXIS[part] === 'x' ? { x: section.breadth, z: section.depth } : { x: section.depth, z: section.breadth }

/** Everything the skin draws a body from, one side (the left is the right mirrored). Metres. */
export type BodySections = {
  readonly torso: Readonly<Record<TorsoLevelId, TorsoSection>>
  readonly neck: Cross
  /** `length` is front-back (glabella to the back of the head), `height` vertex to chin. */
  readonly head: {
    readonly breadth: number
    readonly length: number
    readonly height: number
    /** Face measures for the skin (not modelled here): bizygomatic and mandibular breadth, nasion-gnathion height, tragion depths of the lower, middle and upper face, nose breadth and length (nasion-subnasale), mouth width, interpupillary. */
    readonly face: { readonly bizygomatic: number; readonly mandibular: number; readonly height: number; readonly lowerDepth: number; readonly midDepth: number; readonly upperDepth: number; readonly noseBreadth: number; readonly noseLength: number; readonly mouthWidth: number; readonly interpupillary: number }
  }
  readonly upperArm: Readonly<Record<LimbStationId, LimbSection>>
  readonly forearm: Readonly<Record<LimbStationId, LimbSection>>
  readonly thigh: Readonly<Record<LimbStationId, LimbSection>>
  readonly shank: Readonly<Record<LimbStationId, LimbSection>>
  /**
   * `breadth` is the metacarpal breadth (the four finger roots plus one knuckle, across the palm), `thickness` the palm thickness. `fingerBreadth` is one finger (the
   * knuckle), `thumbBreadth` the thumb, `fingerSpacing` the distance between two adjacent finger roots (centre to centre; never less than `fingerBreadth`).
   */
  readonly hand: { readonly breadth: number; readonly thickness: number; readonly length: number; readonly fingerBreadth: number; readonly thumbBreadth: number; readonly fingerSpacing: number }
  /** `heelHeight` and `instepHeight` are heights above the floor of the back of the heel and of the top of the instep. */
  readonly foot: { readonly length: number; readonly breadth: number; readonly heelHeight: number; readonly instepHeight: number }
  /** Breadth of the bone ends at each joint (humeral head, epicondyles, styloids, femoral head, malleoli, metacarpal head); never larger than the limb's section there. */
  readonly joints: Readonly<Record<JointSizeId, number>>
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
  readonly muscularity: Muscularity
  // vertical stack, joint centres, floor to vertex
  readonly ankleHeight: number
  readonly shank: number
  readonly thigh: number
  /** Hip joint to C7 (the neck joint). */
  readonly trunk: number
  /** C7 to the head joint (the skull base). */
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
  /** Deltoid to deltoid, with the muscle (and fat): never narrower than `biacromial`. */
  readonly bideltoid: number
  /** Standing hip breadth over the trochanters (surface), with fat and muscle: the `hips` section breadth. */
  readonly bitrochanteric: number
  /** Femoral head to femoral head: bone, the same for every build. */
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
  /** Height of the atlanto-occipital joint (base of the skull, behind the jaw). */
  readonly headJointHeight: number
  readonly eyeHeight: number
  /** Distance between the shoulder joint centres (humeral heads): under the acromia and inside the deltoids, so `bideltoid` is never less than this plus the upper arm breadth just under the joint. */
  readonly shoulderJointSpacing: number
  /** Height of the sternal notch (suprasternale): the front of the neck base, `neckBaseDrop` under the cervicale. */
  readonly suprasternaleHeight: number
  /** Front neck length: menton (chin) height, stature less head height, down to the suprasternale. */
  readonly frontNeck: number
  /** Degrees the arms hang away from the body in the frontal plane in the reference pose: the smallest angle that clears the trunk and thigh along the whole arm, hand included (0 for a body whose arms already do). */
  readonly armRestAbduction: number
  /** Degrees each leg is abducted at the hip in the reference pose: the smallest angle at which the thighs and shanks touch at most and never cross the midline (0 for a body whose legs already do not). */
  readonly legRestAbduction: number
  /** The girth of one station of `sections` each (neck, chest, waist, hips, thigh at the crotch, calf, upper arm mid, forearm below the elbow, head at breadth x length). */
  readonly girths: Readonly<Record<GirthId, number>>
  readonly sections: BodySections
  /** Body mass in kilograms. */
  readonly mass: number
  readonly segments: Readonly<Record<SegmentId, SegmentInertia>>
  /** The measures that rest on a declared estimate (see `estimates.json`), not a cited number. */
  readonly estimated: readonly string[]
}

const { lengths, inertia, body } = ANTHROPOMETRY_REFERENCE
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

const sectionTable = estimates.sections
const NORMAL_BMI = body.bmi.classCentres[1]!
/** Bone breadths: sourced as skeletal sites, they do not move with fat. */
const BONE_KEYS: ReadonlySet<string> = new Set(['biacromial', 'bimalleolar'])
/** Head and face measures: they grow less than the stature (see `headScale` in estimates.json). */
const HEAD_KEYS: ReadonlySet<string> = new Set(sectionTable.headScale.keys)
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** Perimeter of an ellipse of this breadth and depth (Ramanujan). */
const ellipseGirth = (breadth: number, depth: number): number => {
  const a = breadth / 2
  const b = depth / 2
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
}
const OCTANT_STEPS = 64
/** Arc length of the superellipse of semi-axes a (along x) and b from (0, b) to the diagonal point: the slope stays below 1, so a uniform step in x is accurate (under 0.04% up to exponent 60). */
const octantArc = (a: number, b: number, n: number): number => {
  const xEnd = a * 2 ** (-1 / n)
  let px = 0
  let py = b
  let length = 0
  for (let i = 1; i <= OCTANT_STEPS; i++) {
    const x = (xEnd * i) / OCTANT_STEPS
    const y = b * (1 - (x / a) ** n) ** (1 / n)
    length += Math.hypot(x - px, y - py)
    px = x
    py = y
  }
  return length
}
/** Perimeter of the superellipse of this breadth, depth and exponent (2 = ellipse, large = rectangle). */
export const superellipsePerimeter = (breadth: number, depth: number, shape: number): number =>
  shape === 2 ? ellipseGirth(breadth, depth) : 4 * (octantArc(breadth / 2, depth / 2, shape) + octantArc(depth / 2, breadth / 2, shape))
/** The exponent range of a section shape: 2 is the ellipse, 4 a rounded box (a torso is not a rectangle: what is beyond it is soft tissue in the breadth, not corners). */
export const SHAPE_RANGE = { min: 2, max: 4 } as const
/** The exponent in the range whose perimeter is the sourced girth (the end of the range when the girth is out of reach). */
const solveShape = (breadth: number, depth: number, girth: number): number => {
  if (girth <= superellipsePerimeter(breadth, depth, SHAPE_RANGE.min)) return SHAPE_RANGE.min
  if (girth >= superellipsePerimeter(breadth, depth, SHAPE_RANGE.max)) return SHAPE_RANGE.max
  let lo: number = SHAPE_RANGE.min
  let hi: number = SHAPE_RANGE.max
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2
    if (superellipsePerimeter(breadth, depth, mid) < girth) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
/** The breadth that gives the girth at this depth and exponent (the girth grows with the breadth). */
const solveBreadth = (depth: number, girth: number, shape: number): number => {
  let lo = depth * 0.05
  let hi = depth * 20
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (superellipsePerimeter(mid, depth, shape) < girth) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
/** A level with the sourced caliper breadth, depth and girth: the exponent in range at the caliper breadth, then (when the girth is beyond the boxiest shape) the surface breadth that closes the perimeter on the girth; never narrower than the caliper. */
const solveSection = (caliper: number, depth: number, girth: number): Cross => {
  const shape = solveShape(caliper, depth, girth)
  const breadth = girth > superellipsePerimeter(caliper, depth, shape) ? solveBreadth(depth, girth, shape) : caliper
  return { ...crossOf(breadth, depth, shape), caliperBreadth: caliper }
}
/** The depth that gives the girth at this breadth and exponent (the girth grows with the depth). */
const solveDepth = (breadth: number, girth: number, shape: number): number => {
  let lo = breadth * 0.05
  let hi = breadth * 20
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (superellipsePerimeter(breadth, mid, shape) < girth) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
const crossOf = (breadth: number, depth: number, shape: number): Cross => ({ breadth, depth, girth: superellipsePerimeter(breadth, depth, shape), shape })

type StationSpec = {
  readonly breadth?: string
  readonly depth?: string
  readonly girth?: string
  readonly aspect?: Readonly<Record<Sex, number>>
  readonly of?: string
  readonly ratio?: Readonly<Record<Sex, readonly number[]>>
  readonly depthOf?: string
  readonly depthRatio?: Readonly<Record<Sex, number>>
  readonly exponentOf?: string
}
const stationSpecs = sectionTable.stations as unknown as Readonly<Record<string, StationSpec>>
const childAnchor = sectionTable.childAnchor as unknown as Readonly<Record<string, string>>
const MEAN_AGES = body.child.ages

const normalOf = (key: string, sex: Sex): number => {
  const row = body.adult[key]?.[sex]
  if (!row) throw new Error(`anthropometry.json body has no ${key}`)
  return row.normal ?? row.byBmi?.[1] ?? row.p50 ?? row.mean
}
/** The child survey row of a measure with the one value the survey did not read (the 12-year head breadth) continuing the slope of the two before. */
const childRow = (key: string): readonly number[] | undefined => {
  const row = body.child.values[key]
  return row?.map((v, i) => v ?? 2 * row[i - 1]! - row[i - 2]!) as readonly number[] | undefined
}
/** A measure of a child of 12 or under in millimetres at the survey's stature of that age (sexes combined). */
const childBase = (key: string, sex: Sex, age: number): number => {
  const row = childRow(key)
  if (row) return lerpKeys(MEAN_AGES, row, age)
  const anchor = childAnchor[key]
  if (!anchor) throw new Error(`no child row and no anchor for ${key}`)
  const mean = (k: string): number => (normalOf(k, 'male') + normalOf(k, 'female')) / 2
  return (mean(key) * childBase(anchor, sex, age)) / mean(anchor)
}
/** Reference stature in millimetres at the age: the survey stature up to 12, then toward the adult one of the sex at 18. */
const referenceStatureMm = (sex: Sex, age: number): number => {
  const adult = body.referenceStatureMm[sex]
  if (age >= 18) return adult
  const child12 = body.child.statureM[MEAN_AGES.length - 1]!
  return age <= 12 ? lerpKeys(MEAN_AGES, body.child.statureM, age) : lerp(child12, adult, (age - 12) / 6)
}
/** The body's BMI at this build: the normal-class centre at build 1, mass proportional to build to the exponent. */
export const bmiOfBuild = (build: number): number => NORMAL_BMI * build ** estimates.buildMassExponent.value
/** The build whose BMI is `bmi` (the inverse of `bmiOfBuild`). */
export const buildOfBmi = (bmi: number): number => (bmi / NORMAL_BMI) ** (1 / estimates.buildMassExponent.value)
/** Relative response of a measure to the BMI: its class curve (the four class means, linear between the class centres and past the ends) over the normal class; 1 for a bone site or a measure with no class table. */
const fatResponse = (key: string, sex: Sex, bmi: number): number => {
  if (BONE_KEYS.has(key)) return 1
  const follows = (sectionTable.fatFollows as unknown as Readonly<Record<string, string>>)[key] ?? key
  const by = body.adult[follows]?.[sex].byBmi
  if (!by) return 1
  const c = body.bmi.classCentres
  const x = Math.max(body.bmi.floor, bmi)
  const i = x <= c[1]! ? 0 : x <= c[2]! ? 1 : 2
  const at = by[i]! + ((by[i + 1]! - by[i]!) * (x - c[i]!)) / (c[i + 1]! - c[i]!)
  return at / by[1]!
}
type Who = { readonly sex: Sex; readonly age: number; readonly stature: number; readonly bmi: number; readonly muscleStep: number }
/** A sourced measure of this body in metres: the normal-class value of its sex (child table below 12, the two blended to 18), scaled by stature, moved by fat along the class curve and by muscle. */
const measureOf = (key: string, who: Who): number => {
  const { sex, age } = who
  const w = age >= 18 ? 1 : age <= 12 ? 0 : (age - 12) / 6
  const adult = normalOf(key, sex)
  const normal = w >= 1 ? adult : w <= 0 ? childBase(key, sex, age) : lerp(childBase(key, sex, 12), adult, w)
  const like = (sectionTable.muscleLike as unknown as Readonly<Record<string, string>>)[key] ?? key
  const ratio = body.muscle[sex][like] ?? 1
  const muscle = 1 + (ratio - 1) * who.muscleStep * clamp01((age - 12) / 6)
  const stature = (who.stature * 1000) / referenceStatureMm(sex, age)
  const grown = HEAD_KEYS.has(key) ? stature ** sectionTable.headScale.exponent : stature
  return (normal * grown * fatResponse(key, sex, who.bmi) * muscle) / 1000
}

type RestLimb = { readonly along: number; readonly x: number }
/** The x extent of a limb at `along` from its proximal joint, linear between the stations. */
const extentAlong = (keys: readonly number[], values: readonly number[], along: number): number => lerpKeys(keys, values, along)
/** The smallest multiple of 0.05 degrees from 0 to the cap at which `ok` holds (bisection: a larger angle never clears less), the cap when none does. */
const smallestAngle = (cap: number, ok: (degrees: number) => boolean): number => {
  if (ok(0)) return 0
  if (!ok(cap)) return cap
  let lo = 0
  let hi = Math.round(cap / 0.05)
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (ok(mid * 0.05)) hi = mid
    else lo = mid
  }
  return hi * 0.05
}

/**
 * The smallest angle (degrees, from 0 to the declared cap) each leg is abducted at the hip so that the thighs and shanks touch at most and never cross the midline (`clearance` apart): along the
 * leg, at each station, the inner edge of the section (its x extent over the cosine of the tilt) stays on its own side. Legs are straight, sections thigh then shank.
 */
const legRestAbductionOf = (m: { readonly hipJointSpacing: number; readonly thigh: number; readonly shank: number; readonly sections: Pick<BodySections, 'thigh' | 'shank'> }): number => {
  const { maxAbductionDeg, clearance } = estimates.sections.legRest
  const s = m.sections
  const stations: RestLimb[] = [
    ...LIMB_STATION_IDS.map((st) => ({ along: s.thigh[st].at * m.thigh, x: extentsOf('thigh', s.thigh[st]).x })),
    ...LIMB_STATION_IDS.map((st) => ({ along: m.thigh + s.shank[st].at * m.shank, x: extentsOf('shank', s.shank[st]).x })),
  ]
  const apart = (degrees: number): boolean => {
    const theta = (degrees * Math.PI) / 180
    return stations.every((st) => m.hipJointSpacing / 2 + st.along * Math.sin(theta) - st.x / (2 * Math.cos(theta)) >= clearance)
  }
  return smallestAngle(maxAbductionDeg, apart)
}

/**
 * The smallest angle (degrees, from 0 to the declared cap) the arm must hang away from the body in the frontal plane to clear the trunk and the thigh along its WHOLE length,
 * hand included: the lateral profile of the body is the torso levels from the chest down to the hips, then the thigh stations of the abducted leg; at every height the arm
 * reaches (sampled every centimetre) the inner edge of the arm section, in the horizontal plane, is `clearance` outside that profile. The arm is straight, from the shoulder
 * joint, its sections the upper arm stations then the forearm ones; the hand hangs straight down from the wrist (palm thickness to the finger roots, finger breadth to the tip).
 */
const armRestAbductionOf = (m: {
  readonly shoulderHeight: number
  readonly shoulderHalfSpacing: number
  readonly hipJointSpacing: number
  readonly hipHeight: number
  readonly upperArm: number
  readonly forearm: number
  readonly thigh: number
  readonly handLength: number
  readonly legRestAbduction: number
  readonly sections: BodySections
}): number => {
  const { maxAbductionDeg, clearance } = estimates.sections.armRest
  const s = m.sections
  const wrist = m.upperArm + m.forearm
  const stations: RestLimb[] = [
    ...LIMB_STATION_IDS.map((st) => ({ along: s.upperArm[st].at * m.upperArm, x: extentsOf('upperArm', s.upperArm[st]).x })),
    ...LIMB_STATION_IDS.map((st) => ({ along: m.upperArm + s.forearm[st].at * m.forearm, x: extentsOf('forearm', s.forearm[st]).x })),
  ]
  const keys = stations.map((st) => st.along)
  const widths = stations.map((st) => st.x)
  const leg = (m.legRestAbduction * Math.PI) / 180
  // lateral profile, height to the half breadth of the body there: torso levels (chest to hips), then the thigh stations of the abducted leg (outer edge)
  const profile = [
    ...(['chest', 'underbust', 'waist', 'iliacCrest', 'hips'] as const).map((id) => ({ y: s.torso[id].height, x: s.torso[id].breadth / 2 })),
    ...LIMB_STATION_IDS.map((st) => {
      const along = s.thigh[st].at * m.thigh
      return { y: m.hipHeight - along * Math.cos(leg), x: m.hipJointSpacing / 2 + along * Math.sin(leg) + extentsOf('thigh', s.thigh[st]).x / (2 * Math.cos(leg)) }
    }),
  ].sort((a, b) => b.y - a.y)
  const profileKeys = profile.map((p) => -p.y)
  const profileHalf = profile.map((p) => p.x)
  const bodyAt = (y: number): number => lerpKeys(profileKeys, profileHalf, -y)
  const top = profile[0]!.y
  const palm = extentsOf('hand', { breadth: s.hand.breadth, depth: s.hand.thickness }).x
  const palmEnd = estimates.fractions.metacarpalAtOfHand.value * m.handLength
  const clears = (degrees: number): boolean => {
    const theta = (degrees * Math.PI) / 180
    const touches = (x: number, y: number, halfWidth: number): boolean => y <= top && x - halfWidth < bodyAt(y) + clearance
    for (let along = 0; along <= wrist; along += 0.01) {
      if (touches(m.shoulderHalfSpacing + along * Math.sin(theta), m.shoulderHeight - along * Math.cos(theta), extentAlong(keys, widths, along) / (2 * Math.cos(theta)))) return false
    }
    // the hand hangs straight down from the wrist (the fingers bend in the sagittal plane: see `skeleton.ts`): the palm thickness to the finger roots, a finger breadth beyond
    const wristX = m.shoulderHalfSpacing + wrist * Math.sin(theta)
    const wristY = m.shoulderHeight - wrist * Math.cos(theta)
    for (let down = 0; down <= m.handLength; down += 0.01) if (touches(wristX, wristY - down, (down <= palmEnd ? palm : s.hand.fingerBreadth) / 2)) return false
    return true
  }
  return smallestAngle(maxAbductionDeg, clears)
}

/** The crotch section pressed to a breadth: the girth stays, the depth takes the rest. */
const crotchAt = (breadth: number, section: Cross): Cross => ({ breadth, depth: solveDepth(breadth, section.girth, section.shape), girth: section.girth, shape: section.shape })

/**
 * The body's measures from a table, not a scale: each length is a cited fraction of the stature (joint-centre rows for bones, surface rows for widths), the
 * head and limbs follow the age by declared estimates, the trunk takes the remainder so the stack closes on the stature, and `build` moves girths and mass only.
 */
export const bodyMeasuresOf = ({ stature, sex, age, build = 1, muscularity = 'medium' }: BodyMeasuresInput): BodyMeasures => {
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
  const headAboveJoint = headHeight * (1 - estimates.fractions.skullBaseAboveChin.value)
  const neck = (female ? estimates.fractions.neck.female : estimates.fractions.neck.male) * H
  const limb = (id: string, factor: number): number => cited(id, 'joint-centre', 'S3', 'male') * (female ? femaleRatio(id) : 1) * factor * H
  const ankleHeight = cited('ankleHeight', 'surface', 'S4', sex) * H
  const shank = limb('shank', leg)
  const thigh = limb('thigh', leg)
  const upperArm = limb('upperArm', arm)
  const forearm = limb('forearm', arm)
  const cervicaleHeight = H - headAboveJoint - neck
  const S = sectionTable
  if (!(muscularity in S.muscularity)) throw new RangeError(`muscularity ${String(muscularity)} must be one of ${MUSCULARITIES.join(', ')}`)
  const bmi = bmiOfBuild(build)
  const muscleStep = S.muscularity[muscularity]
  const who: Who = { sex, age, stature: H, bmi, muscleStep }
  // bone sites: the normal-class build and no muscle, whatever the body
  const bone: Who = { ...who, bmi: NORMAL_BMI, muscleStep: 0 }
  const v = (key: string): number => measureOf(key, who)
  const biacromial = measureOf('biacromial', bone)
  const hipJointSpacing = measureOf('hipBreadth', bone) * estimates.fractions.hipJointSpacing.value
  const headJointHeight = H - headAboveJoint
  // the mass of an adult is the BMI of the build (the normal-class centre at build 1) over the stature squared; a child keeps the declared index of the age
  const massBmi = isAdult ? NORMAL_BMI : lerpKeys(estimates.age.keys, estimates.age.bmi.values.map((value) => value ?? NORMAL_BMI), age)
  const mass = massBmi * H * H * build ** estimates.buildMassExponent.value
  // the bone ends and the hand thickness are declared at the adult reference stature and scale with the stature, whatever the age
  const scale = (H * 1000) / body.referenceStatureMm[sex]
  const fatStep = build - 1
  const sideOf = <T,>(table: Readonly<Record<Sex, T>>): T => table[sex]
  const memo = new Map<string, Cross>()
  /** One station from the sourced measures its spec names: all three give the exponent; girth or breadth with a declared aspect give an ellipse; `of` and the iliac crest are declared ratios of a sourced station. */
  const stationOf = (id: string): Cross => {
    const known = memo.get(id)
    if (known) return known
    const spec = stationSpecs[id]
    if (!spec) throw new Error(`no station ${id}`)
    let out: Cross
    if (spec.of) {
      const base = stationOf(spec.of)
      const [rb, rd] = sideOf(spec.ratio!) as readonly [number, number]
      out = crossOf(base.breadth * rb, base.depth * rd, base.shape)
    } else if (spec.exponentOf) {
      // the depth is the declared one: it never exceeds the sourced breadth (a pelvis is broader than deep)
      const breadth = v(spec.breadth!)
      out = crossOf(breadth, Math.min(breadth, stationOf(spec.depthOf!).depth * sideOf(spec.depthRatio!)), stationOf(spec.exponentOf).shape)
    } else if (spec.breadth && spec.depth && spec.girth) {
      out = solveSection(v(spec.breadth), v(spec.depth), v(spec.girth))
    } else if (spec.breadth && spec.girth) {
      // the malleoli are the widest part of the ankle: the section is at least the sourced bone breadth wide (the declared aspect of the girth gives the estimate it must not undercut), and the sourced girth gives the depth at that breadth
      const girth = v(spec.girth)
      const breadth = Math.max(v(spec.breadth), girth / superellipsePerimeter(1, sideOf(spec.aspect!), 2))
      out = crossOf(breadth, solveDepth(breadth, girth, 2), 2)
    } else if (spec.girth) {
      const aspect = sideOf(spec.aspect!)
      const breadth = v(spec.girth) / superellipsePerimeter(1, aspect, 2)
      out = crossOf(breadth, breadth * aspect, 2)
    } else {
      const breadth = v(spec.breadth!)
      out = crossOf(breadth, breadth * sideOf(spec.aspect!), 2)
    }
    memo.set(id, out)
    return out
  }
  const limbOf = (id: LimbId): Record<LimbStationId, LimbSection> => {
    const out = {} as Record<LimbStationId, LimbSection>
    for (const st of LIMB_STATION_IDS) out[st] = { ...stationOf(`${id}.${st}`), at: S.limbStationAt[id][st] }
    return out
  }
  const upperArmSections = limbOf('upperArm')
  const forearmSections = limbOf('forearm')
  const shankSections = limbOf('shank')
  const thighSections = limbOf('thigh')
  // thighs press against each other at the crotch: the breadth stops at the spacing of the hip joints and the rest of the girth goes into depth
  const crotch = thighSections.proximal
  if (crotch.breadth > hipJointSpacing) thighSections.proximal = { ...crotchAt(hipJointSpacing, crotch), at: crotch.at }
  const headLength = v('headLength')
  const headBreadth = v('headBreadth')
  const jointTable = sideOf(S.joints) as Readonly<Record<JointSizeId, number>>
  const handLength = cited('hand', 'surface', 'S4', sex) * H
  const handBreadth = v('handBreadth') * (1 + S.handResponse.fat[0]! * fatStep)
  const handThickness = v('handBreadth') * sideOf(S.handThicknessOfBreadth) * (1 + S.handResponse.fat[1]! * fatStep)
  const knuckle = (jointTable.knuckle * 0.01 * scale)
  // the four roots span the metacarpal heads: the breadth less one knuckle, centre to centre, in three steps
  const fingerSpacing = (handBreadth - knuckle) / 3
  // bone ends are bone breadths: declared per sex as a share of the stature, the same for every build and muscle; the limb section beside them is at least that wide along the bone-end axis
  const boneEnd = (id: Exclude<JointSizeId, 'ankle' | 'knuckle'>): number => jointTable[id] * 0.01 * scale
  const wideAlong = (section: LimbSection, axis: 'breadth' | 'depth', width: number): LimbSection => {
    if (section[axis] >= width) return section
    const grown = { ...section, [axis]: width }
    return { ...grown, ...crossOf(grown.breadth, grown.depth, grown.shape), at: section.at }
  }
  // elbow and knee ends run across the body (x); the wrist ends (styloids) run along the forearm breadth axis
  upperArmSections.distal = wideAlong(upperArmSections.distal, 'breadth', boneEnd('elbow'))
  forearmSections.proximal = wideAlong(forearmSections.proximal, 'depth', boneEnd('elbow'))
  forearmSections.distal = wideAlong(forearmSections.distal, 'breadth', boneEnd('wrist'))
  thighSections.distal = wideAlong(thighSections.distal, 'breadth', boneEnd('knee'))
  shankSections.proximal = wideAlong(shankSections.proximal, 'breadth', boneEnd('knee'))
  // the legs stand abducted at the hip as much as the sections need; the hip sits at the height the abducted legs give (cosine of the angle over the straight leg)
  const legRestAbduction = legRestAbductionOf({ hipJointSpacing, thigh, shank, sections: { thigh: thighSections, shank: shankSections } })
  const hipHeight = ankleHeight + (shank + thigh) * Math.cos((legRestAbduction * Math.PI) / 180)
  const trunk = cervicaleHeight - hipHeight
  const spanC7 = cervicaleHeight - hipHeight
  // the neck base is inclined: its front is the sternal notch, which the survey puts this far under C7 (stature fractions, cited)
  const suprasternaleHeight = cervicaleHeight - (cited('cervicaleHeight', 'surface', 'S4', sex) - cited('suprasternaleHeight', 'surface', 'S4', sex)) * H
  const level = (id: TorsoLevelId): TorsoSection => {
    const height = id === 'neckBase' ? cervicaleHeight : id === 'shoulders' ? cited('shoulderHeight', 'surface', 'S4', sex) * H : hipHeight + S.levelAtTrunk[id] * spanC7
    return { ...stationOf(`torso.${id}`), height, ...(id === 'neckBase' ? { frontHeight: suprasternaleHeight } : {}) }
  }
  const torso = {} as Record<TorsoLevelId, TorsoSection>
  for (const id of TORSO_LEVEL_IDS) torso[id] = level(id)
  // a ball joint (shoulder, hip) must fit inside the limb beside it: never larger than the smaller of breadth and depth of the sections there
  const fits = (...sections: readonly Cross[]): number => Math.min(...sections.flatMap((section) => [section.breadth, section.depth]))
  const jointLimit: Readonly<Partial<Record<JointSizeId, number>>> = {
    shoulder: fits(upperArmSections.proximal),
    hip: fits(thighSections.proximal),
    ankle: shankSections.distal.breadth,
    knuckle: Math.min(fingerSpacing, handThickness),
  }
  const joints = {} as Record<JointSizeId, number>
  for (const id of JOINT_SIZE_IDS) joints[id] = Math.min(id === 'ankle' ? measureOf('bimalleolar', bone) : jointTable[id as Exclude<JointSizeId, 'ankle'>] * 0.01 * scale, jointLimit[id] ?? Infinity)
  const bideltoid = Math.max(v('bideltoid'), biacromial)
  // the humeral heads sit under the acromia (never farther apart than the biacromial breadth) and inside the deltoids: the spacing is the bideltoid breadth less the upper arm breadth under the joint (about 2 cm in from the acromion tip on a medium man)
  const shoulderJointSpacing = Math.min(biacromial, bideltoid - upperArmSections.proximal.breadth)
  const shoulderHeight = cited('shoulderHeight', 'surface', 'S4', sex) * H
  const sections: BodySections = {
    torso,
    neck: stationOf('neck'),
    head: {
      breadth: headBreadth,
      length: headLength,
      height: headHeight,
      face: {
        bizygomatic: measureOf('bizygomatic', bone),
        mandibular: measureOf('mandibularBreadth', bone),
        height: measureOf('faceHeight', bone),
        lowerDepth: measureOf('lowerFaceDepth', bone),
        midDepth: measureOf('midFaceDepth', bone),
        upperDepth: measureOf('upperFaceDepth', bone),
        noseBreadth: measureOf('noseBreadth', bone),
        noseLength: measureOf('noseLength', bone),
        mouthWidth: measureOf('mouthWidth', bone),
        interpupillary: measureOf('interpupillary', bone),
      },
    },
    upperArm: upperArmSections,
    forearm: forearmSections,
    thigh: thighSections,
    shank: shankSections,
    hand: { breadth: handBreadth, thickness: handThickness, length: handLength, fingerBreadth: joints.knuckle, thumbBreadth: joints.knuckle * estimates.fractions.thumbBreadthOfKnuckle.value, fingerSpacing },
    foot: {
      length: cited('footLength', 'surface', 'S4', sex) * H,
      breadth: measureOf('footBreadth', bone),
      heelHeight: ankleHeight * S.foot.heelHeightOfAnkleHeight,
      instepHeight: ankleHeight * S.foot.instepHeightOfAnkleHeight,
    },
    joints,
  }
  const armRestAbduction = armRestAbductionOf({ shoulderHeight, shoulderHalfSpacing: shoulderJointSpacing / 2, hipHeight, hipJointSpacing, upperArm, forearm, thigh, handLength, legRestAbduction, sections })
  const girths: Record<GirthId, number> = {
    neck: sections.neck.girth,
    chest: torso.chest.girth,
    waist: torso.waist.girth,
    hip: torso.hips.girth,
    thigh: sections.thigh.proximal.girth,
    calf: sections.shank.mid.girth,
    upperArm: sections.upperArm.mid.girth,
    forearm: sections.forearm.proximal.girth,
    head: v('headCirc'),
  }
  const segments = {} as Record<SegmentId, SegmentInertia>
  for (const id of SEGMENT_IDS) {
    const row = inertiaRow(id, sex, INERTIA_LANDMARK[id])
    segments[id] = { mass: row.massFraction * mass, comFraction: row.comFraction, comFrom: row.comLandmark }
  }
  const estimated = ['neck', 'headJointHeight', 'hipJointSpacing', 'eyeHeight', 'sections.underbust', 'sections.iliacCrest', 'sections.limbAspects']
  if (!isAdult) estimated.push('headHeight', 'shank', 'thigh', 'upperArm', 'forearm', 'mass')
  return {
    stature: H,
    sex,
    age,
    build,
    muscularity,
    ankleHeight,
    shank,
    thigh,
    trunk,
    neck,
    headAboveJoint,
    upperArm,
    forearm,
    handLength,
    footLength: sections.foot.length,
    biacromial,
    // the deltoids cannot be closer than the acromia: below the thinnest sourced class the weak step would take them there
    bideltoid,
    bitrochanteric: torso.hips.breadth,
    hipJointSpacing,
    headHeight,
    headBreadth,
    headDepth: headLength,
    hipHeight,
    cervicaleHeight,
    shoulderHeight,
    headJointHeight,
    eyeHeight: H - headHeight * estimates.fractions.eyeBelowVertexOfHeadHeight.value,
    suprasternaleHeight,
    frontNeck: H - headHeight - suprasternaleHeight,
    shoulderJointSpacing,
    armRestAbduction,
    legRestAbduction,
    girths,
    sections,
    mass,
    segments,
    estimated,
  }
}

/** The stature the stacked segments give: ankle height, shank and thigh (their vertical reach, the legs being abducted), trunk, neck, head above its joint. */
export const stackedStature = (m: BodyMeasures): number => m.ankleHeight + (m.shank + m.thigh) * Math.cos((m.legRestAbduction * Math.PI) / 180) + m.trunk + m.neck + m.headAboveJoint
