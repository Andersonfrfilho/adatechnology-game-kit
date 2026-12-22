import type { AnimationCategory, BodyAnimation } from '../animation-catalogue'
import { centreOfMass } from '../interaction/check'
import type { BodyMeasures } from '../measures'
import { createPosedSkeleton, poseSkeleton } from '../skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton'
import { GROUND_POSTURES, GROUND_SOURCES, rollHeadClearanceOf } from './postures'
import type { GroundPostureId } from './postures'
import type { GroundSequenceKey } from './sequence-key'
import { CRAWL_HANDS_KNEES, CRAWL_PRONE, cycleKeysOf } from './crawl'
import { contactOf, pointOf, rollShift } from './contact-roll'
import type { CycleGait } from './crawl'
import { TOUCH_BAND, declaredPose, meets, solveGroundKey, solveGroundPosture } from './solve'
import type { GroundKeySpec, SolvedKey } from './solve'
import { ELEMENT_STRIDE, GROUND_PARTS, axisOf, centreInto, groundBody, groundVolumeOf, partHeights, partIndex, shiftBody, turnBody } from './volume'
import type { GroundPart, GroundVolume } from './volume'

type Names = Readonly<Record<'en' | 'pt-BR', string>>

/**
 * The ground clips (owner, 2026-12-15): each a chain of postures of `GROUND_POSTURES` with the time between them, solved for one body. They are building blocks: an interaction
 * (push, stumble, fall, lie, get up, help up) chains them with `groundKeysOf` (its `start` and `at` continue a chain where another ended), and the mannequin area plays each one alone, from standing back to standing.
 *
 * A key names a posture, the seconds since the key before (`after`), how long the body holds it (`hold`, a static phase: the contacts touch and the centre of mass stands over the
 * support), and the parts that stay where they were in the key before (`anchor`: a foot that does not slide, the buttocks that land under where they were). Between keys the angles
 * blend (smoothstep, as every clip of the catalogue); every frame `placeGroundFrame` moves the body over the floor so the anchored parts of the transition stay where they were (a
 * blended root alone drifts them: a loaded foot slid 2.5 to 6 cm in a crouch) and puts it on the floor (`groundBody`).
 *
 * Durations: no source opened gives the time to crouch, kneel or sit down (the floor-rise studies time the whole rise: Schwickert et al. 2016, 3.7 s from lying to standing at 20 to
 * 50 years); the times of a transition here are declared estimates, at real time, and grow with age by the ratio of the older to the younger medians of that study (5.7 / 3.7 at 60
 * and over, linear from 50).
 */
export type GroundClipKey = {
  readonly posture: GroundPostureId
  /** Seconds since the key before, at the reference age (the first key: 0). */
  readonly after: number
  /** Seconds the posture is held after reaching it (a static phase). */
  readonly hold?: number
  /** The parts that stay where they were in the key before, all the way from that key to this one (a loaded foot, the buttocks): the root follows them every frame. */
  readonly anchor?: readonly GroundPart[]
  /** The caption from this key on. */
  readonly label: string
  /**
   * The transition into this key keeps the contacts the two postures share on the floor all along (its in-betweens are solved for them) but not the weight over them: a knee lands, the legs go
   * back, the body is lowered onto its chest. Like `dynamic`, the floor checks that read the weight's place and the parts that stay put do not apply to it.
   */
  readonly carried?: boolean
  /** For a carried step: the angles that move to keep the shared contacts on the floor in its in-betweens, by `joint.axis` (default: those either posture frees). Fewer keep the rest of the body on the blend of the two postures. */
  readonly track?: readonly string[]
  /** The transition into this key is not quasi-static (the weight goes over the support, as in a roll): it has no balanced in-betweens, and the floor checks that read the weight's place and the parts that stay put do not apply to it (the body must rest on the floor in every frame). */
  readonly dynamic?: boolean
  /**
   * The transition into this key rolls the body over the floor about this axis of the pelvis (`flexion`: forward, `lateralFlexion` and `twist`: sideways), dynamic too. A forward roll's keys
   * go over the floor by the height of the centre of mass times the turn; a sideways roll gets an in-between key every `ROLL_STEP` degrees, each placed so the point of the body on the
   * floor does not slide (`rollKeys`).
   */
  readonly roll?: 'flexion' | 'lateralFlexion' | 'twist'
  /** The body goes back to the place the clip started at on the way into this key (a loop of a roll, which travels): at a walking pace, standing, nothing else about it changes. */
  readonly returns?: boolean
  /** The body passes through this key without stopping (the keys of a roll between its first and its last). */
  readonly through?: boolean
  /**
   * A dynamic step into this key turns the body over on the floor, lying at both ends: it rolls over the parts it rests on instead of turning about its root (`turnOver` in `groundKeysOf`).
   * Only the turn over onto the hands and knees (`overToFours`) asks for it: every other clip keeps the placing it had (the log roll's arms going onto the chest went through it before).
   */
  readonly turnsOver?: boolean
}

export type GroundClipDef = {
  readonly id: string
  readonly name: Names
  readonly sources: readonly (keyof typeof GROUND_SOURCES)[]
  /** The keys for a body (the strategy may depend on it). */
  keys(m: BodyMeasures): readonly GroundClipKey[]
  /** The clip plays once instead of looping (a transition: it starts and ends in different postures). Default: it loops. */
  readonly loop?: boolean
  /** The first key starts where the last key of this clip (by id) ends, root and all: a clip that continues another (getting up from where lying down ended). */
  readonly startsWhere?: string
}

export const GROUND_CAPTIONS: Readonly<Record<string, Names>> = {
  stand: { en: 'stand', 'pt-BR': 'em pé' },
  down: { en: 'down', 'pt-BR': 'descer' },
  hold: { en: 'hold', 'pt-BR': 'manter' },
  up: { en: 'up', 'pt-BR': 'subir' },
  kneel: { en: 'kneel', 'pt-BR': 'ajoelhar' },
  sit: { en: 'sit', 'pt-BR': 'sentar' },
  set: { en: 'hands down', 'pt-BR': 'apoiar as mãos' },
  tuck: { en: 'tuck the chin, hips up', 'pt-BR': 'queixo no peito, quadril alto' },
  roll: { en: 'roll', 'pt-BR': 'rolar' },
  tip: { en: 'over the foot', 'pt-BR': 'tombar sobre o pé' },
  land: { en: 'feet down', 'pt-BR': 'pés no chão' },
  rise: { en: 'rise', 'pt-BR': 'levantar' },
  back: { en: 'back to the mark', 'pt-BR': 'voltar à marca' },
  lie: { en: 'lie down', 'pt-BR': 'deitado' },
  side: { en: 'on the side', 'pt-BR': 'de lado' },
  prone: { en: 'face down', 'pt-BR': 'de bruços' },
  lunge: { en: 'one foot back', 'pt-BR': 'um pé atrás' },
  knee: { en: 'one knee down', 'pt-BR': 'um joelho no chão' },
  knees: { en: 'both knees down', 'pt-BR': 'os dois joelhos no chão' },
  fours: { en: 'hands and knees', 'pt-BR': 'de quatro' },
  plank: { en: 'legs back, on the hands and toes', 'pt-BR': 'pernas para trás, mãos e pontas dos pés' },
  lower: { en: 'lower the body', 'pt-BR': 'baixar o corpo' },
  push: { en: 'push up', 'pt-BR': 'empurrar o chão' },
  crouch: { en: 'crouch', 'pt-BR': 'agachar' },
  buckle: { en: 'the knees give', 'pt-BR': 'os joelhos cedem' },
  seat: { en: 'down hard', 'pt-BR': 'senta no chão' },
  lean: { en: 'off balance', 'pt-BR': 'perde o equilíbrio' },
  catch: { en: 'the hands take the fall', 'pt-BR': 'as mãos amortecem' },
  bend: { en: 'one knee up, the other hand down', 'pt-BR': 'dobra uma perna, apoia a outra mão' },
  both: { en: 'both knees up, both hands down', 'pt-BR': 'dobra a outra perna, apoia a outra mão' },
  over: { en: 'the weight over the feet', 'pt-BR': 'o peso sobre os pés' },
  knee_up: { en: 'one knee under the hip', 'pt-BR': 'um joelho sob o quadril' },
}

const FEET: readonly GroundPart[] = ['ballL', 'ballR']
const HAND_PARTS: readonly GroundPart[] = ['handL', 'fingersL', 'handR', 'fingersR']
const key = (posture: GroundPostureId, after: number, label: string, extra: Partial<GroundClipKey> = {}): GroundClipKey => ({ posture, after, label, ...extra })

/**
 * The end of every rise from the floor (owner, 2026-12-20: "levantar com apoio de braço"): from the hands and knees the hands push the trunk up onto both knees (`kneel_both`), the heel of the
 * front leg draws up (`kneel_tuck`), the knee comes up with the foot folded behind (`kneel_swing`), the foot swings through under it (`kneel_step`) and lands into the half kneel, the hand on
 * that thigh; pushing on it the body comes up onto that foot with the back foot lifted (`crouch_hand`), sets it down beside the other into a full squat with both feet flat (`squat_flat`) and
 * stands up on that base (VanSant 1988, the adult's asymmetric squat with the arms pushing). Straight from the hands and knees to the half kneel the swinging foot went through the floor and
 * the floor lifted the body 18 cm; straight from the half kneel to standing the back foot dragged along the floor. `side` is the leg that comes forward (`l`: the left foot, the right knee
 * down); `toKneel` the seconds from the hands and knees to the half kneel, `toCrouch` from there to the full squat, `toStand` from the squat to standing (0.65 s and more: up from the squat in
 * 0.4 s the pelvis rose 5 cm a frame, 3 m/s).
 */
const riseFromFours = (side: 'l' | 'r', toKneel: number, toCrouch: number, toStand: number): readonly GroundClipKey[] => {
  const knee: readonly GroundPart[] = side === 'l' ? ['kneeR'] : ['kneeL']
  const front: readonly GroundPart[] = side === 'l' ? ['heelL', 'ballL'] : ['heelR', 'ballR']
  const m = side === 'l' ? '' : '_m'
  return [
    key('kneel_both', toKneel * 0.4, 'knees', { anchor: ['kneeL', 'kneeR'], carried: true }),
    key(`kneel_tuck${m}` as GroundPostureId, toKneel * 0.15, 'step', { anchor: knee, dynamic: true }),
    key(`kneel_swing${m}` as GroundPostureId, toKneel * 0.15, 'step', { anchor: knee, dynamic: true }),
    // the foot swung through in front with the knee up (`kneel_step`), then set down into the half kneel: carried straight from the swing to the half kneel, the in-betweens held the foot
    // behind and then swung the thigh 34 degrees in one frame (review, 2026-12-20)
    key(`kneel_step${m}` as GroundPostureId, toKneel * 0.15, 'step', { anchor: knee, dynamic: true }),
    key(`kneel_one_hand${m}` as GroundPostureId, toKneel * 0.15, 'knee', { anchor: knee, dynamic: true, hold: 0.12 }),
    // the hand on the knee, the back knee off the floor onto its toes (`kneel_push`), the toes lifted straight up (`kneel_off`), the foot brought forward in the air (`crouch_hand`), held just
    // over its place (`crouch_set`) and set down beside the other in the full squat (`squat_flat`), and up on that base: the front foot holds its place from the half kneel, both feet theirs
    // from the squat (owner, 2026-12-20: "o pé arrasta até subir, e isso não é possível")
    key(`kneel_push${m}` as GroundPostureId, (toCrouch * 3) / 14, 'crouch', { anchor: front, dynamic: true }),
    key(`kneel_off${m}` as GroundPostureId, toCrouch / 7, 'crouch', { anchor: front, dynamic: true }),
    key(`crouch_hand${m}` as GroundPostureId, (toCrouch * 3) / 14, 'crouch', { anchor: front, dynamic: true }),
    key(`crouch_set${m}` as GroundPostureId, (toCrouch * 3) / 14, 'crouch', { anchor: front, dynamic: true }),
    key('squat_flat', (toCrouch * 3) / 14, 'crouch', { anchor: front, dynamic: true }),
    key('stand', toStand, 'stand', { anchor: ['heelL', 'ballL', 'heelR', 'ballR'], carried: true, hold: 0.2 }),
  ]
}
/**
 * The end of a rise from the floor for a tired or weak body, one leg after the other (owner, 2026-12-21: "quando estamos cansados, ou pessoas que não têm muita força, usam uma perna depois
 * a outra"): as `riseFromFours` up to the half kneel with the hand on the thigh and the back knee off the floor (`kneel_push`), then up over the front leg with the back toes where they
 * knelt lifted (`kneel_off`, `rise_lunge`), nearly straight on it (`rise_tall`), the back foot lifted and brought forward (`rise_close`) and set down beside the other: no full squat on both feet. `wobble`: the
 * front knee gives for a moment on the way up and the hand presses the thigh again (`rise_sag`; the owner's "bambeada"), then it goes on up. `side` the leg that comes forward. The seconds
 * from the half kneel to standing are `toCrouch` and `toStand` as the firm rise's (the wobble adds 0.55 s).
 */
