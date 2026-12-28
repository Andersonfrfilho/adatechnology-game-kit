import type { BodyMeasures } from '../measures'
import { AIM_KNEEL_BOWED_SPEC, AIM_KNEEL_SEATED_SPEC, AIM_KNEEL_SPEC, AIM_LUNGE_SPEC, AIM_STEP_SPEC, AIM_STOOPED_SPEC } from './aim-kneel'
import { AIM_PRONE_FOURS_SPEC, AIM_PRONE_KNEE_SPEC, AIM_PRONE_PLANK_SPEC, AIM_PRONE_SPEC } from './aim-prone'
import { GROIN_BOW_SPEC, GROIN_KNEEL_SPEC, GROIN_KNEE_SPEC, GROIN_LIFT_SPEC, GROIN_PASS_SPEC, GROIN_SIDE_SPEC, GROIN_TRAIL_SPEC, groinFold, groinStep } from './groin-fall'
import type { GroundPostureId } from './posture-id'
import type { GroundKeySpec } from './solve'
import type { GroundPart } from './volume'

export type { GroundPostureId } from './posture-id'
export { GROUND_SOURCES } from './sources'



type Spec = GroundKeySpec
/** The span the cross-legged hip stays in around the measured mean (Ganokroj 2021, Table 3: flexion 87.7, abduction 28.9), wide enough for every body to seat its feet. */
const CROSS_LEGGED: Readonly<Record<string, readonly [number, number]>> = { 'hipL.flexion': [70, 105], 'hipR.flexion': [70, 105], 'hip.abduction': [20, 40], 'hip.internalRotation': [-62, -40] }
/** The kneeling right shank and foot: the knee bent past 90 so the tucked toes lift the ankle, the toes extended under the foot. */
const KNEELING_R = { 'kneeR.flexion': 110, 'ankleR.dorsiflexion': 10, 'toesR.extension': 60 } as const
const FEET_FLAT: readonly GroundPart[] = ['heelL', 'heelR', 'ballL', 'ballR']
const ON_BALLS: readonly GroundPart[] = ['ballL', 'ballR', 'toesL', 'toesR']

/** The arms reaching forward for balance in a crouch (degrees of shoulder flexion, elbow). */
const armsForward = (shoulder: number, elbow: number): Record<string, number> => ({ 'shoulder.flexion': shoulder, 'elbow.flexion': elbow })

/** A crouch: `hip` the hip flexion, `knee` the knee's, `lean` the pelvis tilted forward; the solver tilts the pelvis and the hips together (the trunk's lean) and the ankles. */
const crouch = (hip: number, knee: number, lean: number, arms: Record<string, number>): readonly Spec[] => {
  const angles = { 'pelvis.flexion': lean, 'hip.flexion': hip, 'knee.flexion': knee, 'lumbar.flexion': 10, ...arms }
  const free = ['pelvis.flexion', 'hip.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z']
  return [
    // heels down: the shank leans forward as far as the ankle lets it
    { angles, free, touch: FEET_FLAT, balance: true },
    // heels up, on the balls of the feet, the toes flat on the floor
    { angles: { ...angles, 'toes.extension': 45 }, free: [...free, 'toes.extension'], touch: ON_BALLS, clear: ['heelL', 'heelR'], balance: true },
  ]
}


/** The same posture with the pelvis turned `turn` degrees further about the sagittal axis (a roll's whole turn is one continuous angle: 360 is standing again). */
const turned = (variants: readonly Spec[], turn: number): readonly Spec[] => variants.map((spec) => ({ ...spec, angles: { ...spec.angles, 'pelvis.flexion': (spec.angles['pelvis.flexion'] ?? 0) + turn } }))
const HANDS: readonly (readonly GroundPart[])[] = [['handL', 'fingersL'], ['handR', 'fingersR']]
/**
 * How far the head stays off the floor at the keys of a roll over the shoulders (metres, declared): a share of the stature, so a child's larger head (in proportion) clears the floor by the same
 * share an adult's does. The head never takes the weight there: the shoulders and the upper back do.
 */
export const ROLL_HEAD_CLEARANCE = 0.03
export const rollHeadClearanceOf = (stature: number): number => ROLL_HEAD_CLEARANCE * stature
/** A roll's tucked body: the chin on the chest (the neck and the head at the end of their ranges: 30 and 15 degrees), the spine rounded, the knees drawn up. */
const TUCKED = { 'lumbar.flexion': 45, 'thoracic.flexion': 34, 'neck.flexion': 30, 'head.flexion': 15 } as const
/**
 * The arms of the log roll (owner, 2026-12-19: "the arms stay rigid overhead"), folded on the chest: each upper arm forward and across, the elbow bent, the hand in front of the other
 * shoulder, the right forearm over the left. Folded and not overhead: arms straight overhead keep the body off its trunk on the way round (measured on the 1.76 m man: on its side it
 * rested on the fingertips alone, the centre of mass 29 cm up, on its face on the toes), so it pivoted on its hands instead of rolling; folded, the arms lie inside the trunk's
 * round section and the body rolls on its back, its flank and upper arm, its chest. Declared angles (found on the 1.76 m man: the upper arms down the flanks, the wrist in front of the
 * sternum, the palm on the other side of the chest, the fingers short of the other shoulder: nothing past the trunk's breadth), inside the ranges.
 */
const ARMS_FOLDED = { 'shoulderL.flexion': 15, 'shoulderR.flexion': 20, 'shoulder.abduction': -5, 'shoulder.internalRotation': 66, 'elbow.flexion': 120, 'forearm.pronation': 74, 'wrist.flexion': -20 } as const
/** The arms at rest beside a body lying on its back: down along the sides, a little out, the palms on the floor. */
const ARMS_AT_SIDES = { 'shoulder.abduction': 12, 'elbow.flexion': 5, 'forearm.pronation': 74 } as const
/** A body lying along the floor with the legs together: the pelvis tipped over 90 degrees (back or front), `twist` turning it about its long axis; the arms folded on the chest, or along the sides at rest. */
const lying = (flexion: number, twist: number, arms: Readonly<Record<string, number>> = ARMS_FOLDED): readonly Spec[] => [
  { angles: { 'pelvis.flexion': flexion, 'pelvis.twist': twist, ...arms, 'ankle.dorsiflexion': -15 }, free: ['root.x', 'root.z'] },
]

/** The axial joints: their lateral flexion and twist turn the body about its long and sagittal axes, so the mirror negates them. */
const AXIAL = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head']
/** A name of a sided joint or part with its side swapped (`hipL.flexion` and `hipR.flexion`, `ballL` and `ballR`); a base or axial name as it is. */
const swapSide = (name: string): string => name.replace(/^([a-z]+[A-Za-z]*?)([LR])(\.|$)/, (_, base: string, side: string, rest: string) => `${base}${side === 'L' ? 'R' : 'L'}${rest}`)
/** Whether an angle turns about the body's long or sagittal axis (the mirror negates it). */
const sideways = (name: string): boolean => {
  const [joint, axis] = name.split('.') as [string, string]
  return AXIAL.includes(joint) && (axis === 'lateralFlexion' || axis === 'twist')
}
/** The mirror of a posture through the body's midplane: left and right swapped, the turns about the long and the sagittal axes the other way. */
const mirrored = (variants: readonly Spec[]): readonly Spec[] =>
  variants.map((spec) => ({
    ...spec,
    angles: Object.fromEntries(Object.entries(spec.angles).map(([name, value]) => [swapSide(name), sideways(name) ? -value : value])),
    ...(spec.free ? { free: spec.free.map(swapSide) } : {}),
    ...(spec.bounds ? { bounds: Object.fromEntries(Object.entries(spec.bounds).map(([name, [low, high]]) => [swapSide(name), sideways(name) ? ([-high, -low] as const) : ([low, high] as const)])) } : {}),
    ...(spec.touch ? { touch: spec.touch.map((entry) => (typeof entry === 'string' ? (swapSide(entry) as GroundPart) : entry.map((part) => swapSide(part) as GroundPart))) } : {}),
    ...(spec.clear ? { clear: spec.clear.map((part) => swapSide(part) as GroundPart) } : {}),
    // the parts held over the floor too: left as they were, the mirror of a step lifted the kneeling foot and set the swinging one on the floor
    ...(spec.place ? { place: spec.place.map((held) => ({ ...held, parts: held.parts.map((part) => swapSide(part) as GroundPart) })) } : {}),
  }))

/**
 * The combat side roll to the right (owner, 2026-12-19): from the guard crouch the body tips over its right foot, goes down onto the back of its right shoulder, rolls across its upper back
 * to the left hip and comes up on its feet facing the way it faced, a turn about the axis it faces along (`pelvis.lateralFlexion`, 0 to -360: negative tips the head to the body's right).
 * The pelvis stays square (no flexion: a flexion with a lateral flexion of a whole turn is one swing about another axis), the lean of the crouch is in the hips and the spine, and the
 * tuck (the knees to the chest, the chin in, the head tilted away from the floor) makes the body round, so the contact runs right foot, right shoulder, upper back, the left side (the left forearm
 * slaps the floor there, as a breakfall's arm does), feet. Declared angles, solved to the floor; a roll is not quasi-static, so no balance until the crouch it ends in.
 */
