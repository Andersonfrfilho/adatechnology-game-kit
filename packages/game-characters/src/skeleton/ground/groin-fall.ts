import type { GroundClipDef, GroundClipKey } from './clip-def'
import type { GroundPostureId } from './posture-id'
import type { GroundKeySpec } from './solve'
import type { GroundPart } from './volume'

/**
 * The fall of a man kicked in the groin (owner, 2026-12-27: "dar chute nas genitais do homem isso faz ele cair"): nobody throws him, the pain folds him. He bends over the blow with the knees
 * together and both hands at the lower belly (`groin_fold_*`), goes down on one knee and the other (`groin_knee`, `groin_kneel`), bows down over them (`groin_bow`) and tips onto a side curled up
 * (`groin_side_*`), the hands there all the way: they take no part of the fall. Declared angles inside the joints' ranges and declared times: no source measures them.
 */

type FallSide = 'l' | 'r'
/** Both hands over the lower belly with the trunk bent over them and to the side he falls on (palms to the body, one under the other): FITTED on the 1.76 m man, 12 mm from the skin's place at the most. The angles are the body's own, so a shorter or a taller one has them at the same place. */
const HANDS_FOLDED = {
  l: {
    'shoulderL.flexion': 20, 'shoulderL.abduction': 39, 'shoulderL.internalRotation': 66, 'elbowL.flexion': 103, 'forearmL.pronation': 22, 'wristL.flexion': 9,
    'shoulderR.flexion': 5, 'shoulderR.abduction': 10, 'shoulderR.internalRotation': 50, 'elbowR.flexion': 83, 'forearmR.pronation': 35, 'wristR.flexion': 10,
  },
  r: {
    'shoulderL.flexion': 18, 'shoulderL.abduction': 28, 'shoulderL.internalRotation': 66, 'elbowL.flexion': 96, 'forearmL.pronation': 19, 'wristL.flexion': 9,
    'shoulderR.flexion': 5, 'shoulderR.abduction': 25, 'shoulderR.internalRotation': 50, 'elbowR.flexion': 92, 'forearmR.pronation': 42, 'wristR.flexion': 8,
  },
} as const
/** The same as he steps back, the spine rounded farther. */
const HANDS_STEPPING = {
  l: {
    'shoulderL.flexion': 15, 'shoulderL.abduction': 38, 'shoulderL.internalRotation': 60, 'elbowL.flexion': 109, 'forearmL.pronation': 33, 'wristL.flexion': 4,
    'shoulderR.flexion': 10, 'shoulderR.abduction': 14, 'shoulderR.internalRotation': 57, 'elbowR.flexion': 85, 'forearmR.pronation': 48, 'wristR.flexion': -24,
  },
  r: {
    'shoulderL.flexion': 15, 'shoulderL.abduction': 29, 'shoulderL.internalRotation': 61, 'elbowL.flexion': 103, 'forearmL.pronation': 28, 'wristL.flexion': 7,
    'shoulderR.flexion': 13, 'shoulderR.abduction': 32, 'shoulderR.internalRotation': 60, 'elbowR.flexion': 96, 'forearmR.pronation': 32, 'wristR.flexion': -16,
  },
} as const
/** The same with the spine rounded farther and straight, on the knees and on the side. */
const HANDS_CURLED = {
  'shoulderL.flexion': 15, 'shoulderL.abduction': 33, 'shoulderL.internalRotation': 60, 'elbowL.flexion': 106, 'forearmL.pronation': 31, 'wristL.flexion': 8,
  'shoulderR.flexion': 11, 'shoulderR.abduction': 23, 'shoulderR.internalRotation': 58, 'elbowR.flexion': 91, 'forearmR.pronation': 39, 'wristR.flexion': -17,
} as const
/** The left arm on the left side: its elbow in against the flank, under the body; out as the other is it propped the trunk and the hips 25 cm off the floor. */
const ARM_UNDER = { 'shoulderL.flexion': -10, 'shoulderL.abduction': -6, 'shoulderL.internalRotation': 35, 'elbowL.flexion': 110, 'forearmL.pronation': 63, 'wristL.flexion': 33 } as const
const CURLED = { 'lumbar.flexion': 35, 'thoracic.flexion': 24, 'neck.flexion': 22, 'head.flexion': 8, ...HANDS_CURLED } as const