const riseFromFoursTired = (side: 'l' | 'r', toKneel: number, toCrouch: number, toStand: number, wobble: boolean): readonly GroundClipKey[] => {
  const front: readonly GroundPart[] = side === 'l' ? ['heelL', 'ballL'] : ['heelR', 'ballR']
  const m = side === 'l' ? '' : '_m'
  const firm = riseFromFours(side, toKneel, toCrouch, toStand)
  // up to the back toes lifted (`kneel_off`): the front foot holds its place from there to standing, the back one is off the floor until it is set down beside it
  const kneel = firm.slice(0, firm.findIndex((k) => k.posture === `kneel_off${m}`) + 1)
  const lunge = key(`rise_lunge${m}` as GroundPostureId, toCrouch * 0.3, 'rise', { anchor: front, dynamic: true })
  return [
    ...kneel,
    lunge,
    ...(wobble
      ? [
          key(`rise_sag${m}` as GroundPostureId, 0.25, 'rise', { anchor: front, dynamic: true }),
        ]
      : []),
    // out of the sag straight on up, slower (stopped again at the lunge, the knee gave, came up and waited)
    key(`rise_tall${m}` as GroundPostureId, toCrouch * 0.25 + (wobble ? 0.4 : 0), 'rise', { anchor: front, dynamic: true }),
    key(`rise_close${m}` as GroundPostureId, toCrouch * 0.15 + toStand * 0.3, 'stand', { anchor: front, dynamic: true }),
    key(`rise_set${m}` as GroundPostureId, toStand * 0.2, 'stand', { anchor: front, dynamic: true }),
    // the back foot set down beside the front one, which holds its place (anchored on both feet, the stance's own width moved the front foot 2.7 cm)
    key('stand', toStand * 0.5, 'stand', { anchor: front, carried: true, hold: 0.2 }),
  ]
}
/**
 * Over onto the hands and knees from the floor (`from`: flat on the back, on a hip, already on the side): off the back a quarter onto the side (`supine_turn_l`) and onto it, or from the hip down
 * onto the side through the hip halfway down (`hip_roll_*`, the legs long in front: the under foot held the body 15 cm up on the floor without it; `hip_side_*`, both knees a little bent; off the back `roll_side_l`, the under leg straight and the upper one across it: from the propped hip it lifted the pelvis 3 cm over
 * both ends), three quarters onto the belly with the shoulder and the hip still down (`prone_turn_*`), the chest down with both knees bent and the feet up off the floor (`prone_tuck_*`: with the
 * legs long the feet dragged 19 to 67 cm as the hip went over; carried, its in-betweens stopped short and an elbow went 22 degrees in a frame), the legs stretched out on the belly (`prone_rest`),
 * and the hands push the body up onto the knees (`all_fours`). Straight from a hip to the hands and knees the body stood up on its feet; straight from the back or the side onto the belly the trunk turned half sat up in the air (a
 * ball, the pelvis 16 cm over both ends): every quarter of the roll has its key, the body low on the floor between them. `toSide`, `toProne`, `toFours` the seconds of each part.
 */
const overToFours = (side: 'l' | 'r', from: 'back' | 'hip' | 'side', toSide: number, toProne: number, toFours: number): readonly GroundClipKey[] => [
  ...(from === 'back' ? [key('supine_turn_l', toSide * 0.5, 'turn', { dynamic: true, turnsOver: true }), key('roll_side_l', toSide * 0.5, 'side', { dynamic: true, turnsOver: true })] : []),
  ...(from === 'hip'
    ? [
        key(side === 'l' ? 'hip_roll_l' : 'hip_roll_r', toSide * 0.5, 'side', { anchor: side === 'l' ? ['buttockL'] : ['buttockR'], dynamic: true }),
        key(side === 'l' ? 'hip_side_l' : 'hip_side_r', toSide * 0.5, 'side', { anchor: side === 'l' ? ['buttockL'] : ['buttockR'], dynamic: true }),
      ]
    : []),
  key(side === 'l' ? 'prone_turn_l' : 'prone_turn_r', toProne * 0.3, 'over', { dynamic: true, turnsOver: true }),
  key(side === 'l' ? 'prone_tuck_l' : 'prone_tuck_r', toProne * 0.18, 'over', { dynamic: true, turnsOver: true }),
  key('prone_rest', toProne * 0.52, 'over', { dynamic: true, turnsOver: true }),
  ...kneesUnder(side, toFours),
]
/**
 * From the belly onto the hands and knees one leg first (owner, 2026-12-22: "não com uma perna dobrando primeiro que a outra — as duas juntas"): the hands push the chest up and the knee of `side`
 * comes up under its hip with the other leg long (`prone_knee_*`), then the other knee beside it (`all_fours`). `seconds` the whole of it. The firm rises bring the leg that goes ahead after
 * (`riseFromFours`' side) first; the tired forms their strong side's (`tiredRiseOf`).
 */
const kneesUnder = (side: 'l' | 'r', seconds: number): readonly GroundClipKey[] => [
  key(`prone_knee_${side}`, seconds * 0.55, 'knee_up', { anchor: HAND_PARTS, carried: true, track: KNEE_UP_TRACK }),
  key('all_fours', seconds * 0.45, 'fours', { anchor: HAND_PARTS, carried: true, track: FOURS_TRACK }),
]
/**
 * The angles the in-betweens of `kneesUnder` move to keep the hands on the floor: the pelvis and the arms; the legs blend (solved, a knee went 20 to 32 degrees in a frame). On to all fours
 * the shoulders' abduction and the wrists blend too (solved, the heavy body's wrists ran past their range and a shoulder went 14 degrees in a frame).
 */
const KNEE_UP_TRACK: readonly string[] = ['pelvis.flexion', 'shoulder.flexion', 'shoulder.abduction', 'elbow.flexion', 'wrist.flexion']
const FOURS_TRACK: readonly string[] = ['pelvis.flexion', 'shoulder.flexion', 'elbow.flexion']

/** Stand, go down to a posture in `after` seconds with `anchor` in place, hold it, and come back up. */
const downAndUp = (target: GroundPostureId, after: number, anchor: readonly GroundPart[], hold: number): readonly GroundClipKey[] => [
  key('stand', 0, 'stand', { hold: 0.6 }),
  key(target, after, 'hold', { anchor, hold }),
  key('stand', after, 'stand', { anchor, hold: 0.6 }),
]

/**
 * The combat side roll (owner, 2026-12-19), to the body's right or left: from standing into the guard crouch, over the foot on that side onto the back of the shoulder, across the upper
 * back to the other hip, up on the feet facing the way it faced, standing; then back to the mark at a walking pace, standing, so the loop does not jump. It goes over the floor by what it
 * rolls over (`rollKeys`), about 1.5 to 2 m to the side on an adult. Times measured on the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free for all uses), subject 90
 * "wide leg roll" 90_33 to 90_36, the free roll nearest to it (a forward roll from a straddle stand; none on disk rolls sideways; ACCAD's sets on disk are kicks, 100STYLE walks): from
 * leaving the stance to standing again 1.78, 1.85, 1.92 and 1.83 s, the pelvis under 45 cm 0.63 to 0.70 s of it (the roll over the floor), 2.2 to 2.3 m travelled. Here 1.9 s from the guard
 * to standing, 0.6 s of it from the shoulder down to the foot landing. Single subject, one style: a measured pace, not a range.
 */
function sideRollClip(side: 'r' | 'l'): GroundClipDef {
  const right = side === 'r'
  const p = (name: 'drop' | 'shoulder' | 'back' | 'hip' | 'land' | 'crouch' | 'stand'): GroundPostureId => `side_roll_${name}_${side}`
  return {
    id: right ? 'roll_side_right' : 'roll_side_left',
    name: right ? { en: 'Combat side roll (right)', 'pt-BR': 'Rolamento lateral de combate (direita)' } : { en: 'Combat side roll (left)', 'pt-BR': 'Rolamento lateral de combate (esquerda)' },
    sources: ['cmu90', 'lockhart2022'],
    keys: () => [
      key('stand', 0, 'stand', { hold: 0.4 }),
      key('crouch_guard', 0.45, 'crouch', { anchor: FEET, hold: 0.3 }),
      key(p('drop'), 0.3, 'tip', { roll: 'lateralFlexion', through: true }),
      key(p('shoulder'), 0.3, 'roll', { roll: 'lateralFlexion', through: true }),
      key(p('back'), 0.2, 'roll', { roll: 'lateralFlexion', through: true }),
      key(p('hip'), 0.2, 'roll', { roll: 'lateralFlexion', through: true }),
      key(p('land'), 0.2, 'land', { roll: 'lateralFlexion', through: true }),
      // the roll ends in the crouch (not through it): the ease of the roll is its own, the rise to standing another
      key(p('crouch'), 0.25, 'crouch', { roll: 'lateralFlexion' }),
      key(p('stand'), 0.45, 'stand', { anchor: FEET, hold: 0.5 }),
      key(p('stand'), 2, 'back', { returns: true }),
    ],
  }
}

/**
 * The knockout falls and the rises after them (owner, 2026-12-19): limp, the knees give where the body stands (the feet stay), it sits down hard and goes flat; backwards onto its back
 * (`knockout_back`), or onto a side (`knockout_left`, `knockout_right`: the body's own left and right) when the blow pushes it that way. The fall is played at the rate that puts the pelvis under
 * 45 % of the stature in `FALL_MEASURED_KNOCKOUT.within` (`falls.ts`), whatever these times are. The rise from the back sits up (knees up, the feet flat), gets the feet under it into the half
 * crouch and stands; from a side it pushes up onto the hip first. About 3.7 s from the back and 3.8 s from a side: Schwickert et al. 2016, 3.7 s median from lying (supine) to standing at 20 to
 * 50 years (the owner's "3 a 5 s"); the steps are declared shares of it.
 */