const SIDE_ROLL_FREE = ['hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'lumbar.flexion', 'root.x', 'root.z']
/** The arms of the roll: the right (the side it goes down on) close along the flank, the forearm forward over the thigh, so the roll goes over the shoulder and not the hand (found on the 1.76 m man: the right arm 16 cm or more off the floor from 60 to 170 degrees of the turn), the left in front of the face. */
const SIDE_ROLL_ARMS = { 'shoulderR.flexion': 20, 'shoulderR.abduction': -20, 'elbowR.flexion': 100, 'shoulderL.flexion': 50, 'shoulderL.abduction': -10, 'elbowL.flexion': 120 } as const
/** The tuck of the roll, the head tilted to the left (away from the floor the right shoulder goes down on). */
const SIDE_TUCK = { 'hip.flexion': 115, 'knee.flexion': 125, 'ankle.dorsiflexion': -10, 'lumbar.flexion': 52, 'thoracic.flexion': 35, 'neck.flexion': 20, 'head.flexion': 14, 'neck.lateralFlexion': 20, ...SIDE_ROLL_ARMS } as const
const sideRoll = (turn: number, tuck: Readonly<Record<string, number>>, touch: readonly (GroundPart | readonly GroundPart[])[], more: Partial<Spec> = {}): readonly Spec[] => [
  { angles: { 'pelvis.lateralFlexion': turn, ...tuck }, free: [...SIDE_ROLL_FREE, ...(more.free ?? [])], touch, ...(more.bounds ? { bounds: more.bounds } : {}) },
]
/** The guard crouch the side roll starts and ends in: the pelvis square, the trunk leaning forward over the feet from the hips and the spine, the hands up in front of the face. */
const guardCrouch = (turn: number): readonly Spec[] => [
  {
    angles: { 'pelvis.lateralFlexion': turn, 'hip.flexion': 75, 'knee.flexion': 85, 'lumbar.flexion': 35, 'thoracic.flexion': 15, 'shoulder.flexion': 45, 'shoulder.abduction': 10, 'elbow.flexion': 115 },
    free: ['hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'lumbar.flexion', 'thoracic.flexion', 'root.x', 'root.z'],
    touch: FEET_FLAT,
    balance: true,
  },
  { angles: { 'pelvis.lateralFlexion': turn, 'hip.flexion': 75, 'knee.flexion': 85, 'lumbar.flexion': 35, 'thoracic.flexion': 15, 'shoulder.flexion': 45, 'shoulder.abduction': 10, 'elbow.flexion': 115, 'toes.extension': 40 },
    free: ['hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'lumbar.flexion', 'thoracic.flexion', 'toes.extension', 'root.x', 'root.z'],
    touch: ON_BALLS,
    clear: ['heelL', 'heelR'],
    balance: true,
  },
]
const SIDE_ROLL_R: Readonly<Record<'drop' | 'shoulder' | 'back' | 'hip' | 'land' | 'crouch' | 'stand', () => readonly Spec[]>> = {
  // tipped over the right foot, the right shoulder going down beside it
  drop: () => sideRoll(-50, { ...SIDE_TUCK, 'pelvis.twist': -15, 'hip.flexion': 118, 'knee.flexion': 132, 'neck.lateralFlexion': 15 }, [['heelR', 'ballR', 'toesR']]),
  // on the back of the right shoulder
  shoulder: () => sideRoll(-110, { ...SIDE_TUCK, 'pelvis.twist': -25 }, [['upperArmR', 'trunk']]),
  // upside down, across the upper back: the turn may go 20 degrees either side of it to put the back down and not the head (a child's head, big for its trunk, reached the floor first)
  back: () => sideRoll(-180, { ...SIDE_TUCK, 'pelvis.twist': -10, 'neck.flexion': 29, 'neck.lateralFlexion': 0 }, [['trunk']], { free: ['pelvis.lateralFlexion'], bounds: { 'pelvis.lateralFlexion': [-200, -160] } }),
  // on the left hip and buttock, the legs coming over
  // the left arm may lift off the floor (a heavy arm reached it before the hip)
  hip: () => sideRoll(-255, { ...SIDE_TUCK, 'pelvis.twist': -20, 'neck.lateralFlexion': -10 }, [['buttockL', 'pelvis', 'thighL']], { free: ['shoulderL.flexion', 'shoulderL.abduction'] }),
  // the left foot landing
  land: () => sideRoll(-330, { ...SIDE_TUCK, 'pelvis.twist': -10, 'hip.flexion': 105, 'knee.flexion': 115, 'neck.lateralFlexion': 0 }, [['heelL', 'ballL', 'toesL']]),
  crouch: () => guardCrouch(-360),
  stand: () => [{ angles: { 'pelvis.lateralFlexion': -360 }, touch: FEET_FLAT, free: ['root.x', 'root.z'] }],
}

/**
 * The knockout (owner, 2026-12-19: "o corpo amolece: os joelhos cedem, sem braços para amortecer, e a cabeça acompanha"): a body laid out has no tone. The knees give where it stands, it sits
 * down hard behind its heels or topples to a side over its feet, and goes the rest of the way flat on its back or on its side; the arms hang and are flung out by the fall (they catch nothing), the head falls with the
 * trunk. Declared angles inside the ranges (no source gives the posture of a body knocked out; the timing is `FALL_MEASURED_KNOCKOUT` of `falls.ts`); the falls are dynamic (no balance).
 */
const ARMS_LIMP = { 'shoulder.flexion': 10, 'shoulder.abduction': 12, 'elbow.flexion': 20 } as const
/** The arms of a limp body going down backwards: nothing holds them up, they trail beside the trunk a little out from it (the fall flings them out, not up). */
const ARMS_TRAILING = { 'shoulder.flexion': -5, 'shoulder.abduction': 30, 'shoulder.internalRotation': -10, 'elbow.flexion': 20 } as const
/** The arms of a body knocked out flat on its back: out from the sides along the floor, the elbows a little bent, the palms up (nothing holds them off the floor). */
const ARMS_ON_FLOOR = { 'shoulder.flexion': -10, 'shoulder.abduction': 45, 'shoulder.internalRotation': -30, 'elbow.flexion': 20 } as const
/**
 * The arms of a body down on its left side: the lower arm thrown forward along the floor (it does not prop the body), the upper one fallen across the front (limp: drawn down by its weight). The
 * lower one drawn up toward the face (`shoulderL.abduction` -15): out toward the floor at 15 it went under the body and held the pelvis 9 cm up, the trunk and the hip off the floor (review, 2026-12-20).
 */
const ARMS_SIDE = { 'shoulderL.flexion': 85, 'shoulderL.abduction': -15, 'elbowL.flexion': 25, 'shoulderR.flexion': 40, 'shoulderR.abduction': -25, 'elbowR.flexion': 30 } as const
/** The knees given way under a body knocked out: the hips and the knees fold, the pelvis tips back, the spine and the neck slump, the head on the chest, the arms hanging. */
const KO_BUCKLE = { 'pelvis.flexion': -8, 'hip.flexion': 30, 'knee.flexion': 55, 'lumbar.flexion': 15, 'thoracic.flexion': 10, 'neck.flexion': 28, 'head.flexion': 10, ...ARMS_LIMP } as const
/**
 * Knocked out to its left, the knee of that side giving first (review, 2026-12-28: toppled whole over its feet, the legs together and long, it fell as a board): the left leg folds
 * under the weight and the right one after it, so the pelvis drops to the left between two feet still where they stood; the trunk slumps and stays behind, the head hangs, the arms hang.
 */
const KO_GIVE: readonly Spec[] = [
  {
    angles: {
      'pelvis.lateralFlexion': 22, 'pelvis.flexion': -5, 'hipL.flexion': 60, 'kneeL.flexion': 100, 'hipR.flexion': 18, 'kneeR.flexion': 28, 'hipR.abduction': 5, 'lumbar.lateralFlexion': -20, 'thoracic.lateralFlexion': -8,
      'lumbar.flexion': 15, 'thoracic.flexion': 12, 'neck.flexion': 28, 'neck.lateralFlexion': -15, ...ARMS_LIMP, 'shoulderL.abduction': 5, 'elbowL.flexion': 50,
    },
    free: ['hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'kneeR.flexion', 'ankleR.dorsiflexion', 'root.x', 'root.z'],
    touch: FEET_FLAT,
  },
]
/**
 * Coming down on its left hip: the left leg folded under it, the right one trailing nearly long; the trunk still over the hip and the head behind it, the upper arm dropped across the belly, the
 * under one folded ahead of the chest (hanging long it reached the floor first and propped the body up). No part takes weight: nothing is solved but where it stands.
 */
const KO_HIP: readonly Spec[] = [
  {
    angles: {
      'pelvis.lateralFlexion': 75, 'pelvis.flexion': -10, 'hipL.flexion': 80, 'kneeL.flexion': 120, 'hipR.flexion': 15, 'kneeR.flexion': 25, 'ankle.dorsiflexion': -10, 'lumbar.lateralFlexion': -20, 'thoracic.lateralFlexion': -15,
      'lumbar.flexion': 20, 'thoracic.flexion': 15, 'neck.flexion': 28, 'neck.lateralFlexion': -30,
      'shoulderL.flexion': 15, 'shoulderL.abduction': -10, 'elbowL.flexion': 120, 'shoulderR.flexion': 0, 'shoulderR.abduction': -20, 'elbowR.flexion': 50,
    },
    free: ['root.x', 'root.z'],
  },
]
/** Lying on its left side (the pelvis tipped over 90 degrees to the left), the knees a little bent, the arms where the fall left them, the head on the floor. */
const koSide = (lateral: number): readonly Spec[] => [
  // the under leg (the left) long, the upper one bent a little across it: with both knees drawn up the body on its side read as a ball, and with the upper one at 35 and 45 still curled. The
  // waist sagging to the floor (`lumbar.lateralFlexion` -10): straight, the shoulder held the hip 7 cm off the floor
  { angles: { 'pelvis.lateralFlexion': lateral, 'lumbar.lateralFlexion': -10, 'hip.flexion': 5, 'knee.flexion': 10, 'hipR.flexion': 25, 'kneeR.flexion': 30, 'ankle.dorsiflexion': -20, 'neck.lateralFlexion': 25, ...ARMS_SIDE }, free: ['root.x', 'root.z'] },
]
/**
 * Knocked out in a crouch, to its left (`knockout_crouched_left`; review, 2026-12-28: a crouched body played the end of the standing fall, so it rose 10 cm and flew 70 cm sideways first): it is low
 * already, so nothing drops far. The left knee gives outward and the pelvis goes down after it over the feet, the back and the neck slumping (the head only goes down); then the left hip is on the
 * floor with the legs still folded and the trunk following; then the shoulder and the head, the knees left half bent where they fell. Declared angles.
 */
const KO_LOW_GIVE: readonly Spec[] = [
  {
    angles: {
      'pelvis.lateralFlexion': 22, 'pelvis.flexion': 0, 'hipL.flexion': 118, 'hipL.abduction': 15, 'kneeL.flexion': 145, 'hipR.flexion': 112, 'hipR.abduction': 5, 'kneeR.flexion': 138, 'ankle.dorsiflexion': 15, 'toes.extension': 30,
      'lumbar.flexion': 25, 'thoracic.flexion': 20, 'neck.flexion': 25, 'neck.lateralFlexion': 5, ...ARMS_LIMP, 'shoulder.flexion': 30, 'elbow.flexion': 40,
    },
    free: ['root.x', 'root.z'],
  },
]
const KO_LOW_HIP: readonly Spec[] = [
  {
    angles: {
      'pelvis.lateralFlexion': 60, 'pelvis.flexion': -5, 'hipL.flexion': 110, 'hipL.abduction': 5, 'kneeL.flexion': 125, 'hipR.flexion': 105, 'hipR.abduction': 5, 'kneeR.flexion': 115, 'ankle.dorsiflexion': -5, 'lumbar.flexion': 25, 'thoracic.flexion': 20,
      'lumbar.lateralFlexion': -15, 'thoracic.lateralFlexion': -10, 'neck.flexion': 28, 'neck.lateralFlexion': 10, 'shoulderL.flexion': 60, 'shoulderL.abduction': -10, 'elbowL.flexion': 100, 'shoulderR.flexion': 30, 'shoulderR.abduction': -20, 'elbowR.flexion': 40,
    },
    free: ['root.x', 'root.z'],
  },
]
const KO_LOW_SIDE: readonly Spec[] = [
  { angles: { 'pelvis.lateralFlexion': 90, 'lumbar.lateralFlexion': -10, 'lumbar.flexion': 10, 'thoracic.flexion': 10, 'hipL.flexion': 60, 'kneeL.flexion': 95, 'hipR.flexion': 70, 'kneeR.flexion': 95, 'ankle.dorsiflexion': -20, 'neck.lateralFlexion': 25, ...ARMS_SIDE }, free: ['root.x', 'root.z'] },
]
/**
 * Down on the left side off a propped hip (`hip_side_l`; `_r` the mirror): both knees a little bent and the thighs still well forward, the arms by the body. The step of the roll after a shove onto the
 * hip: with the under leg long (as `ko_side_l`) the propped hip lifted the pelvis 3 cm over both ends on the way to it; with the thighs swung back to 25 degrees the legs were dragged round over the
 * floor on the way down from the hip (37 cm, a foot 6.9 cm in a frame; 7 cm and under 0.5 cm a frame at 60).
 */
const HIP_SIDE: readonly Spec[] = [
  { angles: { 'pelvis.lateralFlexion': 90, 'hip.flexion': 60, 'knee.flexion': 35, 'ankle.dorsiflexion': -20, 'neck.lateralFlexion': 25, ...ARMS_SIDE, 'shoulderL.flexion': 60, 'elbowL.flexion': 90, 'elbowR.flexion': 60 }, free: ['root.x', 'root.z'] },
]
/**
 * Halfway from a propped hip down onto the side (`hip_roll_l`; `_r` the mirror): the pelvis tipped 55 degrees, the hip and the thigh on the floor, the legs long in front and in a little,
 * the under hand off the floor and drawn in to the chest. Straight from the propped hip to the side the under foot went down into the floor on the way and held the body up on it, the pelvis
 * 15 cm over both ends; with the knees bent the knee did, and with the under hand left out the hand did (7 cm). Declared angles.
 */
const HIP_ROLL: readonly Spec[] = [
  {
    angles: {
      'pelvis.lateralFlexion': 55, 'pelvis.flexion': -15, 'hip.flexion': 105, 'hip.abduction': -15, 'knee.flexion': 35, 'ankle.dorsiflexion': -20, 'lumbar.lateralFlexion': 6, 'neck.lateralFlexion': 18,
      'shoulderL.flexion': 80, 'shoulderL.abduction': 0, 'elbowL.flexion': 60, 'shoulderR.flexion': 30, 'shoulderR.abduction': -10, 'elbowR.flexion': 30,
    },
    free: ['ankle.dorsiflexion', 'root.x', 'root.z'],
    touch: [['buttockL', 'thighL']],
  },
]
const KO_POSTURES = {
  ko_buckle: (): readonly Spec[] => [{ angles: KO_BUCKLE, free: ['ankle.dorsiflexion', 'root.x', 'root.z'], touch: FEET_FLAT }],
  // down on the buttocks behind the heels, the trunk going back, the arms trailing (limp: nothing holds them up)
  ko_seat: (): readonly Spec[] => [
    {
      angles: { 'pelvis.flexion': -40, 'hip.flexion': 70, 'knee.flexion': 90, 'lumbar.flexion': 10, 'neck.flexion': 15, ...ARMS_TRAILING },
      free: ['hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR'],
    },
  ],
  // flat on the back: one knee up a little, the other leg long, the arms out on the floor where the fall flung them (no tone holds them up: the hands lie on the floor), the head turned to a side
  ko_supine: (): readonly Spec[] => [
    {
      angles: { 'pelvis.flexion': -90, 'hipL.flexion': 25, 'kneeL.flexion': 45, 'hipR.flexion': 5, 'kneeR.flexion': 10, 'ankle.dorsiflexion': -20, 'neck.twist': 30, ...ARMS_ON_FLOOR },
      free: ['shoulder.flexion', 'elbow.flexion', 'root.x', 'root.z'],
      bounds: { 'shoulder.flexion': [-40, 10], 'elbow.flexion': [5, 40] },
      touch: [['handL', 'fingersL'], ['handR', 'fingersR']],
    },
    { angles: { 'pelvis.flexion': -90, 'hipL.flexion': 25, 'kneeL.flexion': 45, 'hipR.flexion': 5, 'kneeR.flexion': 10, 'ankle.dorsiflexion': -20, 'neck.twist': 30, ...ARMS_ON_FLOOR }, free: ['root.x', 'root.z'] },
  ],
  ko_give_l: () => KO_GIVE,
  ko_hip_l: () => KO_HIP,
  ko_side_l: () => koSide(90),
  ko_give_r: () => mirrored(KO_GIVE),
  ko_hip_r: () => mirrored(KO_HIP),
  ko_side_r: () => mirrored(koSide(90)),
  ko_low_give_l: () => KO_LOW_GIVE,
  ko_low_hip_l: () => KO_LOW_HIP,
  ko_low_side_l: () => KO_LOW_SIDE,
  ko_low_give_r: () => mirrored(KO_LOW_GIVE),
  ko_low_hip_r: () => mirrored(KO_LOW_HIP),
  ko_low_side_r: () => mirrored(KO_LOW_SIDE),
} as const


/**
 * The shove falls (owner, 2026-12-20: "empurrão forte: o corpo cai sentado ou de costas, com as mãos amortecendo; diferente do nocaute, em que cai mole"). A body that goes off its balance
 * keeps its tone: it leans away from the push with the arms reaching forward and down (`shove_lean_*`), then the hands go behind it and take the fall as it sits down
 * (`shove_seat_hands`, the palms on the floor), or to the side it is pushed to (`shove_prop_*`: on the hip, the near hand propped on the floor, the other arm forward and a little out), or forward onto the hands
 * and knees (`all_fours`: a push from behind). Declared angles inside the ranges (no source gives them); the timing is `FALL_MEASURED_SHOVE` of `falls.ts`; the falls are dynamic (no balance).
 */
/**
 * The arms reach forward and down to cushion as the body is pushed off its feet: the shoulders flexed, out at most 20 degrees (review, 2026-12-21: at 40 out, with the legs still straight,
 * the arms opened in a cross; at 70 the hands rose to the shoulders' height while the trunk still stood upright).
 */
const ARMS_BALANCE = { 'shoulder.flexion': 20, 'shoulder.abduction': 18, 'shoulder.internalRotation': 5, 'elbow.flexion': 30 } as const
/** The arms thrown back behind the body to take a fall onto the buttocks: the shoulders extended, the elbows nearly straight, the palms turned to the floor, the wrists extended. */
const ARMS_BEHIND = { 'shoulder.flexion': -35, 'shoulder.abduction': 18, 'elbow.flexion': 8, 'forearm.pronation': 74, 'wrist.flexion': -60 } as const
const SHOVE_ARM_FREE = ['shoulder.flexion', 'shoulder.abduction', 'shoulder.internalRotation', 'elbow.flexion', 'forearm.pronation', 'wrist.flexion', 'wrist.radialDeviation'] as const
/** On the left hip, the left hand propped on the floor at the side, the right arm forward and a little out for balance (out and up, the hand went 33 cm over the shoulder): the fall to the left, the body's own (`mirrored` is the right). */
const shoveProp = (): readonly Spec[] => [
  {
    angles: {
      'pelvis.lateralFlexion': 30, 'pelvis.flexion': -10, 'hip.flexion': 60, 'knee.flexion': 85, 'lumbar.lateralFlexion': 12, 'thoracic.lateralFlexion': 10, 'neck.lateralFlexion': 10,
      'shoulderL.flexion': 5, 'shoulderL.abduction': 55, 'elbowL.flexion': 15, 'forearmL.pronation': 74, 'wristL.flexion': -55,
      'shoulderR.flexion': 25, 'shoulderR.abduction': 10, 'elbowR.flexion': 25,
    },
    free: ['hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'shoulderL.flexion', 'shoulderL.abduction', 'elbowL.flexion', 'wristL.flexion', 'root.x', 'root.z'],
    touch: [['buttockL', 'thighL'], ['handL', 'fingersL']],
    // the search starts with the knee where the bodies land (61 to 79 degrees): from the 85 declared, some bodies (a strong man, a light short one) folded it further instead, the hip ran into
    // the end of its flexion (120) and the body stood on that foot, the hip and the hand 5 cm off the floor. Any start from 45 to 70 lands them all
    start: { 'knee.flexion': 60 },
  },
  // the hand out of reach of the floor (a tall, short-armed body): the same fall on the hip, the arm out
  {
    angles: { 'pelvis.lateralFlexion': 30, 'pelvis.flexion': -10, 'hip.flexion': 60, 'knee.flexion': 85, 'lumbar.lateralFlexion': 12, 'thoracic.lateralFlexion': 10, 'shoulder.abduction': 55, 'elbow.flexion': 20 },
    free: ['hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
    touch: [['buttockL', 'thighL']],
  },
]
/** Leaning to the left off the feet that stay: the trunk over to the side, the knees giving, the arms open. */
const shoveLeanSide = (): readonly Spec[] => [
  { angles: { 'hip.flexion': 15, 'knee.flexion': 25, 'lumbar.lateralFlexion': 14, 'thoracic.lateralFlexion': 10, 'neck.lateralFlexion': -6, ...ARMS_BALANCE }, free: ['ankle.dorsiflexion', 'root.x', 'root.z'], touch: FEET_FLAT },
]
/**
 * A sweep (owner, 2026-12-21: "rasteira tira o pé de apoio"; "precisa adicionar animações de quedas, não usar a de deitar"): the feet go out from under the body the way the sweep takes them
 * and the body, with nothing under its weight, drops onto the hip or the back, the arms going out to slap the floor, the chin in. Off the feet: toward the back (`sweep_off_back`) the legs go
 * out ahead and the pelvis tips back over the heel left on the floor; to the left side (`sweep_off_l`; `_r` the mirror) the right leg goes out to the right and the body tips onto the left
 * foot, the left arm out toward the floor. The landings are the shove's and the knockout's (`shove_seat_hands`, `shove_prop_*`, `ko_supine`, `ko_side_*`). Declared angles inside the ranges
 * (no source gives them); the timing is the measured sweep (`FALL_MEASURED`: CMU 90_17, 90_18).
 */
/**
 * The arms off a sweep to the back, not mirrored (review, 2026-12-21: both arms held out ahead alike do not cushion): the left hand reaches behind and out for the floor, the palm down, the
 * right arm forward and in, the elbow bent.
 */
const SWEEP_ARMS_BACK = {
  'shoulderL.flexion': -25, 'shoulderL.abduction': 35, 'elbowL.flexion': 10, 'forearmL.pronation': 60, 'wristL.flexion': -30,
  'shoulderR.flexion': 40, 'shoulderR.abduction': 20, 'elbowR.flexion': 45,
} as const
const SWEEP_OFF_SIDE: readonly Spec[] = [
  {
    angles: {
      'pelvis.lateralFlexion': 30, 'hipL.flexion': 45, 'kneeL.flexion': 65, 'hipR.flexion': 25, 'hipR.abduction': 35, 'kneeR.flexion': 25, 'lumbar.lateralFlexion': -8, 'lumbar.flexion': 10,
      // the near hand out and a little behind, for the floor; the far arm forward and in
      'neck.flexion': 20, 'neck.lateralFlexion': -15, 'shoulderL.flexion': -10, 'shoulderL.abduction': 50, 'elbowL.flexion': 10, 'forearmL.pronation': 50, 'shoulderR.flexion': 30, 'shoulderR.abduction': 15, 'elbowR.flexion': 40,
    },
    free: ['ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: [['heelL', 'ballL']],
    balance: false,
  },
]
const SWEEP_POSTURES = {
  sweep_off_back: (): readonly Spec[] => [
    {
      // the support leg (right) gives at the knee as the weight drops on it, the swept one goes out ahead
      angles: { 'pelvis.flexion': -25, 'hipL.flexion': 60, 'kneeL.flexion': 15, 'hipR.flexion': 40, 'kneeR.flexion': 45, 'lumbar.flexion': 12, 'neck.flexion': 25, ...SWEEP_ARMS_BACK },
      free: ['ankleR.dorsiflexion', 'root.x', 'root.z'],
      touch: [['heelR', 'ballR']],
      balance: false,
    },
  ],
  sweep_off_l: (): readonly Spec[] => SWEEP_OFF_SIDE,
  sweep_off_r: (): readonly Spec[] => mirrored(SWEEP_OFF_SIDE),
} as const

const SHOVE_POSTURES = {
  // leaning back off the feet that stay: the knees give a little, the trunk goes back, the arms open (the instant the hands go behind it)
  shove_lean_back: (): readonly Spec[] => [
    { angles: { 'pelvis.flexion': -6, 'hip.flexion': 20, 'knee.flexion': 30, 'lumbar.flexion': -10, 'thoracic.flexion': -6, 'neck.flexion': 6, ...ARMS_BALANCE }, free: ['ankle.dorsiflexion', 'root.x', 'root.z'], touch: FEET_FLAT },
  ],
  // down on the buttocks, the legs long ahead, the trunk leaning back over the hands that take the weight behind it
  shove_seat_hands: (): readonly Spec[] => [
    {
      angles: { 'pelvis.flexion': -25, 'hip.flexion': 65, 'ankle.dorsiflexion': -20, 'lumbar.flexion': 6, 'neck.flexion': 12, ...ARMS_BEHIND },
      free: ['pelvis.flexion', 'lumbar.flexion', 'hip.flexion', 'ankle.dorsiflexion', ...SHOVE_ARM_FREE, 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR', ['handL', 'fingersL'], ['handR', 'fingersR']],
    },
    {
      angles: { 'pelvis.flexion': -25, 'hip.flexion': 65, 'ankle.dorsiflexion': -20, 'lumbar.flexion': 6, 'neck.flexion': 12, ...ARMS_BEHIND },
      free: ['pelvis.flexion', 'lumbar.flexion', 'hip.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR'],
    },
  ],
  // pitched forward off the feet: the trunk over the knees, the arms going ahead to catch the floor. Only half way (50 degrees): out level (85) the arms were ahead of the trunk's lean all the
  // way down to it (review, 2026-12-20: the wrist 19 cm up with the trunk at 11 degrees); they reach the floor on the way to the hands and knees
  shove_lean_forward: (): readonly Spec[] => [
    { angles: { 'pelvis.flexion': 20, 'hip.flexion': 40, 'knee.flexion': 35, 'lumbar.flexion': 12, 'thoracic.flexion': 8, 'shoulder.flexion': 50, 'shoulder.abduction': 15, 'elbow.flexion': 15 }, free: ['ankle.dorsiflexion', 'root.x', 'root.z'], touch: FEET_FLAT },
  ],
  shove_lean_side_l: shoveLeanSide,
  shove_prop_l: shoveProp,
  shove_lean_side_r: (): readonly Spec[] => mirrored(shoveLeanSide()),
  shove_prop_r: (): readonly Spec[] => mirrored(shoveProp()),
} as const

/** Palms flat on the floor: the palm and the finger joints both touch it. */
export const FLAT_HANDS: readonly (readonly GroundPart[])[] = [['handL'], ['fingersL'], ['handR'], ['fingersR']]
/** The arms the quadruped positions share (every angle by `joint.axis`): the arm straight down from the shoulder, the palm turned down, the wrist extended. */
const ARMS_DOWN = { 'shoulder.flexion': 95, 'elbow.flexion': 5, 'forearm.pronation': 74, 'wrist.flexion': -55 } as const
/** The wrist stays 12 degrees short of its 70 of extension: a palm flat under a vertical forearm would ask for 90, so the arm leans forward over the hand, and the curve between two keys has room. */
const WRIST_BOUNDS = { 'wrist.flexion': [-58, 20] } as const
const ARM_FREE = ['shoulder.flexion', 'shoulder.abduction', 'shoulder.internalRotation', 'elbow.flexion', 'forearm.pronation', 'wrist.flexion', 'wrist.radialDeviation'] as const
/** The head carried up in a face-down body: the neck and the head extended as far as their ranges ask, the gaze ahead (down the floor a metre away). */
const HEAD_UP = { 'neck.flexion': -25, 'head.flexion': -12 } as const
/** The head of a crawler looking ahead along the floor: the neck and the head a degree short of the ends of their extension (the face 30 to 40 degrees below the horizon over a level back). */
const HEAD_AHEAD = { 'neck.flexion': -29, 'head.flexion': -14 } as const

/** The half kneel with the left hand on the left thigh (`kneel_one_hand`): `kneel_one`'s legs, the trunk over the front thigh, the left palm on it above the knee. */
const KNEEL_ONE_HAND: readonly Spec[] = [
  {
    angles: {
      'pelvis.flexion': 20, 'hipL.flexion': 90, 'kneeL.flexion': 95, 'hipR.flexion': -5, ...KNEELING_R, 'lumbar.flexion': 14, 'thoracic.flexion': 8, 'neck.flexion': 4,
      'shoulderL.flexion': 18, 'shoulderL.abduction': -6, 'shoulderL.internalRotation': 30, 'elbowL.flexion': 82, 'forearmL.pronation': 74, 'wristL.flexion': -15,
      'shoulderR.flexion': 18, 'shoulderR.abduction': 8, 'elbowR.flexion': 30,
    },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL', 'kneeR', 'toesR'],
    balance: true,
  },
]

/**
 * On the right knee with the left leg swinging forward (`kneel_tuck`, `kneel_swing`, `kneel_step`; `_m` the mirrors): the knee folded tight so the foot passes over the floor, the steps between
 * both knees and the half kneel (the foot comes through under the body). From both knees straight to the half kneel the swinging foot went through the floor and the floor lifted the body 18 cm.
 * Declared angles (no source gives them); dynamic (one knee and the toes behind it are no base to balance on).
 */
/** `lean` the pelvis tipped forward, `out` the thigh out to the side, `hike` the pelvis tipped up on the swinging side (degrees, - up); `lift` the foot over the floor (metres; with it the pelvis held within 10 degrees of `lean`). */
const kneelSwing = (hip: number, knee: number, lean = 15, ankle = -30, lift = 0, out = 0, hike = 0): readonly Spec[] => [
  {
    angles: { 'pelvis.flexion': lean, 'pelvis.lateralFlexion': hike, 'hipL.flexion': hip, 'hipL.abduction': out, 'kneeL.flexion': knee, 'ankleL.dorsiflexion': ankle, 'hipR.flexion': -5, ...KNEELING_R, 'lumbar.flexion': 10, 'shoulderL.flexion': 20, 'elbowL.flexion': 40, 'shoulderR.flexion': 15, 'elbowR.flexion': 25 },
    free: ['pelvis.flexion', 'hipR.flexion', 'root.x', 'root.z'],
    touch: ['kneeR', 'toesR'],
    clear: ['heelL', 'ballL', 'toesL', 'kneeL'],
    ...(lift > 0 ? { bounds: { 'pelvis.flexion': [lean - 10, lean + 10] }, place: [{ parts: ['heelL', 'archL', 'ballL', 'toesL'], above: lift }] } : {}),
  },
]
/**
 * The knee just off the floor, the heel drawn up to the buttock (`kneel_tuck`); the knee up nearly to its height in the half kneel with the foot still folded behind it and the trunk back a
 * little over the kneeling leg (`kneel_swing`); the foot swung through under the knee to 5 cm over the floor in front (`kneel_step`), and down into the half kneel. The thigh goes out 30 degrees
 * and the pelvis hikes 15 on that side as the knee comes up (`out`, `hike`): straight up the folded foot swept the floor on the way and lifted the body 7 cm. No pose with the knee between the
 * floor and its height in the half kneel keeps the folded foot off the floor, so the knee comes up before the foot comes through, at most 6 cm over its place in the half kneel (owner,
 * 2026-12-21; the foot passes at least 2 cm off the floor): through the half kneel straight from the knee down the solved in-betweens jumped 34 degrees in a frame; the thigh at 102 degrees put
 * the knee 11 cm over its place (a marching step), at 78 it is 5 cm. The thigh at 30 in the tuck took the knee forward with the toes still on the floor (they slid 1.7 cm a frame); at 15 they lift.
 */
const KNEEL_TUCK = kneelSwing(15, 150, 15, -30, 0, 30, -15)
const KNEEL_SWING = kneelSwing(78, 150, -10, 20, 0.05, 30, -15)
// the hand on its way to the front knee: half of the turn of the forearm onto it (in one step from the foot coming through to the hand on the knee it turned 12 degrees in a frame)
const KNEEL_STEP: readonly Spec[] = kneelSwing(86, 98, -4, 0, 0.05).map((spec) => ({ ...spec, angles: { ...spec.angles, 'shoulderL.internalRotation': 15, 'elbowL.flexion': 60, 'forearmL.pronation': 40 } }))
/**
 * The back knee off the floor, its toes where they knelt (`kneel_push`; `_m` the mirror): the half kneel's front leg and hand on the thigh, the back leg bent to 90 degrees on its toes, the
 * pelvis up over both feet. The toes push off from there: straight from the kneel to the crouch on the front foot the body went forward over the toes still on the floor and they slid 3 cm a frame.
 * The back hip at 7 degrees keeps the feet as far apart as in the half kneel (at 0 they went 5 cm further, at 15 6 cm closer). Declared angles.
 */
const KNEEL_PUSH: readonly Spec[] = [
  {
    ...KNEEL_ONE_HAND[0]!,
    angles: { ...KNEEL_ONE_HAND[0]!.angles, 'hipR.flexion': 7, 'kneeR.flexion': 90 },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'ankleR.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL', 'toesR'],
    clear: ['kneeR'],
  },
]
/** The back foot off the floor from `kneel_push` (`kneel_off`; `_m` the mirror): the knee folds and lifts the toes straight up as the thigh starts forward (35 degrees of its 120 to the crouch: in one step the thigh turned 13 degrees in a frame; with the toes flat at 0 they flicked 12 a frame). Declared angles. */
const KNEEL_OFF: readonly Spec[] = [
  {
    ...KNEEL_PUSH[0]!,
    angles: { ...KNEEL_PUSH[0]!.angles, 'hipR.flexion': 25, 'kneeR.flexion': 135, 'ankleR.dorsiflexion': -30, 'toesR.extension': 20 },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL'],
    clear: ['kneeR', 'heelR', 'ballR', 'toesR'],
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.03 }],
    balance: false,
  },
]
/**
 * Up off the back knee into a crouch on the front foot (`crouch_hand`; `_m` the mirror; owner, 2026-12-20: "primeiro ele deveria agachar ajudando com a mão"): the left foot flat where it landed,
 * the left hand still pushing on that knee as in the half kneel, the right knee off the floor and its foot lifted (it comes up and is set down beside the other, never dragged). Declared
 * angles; dynamic (one foot is no base to balance on: the step goes through it).
 */
const CROUCH_HAND: readonly Spec[] = [
  {
    angles: {
      'pelvis.flexion': 45, 'pelvis.lateralFlexion': 15, 'hipL.flexion': 110, 'kneeL.flexion': 110, 'hipR.flexion': 120, 'hipR.abduction': 15, 'kneeR.flexion': 150, 'ankleR.dorsiflexion': 20, 'lumbar.flexion': 15, 'thoracic.flexion': 8,
      'shoulderL.flexion': 18, 'shoulderL.abduction': -6, 'shoulderL.internalRotation': 30, 'elbowL.flexion': 82, 'forearmL.pronation': 74, 'wristL.flexion': -15,
      'shoulderR.flexion': 40, 'shoulderR.abduction': 15, 'elbowR.flexion': 30,
    },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL'],
    clear: ['kneeR', 'heelR', 'ballR', 'toesR'],
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.03 }],
  },
]
/**
 * The back foot brought beside the front one, just over the floor where it lands in the full squat (`crouch_set`; `_m` the mirror): from the crouch on one foot the foot comes through
 * under its knee and stops 3 cm over its place, then goes straight down (`squat_flat`); brought straight to the squat it touched the floor behind its place and slid 8 cm a frame onto it.
 */
/**
 * The rise of a tired or weak body, one leg after the other (owner, 2026-12-21: "quando estamos cansados, ou pessoas que não têm muita força, usam uma perna depois a outra"): from
 * `kneel_push` the back toes lift (`kneel_off`), the hand pushes on the front thigh and the body comes up over the front leg, the back foot off the floor behind it (`rise_lunge`); up nearly straight
 * on the front leg, the hand off the thigh (`rise_tall`; with the back toes left on the floor, the front foot or the toes slid 26 cm on the way up: the stride of the half kneel is longer
 * than a back leg reaches standing); the back foot lifted and brought forward (`rise_close`), set down beside the other to stand. No full squat on both
 * feet. `rise_sag` is the front knee giving under the weight for a moment (the owner's "bambeada"), the hand pressing the thigh again. The left leg ahead; `_m` the mirrors. Declared angles.
 */
const RISE_HAND = { 'shoulderL.flexion': 18, 'shoulderL.abduction': -6, 'shoulderL.internalRotation': 30, 'elbowL.flexion': 82, 'forearmL.pronation': 74, 'wristL.flexion': -15 } as const
const riseLunge = (hip: number, knee: number, lean: number): readonly Spec[] => [
  {
    angles: {
      'pelvis.flexion': lean, 'hipL.flexion': hip, 'kneeL.flexion': knee, 'hipR.flexion': 10, 'kneeR.flexion': 100, 'ankleR.dorsiflexion': -20, 'lumbar.flexion': 14, 'thoracic.flexion': 8,
      'neck.flexion': 4, ...RISE_HAND, 'shoulderR.flexion': 18, 'shoulderR.abduction': 8, 'elbowR.flexion': 30,
    },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL'],
    clear: ['kneeR', 'heelR', 'archR', 'ballR', 'toesR'],
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.03 }],
    balance: false,
  },
]
const RISE_LUNGE = riseLunge(65, 70, 30)
const RISE_SAG: readonly Spec[] = [{ ...riseLunge(80, 95, 38)[0]!, angles: { ...riseLunge(80, 95, 38)[0]!.angles, 'lumbar.flexion': 24, 'thoracic.flexion': 14, 'neck.flexion': 10, 'shoulderR.flexion': 30, 'shoulderR.abduction': 30 } }]
const RISE_TALL: readonly Spec[] = [
  {
    angles: {
      'pelvis.flexion': 16, 'hipL.flexion': 34, 'kneeL.flexion': 40, 'hipR.flexion': 10, 'kneeR.flexion': 105, 'ankleR.dorsiflexion': 0, 'lumbar.flexion': 5,
      'shoulderL.flexion': 10, 'shoulderL.abduction': 8, 'elbowL.flexion': 25, 'shoulderR.flexion': 10, 'shoulderR.abduction': 8, 'elbowR.flexion': 25,
    },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL'],
    clear: ['kneeR', 'heelR', 'archR', 'ballR', 'toesR'],
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.03 }],
    balance: false,
  },
]
const RISE_CLOSE: readonly Spec[] = [
  {
    angles: {
      // the foot kept level as it comes forward (the ankle flexed up: at 0 the toes hung 4 cm over the floor)
      'pelvis.flexion': 11, 'hipL.flexion': 25, 'kneeL.flexion': 31, 'hipR.flexion': 46, 'kneeR.flexion': 90, 'ankleR.dorsiflexion': 20, 'lumbar.flexion': 4,
      'shoulderL.flexion': 8, 'shoulderL.abduction': 8, 'elbowL.flexion': 20, 'shoulderR.flexion': 8, 'shoulderR.abduction': 8, 'elbowR.flexion': 20,
    },
    free: ['hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL'],
    clear: ['heelR', 'archR', 'ballR', 'toesR'],
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.03 }],
    balance: false,
  },
]
/** The back foot just over its place beside the front one (`rise_set`; `_m` the mirror): from `rise_close` it comes down straight onto it (swung straight from the knee up to standing, the toes touched 18 cm short and slid). */
const RISE_SET: readonly Spec[] = [{ ...RISE_CLOSE[0]!, angles: { ...RISE_CLOSE[0]!.angles, 'pelvis.flexion': 5, 'hipL.flexion': 15, 'kneeL.flexion': 20, 'lumbar.flexion': 2, 'hipR.flexion': 30, 'kneeR.flexion': 40, 'ankleR.dorsiflexion': 12 }, place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.02 }] }]
const CROUCH_SET: readonly Spec[] = [
  {
    ...CROUCH_HAND[0]!,
    angles: { ...CROUCH_HAND[0]!.angles, 'pelvis.flexion': 45, 'pelvis.lateralFlexion': 0, 'hipL.flexion': 105, 'kneeL.flexion': 100, 'hipR.flexion': 120, 'hipR.abduction': 0, 'kneeR.flexion': 95, 'ankleR.dorsiflexion': 20 },
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.025 }],
  },
]
/**
 * Three quarters onto the belly from lying on the left side (`prone_turn_l`; `_r` the mirror): the left shoulder and the left hip still on the floor, the chest turning down, the under leg
 * bent and the upper one across it (a roll takes the shoulder and the hip over together; with both knees drawn up it read as a body curled into a ball). The under leg
 * turned in and drawn up off the floor a little (`hipL.abduction` -10, `hipL.internalRotation` -20) so its foot stays up instead of being dragged round with the hip as the body goes
 * over (owner, 2026-12-22), both knees bent, and the under arm still forward: folded at once its elbow dragged 20 cm under the body, 10 cm so. The step of a roll from the side onto the belly: straight from the side to the belly the body went through a ball, the pelvis 16 cm over both (declared angles).
 */
