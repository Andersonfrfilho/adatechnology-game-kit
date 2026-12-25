import type { GroundClipDef, GroundClipKey, GroundCycleDef } from './clip-def'
import type { GroundPostureId } from './posture-id'
import type { GroundKeySpec } from './solve'
import type { GroundPart } from './volume'

/**
 * Face down with a gun (owner, 2026-12-23): from one knee both knees go down, the hand that works no gun takes the floor, the legs go back and the chest comes down onto the elbows, the gun hand
 * ahead all the way; and back up the same way. The angles are declared (no source measures them) and solved to the floor for each body.
 */
export const AIM_PRONE = {
  lie: (side: 'r' | 'l'): string => `aim_prone_lie_${side}`,
  rise: (side: 'r' | 'l'): string => `aim_prone_rise_${side}`,
  lain: (side: 'r' | 'l'): string => `aim_prone_lain_${side}`,
} as const
/** The clips a body lies down with a gun with, in the order they are first wanted. */
export const aimProneClips = (side: 'r' | 'l'): readonly string[] => [AIM_PRONE.lie(side), AIM_PRONE.lain(side), AIM_PRONE.rise(side)]

const HEAD_UP = { 'neck.flexion': -29, 'head.flexion': -14 } as const
/** The arm of the gun reaching ahead, over the head as the trunk goes down; the gun's own hold is laid on it. */
const GUN_ARM = { 'shoulderR.flexion': 135, 'shoulderR.abduction': 10, 'elbowR.flexion': 25 } as const
/** The other hand flat on the floor under its shoulder. */
const PROP_ARM = { 'shoulderL.flexion': 95, 'elbowL.flexion': 5, 'forearmL.pronation': 74, 'wristL.flexion': -55 } as const
const PROP_FREE = ['shoulderL.flexion', 'shoulderL.abduction', 'shoulderL.internalRotation', 'elbowL.flexion', 'forearmL.pronation', 'wristL.flexion', 'wristL.radialDeviation'] as const
const PROP_HAND: readonly (readonly GroundPart[])[] = [['handL'], ['fingersL']]
const PROP_BOUNDS = { 'wristL.flexion': [-58, 20], 'hip.abduction': [0, 15] } as const

/** On both elbows, the legs long and a little apart, the chest off the floor so the eyes come behind the sights. */
export const AIM_PRONE_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 82, 'hip.flexion': -4, 'hip.abduction': 12, 'knee.flexion': 4, 'ankle.dorsiflexion': -45, 'lumbar.flexion': -8, 'thoracic.flexion': -5, ...HEAD_UP, 'shoulder.flexion': 110, 'shoulder.abduction': 12, 'elbow.flexion': 42 },
    free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'shoulder.flexion', 'root.x', 'root.z'],
    bounds: { 'pelvis.flexion': [74, 90] },
    touch: [['pelvis'], ['thighL'], ['thighR'], ['elbowL'], ['elbowR']],
    balance: true,
  },
]
/** On both knees and the hand that works no gun. */
export const AIM_PRONE_FOURS_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 80, 'hip.flexion': 85, 'knee.flexion': 95, 'ankle.dorsiflexion': 5, 'toes.extension': 50, 'lumbar.flexion': -5, 'thoracic.flexion': -9, ...HEAD_UP, ...PROP_ARM, ...GUN_ARM },
    free: ['pelvis.flexion', 'pelvis.lateralFlexion', 'lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'hip.abduction', 'knee.flexion', 'ankle.dorsiflexion', ...PROP_FREE, 'root.x', 'root.z'],
    bounds: { ...PROP_BOUNDS, 'pelvis.lateralFlexion': [-8, 8] },
    touch: [...PROP_HAND, ['kneeL'], ['kneeR']],
    balance: true,
  },
]
/** On the same hand and the toes, the legs long behind. */
export const AIM_PRONE_PLANK_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 78, 'hip.abduction': 8, 'ankle.dorsiflexion': -30, 'toes.extension': 40, 'lumbar.flexion': -4, 'thoracic.flexion': -6, ...HEAD_UP, ...PROP_ARM, ...GUN_ARM },
    free: ['pelvis.flexion', 'pelvis.lateralFlexion', 'ankle.dorsiflexion', 'toes.extension', 'hip.flexion', ...PROP_FREE, 'root.x', 'root.z'],
    bounds: { ...PROP_BOUNDS, 'pelvis.lateralFlexion': [-8, 8], 'hip.flexion': [-8, 20] },
    touch: [...PROP_HAND, ['ballL', 'toesL'], ['ballR', 'toesR']],
  },
]
/** The knee of the firing side up under its hip, the other leg long behind on its toes, the hand pushing the chest off the floor. */
export const AIM_PRONE_KNEE_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 75, 'hipR.flexion': 85, 'kneeR.flexion': 95, 'ankleR.dorsiflexion': -10, 'hipL.flexion': 10, 'kneeL.flexion': 10, 'ankleL.dorsiflexion': -30, 'toesL.extension': 40, 'lumbar.flexion': -5, 'thoracic.flexion': -9, ...HEAD_UP, ...PROP_ARM, ...GUN_ARM },
    free: ['pelvis.flexion', 'pelvis.lateralFlexion', 'lumbar.flexion', 'hipR.flexion', 'kneeR.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'toesL.extension', ...PROP_FREE, 'root.x', 'root.z'],
    bounds: { 'wristL.flexion': [-58, 20], 'pelvis.lateralFlexion': [-20, 20], 'kneeL.flexion': [0, 25], 'hipR.flexion': [70, 100] },
    touch: [...PROP_HAND, ['kneeR'], ['toesL', 'ballL']],
  },
]