const knockoutSideFall = (side: 'l' | 'r'): GroundClipDef => ({
  id: side === 'l' ? 'knockout_left' : 'knockout_right',
  name: side === 'l' ? { en: 'Knocked out (falls to the left)', 'pt-BR': 'Nocaute (cai para a esquerda)' } : { en: 'Knocked out (falls to the right)', 'pt-BR': 'Nocaute (cai para a direita)' },
  sources: ['cmu90falls'],
  loop: false,
  keys: () => [
    key('stand', 0, 'stand'),
    key('ko_buckle', 0.22, 'buckle', { anchor: FEET, dynamic: true }),
    key(side === 'l' ? 'ko_seat_side_l' : 'ko_seat_side_r', 0.22, 'seat', { dynamic: true }),
    key(side === 'l' ? 'ko_side_l' : 'ko_side_r', 0.3, 'side', { anchor: side === 'l' ? ['buttockL'] : ['buttockR'], dynamic: true }),
  ],
})
const knockoutSideRise = (side: 'l' | 'r'): GroundClipDef => ({
  id: side === 'l' ? 'knockout_get_up_left' : 'knockout_get_up_right',
  name: side === 'l' ? { en: 'Get up after a knockout (from the left side)', 'pt-BR': 'Levantar do nocaute (de lado, esquerda)' } : { en: 'Get up after a knockout (from the right side)', 'pt-BR': 'Levantar do nocaute (de lado, direita)' },
  sources: ['schwickert2016', 'vansant1988'],
  loop: false,
  startsWhere: side === 'l' ? 'knockout_left' : 'knockout_right',
  // on the side: over onto the belly, the hands push it up onto the hands and knees, the foot of that side comes forward, the hand on the thigh, up
  keys: () => [
    key(side === 'l' ? 'ko_side_l' : 'ko_side_r', 0, 'side', { hold: 0.25 }),
    ...overToFours(side, 'side', 0, 0.7, 0.75),
    ...riseFromFours(side, 1.1, 0.95, 0.65),
  ],
})
/** A sweep's fall to a side (`side`: the body's left or right; the other leg is the one the sweep took): off the foot of that side, onto the hip and the hand, down on that side. */
const sweepSideFall = (side: 'l' | 'r'): GroundClipDef => ({
  id: side === 'l' ? 'sweep_fall_left' : 'sweep_fall_right',
  name: side === 'l' ? { en: 'Swept down (falls on the left side)', 'pt-BR': 'Rasteira (cai de lado, esquerda)' } : { en: 'Swept down (falls on the right side)', 'pt-BR': 'Rasteira (cai de lado, direita)' },
  sources: ['cmu90falls'],
  loop: false,
  keys: () => {
    const hip: readonly GroundPart[] = side === 'l' ? ['buttockL'] : ['buttockR']
    return [
      key('stand', 0, 'stand'),
      key(side === 'l' ? 'sweep_off_l' : 'sweep_off_r', 0.2, 'swept', { dynamic: true }),
      key(side === 'l' ? 'shove_prop_l' : 'shove_prop_r', 0.25, 'catch', { anchor: hip, dynamic: true }),
      key(side === 'l' ? 'hip_roll_l' : 'hip_roll_r', 0.15, 'side', { anchor: hip, dynamic: true }),
      key(side === 'l' ? 'ko_side_l' : 'ko_side_r', 0.2, 'side', { anchor: hip, dynamic: true }),
    ]
  },
})
const KNOCKOUT_CLIPS: readonly GroundClipDef[] = [
  {
    id: 'knockout_back',
    name: { en: 'Knocked out (falls on the back)', 'pt-BR': 'Nocaute (cai de costas)' },
    sources: ['cmu90falls'],
    loop: false,
    keys: () => [
      key('stand', 0, 'stand'),
      key('ko_buckle', 0.22, 'buckle', { anchor: FEET, dynamic: true }),
      key('ko_seat', 0.22, 'seat', { dynamic: true }),
      key('ko_supine', 0.3, 'lie', { anchor: ['buttockL', 'buttockR'], dynamic: true }),
    ],
  },
  {
    id: 'knockout_get_up_back',
    name: { en: 'Get up after a knockout (from the back)', 'pt-BR': 'Levantar do nocaute (de costas)' },
    sources: ['schwickert2016', 'vansant1988'],
    loop: false,
    startsWhere: 'knockout_back',
    // flat on the back: onto the left side, over onto the belly, the hands push it up onto the hands and knees, the left foot forward, the hand on the thigh, up
    keys: () => [
      key('ko_supine', 0, 'lie', { hold: 0.2 }),
      ...overToFours('l', 'back', 0.55, 0.65, 0.55),
      ...riseFromFours('l', 1.1, 0.95, 0.65),
    ],
  },
  knockoutSideFall('l'),
  knockoutSideRise('l'),
  knockoutSideFall('r'),
  knockoutSideRise('r'),
]

/**
 * The shove falls and the rises after them (owner, 2026-12-20): a body that goes off its balance keeps its tone, unlike the knockout's. It leans away from the push with the arms open
 * (`lean`), then the hands go behind it and take the weight as it sits down (`shove_fall_back`: ends sitting, the palms on the floor), or the near hand props it on the hip it falls to
 * (`shove_fall_left`, `shove_fall_right`), or it pitches forward onto the hands and knees (`shove_fall_forward`: a push from behind); a hard shove goes on from the seat onto the back
 * (`shove_fall_flat`, risen from like a knockout on its back). The fall is played at the rate that puts the pelvis under 45 % of the stature in `FALL_MEASURED_SHOVE.within` (`falls.ts`),
 * whatever these times are; the rises are the owner's "3 a 5 s" (Schwickert et al. 2016, 3.7 s median from lying; from sitting or all fours it is shorter): about 2.4 s from the seat, 2.6 s from
 * the hip, 2.7 s from all fours.
 */
const shoveSideFall = (side: 'l' | 'r'): GroundClipDef => ({
  id: side === 'l' ? 'shove_fall_left' : 'shove_fall_right',
  name: side === 'l' ? { en: 'Shoved down (falls to the left, a hand props it)', 'pt-BR': 'Empurrão (cai para a esquerda, a mão apoia)' } : { en: 'Shoved down (falls to the right, a hand props it)', 'pt-BR': 'Empurrão (cai para a direita, a mão apoia)' },
  sources: ['cmu90falls'],
  loop: false,
  keys: () => [
    key('stand', 0, 'stand'),
    key(side === 'l' ? 'shove_lean_side_l' : 'shove_lean_side_r', 0.2, 'lean', { anchor: FEET, dynamic: true }),
    key(side === 'l' ? 'shove_prop_l' : 'shove_prop_r', 0.3, 'catch', { anchor: side === 'l' ? ['buttockL'] : ['buttockR'], dynamic: true }),
  ],
})
const shoveSideRise = (side: 'l' | 'r'): GroundClipDef => ({
  id: side === 'l' ? 'shove_get_up_left' : 'shove_get_up_right',
  name: side === 'l' ? { en: 'Get up after a shove (from the left hip)', 'pt-BR': 'Levantar do empurrão (do quadril esquerdo)' } : { en: 'Get up after a shove (from the right hip)', 'pt-BR': 'Levantar do empurrão (do quadril direito)' },
  sources: ['schwickert2016', 'vansant1988'],
  loop: false,
  startsWhere: side === 'l' ? 'shove_fall_left' : 'shove_fall_right',
  keys: () => [
    key(side === 'l' ? 'shove_prop_l' : 'shove_prop_r', 0, 'catch', { hold: 0.2 }),
    ...overToFours(side, 'hip', 0.4, 0.65, 0.6),
    ...riseFromFours(side, 1.1, 0.95, 0.65),
  ],
})
/**
 * The rise from the seat (owner, 2026-12-21: "se ele cai sentado de frente, para subir ele deveria dobrar a perna direita mantendo a esquerda reta e apoiar a mão esquerda, daí dobrar a
 * esquerda e apoiar a outra mão e então ir levantando"; "o movimento lateral é deitar novamente"): never over onto a side and the hands and knees. `side` the strong side (`r` a right-handed
 * body: its right knee comes up first, the left hand goes down; `l` the mirror). Firm: both knees up with the feet side by side, the weight forward over them into a full squat with the hands
 * still behind (`seat_lift`), the full squat on flat feet (`squat_flat`) and up on that base. The pelvis only goes up from the seat; about 2.6 s (the owner's "3 a 5 s" from lying, shorter
 * from sitting).
 */
const SEAT_UP_START: readonly GroundClipKey[] = [key('shove_seat_hands', 0, 'catch', { hold: 0.15 })]
const seatRiseStart = (side: 'l' | 'r'): readonly GroundClipKey[] => [
  ...SEAT_UP_START,
  // the in-betweens keep the seat and the other hand down with the legs, the trunk and that arm's shoulder and elbow (the wrist, solved too, ran past its range)
  key(`seat_slide_${side}`, 0.2, 'bend', { anchor: ['buttockL', 'buttockR'], carried: true, track: seatBendTrack(side) }),
  key(`seat_bend_${side}`, 0.25, 'bend', { anchor: ['buttockL', 'buttockR'], carried: true, track: seatBendTrack(side) }),
]
const seatBendTrack = (side: 'l' | 'r'): readonly string[] => {
  const strong = side === 'r' ? 'R' : 'L'
  const other = side === 'r' ? 'L' : 'R'
  return ['pelvis.flexion', `hip${strong}.flexion`, `knee${strong}.flexion`, `ankle${strong}.dorsiflexion`, `hip${other}.flexion`, `shoulder${other}.flexion`, `elbow${other}.flexion`, `shoulder${strong}.abduction`]
}
/** From the seat to the full squat with the hands behind: the strong knee up and the other hand down, the other knee up and the strong hand down, the weight forward over the feet. */
const seatRiseToSquat = (side: 'l' | 'r'): readonly GroundClipKey[] => [
  ...seatRiseStart(side),
  key(`seat_knees_${side}`, 0.4, 'both', { anchor: [...strongFoot(side), 'buttockL', 'buttockR'], carried: true }),
  key(`seat_lift_${side}`, 0.5, 'over', { anchor: ['heelL', 'ballL', 'heelR', 'ballR'], dynamic: true }),
]
/** The strong foot, which holds its place from the moment it comes down to standing. */
const strongFoot = (side: 'l' | 'r'): readonly GroundPart[] => (side === 'l' ? ['heelL', 'ballL'] : ['heelR', 'ballR'])
/** The firm rise from the seat (`shove_get_up_back`: the right knee first, the right-handed body's). */
export const SEAT_RISE = 'shove_get_up_back'
/**
 * The knee each firm rise brings up first, from the seat or off the belly (`prone_knee_*`), in its id without a hand: the seat's the right, the face-down one's the left, the ones that roll
 * over onto the belly the side they roll from. The form of the other strong side is `<id>_firm_<side>` (`firmRiseIdOf`); a rise not here is the same for both hands.
 */
const FIRM_RISE_LEADS: Readonly<Record<string, 'l' | 'r'>> = {
  [SEAT_RISE]: 'r',
  get_up: 'l',
  knockout_get_up_back: 'l',
  knockout_get_up_left: 'l',
  knockout_get_up_right: 'r',
  shove_get_up_left: 'l',
  shove_get_up_right: 'r',
}
/** The firm rise `up` for a body of strong side `side` (owner, 2026-12-22: the strong knee first): `up` itself when its first knee is that side's (`FIRM_RISE_LEADS`), else `<up>_firm_<side>`. */
export const firmRiseIdOf = (up: string, side: 'l' | 'r'): string => (FIRM_RISE_LEADS[up] === undefined || FIRM_RISE_LEADS[up] === side ? up : `${up}_firm_${side}`)
/** The id of the firm rise from the seat for a body of strong side `side`. */
export const seatRiseIdOf = (side: 'l' | 'r'): string => firmRiseIdOf(SEAT_RISE, side)
function seatRise(side: 'l' | 'r'): GroundClipDef {
  return {
    id: seatRiseIdOf(side),
    name: side === 'r' ? { en: 'Get up after a shove (from sitting)', 'pt-BR': 'Levantar do empurrão (sentado)' } : { en: 'Get up after a shove (from sitting, left-handed)', 'pt-BR': 'Levantar do empurrão (sentado, canhoto)' },
    sources: ['schwickert2016', 'vansant1988'],
    loop: false,
    startsWhere: 'shove_fall_back',
    keys: () => [
      ...seatRiseToSquat(side),
      key('squat_flat', 0.45, 'crouch', { anchor: ['ballL', 'ballR'], carried: true }),
      key('stand', 0.65, 'stand', { anchor: ['heelL', 'ballL', 'heelR', 'ballR'], carried: true, hold: 0.2 }),
    ],
  }
}
/**
 * The tired form of the rise from the seat, one leg after the other (`tiredRiseIdOf(SEAT_RISE, side, wobble)`): as the firm one into the full squat with the hands behind, then the strong foot
 * comes up and ahead in the air (`seat_step`, `seat_reach`) and comes down flat with the strong hand on its thigh, the other foot on its ball where it was (`seat_lunge`), the body goes up over the strong leg with the
 * back foot lifted (`seat_rise`; `wobble`: the knee gives for a moment, `seat_sag`) and that foot is brought forward and set down beside the other (the tired rise's `rise_close`, `rise_set`), standing. No full squat
 * on flat feet after the hands leave the floor.
 */