const PRONE_TURN: readonly Spec[] = [
  {
    angles: { 'pelvis.lateralFlexion': 60, 'pelvis.flexion': 45, 'hip.flexion': 5, 'knee.flexion': 10, 'kneeL.flexion': 50, 'hipL.abduction': -10, 'hipL.internalRotation': -20, 'hipR.flexion': 38, 'kneeR.flexion': 95, 'ankle.dorsiflexion': -30, 'neck.lateralFlexion': 15, ...ARMS_FOLDED, 'shoulderL.flexion': 40 },
    free: ['pelvis.flexion', 'pelvis.lateralFlexion', 'root.x', 'root.z'],
    touch: [['trunk', 'upperArmL'], ['pelvis', 'buttockL', 'thighL']],
    // the arm stays near the side as the body lands on the belly (the bound holds in the in-betweens to prone_rest): free, a small body's shoulder swung back to the end of its range, and
    // the under arm went 50 degrees back in 0.1 s and forward again (`shoulder.flexion`)
    bounds: { 'pelvis.lateralFlexion': [30, 90], 'pelvis.flexion': [20, 80], 'shoulder.abduction': [-10, 90], 'shoulder.flexion': [-12, 20] },
  },
]

/**
 * From three quarters onto the belly (`prone_tuck_l`; `_r` the mirror): the free arm already out to its place beside the chest, the chest down on the floor, the pelvis still a little tipped, both knees bent so the feet are up off the floor as the hip
 * goes over (the upper leg's hip kept near where it was across the under one, its knee bent up so the foot lifts off its place: bent to 85 degrees, the foot slid back 17 cm over the floor to here, 7 cm bent to 100), and the legs stretch out long after it (owner, 2026-12-22: "a forma que ele gira no chão, deslizando": with the under leg long its toes dragged 19 cm over the floor from
 * `prone_turn_*` onto the belly; with the upper knee only a little bent its toes dragged 67 cm as the leg stretched out).
 */
