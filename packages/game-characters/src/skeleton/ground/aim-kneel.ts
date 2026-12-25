import type { GroundClipDef, GroundClipKey, GroundCycleDef } from './clip-def'
import type { GroundPostureId } from './posture-id'
import type { GroundKeySpec } from './solve'
import type { GroundPart } from './volume'

/**
 * Down on one knee with a gun (owner, 2026-12-23, from three photos of kneeling shooters): the knee of the firing side on the floor with the toes tucked under behind it, the other foot flat ahead
 * with its knee at about 90 degrees, the trunk upright over the hips; and lower, sitting back on the heel. The upper body is as standing (safariland.com, "Pistol shooting from a kneeling position":
 * "the upper body mechanics are identical"), the seat on the heel with the toes dug in is the marksman's (everydaymarksman.co). The angles are read off the photos: no source measures them.
 */
export const AIM_KNEEL = {
  down: (side: 'r' | 'l'): string => `aim_kneel_down_${side}`,
  up: (side: 'r' | 'l'): string => `aim_kneel_up_${side}`,
  held: (side: 'r' | 'l'): string => `aim_kneel_held_${side}`,
  sit: (side: 'r' | 'l'): string => `aim_kneel_sit_${side}`,
  unsit: (side: 'r' | 'l'): string => `aim_kneel_unsit_${side}`,
  seated: (side: 'r' | 'l'): string => `aim_kneel_seated_${side}`,
  bow: (side: 'r' | 'l'): string => `aim_kneel_bow_${side}`,
  unbow: (side: 'r' | 'l'): string => `aim_kneel_unbow_${side}`,
  bowed: (side: 'r' | 'l'): string => `aim_kneel_bowed_${side}`,
  stoop: (side: 'r' | 'l'): string => `aim_kneel_stoop_${side}`,
  unstoop: (side: 'r' | 'l'): string => `aim_kneel_unstoop_${side}`,
  stooped: (side: 'r' | 'l'): string => `aim_kneel_stooped_${side}`,
} as const
/** The clips of the kneel on one knee, in the order they are first wanted. */
export const aimKneelClips = (side: 'r' | 'l'): readonly string[] => [AIM_KNEEL.down(side), AIM_KNEEL.held(side), AIM_KNEEL.up(side), AIM_KNEEL.sit(side), AIM_KNEEL.seated(side), AIM_KNEEL.unsit(side), AIM_KNEEL.bow(side), AIM_KNEEL.bowed(side), AIM_KNEEL.unbow(side), AIM_KNEEL.stoop(side), AIM_KNEEL.stooped(side), AIM_KNEEL.unstoop(side)]

const TUCKED_TOES = { 'ankleR.dorsiflexion': 12, 'toesR.extension': 60 } as const
const LEGS = ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'root.x', 'root.z'] as const
/** The front knee is declared, not free: as open as leaves the foot where the kneel had it (1 cm on bodies of 1.50 to 1.95 m); free, the foot slid back 16 cm. */
const SEATED_LEGS = ['pelvis.flexion', 'hipL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'ankleR.dorsiflexion', 'root.x', 'root.z'] as const
const ON_THE_KNEE: readonly GroundPart[] = ['heelL', 'ballL', 'kneeR', 'toesR']
const FRONT_FOOT = ['heelL', 'ballL'] as const satisfies readonly GroundPart[]

/** On the right knee; the left one is its mirror (`postures.ts`). */
export const AIM_KNEEL_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 5, 'hipL.flexion': 88, 'hipL.abduction': 8, 'kneeL.flexion': 92, 'hipR.flexion': 0, 'kneeR.flexion': 108, ...TUCKED_TOES },
    free: LEGS,
    bounds: { 'pelvis.flexion': [0, 12] },
    touch: ON_THE_KNEE,
    balance: true,
  },
]
/** Sitting back on the right heel: the hips tip forward under the weight and the loin takes it back, so the arms hold the gun from a trunk as upright as standing. */
export const AIM_KNEEL_SEATED_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 8, 'hipL.flexion': 101, 'hipL.abduction': 7, 'kneeL.flexion': 68, 'hipR.flexion': 38, 'kneeR.flexion': 134, 'ankleR.dorsiflexion': 18, 'toesR.extension': 60, 'lumbar.flexion': -8 },
    free: SEATED_LEGS,
    bounds: { 'pelvis.flexion': [0, 10] },
    touch: ON_THE_KNEE,
    balance: true,
  },
]

/** Bowed over the front leg, the hand of the firing side down at its ankle: the hips and the loin share the bow, the legs stay as they knelt. */
export const AIM_KNEEL_BOWED_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 24, 'hipL.flexion': 118, 'hipL.abduction': 8, 'kneeL.flexion': 92, 'hipR.flexion': 24, 'kneeR.flexion': 108, ...TUCKED_TOES, 'lumbar.flexion': 24, 'thoracic.flexion': 12, 'shoulder.flexion': 58, 'elbow.flexion': 12 },
    free: LEGS,
    bounds: { 'pelvis.flexion': [20, 28] },
    touch: ON_THE_KNEE,
    balance: true,
  },
]
const ON_THE_BALLS: readonly GroundPart[] = ['ballL', 'ballR', 'toesL', 'toesR']
/**
 * Down to the floor before the feet, for a thing that lies there: a squat on the balls of the feet, the back rounded over the thighs. Down on the knee the firing shoulder is a foot behind where it
 * stood and the hand does not get to the floor ahead. The elbows are folded: the arms are taken where they go afterwards, and straight down here a hand under the floor lifts the whole body off it.
 */