const seatRiseTired = (side: 'l' | 'r', wobble: boolean): GroundClipDef => {
  const firm = seatRise(side)
  const m = side === 'r' ? '_m' : ''
  const front = strongFoot(side)
  const back: readonly GroundPart[] = side === 'r' ? ['ballL', 'toesL'] : ['ballR', 'toesR']
  return {
    ...firm,
    id: tiredRiseIdOf(SEAT_RISE, side, wobble),
    name: { en: `Get up after a shove (from sitting, tired, one leg after the other${wobble ? ', wobbling' : ''})`, 'pt-BR': `Levantar do empurrão (sentado, cansado, uma perna depois a outra${wobble ? ', bambeando' : ''})` },
    keys: () => [
      ...seatRiseToSquat(side),
      key(`seat_step_${side}`, 0.25, 'step', { anchor: back, dynamic: true }),
      // the pelvis comes from behind the feet up over the back one, 0.7 m: in 0.25 s it went 8.6 cm a frame, in 0.45 s it lurched forward at 3 m/s
      key(`seat_reach_${side}`, 0.7, 'step', { anchor: back, dynamic: true }),
      key(`seat_lunge_${side}`, 0.2, 'over', { anchor: back, dynamic: true }),
      key(`seat_rise_${side}`, 0.45, 'rise', { anchor: front, dynamic: true }),
      ...(wobble
        ? [
            key(`seat_sag_${side}`, 0.25, 'rise', { anchor: front, dynamic: true }),
          ]
        : []),
      // the back foot brought forward with the knee up, level (straight from behind to beside the other its toes scraped the floor half way), then just over its place
      key(`rise_close${m}` as GroundPostureId, wobble ? 0.77 : 0.37, 'stand', { anchor: front, dynamic: true }),
      key(`rise_set${m}` as GroundPostureId, 0.13, 'stand', { anchor: front, dynamic: true }),
      key('stand', 0.35, 'stand', { anchor: front, carried: true, hold: 0.2 }),
    ],
  }
}

/**
 * Up from lying face down (`get_up`: the left knee first and the left foot ahead; `get_up_firm_r` the mirror, a right-handed body's firm rise): the hands push the chest off the floor, one knee
 * comes under its hip and then the other (`kneesUnder`; owner, 2026-12-22: never both together), the foot of that leg forward, the hand on the thigh, up (owner, 2026-12-20: "levantar com apoio
 * de braço"); 4 s as before.
 */
function getUp(side: 'l' | 'r'): GroundClipDef {
  return {
    id: firmRiseIdOf('get_up', side),
    name: side === 'l' ? { en: 'Get up from the floor', 'pt-BR': 'Levantar do chão' } : { en: 'Get up from the floor (the right leg first)', 'pt-BR': 'Levantar do chão (a perna direita primeiro)' },
    sources: ['schwickert2016', 'vansant1988'],
    loop: false,
    startsWhere: 'lie_down',
    keys: () => [key('prone_rest', 0, 'prone'), ...kneesUnder(side, 0.75), ...riseFromFours(side, 1.25, 1.03, 0.65)],
  }
}

const SHOVE_CLIPS: readonly GroundClipDef[] = [
  {
    id: 'shove_fall_back',
    name: { en: 'Shoved down (sits, the hands take the fall)', 'pt-BR': 'Empurrão (cai sentado, as mãos amortecem)' },
    sources: ['cmu90falls'],
    loop: false,
    keys: () => [
      key('stand', 0, 'stand'),
      key('shove_lean_back', 0.2, 'lean', { anchor: FEET, dynamic: true }),
      key('shove_seat_hands', 0.3, 'catch', { anchor: ['buttockL', 'buttockR'], dynamic: true }),
    ],
  },
  seatRise('r'),
  {
    id: 'shove_fall_flat',
    name: { en: 'Shoved down hard (sits, the hands take it, then goes back flat)', 'pt-BR': 'Empurrão forte (cai sentado e vai de costas)' },
    sources: ['cmu90falls'],
    loop: false,
    keys: () => [
      key('stand', 0, 'stand'),
      key('shove_lean_back', 0.2, 'lean', { anchor: FEET, dynamic: true }),
      key('shove_seat_hands', 0.24, 'catch', { anchor: ['buttockL', 'buttockR'], dynamic: true }),
      key('ko_supine', 0.3, 'lie', { anchor: ['buttockL', 'buttockR'], dynamic: true }),
    ],
  },
  shoveSideFall('l'),
  shoveSideRise('l'),
  shoveSideFall('r'),
  shoveSideRise('r'),
  {
    id: 'shove_fall_forward',
    name: { en: 'Shoved down from behind (onto the hands and knees)', 'pt-BR': 'Empurrão por trás (cai de quatro)' },
    sources: ['cmu90falls'],
    loop: false,
    keys: () => [
      key('stand', 0, 'stand'),
      key('shove_lean_forward', 0.2, 'lean', { anchor: FEET, dynamic: true }),
      key('all_fours', 0.3, 'catch', { anchor: HAND_PARTS, dynamic: true }),
    ],
  },
  {
    id: 'shove_fall_prone',
    name: { en: 'Shoved down from behind (all the way, onto the belly)', 'pt-BR': 'Empurrão por trás (cai de quatro e vai de bruços)' },
    sources: ['cmu90falls'],
    loop: false,
    // the hands and knees take it (as `shove_fall_forward`), then the arms give and the body goes down onto its chest and belly: the fall all the way down from behind (`fallOutcomeOf`: complete)
    keys: () => [
      key('stand', 0, 'stand'),
      key('shove_lean_forward', 0.2, 'lean', { anchor: FEET, dynamic: true }),
      key('all_fours', 0.3, 'catch', { anchor: HAND_PARTS, dynamic: true }),
      key('prone_rest', 0.35, 'down', { anchor: HAND_PARTS, carried: true }),
    ],
  },
  {
    id: 'shove_get_up_forward',
    name: { en: 'Get up after a shove (from the hands and knees)', 'pt-BR': 'Levantar do empurrão (de quatro)' },
    sources: ['schwickert2016', 'vansant1988'],
    loop: false,
    startsWhere: 'shove_fall_forward',
    // the hips go back over the heels as it gathers itself, the hands down (the same pose held half a second was a statue), and up from there
    // (blended, not solved: the shanks lie flat at both ends and so all the way; solved, the hip jumped 28 degrees in a frame)
    keys: () => {
      const [kneel, ...rest] = riseFromFours('l', 1.1, 0.95, 0.7)
      return [key('all_fours', 0, 'fours'), key('fours_back', 0.55, 'fours', { anchor: ['kneeL', 'kneeR'], dynamic: true }), { ...kneel!, carried: false, dynamic: true }, ...rest]
    },
  },
]

const FIRM_GROUND_CLIPS: readonly GroundClipDef[] = [
  {
    id: 'crouch_half',
    name: { en: 'Crouch (half)', 'pt-BR': 'Agachar (meio)' },
    sources: ['hemmerich2006', 'yamasaki2010', 'kasuyama2009'],
    keys: () => downAndUp('crouch_half', 0.9, FEET, 2),
  },
  {
    id: 'squat_full',
    name: { en: 'Crouch (full squat)', 'pt-BR': 'Agachar (cócoras)' },
    sources: ['hemmerich2006', 'ganokroj2021', 'yamasaki2010', 'kasuyama2009'],
    // up onto the balls of the feet standing (the weight goes over them while the ankle is free), then down on them into the full squat; up the same way. Through the half
    // crouch instead, the heels would lift with the weight still over the arch: an ankle at its 20 degrees cannot carry it over the balls with the heels down
    keys: () => [
      key('stand', 0, 'stand', { hold: 0.6 }),
      key('stand_on_balls', 0.4, 'down', { anchor: FEET }),
      key('squat_full', 0.9, 'hold', { anchor: FEET, hold: 2 }),
      key('stand_on_balls', 0.9, 'up', { anchor: FEET }),
      key('stand', 0.4, 'stand', { anchor: FEET, hold: 0.6 }),
    ],
  },
  // The rolls (owner, 2026-12-15). No source opened gives the angles or the time of a roll (Lockhart et al. 2022 name the forward breakfall with a roll and say its kinematics are still to be studied):
  // the postures are declared estimates solved to the floor (the contacts of each one are its support), the times are declared design choices (about 1.6 s from the hands down to the feet landing, a
  // second and a half to two for a forward roll learned in a class), and the rise from the seat is the floor transfers' (VanSant 1988: the hands and the feet, the trunk forward, an asymmetric squat).
  {
    id: 'roll_forward',
    name: { en: 'Forward roll', 'pt-BR': 'Rolamento para frente' },
    sources: ['lockhart2022', 'vansant1988'],
    keys: () => [
      key('stand', 0, 'stand', { hold: 0.5 }),
      key('roll_set', 0.55, 'set', { anchor: FEET, hold: 0.15 }),
      key('roll_tuck', 0.5, 'tuck', { roll: 'flexion', through: true }),
      key('roll_over', 0.4, 'roll', { roll: 'flexion', through: true }),
      key('roll_shoulders', 0.4, 'roll', { roll: 'flexion', through: true }),
      key('roll_back', 0.4, 'roll', { roll: 'flexion', through: true }),
      key('roll_sit', 0.45, 'land', { roll: 'flexion', through: true }),
      key('roll_crouch', 0.5, 'rise', { anchor: FEET, through: true, dynamic: true }),
      key('stand_turned', 0.4, 'stand', { anchor: FEET, hold: 0.5 }),
      // the roll went over the floor: back to the mark at a walking pace, standing, so the loop does not jump
      key('stand_turned', 2.2, 'back', { returns: true }),
    ],
  },
  {
    id: 'roll_backward',
    name: { en: 'Backward roll', 'pt-BR': 'Rolamento para trás' },
    sources: ['lockhart2022', 'vansant1988'],
    // the forward roll's postures in the other order: down to the seat, over the shoulders, the hands to the floor, up onto the feet
    keys: () => [
      key('stand_turned', 0, 'stand', { hold: 0.5 }),
      key('roll_crouch', 0.4, 'down', { anchor: FEET, hold: 0.1 }),
      key('roll_sit', 0.4, 'sit', { through: true, dynamic: true }),
      key('roll_back', 0.45, 'roll', { roll: 'flexion', through: true }),
      key('roll_shoulders', 0.4, 'roll', { roll: 'flexion', through: true }),
      key('roll_over', 0.4, 'roll', { roll: 'flexion', through: true }),
      key('roll_tuck', 0.5, 'tuck', { roll: 'flexion', through: true }),
      key('roll_set', 0.4, 'set', { roll: 'flexion', hold: 0.15 }),
      key('stand', 0.8, 'stand', { anchor: FEET, hold: 0.5, dynamic: true }),
      key('stand', 2.2, 'back', { returns: true }),
    ],
  },
  {
    id: 'roll_log',
    name: { en: 'Roll on the floor (lying, sideways)', 'pt-BR': 'Rolar no chão (deitado, de lado)' },
    sources: ['lockhart2022'],
    // lying on the back, the arms come onto the chest, a whole turn about the long axis to the body's left, a whole turn back to its right (the mirror: the loop closes where it started, no
    // slide back to the mark), the arms down again. It goes over the floor by what it rolls over (`rollKeys`): about the girth of the trunk a turn. No source opened times a log roll (the
    // free motion capture on disk has none: the CMU database's rolls are forward rolls, ACCAD's sets kicks, 100STYLE walks): declared, a turn in 1.8 s, a brisk roll a person keeps up
    keys: () => [
      key('lie_supine', 0, 'lie', { hold: 0.5 }),
      key('lie_folded', 0.5, 'roll', { hold: 0.2, dynamic: true }),
      key('lie_side', 0.45, 'side', { roll: 'twist', through: true }),
      key('lie_prone', 0.45, 'prone', { roll: 'twist', through: true }),
      key('lie_side_far', 0.45, 'side', { roll: 'twist', through: true }),
      key('lie_supine_turned', 0.45, 'lie', { roll: 'twist', hold: 0.4 }),
      key('lie_side_far', 0.45, 'roll', { roll: 'twist', through: true }),
      key('lie_prone', 0.45, 'prone', { roll: 'twist', through: true }),
      key('lie_side', 0.45, 'side', { roll: 'twist', through: true }),
      key('lie_folded', 0.45, 'lie', { roll: 'twist', hold: 0.2 }),
      key('lie_supine', 0.5, 'lie', { hold: 0.3, dynamic: true }),
    ],
  },
  sideRollClip('r'),
  sideRollClip('l'),
  // Lie down and get up (owner, 2026-12-17). Down: the left foot ahead and the right knee down (a crouch), both knees, the hands down, the legs sent back onto the toes (the push-up position), the body lowered flat
  // onto the floor, face down; the way up is the same postures the other way, ending in the half crouch and standing. No source opened times the descent: 2 s from standing to lying is a declared estimate
  // (Schwickert et al. 2016 time the whole rise from lying, 3.7 s median at 20 to 50 years, supine). The way up takes 4 s (owner, 2026-12-19: the 6.5 s it took, after the fall
  // and the lie, read as a body that would not get up; "3 a 5 s"): Schwickert's 3.7 s median rounded up for a rise from the face; the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free for all uses;
  // single subject per trial, slower careful rises) has "Get Up From Ground" 139_16 5.5 s, "...Laying on Back" 139_18 7.1 s, "Get Up Face Down" 140_01 6.9 s, "...Laying on Side" 140_03 8.5 s.
  {
    id: 'lie_down',
    name: { en: 'Lie down (face down)', 'pt-BR': 'Deitar' },
    sources: ['schwickert2016', 'vansant1988'],
    loop: false,
    // The steps where the weight goes over a new support (the knees drop, the hands go down, the legs go back, the body is lowered onto its chest) are `carried`: their in-betweens keep the contacts the two
    // postures share on the floor, not the weight over them (a body in the middle of a fall onto its knees has none), and the anchor holds the hands, the knees or the toes where they are.
    keys: () => [
      key('stand', 0, 'stand'),
      key('crouch_half', 0.4, 'crouch', { anchor: FEET }),
      key('kneel_both', 0.4, 'knees', { anchor: ['toesL', 'toesR'], carried: true }),
      key('all_fours', 0.35, 'set', { anchor: ['kneeL', 'kneeR'], carried: true }),
      key('plank', 0.3, 'plank', { anchor: HAND_PARTS, carried: true }),
      key('prone_rest', 0.55, 'prone', { anchor: HAND_PARTS, carried: true }),
    ],
  },
  getUp('l'),
  // The falls of a sweep (owner, 2026-12-21: "rasteira tira o pé de apoio"; "precisa adicionar animações de quedas, não usar a de deitar"): the feet go out from under the body and it drops,
  // fast, onto the hip or the back, the arms out to slap the floor; it ends where a knockout's does (`ko_supine`, `ko_side_*`) and gets up as from there (`SWEEP_CLIPS` of `falls.ts`). Played at
  // the rate of `FALL_MEASURED` (CMU 90_17, 90_18), whatever these times are; `fallMotionOf` lays the overlap and the gravity on it.
  {
    id: 'sweep_fall_back',
    name: { en: 'Swept down (the feet go out ahead, falls on the back)', 'pt-BR': 'Rasteira (os pés saem à frente, cai de costas)' },
    sources: ['cmu90falls'],
    loop: false,
    keys: () => [
      key('stand', 0, 'stand'),
      key('sweep_off_back', 0.2, 'swept', { dynamic: true }),
      key('shove_seat_hands', 0.3, 'seat', { anchor: ['buttockL', 'buttockR'], dynamic: true }),
      key('ko_supine', 0.3, 'lie', { anchor: ['buttockL', 'buttockR'], dynamic: true }),
    ],
  },
  sweepSideFall('l'),
  sweepSideFall('r'),
  ...KNOCKOUT_CLIPS,
  ...SHOVE_CLIPS,
]