const PRONE_TUCK: readonly Spec[] = [
  {
    ...PRONE_TURN[0]!,
    angles: { ...PRONE_TURN[0]!.angles, 'pelvis.lateralFlexion': 30, 'pelvis.flexion': 80, 'kneeL.flexion': 85, 'hipR.flexion': 25, 'kneeR.flexion': 100, 'shoulderR.flexion': -5, 'shoulderR.abduction': 20, 'elbowR.flexion': 130, 'wristR.flexion': -30, 'shoulderR.internalRotation': 30 },
    touch: [['trunk', 'upperArmL'], ['pelvis', 'thighL', 'kneeL']],
    bounds: { ...PRONE_TURN[0]!.bounds, 'pelvis.lateralFlexion': [10, 60] },
  },
]

/** On the left side in the middle of a roll (`roll_side_l`; `_r` the mirror): as the knocked-out body on its side (`ko_side_l`) but the under leg almost straight and the upper one bent across it. */
const ROLL_SIDE: readonly Spec[] = [
  { angles: { 'pelvis.lateralFlexion': 90, 'hip.flexion': 5, 'knee.flexion': 10, 'hipR.flexion': 35, 'kneeR.flexion': 45, 'ankle.dorsiflexion': -20, 'neck.lateralFlexion': 25, ...ARMS_FOLDED }, free: ['root.x', 'root.z'] },
]