/**
 * The spine bent to the side he falls on as he folds (degrees, half in the lumbar and half in the thoracic): the side of the leg that kicked him, her head 10 to 25 cm to the other one at the
 * contact, upright again 0.3 s later). Straight down his head touched her face.
 */
const ASIDE = 14
const aside = (side: FallSide): GroundKeySpec['angles'] => {
  const each = side === 'l' ? ASIDE / 2 : -ASIDE / 2
  return { 'lumbar.lateralFlexion': each, 'thoracic.lateralFlexion': each }
}

/** Bent over the blow, both feet flat where they were, the knees in against each other: the hips back, so the head comes down short of whoever kicked him (at 0.7 m it went into her guard). */
export const groinFold = (side: FallSide): readonly GroundKeySpec[] => [
  {
    angles: { 'pelvis.flexion': 9, 'hip.flexion': 36, 'hip.internalRotation': 8, 'hip.abduction': -2, 'knee.flexion': 30, 'lumbar.flexion': 26, 'thoracic.flexion': 20, 'neck.flexion': 32, 'head.flexion': 6, ...aside(side), ...HANDS_FOLDED[side] },
    free: ['ankle.dorsiflexion', 'ankle.inversion', 'root.x', 'root.z'],
    touch: ['heelL', 'heelR', 'ballL', 'ballR'],
  },
]
/** The weight on the left foot, the right one off the floor behind, on its way back to where its toes will be. */
export const groinStep = (side: FallSide): readonly GroundKeySpec[] => [
  {
    angles: { 'pelvis.flexion': 12, 'hipL.flexion': 62, 'kneeL.flexion': 58, 'hipR.flexion': 52, 'kneeR.flexion': 112, 'ankleR.dorsiflexion': 5, 'toesR.extension': 50, 'hip.abduction': -4, ...CURLED, ...aside(side), ...HANDS_STEPPING[side] },
    free: ['ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL'],
    clear: ['toesR', 'ballR'],
  },
]
/** The right knee down where the hips were, the left foot still in its place ahead, the trunk bent over the hands: the foot of the knee that goes down is lifted back, it does not drag. */
export const GROIN_KNEE_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 12, 'hipL.flexion': 95, 'kneeL.flexion': 100, 'hipR.flexion': 22, 'kneeR.flexion': 110, 'ankleR.dorsiflexion': 10, 'toesR.extension': 60, 'hip.abduction': -4, ...CURLED },
    free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'root.x', 'root.z'],
    touch: ['heelL', 'ballL', 'kneeR', 'toesR'],
  },
]
/** The left foot drawn up off the floor (`groin_lift`), carried back under the thigh with that hip up (`tip` degrees; `groin_pass`) and trailed behind it (`groin_trail`) to beside the other: straight down the foot dragged 17 cm over the floor. */
const passing = (hip: number, knee: number, ankle: number, tip: number): readonly GroundKeySpec[] => [
  {
    angles: { 'pelvis.flexion': 14, 'pelvis.lateralFlexion': -tip, 'lumbar.lateralFlexion': tip, 'hipL.flexion': hip, 'kneeL.flexion': knee, 'ankleL.dorsiflexion': ankle, 'toesL.extension': 50, 'hipL.internalRotation': 6, 'hipR.flexion': 28, 'kneeR.flexion': 110, 'ankleR.dorsiflexion': 10, 'toesR.extension': 60, 'hip.abduction': -4, ...CURLED },
    free: ['pelvis.flexion', 'hipR.flexion', 'root.x', 'root.z'],
    touch: ['kneeR', 'toesR'],
    clear: ['heelL', 'ballL', 'toesL'],
  },
]
export const GROIN_LIFT_SPEC = passing(112, 140, 24, 10)
export const GROIN_PASS_SPEC = passing(62, 142, 10, 16)
export const GROIN_TRAIL_SPEC = passing(46, 138, -30, 12)
/** Down on both knees, side by side, sitting back a little, the toes under. */
export const GROIN_KNEEL_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 25, 'hip.flexion': 45, 'hip.abduction': -4, 'knee.flexion': 110, 'ankle.dorsiflexion': 10, 'toes.extension': 60, ...CURLED },
    free: ['pelvis.flexion', 'hip.flexion', 'root.x', 'root.z'],
    touch: ['kneeL', 'kneeR', 'toesL', 'toesR'],
  },
]
/** Bowed down over the knees, the head near the floor: from here the curled body only has to tip onto its side. */
export const GROIN_BOW_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 65, 'hip.flexion': 95, 'hip.abduction': -4, 'knee.flexion': 114, 'ankle.dorsiflexion': 10, 'toes.extension': 60, ...CURLED },
    free: ['pelvis.flexion', 'hip.flexion', 'root.x', 'root.z'],
    touch: ['kneeL', 'kneeR', 'toesL', 'toesR'],
  },
]
/** On the left side, curled up over the hands. */
export const GROIN_SIDE_SPEC: readonly GroundKeySpec[] = [
  { angles: { 'pelvis.flexion': 87, 'pelvis.twist': -90, 'lumbar.lateralFlexion': -8, 'hip.flexion': 72, 'hip.abduction': -2, 'knee.flexion': 95, 'ankle.dorsiflexion': -20, 'neck.lateralFlexion': 22, ...CURLED, ...ARM_UNDER }, free: ['root.x', 'root.z'] },
]