/** How much slower an older body moves through a floor transfer: 1 to 50 years, the ratio of the medians of Schwickert et al. 2016 (5.7 / 3.7 s) from 60 on, linear between. */
export const timeScaleOf = (m: Pick<BodyMeasures, 'age'>): number => 1 + (5.7 / 3.7 - 1) * Math.min(1, Math.max(0, (m.age - 50) / 10))

/** A solved posture of a body, cached per body (a posture is solved once whatever clip uses it). */
type Solved = SolvedKey & { readonly variant: number; readonly met: boolean }

/** How many balanced in-between keys a transition gets: enough that the pose blended between two of them keeps the weight over the support (measured: the ZMP inside it). */
export const GROUND_BETWEEN = 7

/**
 * The parts a solved posture rests on: those its spec declares and every other within `TOUCH_BAND` of the floor (the check's support). The toes of a standing foot carry weight
 * though the stance names only the heel and the ball; an in-between that kept the balls alone would stand on a strip 2 cm deep.
 */
const restingOn = (volume: GroundVolume, spec: GroundKeySpec, solved: Solved): Set<GroundPart> => {
  const on = new Set<GroundPart>((spec.touch ?? []).flatMap((entry) => (typeof entry === 'string' ? [entry] : entry)))
  const heights = new Float64Array(GROUND_PARTS.length)
  partHeights(volume, solved.posed, heights)
  GROUND_PARTS.forEach((part, i) => {
    if (heights[i]! <= TOUCH_BAND) on.add(part)
  })
  return on
}

/**
 * The in-between of two solved postures of a body at `u` (0 at `a`, 1 at `b`): the blend of their angles, moved by the solver so the parts both rest on (`restingOn`) stay on the floor and the
 * centre of mass stands over them. A blend of angles alone lets the weight leave the support between two balanced postures (a heels-up squat: 13 cm behind the balls of the feet).
 */
const LOOSE_BETWEEN: readonly string[] = ['shoulder.internalRotation', 'forearm.pronation', 'wrist.radialDeviation']
const solveBetween = (skeleton: Skeleton, volume: GroundVolume, a: Solved, specA: GroundKeySpec, b: Solved, specB: GroundKeySpec, u: number, balanced: boolean, from?: Solved, track?: readonly string[]): Solved => {
  const angles: Record<string, number> = {}
  for (const name of new Set([...Object.keys(a.angles), ...Object.keys(b.angles)])) angles[name] = (a.angles[name] ?? 0) * (1 - u) + (b.angles[name] ?? 0) * u
  // every angle either key moves, one per side (the two sides of a blend need not move together)
  const free = new Set<string>(['root.x', 'root.z'])
  for (const name of track ?? [...(specA.free ?? []), ...(specB.free ?? [])]) {
    // the rotations about a limb's own axis only trade with each other between two keys (they wander to the end of their range): the blend of the two ends holds them
    if (name.startsWith('root.') || LOOSE_BETWEEN.includes(name)) continue
    const [joint, axis] = name.split('.') as [string, string]
    if (skeleton.index.has(joint)) free.add(name)
    else for (const side of ['L', 'R']) free.add(`${joint}${side}.${axis}`)
  }
  // the bounds of both ends hold between them too (a wrist that stays within its extension at both ends does not run past it half way), a name bounded at both ends by the narrower of the two
  const bound: Record<string, readonly [number, number]> = { ...(specA.bounds ?? {}) }
  for (const [name, [low, high]] of Object.entries(specB.bounds ?? {})) {
    const other = bound[name]
    bound[name] = other ? [Math.max(low, other[0]), Math.min(high, other[1])] : [low, high]
  }
  for (const [name, range] of Object.entries(bound)) {
    const [joint, axis] = name.split('.') as [string, string]
    if (!skeleton.index.has(joint)) for (const side of ['L', 'R']) bound[`${joint}${side}.${axis}`] = range
  }
  const onA = restingOn(volume, specA, a)
  const onB = restingOn(volume, specB, b)
  const shared = [...onB].filter((part) => onA.has(part))
  // the weight over the parts both ends rest on; the parts of the nearer end stay down as long as they can (the heels of a crouch until the weight is over the balls)
  const solve = (touch: readonly GroundPart[]): Solved => {
    // a step solved in order starts from the one before it (the answers then follow one another: a solution from the blend alone may sit on another side of the posture)
    const start: Record<string, number> = {}
    if (from) {
      for (const name of free) {
        if (name.startsWith('root.')) continue
        const [joint, axis] = name.split('.') as [string, string]
        const value = from.angles[name] ?? from.angles[`${joint}L.${axis}`]
        if (value !== undefined) start[name] = value
      }
    }
    const spec: GroundKeySpec = { angles, free: [...free], touch, balance: balanced && shared.length > 0, support: shared, bounds: bound, ...(from ? { start } : {}) }
    // from the blend first (it is close); from the spread of starts where that does not close
    const near = solveGroundKey(volume, spec, 120, true)
    const key = meets(spec, near) ? near : solveGroundKey(volume, spec)
    return { ...key, variant: 0, met: meets(spec, key) }
  }
  // a carried step (no balance) keeps only the contacts both ends share: the parts of the nearer end that the other lacks would flip on and off at the middle (a foot flat until u = 0.5, then a knee down)
  const nearer = [...(u < 0.5 ? onA : onB)]
  if (balanced && nearer.length > shared.length) {
    const held = solve(nearer)
    if (held.met) return held
  }
  return solve(shared)
}

type Entry = { volume: GroundVolume; postures: Map<GroundPostureId, Solved>; between: Map<string, Solved> }
const SOLVED = new WeakMap<Skeleton, Entry>()

/** The ground volume, the solved postures and the in-betweens of a body (made on first use). */
export const groundOf = (
  skeleton: Skeleton,
): { readonly volume: GroundVolume; posture(id: GroundPostureId): Solved; between(a: GroundPostureId, b: GroundPostureId, u: number, balanced?: boolean, from?: Solved, track?: readonly string[]): Solved } => {
  let entry = SOLVED.get(skeleton)
  if (!entry) {
    entry = { volume: groundVolumeOf(skeleton), postures: new Map(), between: new Map() }
    SOLVED.set(skeleton, entry)
  }
  const { volume, postures, between } = entry
  const posture = (id: GroundPostureId): Solved => {
    let solved = postures.get(id)
    if (!solved) {
      solved = solveGroundPosture(volume, GROUND_POSTURES[id](skeleton.measures))
      postures.set(id, solved)
    }
    return solved
  }
  const specOf = (id: GroundPostureId): GroundKeySpec => GROUND_POSTURES[id](skeleton.measures)[posture(id).variant]!
  return {
    volume,
    posture,
    between(a, b, u, balanced = true, from, track) {
      // in order, from the step before: not cached (it depends on the one before it)
      if (from) return solveBetween(skeleton, volume, posture(a), specOf(a), posture(b), specOf(b), u, balanced, from, track)
      // the way down and the way back up pass through the same in-betweens
      const [first, second, at] = a < b ? [a, b, u] : [b, a, 1 - u]
      const id = `${first}>${second}@${at.toFixed(4)}${balanced ? '' : 'c'}${track ? `:${track.join(',')}` : ''}`
      let solved = between.get(id)
      if (!solved) {
        solved = solveBetween(skeleton, volume, posture(first), specOf(first), posture(second), specOf(second), at, balanced, undefined, track)
        between.set(id, solved)
      }
      return solved
    },
  }
}

/**
 * A key of a ground clip solved for a body: the pose key of the catalogue, the posture, the span it is held over, and the anchor of the transition that ends at it: the elements
 * (indices of the volume) whose mean centre stays at `anchorAt` (x, z) from the key before to this one, or null.
 */
export type { GroundSequenceKey } from './sequence-key'

const COM = new Float64Array(3)
const DEG = Math.PI / 180
const P = new Float64Array(3)
const Q = new Float64Array(3)
const R = new Float64Array(3)

/** The elements of the volume that make up `parts`. */
const elementsOf = (volume: GroundVolume, parts: readonly GroundPart[]): Int32Array => {
  const wanted = parts.map(partIndex)
  const out: number[] = []
  for (let e = 0; e < volume.count; e++) if (wanted.includes(volume.elements[e * ELEMENT_STRIDE + 13]!)) out.push(e)
  return Int32Array.from(out)
}

