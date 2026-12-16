import { ANTHROPOMETRY_REFERENCE } from '../body/anthropometry'
import estimates from './estimates.json'
import { monotone } from './monotone'

export type Sex = 'male' | 'female'
export type SegmentId = 'head' | 'trunk' | 'upperArm' | 'forearm' | 'hand' | 'thigh' | 'shank' | 'foot'
export const SEGMENT_IDS: readonly SegmentId[] = ['head', 'trunk', 'upperArm', 'forearm', 'hand', 'thigh', 'shank', 'foot']
export type GirthId = 'neck' | 'chest' | 'waist' | 'hip' | 'thigh' | 'calf' | 'upperArm' | 'forearm' | 'head'
/** The strength step of the people catalogue (fraco, medio, forte): muscle on shoulders, chest, arm, thigh and calf, never a bone length. */
export type Muscularity = 'weak' | 'medium' | 'strong'
export const MUSCULARITIES: readonly Muscularity[] = ['weak', 'medium', 'strong']
/**
 * Where the fat of a body above the normal class goes: `android` (apple) on the abdomen and trunk, `gynoid` (pear) on the hips and thighs (Vague 1956, Am J Clin Nutr 4:20-34; the
 * WHO 2008 expert consultation on waist circumference and waist-hip ratio sets abdominal obesity at a WHR of 0.90 men, 0.85 women). The measures read the type as data: the relative
 * response to the BMI (each measure's ANSUR II class curve over its normal class) of the sex whose tendency the type is, the men's for android and the women's for gynoid. Default: the
 * body's own sex, the typical tendency, which the same survey shows: at the obese class centre the waist over the buttock girth is 0.97 in men and 0.89 in women (anthropometry.json byBmi).
 */
export type FatDistribution = 'android' | 'gynoid'
export const FAT_DISTRIBUTIONS: readonly FatDistribution[] = ['android', 'gynoid']
/**
 * How the body stands in its rest pose: 'reference' with the feet together (the anatomy plate's stance: the legs brought in until the first pair of the knees, calves, ankles or
 * feet meets, the soft inner thighs pressed), 'natural' the quiet stance of people standing (the heel centres `heelSpacing` apart, McIlroy and Maki 1997).
 */
export type Stance = 'reference' | 'natural'
export const STANCES: readonly Stance[] = ['reference', 'natural']
const FAT_SEX: Readonly<Record<FatDistribution, 'male' | 'female'>> = { android: 'male', gynoid: 'female' }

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
  /** Where fat above the normal class goes (default: android for a man, gynoid for a woman, `FatDistribution`). */
  readonly fatDistribution?: FatDistribution
  /** The rest stance (default 'natural' until the lower trunk's skin is fitted to the feet together: boneco/silhueta/LEIA.md, rodada 6; `Stance`). */
  readonly stance?: Stance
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
  /** Torso levels and the neck: the depth in front of and behind the spine line (the z of the spine joints), `front + back = depth`. A skin reads the surface at z = +front and z = -back there. */
  readonly front?: number
  readonly back?: number
  /** The sourced caliper breadth of the level (chest, waist, hips): bone and tissue between the caliper's arms, which does not include the soft tissue the girth goes around. `breadth` is the surface breadth solved from the girth, never less than this. */
  readonly caliperBreadth?: number
}
export type TorsoLevelId = 'neckBase' | 'shoulders' | 'chest' | 'underbust' | 'waist' | 'iliacCrest' | 'hips'
export const TORSO_LEVEL_IDS: readonly TorsoLevelId[] = ['neckBase', 'shoulders', 'chest', 'underbust', 'waist', 'iliacCrest', 'hips']
/** A torso level: `height` is the level above the floor. `shoulders` is the acromion level (breadth = biacromial, bone), `chest` the nipple line, `underbust` the lower ribs, `hips` the trochanters. */
export type TorsoSection = Cross & {
  readonly front: number
  readonly back: number
  readonly height: number
  /** Only the `neckBase`: the neck base is inclined, its back at `height` (cervicale, C7) and its front at `frontHeight` (suprasternale, the sternal notch), lower. */
  readonly frontHeight?: number
}
export type LimbId = 'upperArm' | 'forearm' | 'thigh' | 'shank'
export const LIMB_IDS: readonly LimbId[] = ['upperArm', 'forearm', 'thigh', 'shank']
/** Stations of a limb from its proximal joint: `proximal` just past that joint (shoulder end, below the elbow, crotch, below the knee), `mid`, `distal` just before the next joint (the shank `mid` is the calf). */
export type LimbStationId = 'proximal' | 'mid' | 'distal'
export const LIMB_STATION_IDS: readonly LimbStationId[] = ['proximal', 'mid', 'distal']
/**
 * `at` is the station's position along the joint-centre to joint-centre length, from the proximal joint (0 to 1). `medial` (the thigh at the crotch and the upper arm) is how far the
 * section centre lies toward the midline from the line of the joint centres, in metres, across the body (x), negative when it lies outside it: the two thighs meet at the midline there,
 * and the upper arm's soft tissue lies lateral of the line from the humeral head to the elbow (`upperArmLateralOf`).
 */
export type LimbSection = Cross & { readonly at: number; readonly medial?: number }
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

/** What stands on the front of the chest wall: two breasts (an adult woman), two pectorals (an adult man), nothing (anyone under 18). */
export type ChestForm = 'breasts' | 'pectorals' | 'flat'
/**
 * The front of the chest over the wall of the ribs, one side (the other mirrored), metres. A mound centred on the nipple at the `chest` level: `projection` in front of the wall
 * there, reaching `halfBase` across the body and `below` and `above` the nipple line. Distances across the body are along the skin, as the sources measure them; heights are
 * vertical. The `chest` section's depth is the depth to the mound's apex (the calliper's front touches it), so the wall under it is the rest.
 */
export type ChestFront = {
  readonly form: ChestForm
  /** Nipple (bust point) to the midline along the skin: half the nipple span. */
  readonly nippleToMidline: number
  /** How far the apex stands in front of the chest wall at the nipple line; 0 when flat. */
  readonly projection: number
  /** From the nipple out to the mound's edge, along the skin: half the breast's base, or the pectoral out to the anterior axillary line. */
  readonly halfBase: number
  /** The inframammary fold (or the pectoral's lower border) under the nipple line, vertical; a woman's `underbust` level is at the fold. */
  readonly below: number
  /** The mound's top above the nipple line, vertical: up to the clavicle at the sternal notch (the upper pole of a breast, the pectoral). */
  readonly above: number
  /** The half-height over which the mound's lower edge turns into the wall: the fold's soft crease, the pectoral's rounded border; 0 when flat. */
  readonly softness: number
  /** How far the midline lies behind the apex at the nipple line: the bare wall of the intermammary midlineDepth (the whole projection), or the sternal groove between two pectorals. */
  readonly midlineDepth: number
}

/** Everything the skin draws a body from, one side (the left is the right mirrored). Metres. */
/**
 * The face's profile by sex and age (K16S below 19 years, the adult rows over 18; angles AM08, throat T20, eye G22 and L09; `anthropometry.json` body): lengths in metres
 * at the body's stature, angles in degrees.
 */
export type FaceProfile = {
  /** Subnasale to gnathion (the lower face). */
  readonly lowerHeight: number
  /** Subnasale to stomion. */
  readonly upperLip: number
  /** Stomion to sublabiale; the chin (sublabiale to gnathion) is the lower face less the two lips. */
  readonly lowerLip: number
  /** The red of the lips: labiale superius to stomion, stomion to labiale inferius. */
  readonly upperVermilion: number
  readonly lowerVermilion: number
  /** Subnasale to pronasale (the tip's protrusion) and nasion to pronasale (the bridge). */
  readonly noseProtrusion: number
  readonly noseBridge: number
  /** Glabella-nasion-dorsum, columella-subnasale-upper lip, lower lip-sublabiale-pogonion: a child takes the adult woman's, going to its own sex's over puberty (`facePuberty`). */
  readonly angles: { readonly nasofrontal: number; readonly nasolabial: number; readonly mentolabial: number }
  /** How far the lips' fronts stand in front of the subnasale-soft pogonion line (Legan and Burstone 1980): the same for every body. */
  readonly lipProtrusion: { readonly upper: number; readonly lower: number }
  /** How far the thyroid cartilage's prominence stands out of the throat (0 under puberty and for a woman: hers is the reference throat) and the height of its lamina. */
  readonly thyroid: { readonly prominence: number; readonly height: number; readonly angle: number }
  /** The eyeball's radius (half the axial length, by age) and the eye centre's drop under the nasion. */
  readonly eyeRadius: number
  readonly pupilBelowNasion: number
}