export const AIM_STOOPED_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 30, 'hip.flexion': 118, 'hip.abduction': 14, 'knee.flexion': 130, 'ankle.dorsiflexion': 20, 'toes.extension': 25, 'lumbar.flexion': 50, 'thoracic.flexion': 33, 'shoulder.flexion': 60, 'elbow.flexion': 110 },
    free: ['pelvis.flexion', 'hip.flexion', 'ankle.dorsiflexion', 'toes.extension', 'root.x', 'root.z'],
    bounds: { 'pelvis.flexion': [22, 38] },
    touch: ON_THE_BALLS,
    balance: true,
  },
]
const BACK_FOOT: readonly GroundPart[] = ['heelR', 'archR', 'ballR', 'toesR']
/** The foot of the firing side on its way back, the weight on the front leg. */
export const AIM_STEP_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 3, 'hipL.flexion': 30, 'hipL.abduction': 3, 'kneeL.flexion': 32, 'hipR.flexion': -2, 'kneeR.flexion': 62, 'ankleR.dorsiflexion': 5, 'toesR.extension': 15 },
    free: ['hipL.flexion', 'ankleL.dorsiflexion', 'root.x', 'root.z'],
    touch: FRONT_FOOT,
    clear: ['kneeR', ...BACK_FOOT],
    place: [{ parts: BACK_FOOT, above: 0.03 }],
  },
]
/** Its toes down behind, where they stay under the kneel (within 1 cm on bodies of 1.50 to 1.95 m), the knee still in the air: the body goes straight down from here, the trunk upright and the eyes on the target. */
export const AIM_LUNGE_SPEC: readonly GroundKeySpec[] = [
  {
    angles: { 'pelvis.flexion': 4, 'hipL.flexion': 65, 'hipL.abduction': 6.5, 'kneeL.flexion': 65, 'hipR.flexion': -20, 'kneeR.flexion': 45, 'ankleR.dorsiflexion': 15, 'toesR.extension': 50 },
    free: ['hipL.flexion', 'ankleL.dorsiflexion', 'kneeR.flexion', 'ankleR.dorsiflexion', 'root.x', 'root.z'],
    touch: [...FRONT_FOOT, 'toesR'],
    clear: ['kneeR'],
  },
]

const NAMES = {
  down: { en: 'Down on one knee', 'pt-BR': 'Ajoelhar para atirar' },
  up: { en: 'Up from one knee', 'pt-BR': 'Levantar do joelho' },
  held: { en: 'On one knee', 'pt-BR': 'De joelho no chão' },
  sit: { en: 'Sit back on the heel', 'pt-BR': 'Sentar no calcanhar' },
  unsit: { en: 'Up off the heel', 'pt-BR': 'Sair do calcanhar' },
  bow: { en: 'Bow to the ankle', 'pt-BR': 'Curvar até o tornozelo' },
  unbow: { en: 'Up from the ankle', 'pt-BR': 'Voltar do tornozelo' },
  bowed: { en: 'Bowed to the ankle', 'pt-BR': 'Curvado até o tornozelo' },
  stoop: { en: 'Stoop to the floor', 'pt-BR': 'Abaixar até o chão' },
  unstoop: { en: 'Up from the floor', 'pt-BR': 'Voltar do chão' },
  stooped: { en: 'Stooped to the floor', 'pt-BR': 'Abaixado até o chão' },
  seated: { en: 'Sitting on the heel', 'pt-BR': 'Sentado no calcanhar' },
} as const