/** The mean centre (x, z into `out[0]`, `out[2]`) of the elements `elements` of a posed body. No allocation. */
const anchorOf = (volume: GroundVolume, posed: PosedSkeleton, elements: Int32Array, out: Float64Array): void => {
  let x = 0
  let z = 0
  for (let k = 0; k < elements.length; k++) {
    centreInto(volume, posed, elements[k]!, P, 0)
    x += P[0]!
    z += P[2]!
  }
  out[0] = x / elements.length
  out[2] = z / elements.length
}

/**
 * How many degrees of turn a sideways roll goes between two of its in-between keys: close enough that the curve through them keeps the body rolling where they do (measured at 120 Hz on the bodies
 * of `skeleton-ground-side-roll.test.ts`: a point on the floor slides at most a millimetre over a log roll, 1.2 cm over a side roll, the toes as the body tips over them; 7.5 degrees let them slide 2.2 cm).
 */
const ROLL_STEP = 5
/** Where each pose of a turn over goes over the floor (`turnOver` in `groundKeysOf`): posed, and its own root in; the shift of that root out. */
type TurnPlace = { readonly axis: number; readonly place: (posed: PosedSkeleton, root: readonly number[]) => [number, number] }
/** A body whose centre of mass is under this height (metres) lies on the floor: a turn between two such postures rolls over the floor (`turnOver` in `groundKeysOf`). */
const TURN_LYING = 0.3
/** How many degrees of the pelvis' turn a forward or backward roll goes between two of its in-between keys (`flexionRollKeys`). */
const FLEXION_ROLL_STEP = 5
/** What the in-betweens of a forward or backward roll may move to keep the head clear: the spine rounds, the arms push or tuck, the legs fold. */
const ROLL_BETWEEN_FREE: readonly string[] = ['lumbar.flexion', 'thoracic.flexion', 'hip.flexion', 'knee.flexion', 'shoulder.flexion', 'elbow.flexion']
/** The parts a rolling body may rest on between its keys (one contact: whichever is lowest). */
const ROLL_SUPPORT: readonly GroundPart[] = ['handL', 'fingersL', 'handR', 'fingersR', 'ballL', 'ballR', 'toesL', 'toesR', 'upperArmL', 'upperArmR', 'trunk', 'pelvis', 'buttockL', 'buttockR']

/**
 * The in-betweens of a forward or backward roll (the pelvis' flexion) between the postures `a` and `b` of a body (owner, 2026-12-20: "a cabeça encosta no chão no rolamento"), as `u` (0 at `a`, 1 at
 * `b`) and the solved key. The blend of two roll postures alone passes through frames where the head is the lowest point of the body (0.2 s between `roll_tuck` and `roll_shoulders`, man and children
 * alike): each in-between keeps the blend's angles, rounds the spine further if it must (never less than the blend) and moves the arms and the legs (the declared angles pull them back to the blend) so
 * the body rests on whichever of its hands, feet, upper arms, trunk and buttocks is lowest with the head `rollHeadClearanceOf` the stature off the floor, as the posture keys `rollKeys` makes for the
 * sideways rolls. One in-between every `FLEXION_ROLL_STEP` degrees of the angle that moves most, and one more half way between two whose blend still lowers the head (where the weight goes from the
 * hands onto the back), down to a quarter step. Solved in the order of the forward roll, each from the one before, so the backward roll passes through the very same poses.
 */
const ROLL_BETWEENS = new WeakMap<Skeleton, Map<string, readonly { readonly u: number; readonly key: SolvedKey }[]>>()
function flexionRollBetweens(skeleton: Skeleton, aId: GroundPostureId, a: SolvedKey, bId: GroundPostureId, b: SolvedKey): readonly { readonly u: number; readonly key: SolvedKey }[] {
  const forward = (b.angles['pelvis.flexion'] ?? 0) >= (a.angles['pelvis.flexion'] ?? 0)
  const id = forward ? `${aId}>${bId}` : `${bId}>${aId}`
  let cache = ROLL_BETWEENS.get(skeleton)
  if (!cache) ROLL_BETWEENS.set(skeleton, (cache = new Map()))
  let made = cache.get(id)
  if (!made) {
    made = solveFlexionRoll(skeleton, forward ? a : b, forward ? b : a)
    cache.set(id, made)
  }
  return forward ? made : made.map(({ u, key }) => ({ u: 1 - u, key })).reverse()
}

function solveFlexionRoll(skeleton: Skeleton, a: SolvedKey, b: SolvedKey): { readonly u: number; readonly key: SolvedKey }[] {
  const volume = groundOf(skeleton).volume
  const names = [...new Set([...Object.keys(a.angles), ...Object.keys(b.angles)])]
  const turn = Math.max(...names.map((name) => Math.abs((b.angles[name] ?? 0) - (a.angles[name] ?? 0))))
  const steps = Math.max(2, Math.ceil(turn / FLEXION_ROLL_STEP))
  const clearance = rollHeadClearanceOf(skeleton.measures.stature)
  const heights = new Float64Array(GROUND_PARTS.length)
  const head = partIndex('head')
  const headOf = (posed: PosedSkeleton): number => {
    partHeights(volume, posed, heights)
    return heights[head]!
  }
  /** The in-between rests on its contact with the head off the floor (the touch band short of the clearance asked: the search stops within half of it). */
  const clear = (key: SolvedKey): boolean => key.gap <= TOUCH_BAND && headOf(key.posed) >= clearance - TOUCH_BAND
  const blendOf = (from: Readonly<Record<string, number>>, to: Readonly<Record<string, number>>, u: number): Record<string, number> => {
    const angles: Record<string, number> = {}
    for (const name of names) angles[name] = (from[name] ?? 0) * (1 - u) + (to[name] ?? 0) * u
    return angles
  }
  const startOf = (key: SolvedKey): Record<string, number> => {
    const start: Record<string, number> = {}
    for (const name of ROLL_BETWEEN_FREE) {
      const [joint, axis] = name.split('.') as [string, string]
      const value = key.angles[name] ?? key.angles[`${joint}L.${axis}`]
      if (value !== undefined) start[name] = value
    }
    return start
  }
  const solveAt = (u: number, near: SolvedKey | null): SolvedKey => {
    const angles = blendOf(a.angles, b.angles, u)
    const spec: GroundKeySpec = {
      angles,
      free: [...ROLL_BETWEEN_FREE, 'root.x', 'root.z'],
      touch: [ROLL_SUPPORT],
      place: [{ parts: ['head'], above: clearance }],
      // the spine only rounds further than the blend (a back straightened to lift the head off the floor is not a roll)
      bounds: { 'lumbar.flexion': [angles['lumbar.flexion'] ?? 0, 90], 'thoracic.flexion': [angles['thoracic.flexion'] ?? 0, 90] },
    }
    // from the blend (the search stays near it); where that leaves the head down, from the in-between next to it, then from the spread of starts
    let key = solveGroundKey(volume, spec, 120, true)
    if (!clear(key) && near) key = solveGroundKey(volume, { ...spec, start: startOf(near) }, 120, true)
    if (!clear(key)) key = solveGroundKey(volume, spec)
    return key
  }
  const out: { u: number; key: SolvedKey }[] = []
  let near: SolvedKey | null = null
  for (let s = 1; s < steps; s++) {
    const key = solveAt(s / steps, near)
    out.push({ u: s / steps, key })
    near = key
  }
  // half way between two neighbours (the postures at the ends included) whose blend lowers the head under the clearance: one more, solved from the nearer of the two
  const posed = createPosedSkeleton(skeleton)
  for (let depth = 0; depth < 2; depth++) {
    const all = [{ u: 0, key: a }, ...out, { u: 1, key: b }]
    for (let i = 0; i + 1 < all.length; i++) {
      const [left, right] = [all[i]!, all[i + 1]!]
      poseSkeleton(skeleton, declaredPose(skeleton, blendOf(left.key.angles, right.key.angles, 0.5)), posed, false)
      groundBody(volume, posed)
      if (headOf(posed) >= clearance - TOUCH_BAND) continue
      const u = (left.u + right.u) / 2
      out.push({ u, key: solveAt(u, left.u > 0 ? left.key : right.key) })
    }
    out.sort((x, y) => x.u - y.u)
  }
  return out
}

/**
 * The keys of a chain of ground keys for a body, starting at time `start` with the root at (x, z) = `at` for the first key: each key's root moves the body over the floor so its
 * anchored parts stay where they were in the key before. Every time is scaled by `timeScaleOf` the body.
 */