export type BodySections = {
  readonly torso: Readonly<Record<TorsoLevelId, TorsoSection>>
  readonly chestFront: ChestFront
  /** `front` and `back` are the depths of the neck in front of and behind the spine line (the cervical vertebrae lie in its front half); the section is an ellipse, the nape is round. */
  readonly neck: Cross & { readonly front: number; readonly back: number }
  /** `length` is front-back (glabella to the back of the head), `height` vertex to chin. */
  readonly head: {
    readonly breadth: number
    readonly length: number
    readonly height: number
    /** The occiput (back of the skull) lies this far behind the skull-base joint (a share of `length`); the face ahead of the joint is `length` less this. */
    readonly behindJoint: number
    /** The tragion's height under the vertex (ANSUR II tragion-top of head, as a share of the head height). */
    readonly tragionBelowVertex: number
    /** Face measures for the skin: bizygomatic and mandibular breadth, nasion-gnathion height, tragion depths of the lower, middle and upper face, nose breadth and length (nasion-subnasale), mouth width, interpupillary; then the face's profile (`FaceProfile`). */
    readonly face: { readonly bizygomatic: number; readonly mandibular: number; readonly height: number; readonly lowerDepth: number; readonly midDepth: number; readonly upperDepth: number; readonly bitragion: number; readonly noseBreadth: number; readonly noseLength: number; readonly mouthWidth: number; readonly interpupillary: number } & FaceProfile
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
  readonly foot: {
    readonly length: number
    readonly breadth: number
    readonly heelHeight: number
    readonly instepHeight: number
    /** How far the foot reaches medial of the ankle centre (the medial malleolus): a foot section broader than twice this lies lateral of the ankle by the rest. */
    readonly medialReach: number
  }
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
  readonly fatDistribution: FatDistribution
  readonly stance: Stance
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
  /** Floor to the crotch (surface, cited for adults): the thigh sections meet here and the sourced thigh girth is taken here. */
  readonly crotchHeight: number
  /** Height of the gluteal fold (the furrow under the buttock at its lowest, surface): a share of the crotch height by sex (`estimates.fractions.glutealFoldOfCrotchHeight`, Hsiao 2003). */
  readonly glutealFoldHeight: number
  readonly cervicaleHeight: number
  /** Floor to the acromion (surface, cited): the trunk's shoulder level, not the joint. */
  readonly shoulderHeight: number
  /**
   * Floor to the glenohumeral rotation centre (the humeral head's centre), under the acromion's skin by `shoulderJointBelowAcromionOf` (measured, BP3D): the arm hangs from here.
   */
  readonly shoulderJointHeight: number
  /** Height of the atlanto-occipital joint (base of the skull, behind the jaw). */
  readonly headJointHeight: number
  readonly eyeHeight: number
  /** Distance between the shoulder joint centres (humeral heads): under the acromia and inside the deltoids, so `bideltoid` is never less than this plus the upper arm breadth just under the joint. */
  readonly shoulderJointSpacing: number
  /** Height of the sternal notch (suprasternale): the front of the neck base, `neckBaseDrop` under the cervicale. */
  readonly suprasternaleHeight: number
  /** Front neck length: menton (chin) height, stature less head height, down to the suprasternale. */
  readonly frontNeck: number
  /** Degrees the arms hang away from the body in the frontal plane in the reference pose: the smallest angle at which the whole arm, hand included, rests against the trunk and thigh pressing into the soft tissue by the declared share at most (0 for a body whose arms already do). */
  readonly armRestAbduction: number
  /** The deepest the resting arm (upper arm, forearm or hand) presses into the trunk or thigh at that angle, in metres: at most the declared share of the soft tissue of the two sides there. */
  readonly armRestPress: number
  /** Degrees each leg is abducted at the hip in the reference pose (negative: the feet closer than the hips): the angle that takes the ankles from the hip joint spacing to the sourced natural stance width (the heel centres 17 cm apart), within the declared cap. */
  readonly legRestAbduction: number
  /** The girth of one station of `sections` each (neck, chest, waist, hips, thigh at the gluteal furrow (the sourced one, before the crotch fits it under the hips), calf, upper arm mid, forearm below the elbow, head at breadth x length). */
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

/**
 * How far the glenohumeral rotation centre lies under the acromion's skin (metres) for an upper arm of `upperArm` between the joint centres: measured on BodyParts3D
 * (`anthropometry.json` body.armSections, BP3D) as a share of its humerus, so it scales with the arm and grows with it in the child. About 4 cm on the medium man.
 */
export const shoulderJointBelowAcromionOf = (upperArm: number): number => body.armSections.jointBelowAcromionOfUpperArm * upperArm
/**
 * How far the upper arm's section centre lies LATERAL of the joint line at a share `at` of the upper arm, as a share of the section's breadth: half the lateral less the medial skin
 * distance over their sum, measured on BodyParts3D (`anthropometry.json` body.armSections). The deltoid wraps the humerus laterally while medially, under the axilla, the shaft has
 * only the coracobrachialis and the short head of the biceps, and the shaft itself lies lateral of the line from the humeral head (medial) to the elbow.
 */
export const upperArmLateralOf = (at: number): number => {
  const { t, lateral, medial } = body.armSections
  return lerpKeys(t, t.map((_, k) => (lateral[k]! - medial[k]!) / (2 * (lateral[k]! + medial[k]!))), at)
}
/**
 * The share of the thigh (hip joint to knee) the crotch lies under the hip joint: the cited adult crotch (the sourced thigh girth is taken there, ANSUR, at the gluteal furrow); a child
 * keeps the adult share of its sex (no sourced crotch height of a child), the legs straight (the rest abduction is a few degrees: its cosine moves the crotch by less than a millimetre).
 */
const crotchAtOf = (sex: Sex): number => {
  const ratio = (id: string): number => (sex === 'female' ? femaleRatio(id) : 1)
  const thighLength = cited('thigh', 'joint-centre', 'S3', 'male') * ratio('thigh')
  return (cited('ankleHeight', 'surface', 'S4', sex) + cited('shank', 'joint-centre', 'S3', 'male') * ratio('shank') + thighLength - cited('crotchHeight', 'surface', 'A2', sex)) / thighLength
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
const normalBmiOf = (sex: Sex): number => body.bmi.classCentres[sex][1]!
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
/** The nodes and weights of the Gauss-Legendre rule of `order` points on [-1, 1] (Newton on the Legendre polynomial, Golub-Welsch values to 1e-15). */
const gaussLegendre = (order: number): { readonly nodes: Float64Array; readonly weights: Float64Array } => {
  const nodes = new Float64Array(order)
  const weights = new Float64Array(order)
  for (let i = 0; i < order; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (order + 0.5))
    let slope = 1
    for (let k = 0; k < 100; k++) {
      let p1 = 1
      let p2 = 0
      for (let j = 1; j <= order; j++) {
        const p3 = p2
        p2 = p1
        p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j
      }
      slope = (order * (z * p1 - p2)) / (z * z - 1)
      const step = p1 / slope
      z -= step
      if (Math.abs(step) < 1e-15) break
    }
    nodes[i] = z
    weights[i] = 2 / ((1 - z * z) * slope * slope)
  }
  return { nodes, weights }
}
/** 12 points: under 1e-8 of the perimeter for every exponent of `SHAPE_RANGE` and aspect 0.3 to 3 (the 64-step polyline it replaced was 3e-5 short and five times the work). */
const OCTANT_RULE = gaussLegendre(12)
/** Arc length of the superellipse of semi-axes a (along x) and b from (0, b) to the diagonal point: the integral of sqrt(1 + y'^2) over x, whose slope stays below 1 there, so the integrand is smooth. */
const octantArc = (a: number, b: number, n: number): number => {
  const half = (a * 2 ** (-1 / n)) / 2
  let length = 0
  for (let i = 0; i < OCTANT_RULE.nodes.length; i++) {
    const u = (half * (OCTANT_RULE.nodes[i]! + 1)) / a
    const slope = (b / a) * u ** (n - 1) * (1 - u ** n) ** (1 / n - 1)
    length += OCTANT_RULE.weights[i]! * Math.sqrt(1 + slope * slope)
  }
  return length * half
}
/** Perimeter of the superellipse of this breadth, depth and exponent (2 = ellipse, large = rectangle). */
export const superellipsePerimeter = (breadth: number, depth: number, shape: number): number =>
  shape === 2 ? ellipseGirth(breadth, depth) : 4 * (octantArc(breadth / 2, depth / 2, shape) + octantArc(depth / 2, breadth / 2, shape))
/** The exponent range of a section shape: 2 is the ellipse, 4 a rounded box (a torso is not a rectangle: what is beyond it is soft tissue in the breadth, not corners). */
export const SHAPE_RANGE = { min: 2, max: 4 } as const
/** Perimeter of a torso section: the front half (z > 0) is half the superellipse of this breadth, twice the `front` depth and the section's exponent; the back half the same with the `back` depth. */
export const torsoPerimeter = (breadth: number, front: number, back: number, shape: number): number =>
  0.5 * superellipsePerimeter(breadth, 2 * front, shape) + 0.5 * superellipsePerimeter(breadth, 2 * back, shape)
/** Where the bisections stop: 1e-12 on a length (metres) and on the exponent, so two bodies with the same sourced girth get the same section to the precision the guards compare (1e-12). */
const SOLVE_TOLERANCE = 1e-12
/** The exponent in the range whose perimeter is the sourced girth (the end of the range when the girth is out of reach). */
const solveShape = (perimeterAt: (shape: number) => number, girth: number): number => {
  if (girth <= perimeterAt(SHAPE_RANGE.min)) return SHAPE_RANGE.min
  if (girth >= perimeterAt(SHAPE_RANGE.max)) return SHAPE_RANGE.max
  let lo: number = SHAPE_RANGE.min
  let hi: number = SHAPE_RANGE.max
  for (let i = 0; i < 60 && hi - lo > SOLVE_TOLERANCE; i++) {
    const mid = (lo + hi) / 2
    if (perimeterAt(mid) < girth) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
/** The breadth that gives the girth at this exponent (the girth grows with the breadth). */
const solveBreadth = (perimeterOf: (breadth: number) => number, depth: number, girth: number): number => {
  let lo = depth * 0.05
  let hi = depth * 20
  for (let i = 0; i < 80 && hi - lo > SOLVE_TOLERANCE; i++) {
    const mid = (lo + hi) / 2
    if (perimeterOf(mid) < girth) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
/** A torso section from its breadth, depth and shape with `backShare` of the depth behind the spine line. */
const torsoCross = (breadth: number, depth: number, shape: number, backShare: number): Cross & { readonly front: number; readonly back: number } => {
  const back = depth * backShare
  const front = depth - back
  return { breadth, depth, front, back, shape, girth: torsoPerimeter(breadth, front, back, shape) }
}
/** A level with the sourced caliper breadth, depth and girth: the exponent in range at the caliper breadth, then (when the girth is beyond the boxiest shape) the surface breadth that closes the perimeter on the girth; never narrower than the caliper. */
const solveSection = (caliper: number, depth: number, girth: number, backShare: number): Cross & { readonly front: number; readonly back: number } => {
  const back = depth * backShare
  const front = depth - back
  const shape = solveShape((n) => torsoPerimeter(caliper, front, back, n), girth)
  const breadth = girth > torsoPerimeter(caliper, front, back, shape) ? solveBreadth((b) => torsoPerimeter(b, front, back, shape), depth, girth) : caliper
  return { ...torsoCross(breadth, depth, shape, backShare), caliperBreadth: caliper }
}
/** The depth that gives the girth at this breadth and exponent (the girth grows with the depth). */
const solveDepth = (breadth: number, girth: number, shape: number): number => {
  let lo = breadth * 0.05
  let hi = breadth * 20
  for (let i = 0; i < 80 && hi - lo > SOLVE_TOLERANCE; i++) {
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
  /** A station no survey reads: its girth and aspect on the line (the shape-preserving curve through two points) between these two stations of the same limb, at its place along it. */
  readonly between?: readonly [string, string]
  readonly ratio?: Readonly<Record<Sex, readonly number[]>>
  readonly depthOf?: string
  readonly depthRatio?: Readonly<Record<Sex, number>>
  readonly exponentOf?: string
  /** The soft tissue over a bone breadth per side, by the adult-equivalent BMI (held at the ends): the sourced breadth is then the calliper's, pressed to the bone, and the skin is that plus twice this. */
  readonly skinTissue?: {
    readonly bmi: readonly number[]
    readonly female: readonly number[]
    readonly male: readonly number[]
    /** The tissue of the young over the adult's: a skinfold of the site by age (sex rows), over its last value. */
    readonly growth: { readonly ages: readonly number[]; readonly female: readonly number[]; readonly male: readonly number[] }
  }
}
const stationSpecs = sectionTable.stations as unknown as Readonly<Record<string, StationSpec>>
/** Where a limb station (`limb.station`) lies along its limb from the proximal joint, as a share of the joint-centre length (the thigh's proximal one at the crotch). */
const stationAtOf = (id: string, sex: Sex): number => {
  const [limb, station] = id.split('.') as [string, string]
  const at = (sectionTable.limbStationAt as unknown as Readonly<Record<string, Readonly<Record<string, number | string>>>>)[limb]![station]!
  return typeof at === 'number' ? at : crotchAtOf(sex)
}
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
/** The BMI of an ADULT of this sex at this build: the normal-class centre at build 1, mass proportional to build to the exponent. */
export const bmiOfBuild = (build: number, sex: Sex): number => normalBmiOf(sex) * build ** estimates.buildMassExponent.value
/** The adult build whose BMI is `bmi` (the inverse of `bmiOfBuild`). */
export const buildOfBmi = (bmi: number, sex: Sex): number => (bmi / normalBmiOf(sex)) ** (1 / estimates.buildMassExponent.value)
/** The lowest BMI the measures take for the sex: the lowest of the sourced records (a build under it is held there). */
export const bmiFloorOf = (sex: Sex): number => body.bmi.floor[sex]
const CHILD_BMI = body.child.bmi
const ADULT_AGE = 18
/** The BMI the people of the sex and age have in the sourced tables: the child chart (P5, P50, P95) up to 12 years, going toward the adult normal class (P5 and P95 the class limits 18.5 and 30) at 18. */
export const bmiRangeOf = (sex: Sex, age: number): { readonly p5: number; readonly p50: number; readonly p95: number } => {
  if (age >= ADULT_AGE) return { p5: 18.5, p50: normalBmiOf(sex), p95: 30 }
  const t = clamp01((age - 12) / (ADULT_AGE - 12))
  const at = (series: readonly number[], adult: number): number => {
    const child = lerpKeys(CHILD_BMI.ages, series, age)
    return age <= 12 ? child : lerp(series[series.length - 1]!, adult, t)
  }
  return { p5: at(CHILD_BMI.p5, 18.5), p50: at(CHILD_BMI.p50, normalBmiOf(sex)), p95: at(CHILD_BMI.p95, 30) }
}
/** The age (years) of a child of this stature: the survey stature of 4, 8 and 12 years (CDC P50), held at 2 and 12 beyond. The people catalogue gives its children a stature and no age. */
export const childAgeOfStature = (stature: number): number => lerpKeys(body.child.statureM.map((mm) => mm / 1000), body.child.ages, stature)
/** What the `build` of the people catalogue is for the median body of the age: 1 for an adult, the declared child value (`sections.child.buildMedian`) up to 12 years, going to 1 at 18. */
export const buildMedianOf = (age: number): number => lerp(sectionTable.child.buildMedian, 1, clamp01((age - 12) / (ADULT_AGE - 12)))
/** The BMI of a body: an adult's is the normal-class centre times the build squared; a child's is the median of its age times (build / the child's median build) squared. Held between the lowest sourced BMI (adult) or the P5 and P95 of the age (child). */
export const bmiOfBody = (sex: Sex, age: number, build: number): number => {
  const range = bmiRangeOf(sex, age)
  const bmi = range.p50 * (build / buildMedianOf(age)) ** estimates.buildMassExponent.value
  return age >= ADULT_AGE ? Math.max(bmiFloorOf(sex), bmi) : Math.min(range.p95, Math.max(range.p5, bmi))
}
/** Relative response of a measure to the BMI: its class curve (the four class means, linear between the class centres and past the ends) over the normal class; 1 for a bone site or a measure with no class table. */
const fatResponse = (key: string, sex: Sex, bmi: number): number => {
  if (BONE_KEYS.has(key)) return 1
  const follows = (sectionTable.fatFollows as unknown as Readonly<Record<string, string>>)[key] ?? key
  const by = body.adult[follows]?.[sex].byBmi
  if (!by) return 1
  const c = body.bmi.classCentres[sex]
  const x = Math.max(body.bmi.floor[sex], bmi)
  const i = x <= c[1]! ? 0 : x <= c[2]! ? 1 : 2
  const at = by[i]! + ((by[i + 1]! - by[i]!) * (x - c[i]!)) / (c[i + 1]! - c[i]!)
  return at / by[1]!
}
const FACE_YOUNG: ReadonlySet<string> = new Set(Object.keys(body.face.values))
/**
 * A face measure of the young (under 18) in millimetres at the reference stature of its age: the K16S bands of its sex, each carried from the band's own mean stature to the
 * reference stature at the band's age by the head exponent, then by age to the adult row at 18.
 */
const youngFace = (key: string, sex: Sex, age: number): number => {
  const ages = body.face.ages[sex]
  const exponent = sectionTable.headScale.exponent
  const values = body.face.values[key]![sex].map(([mean = 0], i) => mean * (referenceStatureMm(sex, ages[i]!) / body.face.statureMm[sex][i]!) ** exponent)
  return lerpKeys([...ages, ADULT_AGE], [...values, normalOf(key, sex)], age)
}
/** `bmi` is the adult-equivalent BMI the class curves are read at (a child's is the normal-class BMI times its fatness over the median child of its age). */
type Who = { readonly sex: Sex; readonly age: number; readonly stature: number; readonly bmi: number; readonly muscleStep: number; /** The sex whose class curves give the fat response (`FatDistribution`). */ readonly fatSex: Sex }
/** A sourced measure of this body in metres: the normal-class value of its sex (child table below 12, the two blended to 18), scaled by stature, moved by fat along the class curve and by muscle. */
const measureOf = (key: string, who: Who): number => {
  const { sex, age } = who
  const w = age >= 18 ? 1 : age <= 12 ? 0 : (age - 12) / 6
  const adult = normalOf(key, sex)
  const normal = FACE_YOUNG.has(key) ? (age >= ADULT_AGE ? adult : youngFace(key, sex, age)) : w >= 1 ? adult : w <= 0 ? childBase(key, sex, age) : lerp(childBase(key, sex, 12), adult, w)
  const like = (sectionTable.muscleLike as unknown as Readonly<Record<string, string>>)[key] ?? key
  const ratio = body.muscle[sex][like] ?? 1
  const muscle = 1 + (ratio - 1) * who.muscleStep * clamp01((age - 12) / 6)
  const stature = (who.stature * 1000) / referenceStatureMm(sex, age)
  const grown = HEAD_KEYS.has(key) ? stature ** sectionTable.headScale.exponent : stature
  return (normal * grown * fatResponse(key, who.fatSex, who.bmi) * muscle) / 1000
}

type RestLimb = { readonly along: number; readonly x: number; readonly soft: number }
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
 * The angle (degrees, from minus to plus the declared cap) each leg stands at in the frontal plane, positive away from the midline: the one that takes the ankles from the hip joint
 * spacing to the natural stance width. Quiet standing puts the heel centres `heelSpacing` apart (17 cm, McIlroy and Maki 1997, n = 262, see `estimates.json`) and the legs run
 * straight from the hip to the ankle, so sin(angle) = (heel spacing - hip joint spacing) / 2 over the leg length. It is never the angle at which the sections touch: thighs that do
 * not fit side by side are pressed (the thigh squeeze in `bodyMeasuresOf`), the sources give legs about vertical and a body that asks for more than the cap contradicts them.
 */
const legRestAbductionOf = (m: { readonly hipJointSpacing: number; readonly heelSpacing: number; readonly thigh: number; readonly shank: number }): number => {
  const cap = estimates.sections.legRest.maxAbductionDeg
  const degrees = (Math.asin(Math.max(-1, Math.min(1, (m.heelSpacing - m.hipJointSpacing) / 2 / (m.thigh + m.shank)))) * 180) / Math.PI
  return Math.max(-cap, Math.min(cap, degrees))
}

/**
 * The smallest angle (degrees, from 0 to the declared cap) the arm must hang away from the body in the frontal plane to REST against the trunk and the thigh along its whole length,
 * hand included: a relaxed arm touches and presses into the soft tissue, it keeps no gap. The lateral profile of the body is the armpit (at the cited axilla height, the chest breadth
 * times `axillaOfChest`), the torso levels from the chest down to the hips, then the thigh stations of the abducted leg; at every height the arm reaches (sampled every centimetre) the
 * inner edge of the arm section, in the horizontal plane, may lie inside that profile by `tissue` of the soft tissue of the two sides there (a side's soft tissue is its half
 * breadth less its bone, see `estimates.json`). The arm is straight, from the shoulder joint, its sections the upper arm stations then the forearm ones; the hand hangs straight
 * down from the wrist (palm thickness to the finger roots, finger breadth to the tip).
 */
const armRestAbductionOf = (m: {
  readonly shoulderHeight: number
  readonly axillaHeight: number
  readonly shoulderHalfSpacing: number
  readonly hipJointSpacing: number
  readonly hipHeight: number
  readonly upperArm: number
  readonly forearm: number
  readonly thigh: number
  readonly handLength: number
  readonly legRestAbduction: number
  readonly sections: BodySections
}): { readonly angle: number; readonly press: number } => {
  const { maxAbductionDeg, tissue, boneShaftOfEnd, axillaOfChest, handSoftShare } = estimates.sections.armRest
  const s = m.sections
  const wrist = m.upperArm + m.forearm
  const boneAt = (from: number, to: number, at: number): number => boneShaftOfEnd * lerp(from, to, at)
  const armStation = (along: number, section: LimbSection, from: number, to: number): RestLimb => {
    const x = extentsOf('upperArm', section).x
    // the soft tissue of its medial side, the one that rests on the trunk: from the measured medial skin (its share of the breadth) to the shaft's medial face (the shaft lies
    // lateral of the joint line, `anthropometry.json` body.armSections.shaftLateral)
    const shaft = lerpKeys(body.armSections.t, body.armSections.shaftLateral, section.at) * m.upperArm
    return { along, x, soft: Math.max(0, x * (0.5 - upperArmLateralOf(section.at)) + shaft - boneAt(from, to, section.at) / 2) }
  }
  const stations: RestLimb[] = [
    ...LIMB_STATION_IDS.map((st) => armStation(s.upperArm[st].at * m.upperArm, s.upperArm[st], s.joints.shoulder, s.joints.elbow)),
    ...LIMB_STATION_IDS.map((st) => {
      const x = extentsOf('forearm', s.forearm[st]).x
      return { along: m.upperArm + s.forearm[st].at * m.forearm, x, soft: Math.max(0, (x - boneAt(s.joints.elbow, s.joints.wrist, s.forearm[st].at)) / 2) }
    }),
  ]
  const keys = stations.map((st) => st.along)
  const widths = stations.map((st) => st.x)
  const softs = stations.map((st) => st.soft)
  const leg = (m.legRestAbduction * Math.PI) / 180
  const softOfTrunk = (level: TorsoSection, scale = 1): number => (level.caliperBreadth === undefined ? 0 : Math.max(0, (level.breadth - level.caliperBreadth) / 2) * scale)
  // lateral profile, height to the half breadth of the body there and the soft tissue of that side
  const profile = [
    { y: m.axillaHeight, x: (s.torso.chest.breadth * axillaOfChest) / 2, soft: softOfTrunk(s.torso.chest, axillaOfChest) },
    ...(['chest', 'underbust', 'waist', 'iliacCrest', 'hips'] as const).map((id) => ({ y: s.torso[id].height, x: s.torso[id].breadth / 2, soft: softOfTrunk(s.torso[id]) })),
    ...LIMB_STATION_IDS.map((st) => {
      const along = s.thigh[st].at * m.thigh
      const half = extentsOf('thigh', s.thigh[st]).x / (2 * Math.cos(leg))
      return { y: m.hipHeight - along * Math.cos(leg), x: m.hipJointSpacing / 2 - (s.thigh[st].medial ?? 0) + along * Math.sin(leg) + half, soft: Math.max(0, half - (boneShaftOfEnd * s.joints.hip) / 2) }
    }),
  ].sort((a, b) => b.y - a.y)
  const profileKeys = profile.map((p) => -p.y)
  const profileHalf = profile.map((p) => p.x)
  const profileSoft = profile.map((p) => p.soft)
  // the trunk is drawn through its levels by this interpolation (the mannequin's `torsoBreadth`), so the arm rests on the outline as drawn, not on the chords between the levels
  const halfAt = monotone(profileKeys, profileHalf)
  const top = profile[0]!.y
  const palm = extentsOf('hand', { breadth: s.hand.breadth, depth: s.hand.thickness }).x
  const palmEnd = estimates.fractions.metacarpalAtOfHand.value * m.handLength
  /** The deepest the arm presses into the body at this angle (metres, negative: a gap) and the deepest it may there by the soft tissue of the two sides. */
  const pressAt = (degrees: number): { readonly pressed: number; readonly violation: number } => {
    const theta = (degrees * Math.PI) / 180
    let pressed = -Infinity
    let violation = -Infinity
    const note = (x: number, y: number, halfWidth: number, armSoft: number): void => {
      if (y > top) return
      const press = halfAt(-y) - (x - halfWidth)
      pressed = Math.max(pressed, press)
      violation = Math.max(violation, press - tissue * (armSoft + lerpKeys(profileKeys, profileSoft, -y)))
    }
    for (let along = 0; along <= wrist; along += 0.01) {
      // the section's inner edge, square to the tilted arm (wider across by the cosine): the upper arm's lies its measured medial share of the breadth from the joint line
      // (`upperArmLateralOf`, the mannequin draws it so), the forearm's half its breadth
      const halfWidth = extentAlong(keys, widths, along) * (along <= m.upperArm ? 0.5 - upperArmLateralOf(along / m.upperArm) : 0.5) / Math.cos(theta)
      note(m.shoulderHalfSpacing + along * Math.sin(theta), m.shoulderHeight - along * Math.cos(theta), halfWidth, extentAlong(keys, softs, along))
    }
    // the hand hangs straight down from the wrist (the fingers bend in the sagittal plane: see `skeleton.ts`): the palm thickness to the finger roots, a finger breadth beyond
    const wristX = m.shoulderHalfSpacing + wrist * Math.sin(theta)
    const wristY = m.shoulderHeight - wrist * Math.cos(theta)
    for (let down = 0; down <= m.handLength; down += 0.01) {
      const halfWidth = (down <= palmEnd ? palm : s.hand.fingerBreadth) / 2
      note(wristX, wristY - down, halfWidth, halfWidth * handSoftShare)
    }
    return { pressed, violation }
  }
  const angle = smallestAngle(maxAbductionDeg, (degrees) => pressAt(degrees).violation <= 0)
  return { angle, press: Math.max(0, pressAt(angle).pressed) }
}


/** The crotch section pressed to a breadth: the girth stays, the depth takes the rest. */
const crotchAt = (breadth: number, section: Cross): Cross => ({ breadth, depth: solveDepth(breadth, section.girth, section.shape), girth: section.girth, shape: section.shape })

/**
 * The body's measures from a table, not a scale: each length is a cited fraction of the stature (joint-centre rows for bones, surface rows for widths), the
 * head and limbs follow the age by declared estimates, the trunk takes the remainder so the stack closes on the stature, and `build` moves girths and mass only.
 */
const LIMB_JOINTS: Readonly<Record<LimbId, readonly [JointSizeId, JointSizeId]>> = { upperArm: ['shoulder', 'elbow'], forearm: ['elbow', 'wrist'], thigh: ['hip', 'knee'], shank: ['knee', 'ankle'] }
/**
 * The soft tissue of one side of a limb, metres: the least, over its stations, of the half breadth across the body less the half breadth of the bone there (`armRest.boneShaftOfEnd`
 * of the joint breadths it lies between, the same reading the resting arm uses).
 */
export const limbSoftTissueOf = (measures: Pick<BodyMeasures, 'sections'>, limb: LimbId): number => {
  const s = measures.sections
  const [from, to] = LIMB_JOINTS[limb]
  const { boneShaftOfEnd } = estimates.sections.armRest
  return Math.min(...LIMB_STATION_IDS.map((st) => Math.max(0, (extentsOf(limb, s[limb][st]).x - boneShaftOfEnd * lerp(s.joints[from], s.joints[to], s[limb][st].at)) / 2)))
}
/**
 * How deep two limbs of a body may press into each other where they touch, metres: `armRest.tissue` (the share a light touch gives) of the soft tissue of the two (`limbSoftTissueOf`).
 * The legs of a standing body against each other, an arm against a leg: any pose that goes deeper puts one limb through the other.
 */
export const limbContactPressOf = (measures: Pick<BodyMeasures, 'sections'>, a: LimbId, b: LimbId): number => estimates.sections.armRest.tissue * (limbSoftTissueOf(measures, a) + limbSoftTissueOf(measures, b))

export const bodyMeasuresOf = ({ stature, sex, age, build: requestedBuild, muscularity = 'medium', fatDistribution = sex === 'male' ? 'android' : 'gynoid', stance = 'natural' }: BodyMeasuresInput): BodyMeasures => {
  const build = requestedBuild ?? buildMedianOf(age)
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
  const crotchAtOfThigh = crotchAtOf(sex)
  const crotchHeight = isAdult ? cited('crotchHeight', 'surface', 'A2', sex) * H : ankleHeight + shank + thigh * (1 - crotchAtOfThigh)
  const upperArm = limb('upperArm', arm)
  const forearm = limb('forearm', arm)
  const cervicaleHeight = H - headAboveJoint - neck
  const S = sectionTable
  if (!STANCES.includes(stance)) throw new RangeError(`stance ${String(stance)} must be one of ${STANCES.join(', ')}`)
  if (!FAT_DISTRIBUTIONS.includes(fatDistribution)) throw new RangeError(`fatDistribution ${String(fatDistribution)} must be one of ${FAT_DISTRIBUTIONS.join(', ')}`)
  if (!(muscularity in S.muscularity)) throw new RangeError(`muscularity ${String(muscularity)} must be one of ${MUSCULARITIES.join(', ')}`)
  const bmi = bmiOfBody(sex, age, build)
  const normalBmi = normalBmiOf(sex)
  const muscleStep = S.muscularity[muscularity]
  // the class curves are read at the adult-equivalent BMI: the normal-class BMI times the fatness over the median body of the age (the BMI itself for an adult)
  const who: Who = { sex, age, stature: H, bmi: (normalBmi * bmi) / bmiRangeOf(sex, age).p50, muscleStep, fatSex: FAT_SEX[fatDistribution] }
  // bone sites: the normal-class build and no muscle, whatever the body
  const bone: Who = { ...who, bmi: normalBmi, muscleStep: 0 }
  const v = (key: string): number => measureOf(key, who)
  const biacromial = measureOf('biacromial', bone)
  const hipJointSpacing = measureOf('hipBreadth', bone) * estimates.fractions.hipJointSpacing.value
  const headJointHeight = H - headAboveJoint
  // mass follows fat and muscle: the BMI of the body (adult: the normal class of the sex at build 1, child: the chart of the age) over the stature squared, times the sourced extra mass of a strong body (muscle) in the same step as the muscle
  const mass = bmi * H * H * (1 + (body.muscle.massOfBmi[sex] - 1) * muscleStep * clamp01((age - 12) / 6))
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
    const backShare = (S.spine.backOfDepth as Readonly<Record<string, number>>)[id.replace('torso.', '')] ?? 0.5
    const torso = id.startsWith('torso.')
    const split = (cross: Cross): Cross => ({ ...cross, front: cross.depth * (1 - backShare), back: cross.depth * backShare })
    if (spec.between) {
      const [a, b] = spec.between.map(stationOf) as [Cross, Cross]
      const [atA, atB] = spec.between.map((s) => stationAtOf(s, sex)) as [number, number]
      const t = (stationAtOf(id, sex) - atA) / (atB - atA)
      const aspect = lerp(a.depth / a.breadth, b.depth / b.breadth, t)
      const breadth = lerp(a.girth, b.girth, t) / superellipsePerimeter(1, aspect, 2)
      out = crossOf(breadth, breadth * aspect, 2)
    } else if (spec.of) {
      const base = stationOf(spec.of)
      const [rb, rd] = sideOf(spec.ratio!) as readonly [number, number]
      out = torso ? torsoCross(base.breadth * rb, base.depth * rd, base.shape, backShare) : crossOf(base.breadth * rb, base.depth * rd, base.shape)
    } else if (spec.exponentOf) {
      // the depth is the declared one: it never exceeds the sourced breadth (a pelvis is broader than deep)
      const caliper = v(spec.breadth!)
      const grown = (g: NonNullable<StationSpec['skinTissue']>['growth']): number => lerpKeys(g.ages, g[sex], age) / g[sex][g[sex].length - 1]!
      const tissue = spec.skinTissue ? lerpKeys(spec.skinTissue.bmi, spec.skinTissue[sex], who.bmi) * grown(spec.skinTissue.growth) : 0
      const breadth = caliper + 2 * tissue
      out = torsoCross(breadth, Math.min(breadth, stationOf(spec.depthOf!).depth * sideOf(spec.depthRatio!)), stationOf(spec.exponentOf).shape, backShare)
      if (spec.skinTissue) out = { ...out, caliperBreadth: caliper }
    } else if (spec.breadth && spec.depth && spec.girth) {
      out = solveSection(v(spec.breadth), v(spec.depth), v(spec.girth), backShare)
    } else if (spec.breadth && spec.girth) {
      // the malleoli are the widest part of the ankle: the section is at least the sourced bone breadth wide (the declared aspect of the girth gives the estimate it must not undercut), and the sourced girth gives the depth at that breadth
      const girth = v(spec.girth)
      const breadth = Math.max(v(spec.breadth), girth / superellipsePerimeter(1, sideOf(spec.aspect!), 2))
      out = crossOf(breadth, solveDepth(breadth, girth, 2), 2)
    } else if (spec.girth) {
      const aspect = sideOf(spec.aspect!)
      const relaxed = (S.relaxed as unknown as Readonly<Record<string, number>>)[spec.girth] ?? 1
      const breadth = (v(spec.girth) * relaxed) / superellipsePerimeter(1, aspect, 2)
      out = crossOf(breadth, breadth * aspect, 2)
    } else {
      const breadth = v(spec.breadth!)
      out = crossOf(breadth, breadth * sideOf(spec.aspect!), 2)
    }
    if (torso && out.front === undefined) out = split(out)
    memo.set(id, out)
    return out
  }
  const limbOf = (id: LimbId): Record<LimbStationId, LimbSection> => {
    const out = {} as Record<LimbStationId, LimbSection>
    for (const st of LIMB_STATION_IDS) {
      out[st] = { ...stationOf(`${id}.${st}`), at: stationAtOf(`${id}.${st}`, sex) }
    }
    return out
  }
  const upperArmSections = limbOf('upperArm')
  const forearmSections = limbOf('forearm')
  const shankSections = limbOf('shank')
  const thighSections = limbOf('thigh')
  // the thighs meet at the midline at the crotch, side by side inside the hips: the sourced hip breadth is the widest breadth of the lower trunk standing, the thighs at the gluteal
  // furrow included (two touching thigh sections of the sourced girth span the sourced buttock girth). The breadth stops at the half hips breadth less the leg clearance (the two
  // thighs side by side fill the hips, pressed together: contact, or the clearance by BMI), the rest of the girth goes into depth up to the lower trunk's depth just above the crotch
  // (`crotchDepthOfHips`: the girth there is what fits, the sourced girth is the free thigh's below the buttock), and the section's inner edge is the clearance off the midline. It is not
  // held to the hip joint spacing: the femoral shaft at the crotch lies about 4 cm lateral to the femoral head (offset 38-42 mm, Diagnostics 2023, anatomia/fonte-vao-coxas.md section 3
  // and recommendation 3), so the section's centre is not on the line of the heads, and a broad thigh's centre lies outside the hip joint (a negative `medial`)
  const crotch = thighSections.proximal
  const { clearanceByBmi, crotchDepthOfHips } = estimates.sections.legRest
  // the gap between the inner thigh and the midline, per side: the thin class's (0.010 m at BMI 18.5) falling to skin contact (0.001 m) at BMI 22, held at the ends of the sourced range (estimates.json, `clearanceByBmi`)
  const [thinBmi, contactBmi] = clearanceByBmi.bmi
  const [thinClearance, contactClearance] = clearanceByBmi.clearance
  const clearance = contactClearance! + (thinClearance! - contactClearance!) * clamp01((contactBmi! - who.bmi) / (contactBmi! - thinBmi!))
  // natural: the legs stand at the angle the quiet stance gives (the heel centres `heelSpacing` apart), whatever the sections. Reference (the feet together): the legs come in
  // until the first of the hard or nearly hard pairs meets, skin to skin (the contact clearance, two skins): the knees (the knee station's section, at least the femoral condyles), the
  // calves and the shank's ends, the ankles (at least the malleoli) and the feet (flat on the floor under the ankle, as broad as the foot at the ball). Whichever meets first sets
  // the stance; nothing is tuned. The soft inner thighs above the knee are not a stop: they are pressed, as in the natural stance. Either way the thighs are fitted to the stance,
  // never the stance to them
  const kneeBone = (sideOf(S.joints) as Readonly<Record<string, number>>).knee! * 0.01 * scale
  const stops = [
    { depth: thighSections.distal.at * thigh, half: Math.max(thighSections.distal.breadth, kneeBone) / 2 },
    ...LIMB_STATION_IDS.map((st) => ({ depth: thigh + shankSections[st].at * shank, half: Math.max(shankSections[st].breadth, st === 'proximal' ? kneeBone : 0) / 2 })),
    { depth: thigh + shank, half: Math.max(shankSections.distal.breadth, measureOf('bimalleolar', bone)) / 2 },
    // the foot reaches in no further than the medial malleolus (`foot.medialReach`): the forefoot's breadth lies lateral of the ankle
    { depth: thigh + shank, half: Math.min(measureOf('footBreadth', bone), measureOf('bimalleolar', bone)) / 2 },
  ]
  // the thighs fitted at a stance angle: the crotch under the hips, then every station beside the other leg
  const freeThigh = { ...thighSections }
  const fitThighs = (abduction: number): Record<LimbStationId, LimbSection> => {
    const sin = Math.sin((abduction * Math.PI) / 180)
    const cos = Math.cos((abduction * Math.PI) / 180)
    const axis = (along: number): number => hipJointSpacing / 2 + along * sin
    const out = { ...freeThigh }
    const crotchAxis = axis(crotch.at * thigh)
    const crotchBreadth = Math.min(crotch.breadth, stationOf('torso.hips').breadth / 2 - clearance)
    const medial = crotchAxis - clearance - crotchBreadth / 2
    const pressed = crotchBreadth < crotch.breadth ? crotchAt(crotchBreadth, crotch) : crotch
    const crotchDepth = Math.min(pressed.depth, crotchDepthOfHips * stationOf('torso.hips').depth)
    const fitted = crotchDepth < pressed.depth ? { ...pressed, depth: crotchDepth, girth: superellipsePerimeter(crotchBreadth, crotchDepth, pressed.shape) } : pressed
    if (fitted !== crotch || medial !== 0) out.proximal = { ...fitted, at: crotch.at, medial }
    // one rule for the whole zone where the inner thighs press: a thigh section beside the other one lies on its axis (the hip joint spacing apart, the legs at the stance angle) and its
    // inner edge may not pass the midline (`clearance` off it), so its breadth is at most twice the distance of the axis to the midline there (the sections are cut horizontally, over the
    // cosine of the tilt). A pressed section trades breadth for depth at its sourced girth, as the crotch does, and no station is broader than the one above it: tissue pressed out at
    // the crotch does not swell again below it. Before, only the crotch was fitted and the mid thigh (0.9 of the free crotch, wider than the pressed one) crossed the midline
    let ceiling = out.proximal.breadth
    for (const st of ['mid', 'distal'] as const) {
      const free = out[st]
      const limit = Math.min(ceiling, 2 * cos * (axis(free.at * thigh) - clearance))
      if (limit < free.breadth) out[st] = { ...crotchAt(limit, free), at: free.at }
      ceiling = out[st].breadth
    }
    return out
  }
  // the reference stance's angle for a knee of this breadth: the first stop to meet the other leg
  const meetAt = (knee: number): number =>
    Math.max(
      ...[{ depth: thighSections.distal.at * thigh, half: Math.max(knee, kneeBone) / 2 }, ...stops.slice(1)].map(
        (p) => (Math.asin(Math.max(-1, Math.min(1, (p.half + contactClearance! - hipJointSpacing / 2) / p.depth))) * 180) / Math.PI,
      ),
    )
  // the knee the stance meets is the fitted one (pressed under the mid thigh when the soft thighs press), and fitting depends on the angle: the angle where the two agree, between the
  // free knee's (the widest it can be) and the condyles' (the narrowest), by bisection
  let legRestAbduction = legRestAbductionOf({ hipJointSpacing, heelSpacing: estimates.sections.legRest.heelSpacing * scale, thigh, shank })
  if (stance === 'reference') {
    let hi = meetAt(freeThigh.distal.breadth)
    let lo = meetAt(0)
    for (let i = 0; i < 60 && hi - lo > 1e-12; i++) {
      const mid = (lo + hi) / 2
      if (meetAt(fitThighs(mid).distal.breadth) > mid) lo = mid
      else hi = mid
    }
    legRestAbduction = hi
  }
  Object.assign(thighSections, fitThighs(legRestAbduction))
  const stanceSin = Math.sin((legRestAbduction * Math.PI) / 180)
  // the axis of the thigh (hip joint to knee) is this far from the midline at `along` under the hip joint
  const axisAt = (along: number): number => hipJointSpacing / 2 + along * stanceSin
  const stanceCos = Math.cos((legRestAbduction * Math.PI) / 180)
  const headLength = v('headLength')
  const headBreadth = v('headBreadth')
  // the face's profile: the adult woman's angles under puberty, the sex's own over it (estimates sections.facePuberty); the thyroid's prominence, the laminae's front out of the line of their back edges (T20), over the woman's
  const shape = body.faceShape
  const [pubertyFrom = ADULT_AGE, pubertyTo = ADULT_AGE] = S.facePuberty.ages
  const puberty = clamp01((age - pubertyFrom) / (pubertyTo - pubertyFrom))
  const angleOf = (id: 'nasofrontal' | 'nasolabial' | 'mentolabial'): number => lerp(shape.angles[id].female, shape.angles[id][sex], puberty)
  const thyroidOf = (id: 'angle' | 'breadth' | 'height', of: Sex): number => shape.thyroid[id][of][0]!
  const laryngeal = (of: Sex): number => thyroidOf('breadth', of) * Math.cos(((thyroidOf('angle', of) / 2) * Math.PI) / 180)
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
  // the upper arm's soft tissue lies lateral of its joint line by the measured share of its breadth (BP3D: the deltoid laterally, the shaft lateral of the humeral head)
  for (const st of LIMB_STATION_IDS) upperArmSections[st] = { ...upperArmSections[st], medial: -upperArmLateralOf(upperArmSections[st].at) * upperArmSections[st].breadth }
  forearmSections.proximal = wideAlong(forearmSections.proximal, 'depth', boneEnd('elbow'))
  forearmSections.distal = wideAlong(forearmSections.distal, 'breadth', boneEnd('wrist'))
  thighSections.distal = wideAlong(thighSections.distal, 'breadth', boneEnd('knee'))
  // the frontal outline under the hips never widens again: the sourced hip breadth is the widest of the lower body standing ("widest over the trochanters and tissue", ANSUR II
  // hipbreadth), and a thigh tapers from the gluteal furrow to the knee (thighcircumference > lowerthighcircumference). A thigh station centred on its axis stood out of that line: the
  // leg at the stance angle carries the axis out (8 to 9 mm at the mid thigh), so the mid thigh stood 3 to 9 mm wider than the hips and the outline went in under the hips and out again
  // (boneco/silhueta/estacoes.md). The section keeps its sourced girth and its inner edge (the gap between the thighs, never inside the clearance off the midline): its outer edge comes in
  // to the line from the station above it (the furrow, at most the hips) to the knee station, and it is pressed between the two edges (breadth for depth at the same girth, as the crotch
  // is). The thigh narrows along its length, from the gluteal furrow to the knee, as the girths do (thighcircumference, the declared mid-thigh share, lowerthighcircumference): held at
  // the furrow's outline instead, the leg ran vertical from the hips to the mid thigh and the legs read as blocks (boneco/silhueta/LEIA.md, rodada 2). Moving the whole section in instead closed the
  // gap between a thin body's thighs under the crotch and turned its front into the crotch sharper than the sourced radius (g1, thin_f 1.83 cm against 2 cm).
  // Muscle is the exception, by the source: the strong step puts the survey's muscle on the thigh girth (body.muscle thighCirc, x 1.09) and none on the hip breadth, which that proxy
  // group's data could not tell from fat (anthropometry.json body.muscle). The outline holds the section as it is without the muscle; the muscle's share of its half breadth stands out
  // beyond it (the vastus lateralis), so a stronger thigh is broader, never pressed narrower than the medium one.
  // The mid thigh only: the knee's section is at least the bone end's breadth (the femoral condyles, `wideAlong`), which no outline narrows
  {
    const outer = (st: LimbSection): number => axisAt(st.at * thigh) - (st.medial ?? 0) + st.breadth / (2 * stanceCos)
    const { proximal, distal } = thighSections
    const muscle = 1 + ((body.muscle[sex].thighCirc ?? 1) - 1) * muscleStep * clamp01((age - 12) / 6)
    const s = thighSections.mid
    const axis = axisAt(s.at * thigh)
    const half = s.breadth / (2 * stanceCos)
    const cap = Math.min(stationOf('torso.hips').breadth / 2, outer(proximal))
    const limit = lerp(cap, outer(distal), (s.at - proximal.at) / (distal.at - proximal.at)) + half * (1 - 1 / muscle)
    if (axis - (s.medial ?? 0) + half > limit) {
      const inner = Math.max(clearance, axis - (s.medial ?? 0) - half)
      const width = limit - inner
      thighSections.mid = { ...crotchAt(width * stanceCos, s), at: s.at, medial: axis - (limit + inner) / 2 }
    }
  }
  shankSections.proximal = wideAlong(shankSections.proximal, 'breadth', boneEnd('knee'))
  // the hip sits at the height the abducted legs give (cosine of the angle over the straight leg)
  const hipHeight = ankleHeight + (shank + thigh) * Math.cos((legRestAbduction * Math.PI) / 180)
  const trunk = cervicaleHeight - hipHeight
  const spanC7 = cervicaleHeight - hipHeight
  // the neck base is inclined: its front is the sternal notch, which the survey puts this far under C7 (stature fractions, cited)
  const suprasternaleHeight = cervicaleHeight - (cited('cervicaleHeight', 'surface', 'S4', sex) - cited('suprasternaleHeight', 'surface', 'S4', sex)) * H
  // the nipple line by sex, and the inframammary fold under it (a woman's underbust level, whatever her age: a girl's level moves continuously to the woman's)
  const { breast, pectoral } = S.chestFront
  const chestHeight = hipHeight + sideOf(S.levelAtTrunk.chest) * spanC7
  const foldBelow = breast.nippleToFold * breast.foldVerticalOfSurface * scale
  const level = (id: TorsoLevelId): TorsoSection => {
    const height =
      id === 'neckBase' ? cervicaleHeight
      : id === 'shoulders' ? cited('shoulderHeight', 'surface', 'S4', sex) * H
      : id === 'chest' ? chestHeight
      : id === 'underbust' && female ? chestHeight - foldBelow
      : hipHeight + S.levelAtTrunk[id] * spanC7
    const cross = stationOf(`torso.${id}`)
    return { ...cross, front: cross.front!, back: cross.back!, height, ...(id === 'neckBase' ? { frontHeight: suprasternaleHeight } : {}) }
  }
  const torso = {} as Record<TorsoLevelId, TorsoSection>
  for (const id of TORSO_LEVEL_IDS) torso[id] = level(id)
  // the frontal outline of the trunk from the chest to the hips is one shape-preserving curve (the monotone cubic the mannequin draws it with) through the levels that have a sourced SKIN
  // breadth (chest, waist and hips: ANSUR II breadths and girths). The lower ribs (a declared ratio of the chest, no survey reads it) and the iliac crest (the bone calliper) have none:
  // their breadth lies on the line between their two sourced neighbours (chest and waist, waist and hips), so it is between them and the curve through all the levels stays monotone
  // wherever the sourced ones are. Each of them was its own number before, and the outline passed through it: the full bodies went in at the lower ribs (the chest's ratio, which does not
  // take the abdominal fat the waist takes) and at the crest (bone plus the tissue over it, 18 mm narrower than the waist and the hips of the full man), so the side of the trunk zigzagged
  // (boneco/silhueta/estacoes.md). The crest's skin is still never inside its bone and the sourced tissue over it (`skinTissue`): that is a floor, not a station
  // The crest's depth is no survey's either (a declared ratio of the waist's): it lies on the line between the sourced depths of the waist and the hips (ANSUR II waistdepth,
  // buttockdepth), split front and back by the level's declared share. The ratio put a full woman's belly 5 % deeper at the crest than at the waist and deeper than her buttocks, a bulge
  // of its own in front between the two (the crest guard's peak, mannequin-lower-trunk-shading). The lower ribs keep their declared depth: in a woman it is what parts the bust from the
  // belly (the chest depth includes the breast, ANSUR II chestdepth)
  {
    const between = (id: 'iliacCrest' | 'underbust', of: (l: TorsoSection) => number): number => {
      const [below, above] = id === 'iliacCrest' ? [torso.hips, torso.waist] : [torso.waist, torso.chest]
      return lerp(of(below), of(above), (torso[id].height - below.height) / (above.height - below.height))
    }
    for (const id of ['iliacCrest', 'underbust'] as const) {
      const l = torso[id]
      const breadth = Math.max(between(id, (s) => s.breadth), id === 'iliacCrest' ? l.breadth : 0)
      const depth = id === 'iliacCrest' ? Math.min(breadth, between(id, (s) => s.depth)) : l.depth
      const front = id === 'iliacCrest' ? depth * (l.front / l.depth) : l.front
      const back = depth - front
      torso[id] = { ...l, breadth, depth, front, back, girth: torsoPerimeter(breadth, front, back, l.shape) }
    }
  }
  // the front of the chest: the nipple span is a share of the chest girth by sex; a woman's breast base grows with the BMI (held at the sourced range) and its projection with
  // the base; both rise from the clavicle at the sternal notch; a man's pectoral reaches the anterior axillary line; under `fromAge` the chest is flat
  const nippleToMidline = (sideOf(S.chestFront.nippleSpanOfChestCirc) * torso.chest.girth) / 2
  const grown = age >= S.chestFront.fromAge
  const chestFront: ChestFront = (() => {
    if (female) {
      const bmiAt = Math.min(breast.baseBmi[1]!, Math.max(breast.baseBmi[0]!, who.bmi))
      const base = (breast.baseWidth + breast.basePerBmi * (bmiAt - breast.baseAtBmi)) * scale
      // the lower pole is a parabola from the apex to the fold: its depth is the one whose arc over the fold's drop is the sourced skin from the nipple to the fold
      // (arc / drop = (sqrt(1 + k^2) + asinh(k) / k) / 2 with k = 2 depth / drop, which grows with k: bisection), then grown with the base by the BMI
      const ratio = (breast.nippleToFold * scale) / foldBelow
      const arcOf = (k: number): number => (Math.sqrt(1 + k * k) + Math.asinh(k) / k) / 2
      let [lo, hi] = [1e-6, 8]
      for (let i = 0; i < 60; i++) [lo, hi] = arcOf((lo + hi) / 2) > ratio ? [lo, (lo + hi) / 2] : [(lo + hi) / 2, hi]
      const projection = grown ? (((lo + hi) / 2) * foldBelow) / 2 * (base / (breast.baseWidth * scale)) : 0
      return {
        form: grown ? 'breasts' : 'flat',
        nippleToMidline,
        projection,
        halfBase: base / 2,
        below: foldBelow,
        above: suprasternaleHeight - chestHeight,
        softness: grown ? breast.foldSoftness * scale : 0,
        midlineDepth: projection,
      }
    }
    const halfWidth = nippleToMidline / pectoral.spanOfChestWidth
    return {
      form: grown ? 'pectorals' : 'flat',
      nippleToMidline,
      projection: grown ? pectoral.projection * scale : 0,
      halfBase: halfWidth - nippleToMidline,
      below: pectoral.lowerBorderBelowNipple * scale,
      above: suprasternaleHeight - chestHeight,
      softness: grown ? pectoral.borderSoftness * scale : 0,
      midlineDepth: grown ? pectoral.groove * scale : 0,
    }
  })()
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
  // the humeral heads sit under the acromia (never farther apart than the biacromial breadth) and inside the deltoids: the spacing is the bideltoid breadth less what of the upper arm
  // section under the joint lies lateral of the joint (its half breadth and its centre's lateral offset, `medial` negative)
  const shoulderJointSpacing = Math.min(biacromial, bideltoid - upperArmSections.proximal.breadth + 2 * (upperArmSections.proximal.medial ?? 0))
  const shoulderHeight = cited('shoulderHeight', 'surface', 'S4', sex) * H
  const shoulderJointHeight = shoulderHeight - shoulderJointBelowAcromionOf(upperArm)
  const sections: BodySections = {
    torso,
    chestFront,
    neck: { ...stationOf('neck'), front: stationOf('neck').depth * (1 - S.spine.neckBackOfDepth), back: stationOf('neck').depth * S.spine.neckBackOfDepth },
    head: {
      breadth: headBreadth,
      length: headLength,
      height: headHeight,
      behindJoint: headLength * S.spine.headBehindJointOfLength,
      // the cited tragion-top of head as a share of the head height of the source's mean body (the head height a share of the stature, S1), as the head's other heights are
      // shares of it (the skull base, the mastoid tip): the ear stays on the head drawn at any stature and age
      tragionBelowVertex: (headHeight * normalOf('tragionTopOfHead', sex)) / (cited('headHeight', 'surface', 'S1', sex) * body.referenceStatureMm[sex]),
      face: {
        bizygomatic: measureOf('bizygomatic', bone),
        mandibular: measureOf('mandibularBreadth', bone),
        height: measureOf('faceHeight', bone),
        lowerDepth: measureOf('lowerFaceDepth', bone),
        midDepth: measureOf('midFaceDepth', bone),
        upperDepth: measureOf('upperFaceDepth', bone),
        bitragion: measureOf('cranialBaseWidth', bone),
        noseBreadth: measureOf('noseBreadth', bone),
        noseLength: measureOf('noseLength', bone),
        mouthWidth: measureOf('mouthWidth', bone),
        interpupillary: measureOf('interpupillary', bone),
        lowerHeight: measureOf('lowerFaceHeight', bone),
        upperLip: measureOf('upperLipHeight', bone),
        lowerLip: measureOf('lowerLipHeight', bone),
        upperVermilion: measureOf('upperVermilion', bone),
        lowerVermilion: measureOf('lowerVermilion', bone),
        noseProtrusion: measureOf('noseProtrusion', bone),
        noseBridge: measureOf('noseBridgeLength', bone),
        angles: { nasofrontal: angleOf('nasofrontal'), nasolabial: angleOf('nasolabial'), mentolabial: angleOf('mentolabial') },
        thyroid: { prominence: puberty * Math.max(0, laryngeal(sex) - laryngeal('female')) * scale / 1000, height: thyroidOf('height', sex) * scale / 1000, angle: thyroidOf('angle', sex) },
        lipProtrusion: { upper: (shape.lipProtrusion.upper[0] ?? 0) / 1000, lower: (shape.lipProtrusion.lower[0] ?? 0) / 1000 },
        eyeRadius: lerpKeys(shape.eyeAxialLength.ages, shape.eyeAxialLength.mm, age) / 2000,
        pupilBelowNasion: estimates.fractions.pupilBelowNasionOfFaceHeight.value * measureOf('faceHeight', bone),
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
      medialReach: measureOf('bimalleolar', bone) / 2,
    },
    joints,
  }
  const axillaHeight = cited('axillaHeight', 'surface', 'S4', sex) * H
  const armRest = armRestAbductionOf({ shoulderHeight: shoulderJointHeight, axillaHeight, shoulderHalfSpacing: shoulderJointSpacing / 2, hipHeight, hipJointSpacing, upperArm, forearm, thigh, handLength, legRestAbduction, sections })
  const girths: Record<GirthId, number> = {
    neck: sections.neck.girth,
    chest: torso.chest.girth,
    waist: torso.waist.girth,
    hip: torso.hips.girth,
    // the sourced thigh girth, the free thigh's at the gluteal furrow (at the crotch the section keeps only what fits under the hips, `crotchDepthOfHips`)
    thigh: crotch.girth,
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
  const estimated = ['spine', 'armRest', 'neck', 'headJointHeight', 'hipJointSpacing', 'eyeHeight', 'sections.underbust', 'sections.iliacCrest', 'sections.limbAspects', 'sections.chestFront']
  if (!isAdult) estimated.push('crotchHeight', 'headHeight', 'shank', 'thigh', 'upperArm', 'forearm', 'mass')
  return {
    stature: H,
    sex,
    age,
    build,
    muscularity,
    fatDistribution,
    stance,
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
    crotchHeight,
    glutealFoldHeight: crotchHeight * estimates.fractions.glutealFoldOfCrotchHeight[sex],
    cervicaleHeight,
    shoulderHeight,
    shoulderJointHeight,
    headJointHeight,
    // the eye under the nasion, the nasion the sourced face height over the chin
    eyeHeight: H - headHeight + sections.head.face.height - sections.head.face.pupilBelowNasion,
    suprasternaleHeight,
    frontNeck: H - headHeight - suprasternaleHeight,
    shoulderJointSpacing,
    armRestAbduction: armRest.angle,
    armRestPress: armRest.press,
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