const SIDES = ['r', 'l'] as const
const stepsOf = (side: 'r' | 'l'): { readonly id: (posture: string) => GroundPostureId; readonly parts: (parts: readonly GroundPart[]) => readonly GroundPart[] } => {
  const swap = (part: GroundPart): GroundPart => (side === 'r' ? part : (part.replace(/([LR])$/, (at) => (at === 'L' ? 'R' : 'L')) as GroundPart))
  return { id: (posture) => (side === 'r' ? posture : `${posture}_m`) as GroundPostureId, parts: (parts) => parts.map(swap) }
}
/** The foot of the firing side steps back, its toes land and the body goes down between the feet until the knee is on the floor; the front foot stays where it stood. */
const downKeys = (side: 'r' | 'l'): readonly GroundClipKey[] => {
  const { id, parts } = stepsOf(side)
  const front = parts(FRONT_FOOT)
  return [
    { posture: 'stand', after: 0, label: 'stand' },
    { posture: id('aim_step'), after: 0.24, label: 'kneel', anchor: front, dynamic: true },
    { posture: id('aim_lunge'), after: 0.24, label: 'kneel', anchor: front, dynamic: true },
    { posture: id('aim_kneel'), after: 0.36, label: 'knee', anchor: parts([...FRONT_FOOT, 'toesR']), carried: true },
  ]
}
const upKeys = (side: 'r' | 'l'): readonly GroundClipKey[] => {
  const { id, parts } = stepsOf(side)
  const front = parts(FRONT_FOOT)
  return [
    { posture: id('aim_kneel'), after: 0, label: 'knee' },
    { posture: id('aim_lunge'), after: 0.38, label: 'rise', anchor: parts([...FRONT_FOOT, 'toesR']), carried: true },
    { posture: id('aim_step'), after: 0.26, label: 'rise', anchor: front, dynamic: true },
    { posture: id('rise_set'), after: 0.22, label: 'stand', anchor: front, dynamic: true },
    { posture: 'stand', after: 0.12, label: 'stand', anchor: front, dynamic: true },
  ]
}
type Held = 'aim_kneel' | 'aim_kneel_seated' | 'aim_kneel_bowed'
const shiftKeys = (side: 'r' | 'l', from: Held, to: Held): readonly GroundClipKey[] => {
  const { id, parts } = stepsOf(side)
  return [
    { posture: id(from), after: 0, label: 'knee' },
    { posture: id(to), after: 0.4, label: to === 'aim_kneel_seated' ? 'sit' : 'knee', anchor: parts(ON_THE_KNEE), carried: true },
  ]
}
/** Straight down and up on both feet, over the balls of them: the same for either hand. Between the squat and the balls of the feet the legs are carried: blended, both feet slid 11 cm. */
const stoopKeys = (from: GroundPostureId, to: GroundPostureId): readonly GroundClipKey[] => [
  { posture: from, after: 0, label: 'stand' },
  { posture: 'stand_on_balls', after: to === 'stand' ? 0.75 : 0.22, label: to === 'stand' ? 'up' : 'down', anchor: ON_THE_BALLS, carried: to === 'stand' },
  { posture: to, after: to === 'stand' ? 0.3 : 0.58, label: to === 'stand' ? 'stand' : 'hold', anchor: ON_THE_BALLS, carried: to !== 'stand' },
]
export const AIM_KNEEL_CLIPS: readonly GroundClipDef[] = SIDES.flatMap((side): GroundClipDef[] => [
  { id: AIM_KNEEL.down(side), name: NAMES.down, sources: ['kneeling_shooters'], keys: () => downKeys(side), loop: false },
  { id: AIM_KNEEL.up(side), name: NAMES.up, sources: ['kneeling_shooters'], keys: () => upKeys(side), loop: false, startsWhere: AIM_KNEEL.down(side) },
  { id: AIM_KNEEL.sit(side), name: NAMES.sit, sources: ['kneeling_shooters'], keys: () => shiftKeys(side, 'aim_kneel', 'aim_kneel_seated'), loop: false, startsWhere: AIM_KNEEL.down(side) },
  { id: AIM_KNEEL.unsit(side), name: NAMES.unsit, sources: ['kneeling_shooters'], keys: () => shiftKeys(side, 'aim_kneel_seated', 'aim_kneel'), loop: false, startsWhere: AIM_KNEEL.sit(side) },
  { id: AIM_KNEEL.bow(side), name: NAMES.bow, sources: ['kneeling_shooters'], keys: () => shiftKeys(side, 'aim_kneel', 'aim_kneel_bowed'), loop: false, startsWhere: AIM_KNEEL.down(side) },
  { id: AIM_KNEEL.unbow(side), name: NAMES.unbow, sources: ['kneeling_shooters'], keys: () => shiftKeys(side, 'aim_kneel_bowed', 'aim_kneel'), loop: false, startsWhere: AIM_KNEEL.bow(side) },
  { id: AIM_KNEEL.stoop(side), name: NAMES.stoop, sources: ['hemmerich2006'], keys: () => stoopKeys('stand', 'aim_stooped'), loop: false },
  { id: AIM_KNEEL.unstoop(side), name: NAMES.unstoop, sources: ['hemmerich2006'], keys: () => stoopKeys('aim_stooped', 'stand'), loop: false, startsWhere: AIM_KNEEL.stoop(side) },
])
export const AIM_KNEEL_CYCLES: readonly GroundCycleDef[] = SIDES.flatMap((side): GroundCycleDef[] => [
  { id: AIM_KNEEL.held(side), name: NAMES.held, sources: ['kneeling_shooters'], posture: stepsOf(side).id('aim_kneel'), after: AIM_KNEEL.down(side) },
  { id: AIM_KNEEL.seated(side), name: NAMES.seated, sources: ['kneeling_shooters'], posture: stepsOf(side).id('aim_kneel_seated'), after: AIM_KNEEL.sit(side) },
  { id: AIM_KNEEL.bowed(side), name: NAMES.bowed, sources: ['kneeling_shooters'], posture: stepsOf(side).id('aim_kneel_bowed'), after: AIM_KNEEL.bow(side) },
  { id: AIM_KNEEL.stooped(side), name: NAMES.stooped, sources: ['hemmerich2006'], posture: 'aim_stooped', after: AIM_KNEEL.stoop(side) },
])