/** A quarter off the back onto the left side (`supine_turn_l`): the left shoulder blade and the left buttock on the floor, the under leg almost straight and the upper one bent across it, the arms folded on the chest (as the log roll's): the step of a roll from the back onto the side. */
const SUPINE_TURN: readonly Spec[] = [
  {
    angles: { 'pelvis.flexion': -50, 'pelvis.lateralFlexion': 45, 'hip.flexion': 5, 'knee.flexion': 10, 'hipR.flexion': 35, 'kneeR.flexion': 45, 'ankle.dorsiflexion': -20, 'neck.lateralFlexion': 15, ...ARMS_FOLDED },
    free: ['pelvis.flexion', 'pelvis.lateralFlexion', 'root.x', 'root.z'],
    touch: [['trunk', 'upperArmL'], ['pelvis', 'buttockL', 'thighL']],
    bounds: { 'pelvis.lateralFlexion': [20, 70], 'pelvis.flexion': [-80, -20] },
  },
]

/**
 * Up from the seat without turning onto a side (owner, 2026-12-21: "se ele cai sentado de frente, para subir ele deveria dobrar a perna direita mantendo a esquerda reta e apoiar a mão
 * esquerda, daí dobrar a esquerda e apoiar a outra mão e então ir levantando"; "o movimento lateral é deitar novamente"). The postures of a right-handed body (`_r`; `_l` the mirror, a
 * left-handed one): the strong side's knee comes up with its foot flat ahead, the other leg long, the other hand on the floor beside the hip and the strong hand off it on the knee
 * (`seat_bend`); then the other knee comes up too beside it and the strong hand goes down beside its hip (`seat_knees`); the weight goes forward over the feet with the hands still
 * pushing behind, the buttocks off the floor, into a full squat (`seat_lift`). The one-leg rise goes on from there: the strong foot steps ahead in the air (`seat_step`), comes down with
 * the strong hand on its thigh and the other foot on its ball where it was (`seat_lunge`), and the body goes up over the front leg with the back foot lifted (`seat_rise`; `seat_sag` the
 * front knee giving for a moment). The pelvis stays square all the way (no lateral flexion or twist): the trunk never rolls onto a side. Declared angles (no source gives them), solved
 * to the floor for each body.
 */