const key = (posture: GroundPostureId, after: number, label: string, extra: Partial<GroundClipKey> = {}): GroundClipKey => ({ posture, after, label, ...extra })
const FEET: readonly GroundPart[] = ['ballL', 'ballR']

/** The fall onto the `side` (the body's own) and the rise from there, the way it came down: back over onto the knees and up from them by `rise` (the keys from both knees to standing), the hands on the belly until then. */
export const groinClips = (side: FallSide, rise: () => readonly GroundClipKey[]): readonly GroundClipDef[] => {
  const left = side === 'l'
  const lying: GroundPostureId = `groin_side_${side}`
  return [
    {
      id: left ? 'groin_fall_left' : 'groin_fall_right',
      name: left ? { en: 'Kicked in the groin (down on the left side)', 'pt-BR': 'Chute na virilha (cai para a esquerda)' } : { en: 'Kicked in the groin (down on the right side)', 'pt-BR': 'Chute na virilha (cai para a direita)' },
      sources: ['groin_declared'],
      loop: false,
      keys: () => [
        key('stand', 0, 'stand'),
        key(`groin_fold_${side}`, 0.36, 'fold', { anchor: FEET, dynamic: true }),
        // bent there a moment, the weight going over to the foot that stays
        key(`groin_fold_${side}`, 0.12, 'fold', { anchor: ['heelL', 'ballL'], dynamic: true }),
        // one knee, then the other: straight down on both with the feet in place the body went half a metre forward, over whoever kicked it
        key(`groin_step_${side}`, 0.2, 'knees', { anchor: ['heelL', 'ballL'], dynamic: true }),
        key('groin_knee', 0.24, 'knees', { anchor: ['heelL', 'ballL'], dynamic: true }),
        // a beat on that knee: the body's weight goes over from the foot to it before the foot leaves (otherwise the knee slid 6 cm)
        key('groin_knee', 0.13, 'knees', { anchor: ['kneeR'], dynamic: true }),
        key('groin_lift', 0.13, 'knees', { anchor: ['kneeR'], dynamic: true }),
        key('groin_pass', 0.16, 'knees', { anchor: ['kneeR'], dynamic: true }),
        key('groin_trail', 0.09, 'knees', { anchor: ['kneeR'], dynamic: true }),
        key('groin_kneel', 0.12, 'knees', { anchor: ['kneeR'], dynamic: true, hold: 0.06 }),
        key('groin_bow', 0.4, 'side', { anchor: ['kneeL', 'kneeR'], dynamic: true }),
        key(lying, 0.48, 'side', { roll: 'twist' }),
      ],
    },
    {
      id: left ? 'groin_get_up_left' : 'groin_get_up_right',
      name: left ? { en: 'Get up after a kick in the groin (from the left side)', 'pt-BR': 'Levantar do chute na virilha (de lado, esquerda)' } : { en: 'Get up after a kick in the groin (from the right side)', 'pt-BR': 'Levantar do chute na virilha (de lado, direita)' },
      sources: ['groin_declared', 'vansant1988'],
      loop: false,
      startsWhere: left ? 'groin_fall_left' : 'groin_fall_right',
      keys: () => [
        key(lying, 0, 'side', { hold: 0.25 }),
        key('groin_bow', 0.75, 'knees', { roll: 'twist' }),
        // up on the knees, slowly
        key('groin_kneel', 1, 'knees', { anchor: ['kneeL', 'kneeR'], dynamic: true }),
        ...rise(),
      ],
    },
  ]
}