export function groundKeysOf(skeleton: Skeleton, keys: readonly GroundClipKey[], start = 0, at: readonly [number, number] = [0, 0]): GroundSequenceKey[] {
  const ground = groundOf(skeleton)
  const scale = timeScaleOf(skeleton.measures)
  const out: GroundSequenceKey[] = []
  let t = start
  let previous: { id: GroundPostureId; solved: Solved; dx: number; dz: number; com: [number, number, number]; height: number } | null = null
  /** Where `solved` goes over the floor to keep the anchored elements where they were (or, without an anchor, to keep the root's own place). */
  const place = (solved: Solved, anchor: Int32Array | null, anchorAt: readonly [number, number]): [number, number] => {
    if (!previous) return [at[0] - solved.root[0], at[1] - solved.root[2]]
    if (!anchor) return [previous.dx + previous.solved.root[0] - solved.root[0], previous.dz + previous.solved.root[2] - solved.root[2]]
    anchorOf(ground.volume, solved.posed, anchor, Q)
    return [anchorAt[0] - Q[0]!, anchorAt[1] - Q[2]!]
  }
  /**
   * Where `solved` goes over the floor in a roll: the body rolls over the floor without slipping, as a wheel does (the contact point does not move, so the centre of mass goes the radius
   * times the angle turned: the height of the centre of mass above the floor, averaged over the two postures, times the pelvis' turn between them). The pelvis' angle is the turn of the whole
   * body (a continuous angle: 50, 100, 150 ... 360 degrees in a forward roll), its sign the direction: forward for a growing flexion, to the side the twist turns the lying body towards.
   * Across the roll (a forward roll's x, a log roll's z) the body keeps the place it had.
   */
  const rollPlace = (solved: Solved, axis: 'flexion'): [number, number] => {
    centreOfMass(skeleton, solved.posed, COM)
    const turn = ((solved.angles[`pelvis.${axis}`] ?? 0) - (previous!.solved.angles[`pelvis.${axis}`] ?? 0)) * DEG
    const radius = (COM[1]! + previous!.height) / 2
    return [previous!.dx + previous!.solved.root[0] - solved.root[0], previous!.com[2]! + radius * turn - COM[2]!]
  }
  /** The body of `angles` posed with its root over the origin and put on the floor. */
  const grounded = (angles: Readonly<Record<string, number>>): PosedSkeleton => {
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, declaredPose(skeleton, angles), posed, false)
    groundBody(ground.volume, posed)
    return posed
  }
  /**
   * A sideways roll (the log roll's twist, the shoulder roll's lateral flexion) from the key before to `solved`, as in-between keys every `ROLL_STEP` degrees of the turn: the angles blend,
   * the body rests on the floor, and it goes over the floor as it rolls without slipping (owner, 2026-12-19: the log roll turned like a spit, in place). From one step to the next the point
   * of the body that touched the floor stays where it was, and the point that touches now was where it is a step before (their mean: the contact point does not slide; the body travels by
   * what it rolls over, a turn of the trunk's girth for a log roll). Returns the keys and where the last one (the posture's own) puts the root over the floor.
   */
  const rollKeys = (solved: Solved, axis: 'lateralFlexion' | 'twist', t0: number, span: number, posture: GroundPostureId): { keys: GroundSequenceKey[]; at: [number, number] } => {
    const from = previous!.solved.angles
    const to = solved.angles
    const turn = Math.abs((to[`pelvis.${axis}`] ?? 0) - (from[`pelvis.${axis}`] ?? 0))
    const steps = Math.max(2, Math.ceil(turn / ROLL_STEP))
    const names = [...new Set([...Object.keys(from), ...Object.keys(to)])]
    let at: [number, number] = [previous!.solved.root[0] + previous!.dx, previous!.solved.root[2] + previous!.dz]
    let before = grounded(from)
    const out: GroundSequenceKey[] = []
    for (let s = 1; s <= steps; s++) {
      const u = s / steps
      const angles: Record<string, number> = {}
      for (const name of names) angles[name] = (from[name] ?? 0) * (1 - u) + (to[name] ?? 0) * u
      const posed = grounded(angles)
      const was = contactOf(ground.volume, before)
      const is = contactOf(ground.volume, posed)
      const [wasX, wasZ] = pointOf(before, was)
      const [wasNowX, wasNowZ] = pointOf(posed, was)
      const [isX, isZ] = pointOf(posed, is)
      const [isThenX, isThenZ] = pointOf(before, is)
      at = [at[0] + (wasX - wasNowX + isThenX - isX) / 2, at[1] + (wasZ - wasNowZ + isThenZ - isZ) / 2]
      if (s < steps) out.push({ t: t0 + span * u, angles, root: [at[0], posed.angles[1]!, at[1]], posture, holdUntil: 0, anchor: null, anchorAt: [0, 0], through: true, between: true, dynamic: true })
      before = posed
    }
    return { keys: out, at }
  }
  /** A forward or backward roll from the key before to `solved` (`flexionRollBetweens`, the same in-betweens both ways), each in-between placed over the floor as the posture keys are (`rollPlace`). */
  const flexionRollKeys = (solved: Solved, t0: number, span: number, posture: GroundPostureId): GroundSequenceKey[] =>
    flexionRollBetweens(skeleton, previous!.id, previous!.solved, posture, solved).map(({ u, key: between }) => {
      const [dx, dz] = rollPlace({ ...between, variant: 0, met: true }, 'flexion')
      return { t: t0 + span * u, angles: between.angles, root: [between.root[0] + dx, between.root[1], between.root[2] + dz] as const, posture, holdUntil: 0, anchor: null, anchorAt: [0, 0] as const, through: true, between: true, dynamic: true }
    })
  /** `solved` with its body turned about the vertical by `heading` (what the turns over before it left): its own copy, the posture's is shared. */
  const headed = (solved: Solved, heading: number): Solved => {
    const posed: PosedSkeleton = { ...solved.posed, position: solved.posed.position.slice(), end: solved.posed.end.slice(), orientation: solved.posed.orientation.slice() }
    if (heading !== 0) turnBody(ground.volume, posed, heading)
    return { ...solved, posed }
  }
  /**
   * A turn over on the floor from the key before to `solved` (a dynamic step: a carried one keeps its balanced in-betweens and the contacts they hold), nothing held in place (a part held, the
   * buttock of a hip rolled onto its side, keeps its own placing) and the body lying at both ends (its centre of mass under `TURN_LYING`): the body rolls over the parts it rests on (`rollShift`)
   * instead of turning about its root (owner, 2026-12-22: "a forma que ele gira no chão, deslizando": off the back onto the belly what was on the floor slid 1.5 to 2.7 m, up to 8.4 cm a frame).
   * Its long axis keeps its bearing (`axis`): a body rolls over with its head where it points (the postures' own angles spin it like a needle on the floor, 180 degrees off the back and 90 off a
   * side, and that spin was most of the slide: 1.08 m at the worst point off the back, 0.27 m without it), so it gets up facing that way (`endHeadingOf`).
   * Returns the placing of each pose of the turn in order (posed, and its own root): from the pose before it, without slipping. Null for any other transition.
   */
  const turnOver = (solved: Solved): TurnPlace | null => {
    if (!previous || previous.height >= TURN_LYING) return null
    centreOfMass(skeleton, solved.posed, COM)
    if (COM[1]! >= TURN_LYING) return null
    let before = previous.solved.posed
    const axis = axisOf(ground.volume, before)
    let x = previous.solved.root[0] + previous.dx
    let z = previous.solved.root[2] + previous.dz
    return {
      axis,
      place: (posed, root) => {
        turnBody(ground.volume, posed, axis - axisOf(ground.volume, posed))
        const [sx, sz] = rollShift(ground.volume, before, posed)
        x += sx
        z += sz
        before = posed
        return [x - root[0]!, z - root[2]!]
      },
    }
  }
  /** The in-betweens of a turn over (`turnOver`): the angles blend, one every `ROLL_STEP` degrees of the angle that moves most, each on the floor and placed by `turn`. */
  const turnKeys = (solved: Solved, turn: TurnPlace, t0: number, span: number, posture: GroundPostureId): GroundSequenceKey[] => {
    const from = previous!.solved.angles
    const to = solved.angles
    const names = [...new Set([...Object.keys(from), ...Object.keys(to)])]
    const steps = Math.max(2, Math.ceil(Math.max(...names.map((n) => Math.abs((to[n] ?? 0) - (from[n] ?? 0)))) / ROLL_STEP))
    const keys: GroundSequenceKey[] = []
    for (let s = 1; s < steps; s++) {
      const u = s / steps
      const angles: Record<string, number> = {}
      for (const name of names) angles[name] = (from[name] ?? 0) * (1 - u) + (to[name] ?? 0) * u
      const posed = grounded(angles)
      const root = [posed.angles[0]!, posed.angles[1]!, posed.angles[2]!]
      const [dx, dz] = turn.place(posed, root)
      keys.push({ t: t0 + span * u, angles, root: [root[0]! + dx, root[1]!, root[2]! + dz], posture, holdUntil: 0, anchor: null, anchorAt: [0, 0], through: true, between: true, dynamic: true, axis: turn.axis })
    }
    return keys
  }
  let heading = 0
  for (const k of keys) {
    let solved = headed(ground.posture(k.posture), heading)
    let anchor: Int32Array | null = null
    let anchorAt: readonly [number, number] = [0, 0]
    if (previous && k.anchor && k.anchor.length > 0) {
      // where the anchored parts were in the key before: they stay there all through the transition
      anchor = elementsOf(ground.volume, k.anchor)
      anchorOf(ground.volume, previous.solved.posed, anchor, Q)
      anchorAt = [Q[0]! + previous.dx, Q[2]! + previous.dz]
    }
    const span = k.after * scale
    const turn: TurnPlace | null = previous && span > 0 && k.turnsOver && k.dynamic && !k.carried && !anchor && !k.roll && !k.returns && previous.id !== k.posture ? turnOver(solved) : null
    if (turn) {
      out.push(...turnKeys(solved, turn, t, span, k.posture))
      heading += turn.axis - axisOf(ground.volume, solved.posed)
      heading = Math.atan2(Math.sin(heading), Math.cos(heading))
      solved = headed(ground.posture(k.posture), heading)
    }
    if (previous && span > 0 && previous.id !== k.posture && (!k.dynamic || k.carried) && !k.roll) {
      // the balanced in-betweens, at even steps of the transition's progress; the body passes through them without stopping (`through`)
      let before: Solved | undefined = k.carried ? ground.posture(previous.id) : undefined
      for (let b = 1; b <= GROUND_BETWEEN; b++) {
        const u = b / (GROUND_BETWEEN + 1)
        const blend = ground.between(previous.id, k.posture, u, !k.carried, before, k.track)
        if (k.carried) before = blend
        const between = headed(blend, heading)
        // a blend the solver cannot balance (past what a range allows near one end) is not a pose of the way: the curve goes from its neighbours
        if (!between.met) continue
        const [dx, dz] = place(between, anchor, anchorAt)
        out.push({
          t: t + span * u,
          angles: between.angles,
          root: [between.root[0] + dx, between.root[1], between.root[2] + dz],
          posture: k.posture,
          holdUntil: 0,
          anchor,
          anchorAt,
          through: true,
          between: true,
          dynamic: k.carried === true,
          heading,
        })
      }
    }
    let rolled: [number, number] | null = null
    if (previous && span > 0 && (k.roll === 'twist' || k.roll === 'lateralFlexion')) {
      const roll = rollKeys(solved, k.roll, t, span, k.posture)
      out.push(...roll.keys)
      rolled = [roll.at[0] - solved.root[0], roll.at[1] - solved.root[2]]
    }
    if (previous && span > 0 && k.roll === 'flexion') out.push(...flexionRollKeys(solved, t, span, k.posture))
    const [dx, dz]: [number, number] = k.returns && previous ? [at[0] - solved.root[0], at[1] - solved.root[2]] : rolled ? rolled : k.roll === 'flexion' && previous ? rollPlace(solved, k.roll) : turn ? turn.place(solved.posed, solved.root) : place(solved, anchor, anchorAt)
    t += span
    const root = [solved.root[0] + dx, solved.root[1], solved.root[2] + dz] as const
    const holdUntil = t + (k.hold ?? 0) * scale
    out.push({ t, angles: solved.angles, root, label: k.label, posture: k.posture, holdUntil, anchor, anchorAt, between: false, dynamic: k.dynamic === true || k.carried === true || k.roll !== undefined || k.returns === true, heading, ...(turn ? { axis: turn.axis } : {}), ...(k.through ? { through: true } : {}) })
    // the end of the hold: the same pose again, no caption of its own, the same parts in the same place
    if (k.hold) {
      t = holdUntil
      out.push({ t, angles: solved.angles, root, posture: k.posture, holdUntil, anchor, anchorAt, between: false, dynamic: false, heading })
    }
    centreOfMass(skeleton, solved.posed, COM)
    previous = { id: k.posture, solved, dx, dz, com: [COM[0]! + dx, COM[1]!, COM[2]! + dz], height: COM[1]! }
  }
  return out
}


/**
 * Places a frame of a ground clip: `posed` is the pose `samplePose` gave at `t` (seconds, looping like it) posed with `poseSkeleton(..., stand = false)`. The body moves over the
 * floor so the anchored parts of the transition it is in stay where they were (the blended root alone drifts them), then onto the floor. No allocation: it runs every frame.
 */
export function placeGroundFrame(volume: GroundVolume, animation: GroundAnimation, t: number, posed: PosedSkeleton): void {
  const keys = animation.keys
  const last = keys.length - 1
  const end = keys[last]!.t
  const time = ((t % end) + end) % end
  let i = 1
  while (i < last && time > keys[i]!.t) i++
  const key = keys[i]!
  const heading = key.axis === undefined ? (key.heading ?? 0) : key.axis - axisOf(volume, posed)
  if (heading !== 0) turnBody(volume, posed, heading)
  let dx = 0
  let dz = 0
  if (key.anchor) {
    anchorOf(volume, posed, key.anchor, R)
    dx = key.anchorAt[0] - R[0]!
    dz = key.anchorAt[1] - R[2]!
  }
  // the first moments of a transition that holds other parts than the one before: the correction eases over from the parts held before (`PLACE_BLEND`). A pose that is the clip's own has
  // both at a key alike; a pose whose groups go on their own clocks (`fall-motion.ts`: the arms behind the pelvis) jumped by the difference, 25 cm as the hands took over from the feet
  let j = i
  while (j > 1 && sameHold(keys[j - 1]!, key)) j--
  const from = keys[j - 1]!
  if (j > 1 || from.anchor) {
    let m = i
    while (m < last && sameHold(keys[m + 1]!, key)) m++
    const span = Math.min(PLACE_BLEND, 0.5 * (keys[m]!.t - from.t))
    const u = span > 0 ? (time - from.t) / span : 1
    if (u < 1 && !sameHold(from, key)) {
      let px = 0
      let pz = 0
      if (from.anchor) {
        anchorOf(volume, posed, from.anchor, R)
        px = from.anchorAt[0] - R[0]!
        pz = from.anchorAt[1] - R[2]!
      }
      const w = Math.max(0, u) * Math.max(0, u) * (3 - 2 * Math.max(0, u))
      dx = px + (dx - px) * w
      dz = pz + (dz - pz) * w
    }
  }
  if (dx !== 0 || dz !== 0) shiftBody(volume, posed, dx, dz)
  groundBody(volume, posed)
}