const NAMES = {
  lie: { en: 'Lie down with a gun', 'pt-BR': 'Deitar com a arma' },
  rise: { en: 'Up from the belly with a gun', 'pt-BR': 'Levantar do chão com a arma' },
  lain: { en: 'Aiming face down', 'pt-BR': 'Mirar deitado' },
} as const
const SIDES = ['r', 'l'] as const
const TOES: readonly GroundPart[] = ['ballL', 'toesL', 'ballR', 'toesR']
const KNEES: readonly GroundPart[] = ['kneeL', 'kneeR']
const of = (side: 'r' | 'l', posture: string): GroundPostureId => (side === 'r' ? posture : `${posture}_m`) as GroundPostureId
/** From one knee: the front foot comes back, both knees down, the free hand on the floor, the legs back, the chest down. */
const lieKeys = (side: 'r' | 'l'): readonly GroundClipKey[] => {
  const prop = [side === 'r' ? 'handL' : 'handR', side === 'r' ? 'fingersL' : 'fingersR'] as const satisfies readonly GroundPart[]
  const back = [side === 'r' ? 'kneeR' : 'kneeL', side === 'r' ? 'toesR' : 'toesL'] as const satisfies readonly GroundPart[]
  return [
    { posture: of(side, 'aim_kneel'), after: 0, label: 'knee' },
    { posture: of(side, 'aim_lift'), after: 0.2, label: 'knee', anchor: back, dynamic: true },
    { posture: of(side, 'aim_swing'), after: 0.18, label: 'knees', anchor: back, dynamic: true },
    { posture: of(side, 'aim_fold'), after: 0.16, label: 'knees', anchor: back, dynamic: true },
    { posture: 'kneel_both', after: 0.18, label: 'knees', anchor: back, dynamic: true },
    { posture: of(side, 'aim_prone_fours'), after: 0.54, label: 'fours', anchor: KNEES, carried: true },
    { posture: of(side, 'aim_prone_plank'), after: 0.3, label: 'plank', anchor: prop, dynamic: true },
    { posture: 'aim_prone', after: 0.42, label: 'prone', anchor: TOES, dynamic: true },
  ]
}
/** The hand pushes the chest up, the firing side's knee comes under and then the other, and the front foot goes ahead. */
const riseKeys = (side: 'r' | 'l'): readonly GroundClipKey[] => {
  const prop = [side === 'r' ? 'handL' : 'handR', side === 'r' ? 'fingersL' : 'fingersR'] as const satisfies readonly GroundPart[]
  const back = [side === 'r' ? 'kneeR' : 'kneeL', side === 'r' ? 'toesR' : 'toesL'] as const satisfies readonly GroundPart[]
  return [
    { posture: 'aim_prone', after: 0, label: 'prone' },
    { posture: of(side, 'aim_prone_plank'), after: 0.42, label: 'plank', anchor: TOES, dynamic: true },
    { posture: of(side, 'aim_prone_knee'), after: 0.36, label: 'knee_up', anchor: prop, dynamic: true },
    { posture: of(side, 'aim_prone_fours'), after: 0.32, label: 'fours', anchor: prop, dynamic: true },
    { posture: 'kneel_both', after: 0.54, label: 'knees', anchor: KNEES, carried: true },
    { posture: of(side, 'aim_fold'), after: 0.2, label: 'knees', anchor: back, dynamic: true },
    { posture: of(side, 'aim_swing'), after: 0.16, label: 'knees', anchor: back, dynamic: true },
    { posture: of(side, 'aim_lift'), after: 0.18, label: 'knee', anchor: back, dynamic: true },
    { posture: of(side, 'aim_kneel'), after: 0.24, label: 'knee', anchor: back, dynamic: true },
  ]
}
export const AIM_PRONE_CLIPS: readonly GroundClipDef[] = SIDES.flatMap((side): GroundClipDef[] => [
  { id: AIM_PRONE.lie(side), name: NAMES.lie, sources: ['prone_shooters'], keys: () => lieKeys(side), loop: false, startsWhere: `aim_kneel_down_${side}` },
  { id: AIM_PRONE.rise(side), name: NAMES.rise, sources: ['prone_shooters'], keys: () => riseKeys(side), loop: false, startsWhere: AIM_PRONE.lie(side) },
])
export const AIM_PRONE_CYCLES: readonly GroundCycleDef[] = SIDES.map((side) => ({ id: AIM_PRONE.lain(side), name: NAMES.lain, sources: ['prone_shooters'], posture: 'aim_prone', after: AIM_PRONE.lie(side) }))