const SEAT_ARM_BEHIND_L = { 'shoulderL.flexion': -25, 'shoulderL.abduction': 20, 'elbowL.flexion': 8, 'forearmL.pronation': 74, 'wristL.flexion': -60 } as const
const SEAT_ARM_BEHIND_R = { 'shoulderR.flexion': -25, 'shoulderR.abduction': 20, 'elbowR.flexion': 8, 'forearmR.pronation': 74, 'wristR.flexion': -60 } as const
const SEAT_ARM_FREE_L = ['shoulderL.flexion', 'shoulderL.abduction', 'elbowL.flexion', 'wristL.flexion'] as const
const SEAT_ARM_FREE_R = ['shoulderR.flexion', 'shoulderR.abduction', 'elbowR.flexion', 'wristR.flexion'] as const
/** The palms on the floor keep 5 degrees inside the wrist's range: from the fall's seat the curve into the first key ran 2 past it. */
const SEAT_MARGIN = 5
/** The strong (right) knee up with its foot flat ahead, the left leg long, the left hand down beside the hip, the right hand on the right knee. */
const SEAT_BEND: readonly Spec[] = [
  {
    angles: {
      'pelvis.flexion': -15, 'hipL.flexion': 75, 'kneeL.flexion': 5, 'ankleL.dorsiflexion': -20, 'hipR.flexion': 100, 'kneeR.flexion': 115, 'lumbar.flexion': 10, 'neck.flexion': 10,
      ...SEAT_ARM_BEHIND_L, 'shoulderR.flexion': 45, 'shoulderR.abduction': 5, 'elbowR.flexion': 45,
    },
    free: ['pelvis.flexion', 'lumbar.flexion', 'hipL.flexion', 'hipR.flexion', 'kneeR.flexion', 'ankleR.dorsiflexion', ...SEAT_ARM_FREE_L, 'root.x', 'root.z'],
    margin: SEAT_MARGIN,
    touch: ['buttockL', 'buttockR', 'heelR', 'ballR', ['heelL', 'shankL'], ['handL', 'fingersL']],
  },
]
/** On the way to `seat_bend`: the right heel drawn in along the floor, the knee half up (straight from the long leg to the knee up the foot went 15 cm up in the air). */
const SEAT_SLIDE: readonly Spec[] = [
  {
    ...SEAT_BEND[0]!,
    // the right hand low beside the thigh on its way to the knee (from behind the hip to the knee it went over the shoulder), off the floor (on it, the fingers propped the seat up 1 to 6 cm)
    angles: { ...SEAT_BEND[0]!.angles, 'hipR.flexion': 80, 'kneeR.flexion': 55, 'ankleR.dorsiflexion': -15, 'shoulderR.flexion': 20, 'shoulderR.abduction': 25, 'elbowR.flexion': 40 },
    free: ['pelvis.flexion', 'hipL.flexion', 'hipR.flexion', 'kneeR.flexion', ...SEAT_ARM_FREE_L, 'root.x', 'root.z'],
    // the trunk leaning back as in the seat and the knee up (free, it sat up 32 degrees and dropped back in the next step)
    bounds: { 'pelvis.flexion': [-28, -10] },
    touch: ['buttockL', 'buttockR', 'heelR', ['heelL', 'shankL'], ['handL', 'fingersL']],
    clear: ['handR', 'fingersR'],
  },
]
/** Both knees up, both feet flat side by side, both hands down beside the hips. */
const SEAT_KNEES: readonly Spec[] = [
  {
    angles: { 'pelvis.flexion': -15, 'hip.flexion': 100, 'knee.flexion': 115, 'lumbar.flexion': 10, 'neck.flexion': 10, ...SEAT_ARM_BEHIND_L, ...SEAT_ARM_BEHIND_R },
    free: ['pelvis.flexion', 'lumbar.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', ...SEAT_ARM_FREE_L, ...SEAT_ARM_FREE_R, 'root.x', 'root.z'],
    margin: SEAT_MARGIN,
    touch: ['buttockL', 'buttockR', 'heelL', 'ballL', 'heelR', 'ballR', ['handL', 'fingersL'], ['handR', 'fingersR']],
  },
]
/** The weight forward over both feet, the buttocks off the floor, the hands still pushing behind: a full squat. */
const SEAT_LIFT: readonly Spec[] = [
  {
    angles: { 'pelvis.flexion': 10, 'hip.flexion': 115, 'knee.flexion': 125, 'lumbar.flexion': 15, 'neck.flexion': 13, ...SEAT_ARM_BEHIND_L, ...SEAT_ARM_BEHIND_R },
    free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', ...SEAT_ARM_FREE_L, ...SEAT_ARM_FREE_R, 'root.x', 'root.z'],
    margin: SEAT_MARGIN,
    touch: ['heelL', 'ballL', 'heelR', 'ballR', ['handL', 'fingersL'], ['handR', 'fingersR']],
    clear: ['buttockL', 'buttockR'],
  },
  {
    angles: { 'pelvis.flexion': 10, 'hip.flexion': 115, 'knee.flexion': 125, 'lumbar.flexion': 15, 'neck.flexion': 13, 'toes.extension': 40, ...SEAT_ARM_BEHIND_L, ...SEAT_ARM_BEHIND_R },
    free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'toes.extension', ...SEAT_ARM_FREE_L, ...SEAT_ARM_FREE_R, 'root.x', 'root.z'],
    margin: SEAT_MARGIN,
    touch: ['ballL', 'toesL', 'ballR', 'toesR', ['handL', 'fingersL'], ['handR', 'fingersR']],
    clear: ['buttockL', 'buttockR'],
  },
]
/** From the full squat the right foot comes straight up off the floor, 4 cm, the knee lifting it (it goes ahead in the next step) (forward along the floor at once its heel scraped it), the weight on the left foot and the hands behind (the one-leg rise's first step). */
const SEAT_STEP: readonly Spec[] = [
  {
    angles: {
      'pelvis.flexion': 10, 'hipL.flexion': 115, 'kneeL.flexion': 125, 'hipR.flexion': 125, 'kneeR.flexion': 128, 'ankleR.dorsiflexion': 0, 'lumbar.flexion': 24, 'thoracic.flexion': 8, 'neck.flexion': 21,
      ...SEAT_ARM_BEHIND_L, ...SEAT_ARM_BEHIND_R,
    },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', ...SEAT_ARM_FREE_L, ...SEAT_ARM_FREE_R, 'root.x', 'root.z'],
    margin: SEAT_MARGIN,
    touch: ['heelL', 'ballL', ['handL', 'fingersL'], ['handR', 'fingersR']],
    // the weight goes on forward from the squat (free, the pelvis sat 5 cm back down and the body stopped at both)
    bounds: { 'pelvis.flexion': [-9, 20] },
    clear: ['buttockL', 'buttockR', 'heelR', 'archR', 'ballR', 'toesR'],
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.04 }],
  },
]
/** The right hand on the right thigh above the knee (the push of the last rise: `RISE_HAND`'s mirror). */
const SEAT_HAND_ON_THIGH_R = { 'shoulderR.flexion': 18, 'shoulderR.abduction': -6, 'shoulderR.internalRotation': 30, 'elbowR.flexion': 82, 'forearmR.pronation': 74, 'wristR.flexion': -15 } as const
/** The right foot down flat ahead, the weight over it and the left ball where that foot was, the right hand on the right thigh, the left hand off the floor (it pushed the body over the feet) and forward. */
const SEAT_LUNGE_SPEC: Spec = {
  angles: {
    'pelvis.flexion': 40, 'hipL.flexion': 75, 'kneeL.flexion': 120, 'ankleL.dorsiflexion': -15, 'toesL.extension': 40, 'hipR.flexion': 100, 'kneeR.flexion': 85, 'lumbar.flexion': 15, 'thoracic.flexion': 16, 'neck.flexion': 8,
    'shoulderL.flexion': 30, 'shoulderL.abduction': 10, 'elbowL.flexion': 30, ...SEAT_HAND_ON_THIGH_R,
  },
  free: ['pelvis.flexion', 'lumbar.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'toesL.extension', 'hipR.flexion', 'kneeR.flexion', 'ankleR.dorsiflexion', 'root.x', 'root.z'],
  touch: ['heelR', 'ballR', ['ballL', 'toesL']],
  clear: ['buttockL', 'buttockR', 'kneeL', 'heelL'],
  // the back foot under the pelvis, its thigh forward (straight down, the back foot would be a half kneel's stride behind, far from where the squat left it)
  bounds: { 'hipL.flexion': [50, 110], 'pelvis.flexion': [30, 60] },
  balance: true,
}
// a second start further over the front foot, where the solver stopped a centimetre short of the balance from the first (a man, a heavy body)
const SEAT_LUNGE: readonly Spec[] = [SEAT_LUNGE_SPEC, { ...SEAT_LUNGE_SPEC, angles: { ...SEAT_LUNGE_SPEC.angles, 'pelvis.flexion': 50, 'lumbar.flexion': 20 } }]
/**
 * The right foot just over the place it lands on in `seat_lunge`, 2.5 cm (`seat_reach`): its leg at about the angles the lunge solves to (on the man, the woman and the elder within 3 degrees), the
 * rest of the body solved over the left ball. Straight from the foot lifted in the squat to the lunge it came down still going forward and slid 2 cm a frame on the floor.
 */
const SEAT_REACH: readonly Spec[] = [
  {
    ...SEAT_LUNGE_SPEC,
    angles: { ...SEAT_LUNGE_SPEC.angles, 'pelvis.flexion': 33, 'hipR.flexion': 110, 'kneeR.flexion': 89, 'ankleR.dorsiflexion': 5, 'thoracic.flexion': 14, 'neck.flexion': 26 },
    free: ['pelvis.flexion', 'lumbar.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'toesL.extension', 'root.x', 'root.z'],
    touch: [['ballL', 'toesL']],
    clear: ['buttockL', 'buttockR', 'kneeL', 'heelL', 'heelR', 'archR', 'ballR', 'toesR'],
    place: [{ parts: ['heelR', 'archR', 'ballR', 'toesR'], above: 0.025 }],
    balance: false,
  },
]
/** Up over the right leg, the hand on the thigh, the left foot lifted 3 cm over the floor (it comes beside the right one after): `hip` and `knee` the front leg's, `lean` the pelvis tipped forward. */
const seatRise = (hip: number, knee: number, lean: number): readonly Spec[] => [
  {
    angles: {
      'pelvis.flexion': lean, 'hipR.flexion': hip, 'kneeR.flexion': knee, 'hipL.flexion': 75, 'kneeL.flexion': 115, 'ankleL.dorsiflexion': -10, 'lumbar.flexion': 17, 'thoracic.flexion': 14, 'neck.flexion': 4,
      ...SEAT_HAND_ON_THIGH_R, 'shoulderL.flexion': 20, 'shoulderL.abduction': 10, 'elbowL.flexion': 30,
    },
    free: ['pelvis.flexion', 'hipR.flexion', 'kneeR.flexion', 'ankleR.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelR', 'ballR'],
    clear: ['kneeL', 'heelL', 'archL', 'ballL', 'toesL'],
    place: [{ parts: ['heelL', 'archL', 'ballL', 'toesL'], above: 0.03 }],
  },
]
const SEAT_RISE = seatRise(70, 70, 30)
const SEAT_SAG: readonly Spec[] = [{ ...seatRise(90, 95, 35)[0]!, angles: { ...seatRise(90, 95, 35)[0]!.angles, 'lumbar.flexion': 24, 'thoracic.flexion': 11, 'neck.flexion': 0, 'shoulderL.flexion': 30, 'shoulderL.abduction': 30 } }]
const SEAT_RISE_POSTURES = {
  seat_slide_r: (): readonly Spec[] => SEAT_SLIDE,
  seat_slide_l: (): readonly Spec[] => mirrored(SEAT_SLIDE),
  seat_bend_r: (): readonly Spec[] => SEAT_BEND,
  seat_bend_l: (): readonly Spec[] => mirrored(SEAT_BEND),
  seat_knees_r: (): readonly Spec[] => SEAT_KNEES,
  seat_knees_l: (): readonly Spec[] => mirrored(SEAT_KNEES),
  seat_lift_r: (): readonly Spec[] => SEAT_LIFT,
  seat_lift_l: (): readonly Spec[] => mirrored(SEAT_LIFT),
  seat_step_r: (): readonly Spec[] => SEAT_STEP,
  seat_step_l: (): readonly Spec[] => mirrored(SEAT_STEP),
  seat_reach_r: (): readonly Spec[] => SEAT_REACH,
  seat_reach_l: (): readonly Spec[] => mirrored(SEAT_REACH),
  seat_lunge_r: (): readonly Spec[] => SEAT_LUNGE,
  seat_lunge_l: (): readonly Spec[] => mirrored(SEAT_LUNGE),
  seat_rise_r: (): readonly Spec[] => SEAT_RISE,
  seat_rise_l: (): readonly Spec[] => mirrored(SEAT_RISE),
  seat_sag_r: (): readonly Spec[] => SEAT_SAG,
  seat_sag_l: (): readonly Spec[] => mirrored(SEAT_SAG),
} as const

/**
 * Up off the belly one leg first (owner, 2026-12-22: "a subida quando cai de frente aconteceu, mas não com uma perna dobrando primeiro que a outra — as duas juntas"): the hands push the chest up,
 * the left knee comes up under the left hip, the right leg still long behind on its toes (`prone_knee_l`; `_r` the mirror); the other knee comes beside it into the hands and knees after.
 * Declared angles (no source gives them), solved to the floor for each body.
 */
const PRONE_KNEE: readonly Spec[] = [
  {
    angles: {
      'pelvis.flexion': 75, 'hipL.flexion': 85, 'kneeL.flexion': 95, 'ankleL.dorsiflexion': -35, 'hipR.flexion': 10, 'kneeR.flexion': 10, 'ankleR.dorsiflexion': -30, 'toesR.extension': 40,
      'lumbar.flexion': -5, 'thoracic.flexion': -9, ...HEAD_AHEAD, ...ARMS_DOWN,
    },
    free: ['pelvis.flexion', 'pelvis.lateralFlexion', 'lumbar.flexion', 'hipL.flexion', 'kneeL.flexion', 'hipR.flexion', 'kneeR.flexion', 'ankleR.dorsiflexion', 'toesR.extension', ...ARM_FREE, 'root.x', 'root.z'],
    touch: [...FLAT_HANDS, ['kneeL'], ['toesR', 'ballR']],
    bounds: { ...WRIST_BOUNDS, 'pelvis.lateralFlexion': [-20, 20], 'kneeR.flexion': [0, 25], 'hipL.flexion': [70, 100] },
    balance: true,
  },
]

/** The arm that works no gun held out to the side while the front leg goes by under it: hanging, its hand went through the thigh (measured 2026-12-23, 5 cm). */
const ARM_OUT_L = { 'shoulderL.flexion': 30, 'shoulderL.abduction': 50, 'elbowL.flexion': 35 } as const
/** On one knee and its toes, the front foot just taken off the floor. */
const AIM_LIFT: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 0, 'hipR.flexion': 0, 'hipL.flexion': 98, 'hipL.abduction': 14, 'kneeL.flexion': 132, 'ankleL.dorsiflexion': 15, 'toesL.extension': 60, 'pelvis.lateralFlexion': -5, ...KNEELING_R, ...armsForward(15, 20), ...ARM_OUT_L },
    free: ['hipR.flexion', 'root.x', 'root.z'],
    touch: ['kneeR', 'toesR'],
    clear: ['heelL', 'archL', 'ballL', 'toesL'],
  },
]
/** On one knee and its toes, the other leg between the front and the back. */
const AIM_SWING: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 0, 'hipR.flexion': 0, 'hipL.flexion': 58, 'hipL.abduction': 28, 'kneeL.flexion': 135, 'ankleL.dorsiflexion': 18, 'toesL.extension': 60, 'pelvis.lateralFlexion': -8, ...KNEELING_R, ...armsForward(15, 20), ...ARM_OUT_L },
    free: ['hipR.flexion', 'root.x', 'root.z'],
    touch: ['kneeR', 'toesR'],
    clear: ['heelL', 'archL', 'ballL', 'toesL'],
  },
]

const armOut = (specs: readonly Spec[]): readonly Spec[] => specs.map((spec) => ({ ...spec, angles: { ...spec.angles, ...ARM_OUT_L } }))