/** How far a ground clip leaves the body turned about the vertical (radians): a body that turns over on the floor keeps its head where it points, so it gets up facing that way. Whoever stands the body up after it adds it to the body's yaw. */
export const endHeadingOf = (animation: GroundAnimation): number => animation.keys[animation.keys.length - 1]!.heading ?? 0

/** Seconds over which the placing of a ground frame eases from the parts the transition before held to the ones this one holds (`placeGroundFrame`). */
const PLACE_BLEND = 0.12
/** Whether two keys hold the same parts at the same place (the keys of one transition: its in-betweens and its hold). */
const sameHold = (a: GroundSequenceKey, b: GroundSequenceKey): boolean => {
  if (a.anchorAt[0] !== b.anchorAt[0] || a.anchorAt[1] !== b.anchorAt[1]) return false
  if (a.anchor === b.anchor) return true
  // keys handed over from a worker (`seedGroundKeys`) carry copies of the same parts
  if (!a.anchor || !b.anchor || a.anchor.length !== b.anchor.length) return false
  for (let k = 0; k < a.anchor.length; k++) if (a.anchor[k] !== b.anchor[k]) return false
  return true
}

/** Whether an animation of the catalogue is a ground clip (the whole body on the floor). */
export const isGroundAnimation = (animation: BodyAnimation | GroundAnimation): animation is GroundAnimation => animation.floor === 'body'

/** A ground clip as an animation of the catalogue for one body (`category` 'ground', `floor` 'body': the player puts the whole body on the floor). */
export type GroundAnimation = Omit<BodyAnimation, 'keys' | 'floor'> & { readonly floor: 'body'; readonly keys: readonly GroundSequenceKey[] }

const CATEGORY: AnimationCategory = 'ground'
const ANIMATIONS = new WeakMap<Skeleton, readonly GroundAnimation[]>()
/** The keys of each ground clip of a body, by clip id: solved on first read, or seeded with keys solved elsewhere (a worker, `seedGroundKeys`). */
const KEYS = new WeakMap<Skeleton, Map<string, readonly GroundSequenceKey[]>>()
const keysOf = (skeleton: Skeleton): Map<string, readonly GroundSequenceKey[]> => {
  let keys = KEYS.get(skeleton)
  if (!keys) {
    keys = new Map()
    KEYS.set(skeleton, keys)
  }
  return keys
}

/**
 * Hands a body the keys of one of its ground clips solved elsewhere (the `characters.ground-keys` kind in a worker, for a skeleton of the same measures): the clip's `keys` and
 * `duration` read them instead of solving. Keys already there (solved or seeded) are kept: they are the same.
 */
export const seedGroundKeys = (skeleton: Skeleton, clip: string, keys: readonly GroundSequenceKey[]): void => {
  const all = keysOf(skeleton)
  if (!all.has(clip)) all.set(clip, keys)
}

/** Whether a ground clip's keys of this body are there already (solved or seeded): reading them costs nothing. */
export const groundKeysReady = (skeleton: Skeleton, clip: string): boolean => keysOf(skeleton).has(clip)

/** A cycle of the floor: a gait of four limbs (`crawl.ts`) or a breath, made around one posture and looping. */
export type GroundCycleDef = {
  readonly id: string
  readonly name: Names
  readonly sources: readonly (keyof typeof GROUND_SOURCES)[]
  readonly posture: GroundPostureId
  /** The gait (a crawl); a cycle without one is the breath of its posture. */
  readonly gait?: CycleGait
}

export const GROUND_CYCLES: readonly GroundCycleDef[] = [
  { id: 'prone_idle', name: { en: 'Lying face down (breathing)', 'pt-BR': 'Deitado de bruços' }, sources: ['schwickert2016'], posture: 'prone_rest' },
  { id: 'crawl_hands_knees', name: { en: 'Crawl (hands and knees)', 'pt-BR': 'Engatinhar' }, sources: ['vansant1988'], posture: 'all_fours', gait: CRAWL_HANDS_KNEES },
  { id: 'crawl_prone', name: { en: 'Crawl (on the belly)', 'pt-BR': 'Rastejar' }, sources: ['vansant1988'], posture: 'crawl_low', gait: CRAWL_PRONE },
]

/** The breath of a body lying face down: 15 a minute, the back arched a degree and a half as the chest fills, the shoulder girdle up two. Declared (the lying body is still; a breath is the only thing that moves). */
export const BREATH_SECONDS = 4
const BREATH_KEYS = 8

/** The keys of the breath: the first is the posture as lying down leaves it (the same angles, the same root), the rest add the breath. */
const breathKeysOf = (skeleton: Skeleton, posture: GroundPostureId, root: readonly [number, number, number]): GroundSequenceKey[] => {
  const base = groundOf(skeleton).posture(posture)
  // the chest rises with the breath (the thoracic spine extends); a body whose spine already lies at the end of its extension (-12 degrees) breathes the other way instead of running past its range
  const thoracicSign = (base.angles['thoracic.flexion'] ?? 0) < -10 ? 1 : -1
  const keys: GroundSequenceKey[] = []
  for (let i = 0; i < BREATH_KEYS; i++) {
    const s = (1 - Math.cos((2 * Math.PI * i) / BREATH_KEYS)) / 2
    const angles = i === 0 ? base.angles : { ...base.angles, 'thoracic.flexion': (base.angles['thoracic.flexion'] ?? 0) + thoracicSign * 1.5 * s, 'lumbar.flexion': (base.angles['lumbar.flexion'] ?? 0) - 0.5 * s, 'clavicleL.elevation': 2 * s, 'clavicleR.elevation': 2 * s }
    keys.push({ t: (i * BREATH_SECONDS) / BREATH_KEYS, angles, root, posture, holdUntil: 0, anchor: null, anchorAt: [0, 0], between: false, dynamic: true, ...(i === 0 ? { label: 'lie' } : {}) })
  }
  keys.push({ ...keys[0]!, t: BREATH_SECONDS })
  return keys
}

/** The rises from the floor that end on the hands and knees and up (`riseFromFours`): each has its tired form too (`tiredRiseIdOf`). */
export const TIRED_RISE_BASES = [
  'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_back', 'shove_get_up_left', 'shove_get_up_right', 'shove_get_up_forward', 'get_up',
] as const
/** The id of the tired form of rise `up` (`TIRED_RISE_BASES`) with the `side` leg ahead (`l` the left), with the knee giving on the way (`wobble`) or not. */
export const tiredRiseIdOf = (up: string, side: 'l' | 'r', wobble: boolean): string => `${up}_tired_${side}${wobble ? '_wobble' : ''}`
/** The knee off the belly onto the hands and knees of `side` first (`kneesUnder`), whichever the rise rolled from. */
const strongKneeOf = (keys: readonly GroundClipKey[], side: 'l' | 'r'): GroundClipKey[] => keys.map((k) => (k.posture.startsWith('prone_knee_') ? { ...k, posture: `prone_knee_${side}` as GroundPostureId } : k))
/** The firm rise `def` of a body of strong side `side`: the strong knee off the belly first, the rest as `def`. */
const strongKneeFirst = (def: GroundClipDef, side: 'l' | 'r'): GroundClipDef => ({
  ...def,
  id: firmRiseIdOf(def.id, side),
  name: { en: `${def.name.en} (the ${side === 'r' ? 'right' : 'left'} knee first)`, 'pt-BR': `${def.name['pt-BR']} (o joelho ${side === 'r' ? 'direito' : 'esquerdo'} primeiro)` },
  keys: (m) => strongKneeOf(def.keys(m), side),
})
/** The tired form of the firm rise `def`: its keys up to both knees, then `riseFromFoursTired` at the firm rise's seconds. */
const tiredRiseOf = (def: GroundClipDef, side: 'l' | 'r', wobble: boolean): GroundClipDef => ({
  ...def,
  id: tiredRiseIdOf(def.id, side, wobble),
  name: { en: `${def.name.en} (tired, one leg after the other${wobble ? ', wobbling' : ''})`, 'pt-BR': `${def.name['pt-BR']} (cansado, uma perna depois a outra${wobble ? ', bambeando' : ''})` },
  keys: (m) => {
    // the strong side's knee first off the belly (the firm rise brings the one of the leg it puts ahead)
    const firm = strongKneeOf(def.keys(m), side)
    const knees = firm.findIndex((k) => k.posture === 'kneel_both')
    const push = firm.find((k) => k.posture === 'kneel_push' || k.posture === 'kneel_push_m')!
    // (its first key, onto both knees, as the firm rise's)
    return [...firm.slice(0, knees + 1), ...riseFromFoursTired(side, firm[knees]!.after / 0.4, (push.after * 14) / 3, firm.at(-1)!.after, wobble).slice(1)]
  },
})
export const GROUND_CLIPS: readonly GroundClipDef[] = [
  ...FIRM_GROUND_CLIPS,
  ...TIRED_RISE_BASES.flatMap((id) => {
    const def = FIRM_GROUND_CLIPS.find((d) => d.id === id)!
    // the seat's has its own (no turn onto a side), the rest end as the firm rise from the hands and knees
    const tired = id === SEAT_RISE ? seatRiseTired : (side: 'l' | 'r', wobble: boolean) => tiredRiseOf(def, side, wobble)
    return (['l', 'r'] as const).flatMap((side) => [tired(side, false), tired(side, true)])
  }),
  // the firm rises of the other strong side (`firmRiseIdOf`): the seat's and the face-down one's mirrored whole, the rest bring the strong knee off the belly first and go on as theirs
  ...Object.entries(FIRM_RISE_LEADS).map(([id, lead]) => {
    const side = lead === 'l' ? 'r' : 'l'
    if (id === SEAT_RISE) return seatRise(side)
    if (id === 'get_up') return getUp(side)
    return strongKneeFirst(FIRM_GROUND_CLIPS.find((d) => d.id === id)!, side)
  }),
]

/** The ground clips for one body, in selector order: the chains of postures, then the cycles. The keys are solved the first time they are read (a body that never plays a ground clip solves nothing). */
export const groundAnimationsOf = (skeleton: Skeleton): readonly GroundAnimation[] => {
  const cached = ANIMATIONS.get(skeleton)
  if (cached) return cached
  const byId = new Map<string, GroundAnimation>()
  const animation = (id: string, name: Names, sources: readonly (keyof typeof GROUND_SOURCES)[], loop: boolean, cyclic: boolean, make: () => readonly GroundSequenceKey[]): GroundAnimation => {
    const store = keysOf(skeleton)
    const solve = (): readonly GroundSequenceKey[] => {
      let keys = store.get(id)
      if (!keys) {
        keys = make()
        store.set(id, keys)
      }
      return keys
    }
    const made: GroundAnimation = {
      id,
      name,
      category: CATEGORY,
      loop,
      ...(cyclic ? { cyclic } : {}),
      floor: 'body',
      captions: GROUND_CAPTIONS,
      events: [],
      source: sources.map((source) => GROUND_SOURCES[source]).join('; '),
      get duration() {
        const all = solve()
        return all[all.length - 1]!.t
      },
      get keys() {
        return solve()
      },
    }
    byId.set(id, made)
    return made
  }
  /** Where a clip ends: its last key's root. */
  const endOf = (id: string): readonly [number, number, number] => byId.get(id)!.keys.at(-1)!.root!
  const chains = GROUND_CLIPS.map((def) =>
    animation(def.id, def.name, def.sources, def.loop ?? true, false, () => {
      const from = def.startsWhere ? endOf(def.startsWhere) : null
      return groundKeysOf(skeleton, def.keys(skeleton.measures), 0, from ? [from[0], from[2]] : [0, 0])
    }),
  )
  const cycles = GROUND_CYCLES.map((def) =>
    animation(def.id, def.name, def.sources, true, true, () => {
      const ground = groundOf(skeleton)
      return def.gait ? cycleKeysOf(skeleton, ground.volume, def.gait, ground.posture(def.posture)) : breathKeysOf(skeleton, def.posture, endOf('lie_down'))
    }),
  )
  const all = [...chains, ...cycles]
  ANIMATIONS.set(skeleton, all)
  return all
}