/** The postures, each a function of the body (none needs more than the measures today; the strategies of the clips do). */
export const GROUND_POSTURES: Readonly<Record<GroundPostureId, (m: BodyMeasures) => readonly Spec[]>> = {
  stand: () => [{ angles: {}, touch: FEET_FLAT, free: ['root.x', 'root.z'] }],
  // on the left foot, the right foot lifted behind (the knee bent): the step that takes the right leg back to kneel, and brings it forward to stand
  stand_lift_r: () => [
    {
      angles: { 'hipR.flexion': -5, 'kneeR.flexion': 70, 'ankleR.dorsiflexion': -10, ...armsForward(10, 15) },
      free: ['pelvis.flexion', 'pelvis.lateralFlexion', 'hipL.flexion', 'hipL.abduction', 'ankleL.dorsiflexion', 'ankleL.inversion', 'root.x', 'root.z'],
      touch: ['heelL', 'ballL'],
      clear: ['heelR', 'archR', 'ballR', 'toesR'],
      balance: true,
    },
  ],
  // standing on the balls of the feet, the heels up (a calf raise): the weight moves over the balls before the knees bend, the way into a squat on them
  stand_on_balls: () => [
    {
      angles: { 'ankle.dorsiflexion': -20, 'toes.extension': 35, ...armsForward(30, 20) },
      free: ['pelvis.flexion', 'hip.flexion', 'ankle.dorsiflexion', 'toes.extension', 'root.x', 'root.z'],
      touch: ON_BALLS,
      clear: ['heelL', 'heelR'],
      balance: true,
    },
  ],
  crouch_half: () => crouch(100, 75, 45, armsForward(45, 25)),
  squat_full: () => crouch(100, 130, 20, armsForward(60, 30)),
  // the full squat a rise goes through (owner, 2026-12-20: "depois de agachado, com os dois pés no chão retos, então subir com a base reta"): both feet flat, the pelvis down to 55 % of its
  // height standing; the knees at 105 keep the heels down (past it the ankle runs out and the heels come up, as in `squat_full`)
  squat_flat: () => crouch(110, 105, 45, armsForward(45, 25)),
  // one knee down (the right), the left foot flat in front: the genuflection that starts and ends the floor transfers (VanSant's asymmetric squat, half kneel)
  kneel_one: () => [
    {
      angles: { 'hipL.flexion': 85, 'kneeL.flexion': 95, 'hipR.flexion': -5, ...KNEELING_R, ...armsForward(15, 20) },
      // the right shank and foot keep their angles (KNEELING_LEG) from the first knee down to the last: its knee and toes stay on the floor, a rigid pair that does not slide
      free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'root.x', 'root.z'],
      touch: ['heelL', 'ballL', 'kneeR', 'toesR'],
      balance: true,
    },
  ],
  // the half kneel of the last push of a rise from the floor (owner, 2026-12-20: "mão na coxa no último impulso"): the right knee down, the left foot flat ahead, the left hand on the left thigh
  // above the knee (the arm pushes the trunk up off it), the right arm hanging forward, the trunk leaning over the front thigh. VanSant 1988: the asymmetric squat of the adult rise; the hand on the
  // thigh is the common push of a rise (declared angles: no source gives them)
  kneel_one_hand: () => KNEEL_ONE_HAND,
  kneel_one_hand_m: () => mirrored(KNEEL_ONE_HAND),
  // the right knee down, the left leg swinging forward with the foot tucked over the floor: the steps between both knees and the half kneel
  kneel_tuck: () => KNEEL_TUCK,
  kneel_tuck_m: () => mirrored(KNEEL_TUCK),
  kneel_swing: () => KNEEL_SWING,
  kneel_swing_m: () => mirrored(KNEEL_SWING),
  kneel_step: () => KNEEL_STEP,
  kneel_push: () => KNEEL_PUSH,
  kneel_push_m: () => mirrored(KNEEL_PUSH),
  kneel_off: () => KNEEL_OFF,
  kneel_off_m: () => mirrored(KNEEL_OFF),
  crouch_hand: () => CROUCH_HAND,
  crouch_hand_m: () => mirrored(CROUCH_HAND),
  rise_lunge: () => RISE_LUNGE,
  rise_lunge_m: () => mirrored(RISE_LUNGE),
  rise_sag: () => RISE_SAG,
  rise_sag_m: () => mirrored(RISE_SAG),
  rise_tall: () => RISE_TALL,
  rise_tall_m: () => mirrored(RISE_TALL),
  rise_close: () => RISE_CLOSE,
  rise_close_m: () => mirrored(RISE_CLOSE),
  rise_set: () => RISE_SET,
  rise_set_m: () => mirrored(RISE_SET),
  crouch_set: () => CROUCH_SET,
  crouch_set_m: () => mirrored(CROUCH_SET),
  kneel_step_m: () => mirrored(KNEEL_STEP),
  // three quarters onto the belly from the side: the step of a roll from the side onto the belly
  prone_turn_l: () => PRONE_TURN,
  prone_turn_r: () => mirrored(PRONE_TURN),
  // a quarter off the back onto the left side: the step of a roll from the back onto the side
  supine_turn_l: () => SUPINE_TURN,
  roll_side_l: () => ROLL_SIDE,
  prone_tuck_l: () => PRONE_TUCK,
  prone_tuck_r: () => mirrored(PRONE_TUCK),
  hip_roll_l: () => HIP_ROLL,
  hip_roll_r: () => mirrored(HIP_ROLL),
  hip_side_l: () => HIP_SIDE,
  hip_side_r: () => mirrored(HIP_SIDE),
  roll_side_r: () => mirrored(ROLL_SIDE),
  // the left knee down beside the right, its heel drawn up behind toward the buttock (the foot off the floor): the pass from one knee to both, on three supports
  kneel_lift_l: () => [
    {
      // the hips move together, as in kneeling on both knees: the knees land side by side where kneel_both has them
      angles: { 'hip.flexion': 0, 'kneeL.flexion': 130, 'ankleL.dorsiflexion': -30, ...KNEELING_R, ...armsForward(15, 20) },
      free: ['pelvis.flexion', 'hip.flexion', 'root.x', 'root.z'],
      touch: ['kneeL', 'kneeR', 'toesR'],
      clear: ['heelL', 'archL', 'ballL', 'toesL'],
      balance: true,
    },
  ],
  // both knees, the hips over the knees, the toes tucked under (the position the floor transfers pass through); both shanks keep the kneeling leg's angles
  kneel_both: () => [
    {
      angles: { 'hip.flexion': 0, 'knee.flexion': KNEELING_R['kneeR.flexion'], 'toes.extension': KNEELING_R['toesR.extension'], 'ankle.dorsiflexion': KNEELING_R['ankleR.dorsiflexion'], ...armsForward(10, 15) },
      free: ['pelvis.flexion', 'hip.flexion', 'root.x', 'root.z'],
      touch: ['kneeL', 'kneeR', 'toesL', 'toesR'],
      balance: true,
    },
  ],
  // the legs crossed, the knees out and up, the feet under the opposite shins on their outer borders: the hip flexed, abducted and turned out as Ganokroj et al. 2021 measured
  // (87.7, 28.9, 62; the solver keeps them in `CROSS_LEGGED`)
  // sitting with the knees up and the feet flat where the squat left them: the buttocks went down behind the heels
  sit_knees_up: () => [
    {
      angles: { 'pelvis.flexion': -10, 'hip.flexion': 100, 'knee.flexion': 115, 'lumbar.flexion': 15, 'thoracic.flexion': 10, 'shoulder.flexion': 45, 'elbow.flexion': 60 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR', 'heelL', 'ballL', 'heelR', 'ballR'],
      balance: true,
    },
  ],
  // sitting with the feet lifted off the floor, balanced on the buttocks: the legs are free to cross or to stretch without dragging the feet
  sit_feet_up: () => [
    {
      angles: { 'pelvis.flexion': -15, 'hip.flexion': 95, 'knee.flexion': 100, 'lumbar.flexion': 20, 'thoracic.flexion': 10, 'shoulder.flexion': 50, 'elbow.flexion': 40 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'knee.flexion', 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR'],
      clear: ['heelL', 'archL', 'ballL', 'toesL', 'heelR', 'archR', 'ballR', 'toesR'],
      balance: true,
    },
  ],
  sit_cross: (): readonly Spec[] => [
    {
      angles: { 'pelvis.flexion': -15, 'hipL.flexion': 80, 'hipR.flexion': 70, 'hip.abduction': 30, 'hip.internalRotation': -62, 'kneeL.flexion': 120, 'kneeR.flexion': 128, 'ankle.dorsiflexion': -10, 'ankle.inversion': 3, 'lumbar.flexion': 15, 'thoracic.flexion': 10, 'shoulder.flexion': 30, 'elbow.flexion': 60 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hipL.flexion', 'hipR.flexion', 'hip.abduction', 'hip.internalRotation', 'kneeL.flexion', 'kneeR.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      // Ganokroj 2021: hip flexion 87.7, abduction 28.9 cross-legged
      bounds: CROSS_LEGGED,
      touch: ['buttockL', 'buttockR', ['heelL', 'archL', 'ballL', 'toesL', 'shankL'], ['heelR', 'archR', 'ballR', 'toesR', 'shankR']],
      balance: true,
    },
    // a body whose weight sits behind the seat (a child's big head, a heavy trunk) props itself on the hands beside the hips
    {
      angles: { 'pelvis.flexion': -15, 'hipL.flexion': 80, 'hipR.flexion': 70, 'hip.abduction': 30, 'hip.internalRotation': -62, 'kneeL.flexion': 120, 'kneeR.flexion': 128, 'ankle.dorsiflexion': -10, 'ankle.inversion': 3, 'lumbar.flexion': 15, 'thoracic.flexion': 10, 'shoulder.flexion': -25, 'shoulder.abduction': 15, 'elbow.flexion': 5, 'forearm.pronation': 74, 'wrist.flexion': -60 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hipL.flexion', 'hipR.flexion', 'hip.abduction', 'hip.internalRotation', 'kneeL.flexion', 'kneeR.flexion', 'ankle.dorsiflexion', 'shoulder.flexion', 'shoulder.abduction', 'shoulder.internalRotation', 'elbow.flexion', 'forearm.pronation', 'wrist.flexion', 'root.x', 'root.z'],
      // Ganokroj 2021: hip flexion 87.7, abduction 28.9 cross-legged
      bounds: CROSS_LEGGED,
      touch: ['buttockL', 'buttockR', ['heelL', 'archL', 'ballL', 'toesL', 'shankL'], ['heelR', 'archR', 'ballR', 'toesR', 'shankR'], ['handL', 'fingersL'], ['handR', 'fingersR']],
      balance: true,
    },
  ],
  // the forward roll (owner, 2026-12-15): the pelvis' turn about the sagittal axis runs 0 (standing) to 360 (standing again), the angles after it are the rolling body's. Declared angles, solved to the floor:
  // the hands and the balls of the feet, the hips raised and the chin on the chest, the upper back, the rounded back, the seat, the feet landing. The contacts are the support of the moment; a roll is not quasi-static, so no balance
  stand_turned: () => [{ angles: { 'pelvis.flexion': 360 }, touch: FEET_FLAT, free: ['root.x', 'root.z'] }],
  crouch_guard: () => guardCrouch(0),
  side_roll_drop_r: SIDE_ROLL_R.drop,
  side_roll_shoulder_r: SIDE_ROLL_R.shoulder,
  side_roll_back_r: SIDE_ROLL_R.back,
  side_roll_hip_r: SIDE_ROLL_R.hip,
  side_roll_land_r: SIDE_ROLL_R.land,
  side_roll_crouch_r: SIDE_ROLL_R.crouch,
  side_roll_stand_r: SIDE_ROLL_R.stand,
  side_roll_drop_l: () => mirrored(SIDE_ROLL_R.drop()),
  side_roll_shoulder_l: () => mirrored(SIDE_ROLL_R.shoulder()),
  side_roll_back_l: () => mirrored(SIDE_ROLL_R.back()),
  side_roll_hip_l: () => mirrored(SIDE_ROLL_R.hip()),
  side_roll_land_l: () => mirrored(SIDE_ROLL_R.land()),
  side_roll_crouch_l: () => mirrored(SIDE_ROLL_R.crouch()),
  side_roll_stand_l: () => mirrored(SIDE_ROLL_R.stand()),
  roll_set: () => [
    {
      angles: { 'pelvis.flexion': 50, 'hip.flexion': 100, 'knee.flexion': 100, 'lumbar.flexion': 15, 'thoracic.flexion': 10, 'shoulder.flexion': 100, 'elbow.flexion': 10, 'wrist.flexion': -50 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'shoulder.flexion', 'elbow.flexion', 'wrist.flexion', 'root.x', 'root.z'],
      touch: ['ballL', 'ballR', ...HANDS],
    },
  ],
  roll_tuck: () => [
    {
      angles: { 'pelvis.flexion': 100, 'hip.flexion': 75, 'knee.flexion': 25, 'ankle.dorsiflexion': -20, 'toes.extension': 30, ...TUCKED, 'shoulder.flexion': 110, 'elbow.flexion': 40, 'wrist.flexion': -50 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'toes.extension', 'shoulder.flexion', 'elbow.flexion', 'wrist.flexion', 'root.x', 'root.z'],
      touch: ['ballL', 'ballR', ...HANDS],
    },
  ],
  roll_over: (m) => [
    {
      angles: { 'pelvis.flexion': 150, 'hip.flexion': 80, 'knee.flexion': 90, ...TUCKED, 'shoulder.flexion': 120, 'elbow.flexion': 70 },
      free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      touch: [['trunk', 'upperArmL', 'upperArmR']],
      place: [{ parts: ['head'], above: rollHeadClearanceOf(m.stature) }],
    },
  ],
  roll_shoulders: (m) => [
    {
      angles: { 'pelvis.flexion': 195, 'hip.flexion': 110, 'knee.flexion': 115, ...TUCKED, 'shoulder.flexion': 60, 'elbow.flexion': 90 },
      free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      touch: ['trunk'],
      place: [{ parts: ['head'], above: rollHeadClearanceOf(m.stature) }],
    },
  ],
  roll_back: () => [
    {
      angles: { 'pelvis.flexion': 255, 'hip.flexion': 120, 'knee.flexion': 130, ...TUCKED, 'shoulder.flexion': 70, 'elbow.flexion': 100 },
      free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      touch: [['trunk', 'pelvis', 'buttockL', 'buttockR']],
    },
  ],
  // the seat and the feet landing: the sitting posture of the floor transfers, the turn carried on
  roll_sit: () => [
    {
      angles: { 'pelvis.flexion': 345, 'hip.flexion': 115, 'knee.flexion': 125, 'lumbar.flexion': 25, 'thoracic.flexion': 15, 'neck.flexion': 10, 'shoulder.flexion': 60, 'elbow.flexion': 70 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR'],
    },
  ],
  roll_crouch: (m) => turned(GROUND_POSTURES.crouch_half(m), 360),
  // the log roll: lying along the floor, the pelvis tipped back (supine, front) or forward (prone) and turned about its long axis by a quarter each key
  lie_supine: () => lying(-90, 0, ARMS_AT_SIDES),
  lie_folded: () => lying(-90, 0),
  lie_side: () => lying(-90, 90),
  lie_prone: () => lying(-90, 180),
  lie_side_far: () => lying(-90, 270),
  lie_supine_turned: () => lying(-90, 360),
  // on the hands and knees (owner, 2026-12-17: lie down, crawl, get up): the trunk horizontal, the arms and the thighs vertical, the shanks and the tops of the feet on the floor, the head up
  all_fours: () => [
    {
      // the upper back a little extended (as far as it goes), so the head carried ahead looks along the floor and does not hang
      angles: { 'pelvis.flexion': 90, 'hip.flexion': 90, 'knee.flexion': 90, 'ankle.dorsiflexion': -35, 'lumbar.flexion': -5, 'thoracic.flexion': -9, ...HEAD_AHEAD, ...ARMS_DOWN },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'hip.abduction', 'knee.flexion', 'ankle.dorsiflexion', ...ARM_FREE, 'root.x', 'root.z'],
      touch: [...FLAT_HANDS, ['kneeL'], ['kneeR']],
      // the knees under the hips, not drawn together under the body (a strong man's broad thighs pushed his knees 3 cm off the middle line, a base too narrow to crawl on)
      bounds: { ...WRIST_BOUNDS, 'hip.abduction': [0, 15] },
      balance: true,
    },
  ],
  // the hips gone back over the heels on the hands and knees, the head down between the arms: a body caught on its hands gathers itself before it pushes up (held on all fours it was a statue)
  fours_back: () => [
    {
      angles: { 'pelvis.flexion': 84, 'hip.flexion': 104, 'knee.flexion': 110, 'ankle.dorsiflexion': -35, 'lumbar.flexion': 2, 'thoracic.flexion': -2, 'neck.flexion': -14, 'head.flexion': -6, ...ARMS_DOWN, 'shoulder.flexion': 112 },
      free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', ...ARM_FREE, 'root.x', 'root.z'],
      touch: [...FLAT_HANDS, ['kneeL'], ['kneeR']],
      bounds: { ...WRIST_BOUNDS, 'hip.flexion': [98, 115] },
      balance: true,
    },
  ],
  // the push-up position: the hands under the shoulders, the body straight from the head to the toes, the balls of the feet on the floor
  plank: () => [
    {
      angles: { 'pelvis.flexion': 75, 'ankle.dorsiflexion': -35, 'toes.extension': 40, 'lumbar.flexion': 0, ...HEAD_UP, ...ARMS_DOWN },
      free: ['pelvis.flexion', 'ankle.dorsiflexion', 'toes.extension', 'hip.flexion', 'hip.abduction', ...ARM_FREE, 'root.x', 'root.z'],
      touch: [...FLAT_HANDS, ['ballL', 'toesL'], ['ballR', 'toesR']],
      bounds: WRIST_BOUNDS,
      balance: true,
    },
  ],
  // lying face down on the floor, the legs straight, the hands flat beside the chest, the head lifted with the neck extended
  prone_rest: () => [
    {
      angles: { 'pelvis.flexion': 90, 'hip.flexion': 8, 'knee.flexion': 5, 'lumbar.flexion': -4, 'thoracic.flexion': -2, 'ankle.dorsiflexion': -45, ...HEAD_UP, 'shoulder.flexion': -10, 'shoulder.abduction': 35, 'elbow.flexion': 135, 'forearm.pronation': 74, 'wrist.flexion': -40 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', ...ARM_FREE, 'root.x', 'root.z'],
      touch: [['trunk'], ['pelvis'], ['thighL'], ['thighR'], ['kneeL'], ['kneeR'], ...FLAT_HANDS],
      bounds: { ...WRIST_BOUNDS, 'forearm.pronation': [-80, 76] },
      balance: true,
    },
  ],
  // the low crawl (leopard crawl), the stance the commando crawl is made of: the chest and the belly a few centimetres off the floor, the trunk flat, the weight on the forearms (the elbows out and ahead of
  // the shoulders, the forearms along the floor) and on the inner side of the knees and feet (the thighs splayed and turned out, the shins along the floor), the head lifted to look ahead
  crawl_low: (m) => [
    {
      angles: { 'pelvis.flexion': 90, 'hip.flexion': 25, 'hip.abduction': 30, 'hip.internalRotation': -30, 'knee.flexion': 60, 'ankle.dorsiflexion': -25, 'lumbar.flexion': -8, 'thoracic.flexion': -8, ...HEAD_AHEAD, 'shoulder.flexion': 130, 'shoulder.abduction': 35, 'elbow.flexion': 95, 'forearm.pronation': 74, 'wrist.flexion': 0 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'hip.abduction', 'hip.internalRotation', 'knee.flexion', 'ankle.dorsiflexion', ...ARM_FREE],
      touch: [['forearmL'], ['forearmR'], ['elbowL'], ['elbowR'], ['kneeL', 'shankL'], ['kneeR', 'shankR']],
      // the chest and the belly 2 to 5 % of the hip height (2 to 4.7 cm on a man) off the floor, the front of the pelvis as low
      place: [{ parts: ['trunk'], above: 0.02 * m.hipHeight, below: 0.05 * m.hipHeight }, { parts: ['pelvis'], above: 0.02 * m.hipHeight, below: 0.04 * m.hipHeight }],
      bounds: { 'pelvis.flexion': [82, 93], 'lumbar.flexion': [-14, 4], 'thoracic.flexion': [-9, 4], 'hip.abduction': [18, 37], 'hip.internalRotation': [-42, -15], 'knee.flexion': [5, 115], 'wrist.flexion': [-40, 30] },
      balance: true,
    },
  ],
  aim_step: () => AIM_STEP_SPEC,
  aim_step_m: () => mirrored(AIM_STEP_SPEC),
  aim_lunge: () => AIM_LUNGE_SPEC,
  aim_lunge_m: () => mirrored(AIM_LUNGE_SPEC),
  aim_kneel: () => AIM_KNEEL_SPEC,
  aim_kneel_m: () => mirrored(AIM_KNEEL_SPEC),
  aim_kneel_bowed: () => AIM_KNEEL_BOWED_SPEC,
  aim_kneel_bowed_m: () => mirrored(AIM_KNEEL_BOWED_SPEC),
  aim_stooped: () => AIM_STOOPED_SPEC,
  aim_kneel_seated: () => AIM_KNEEL_SEATED_SPEC,
  aim_kneel_seated_m: () => mirrored(AIM_KNEEL_SEATED_SPEC),
  // the front foot off the floor, its knee up: then the leg goes back under the body
  aim_lift: () => AIM_LIFT,
  aim_lift_m: () => mirrored(AIM_LIFT),
  // the front leg on its way back, folded as far as it goes: any straighter its foot sweeps under the floor and the whole body hops over it
  aim_swing: () => AIM_SWING,
  aim_swing_m: () => mirrored(AIM_SWING),
  aim_fold: (m) => armOut(GROUND_POSTURES.kneel_lift_l(m)),
  aim_fold_m: (m) => mirrored(armOut(GROUND_POSTURES.kneel_lift_l(m))),
  aim_prone: () => AIM_PRONE_SPEC,
  aim_prone_fours: () => AIM_PRONE_FOURS_SPEC,
  aim_prone_fours_m: () => mirrored(AIM_PRONE_FOURS_SPEC),
  aim_prone_plank: () => AIM_PRONE_PLANK_SPEC,
  aim_prone_plank_m: () => mirrored(AIM_PRONE_PLANK_SPEC),
  aim_prone_knee: () => AIM_PRONE_KNEE_SPEC,
  aim_prone_knee_m: () => mirrored(AIM_PRONE_KNEE_SPEC),
  ...KO_POSTURES,
  groin_fold_l: () => groinFold('l'),
  groin_fold_r: () => groinFold('r'),
  groin_step_l: () => groinStep('l'),
  groin_step_r: () => groinStep('r'),
  groin_lift: () => GROIN_LIFT_SPEC,
  groin_pass: () => GROIN_PASS_SPEC,
  groin_trail: () => GROIN_TRAIL_SPEC,
  groin_kneel: () => GROIN_KNEEL_SPEC,
  groin_knee: () => GROIN_KNEE_SPEC,
  groin_bow: () => GROIN_BOW_SPEC,
  groin_side_l: () => GROIN_SIDE_SPEC,
  groin_side_r: () => mirrored(GROIN_SIDE_SPEC),
  ...SWEEP_POSTURES,
  ...SHOVE_POSTURES,
  ...SEAT_RISE_POSTURES,
  prone_knee_l: (): readonly Spec[] => PRONE_KNEE,
  prone_knee_r: (): readonly Spec[] => mirrored(PRONE_KNEE),
  sit_long: (): readonly Spec[] => [
    {
      angles: { 'pelvis.flexion': -25, 'hip.flexion': 65, 'ankle.dorsiflexion': -20, 'lumbar.flexion': 10, 'shoulder.flexion': -10, 'shoulder.abduction': 15, 'elbow.flexion': 5, 'forearm.pronation': 74, 'wrist.flexion': -60, 'neck.flexion': 10 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'shoulder.flexion', 'shoulder.abduction', 'elbow.flexion', 'forearm.pronation', 'wrist.flexion', 'wrist.radialDeviation', 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR', ['heelL', 'shankL'], ['heelR', 'shankR'], ['handL', 'fingersL'], ['handR', 'fingersR']],
      balance: true,
    },
    // the trunk upright over the seat, the hands resting on the thighs (a broad trunk whose flanks keep the hands off the floor)
    {
      angles: { 'pelvis.flexion': -5, 'hip.flexion': 85, 'ankle.dorsiflexion': -20, 'lumbar.flexion': 10, 'thoracic.flexion': 10, 'shoulder.flexion': 30, 'shoulder.abduction': 10, 'elbow.flexion': 50, 'neck.flexion': 10 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'root.x', 'root.z'],
      touch: ['buttockL', 'buttockR', ['heelL', 'shankL'], ['heelR', 'shankR']],
      balance: true,
    },
  ],
}
