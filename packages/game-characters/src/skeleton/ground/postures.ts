import type { BodyMeasures } from '../measures'
import type { GroundKeySpec } from './solve'
import type { GroundPart } from './volume'

/**
 * The ground postures of the body (owner, 2026-12-15): crouch, kneel, sit on the floor. Each is DATA for `solveGroundKey`: the angles it declares (from the sources
 * below where one gives them, inside the joint ranges of `joints.json` always), what the solver may move to put the declared contacts on the floor for THIS body, and the contacts.
 * A posture may list variants in order of preference: the first one a body meets (contacts within `TOUCH_BAND`, the centre of mass over the support) is the one it takes,
 * so a body whose ankle range cannot keep the heels down in a full squat rises onto the balls of its feet.
 *
 * Sources of the declared angles (`GROUND_SOURCES`):
 * - full squat: hip flexion 95 to 100 degrees (Hemmerich et al. 2006, heels down 95; Ganokroj et al. 2021, median 99.7); the knee goes to 157 in that study (heels up), past the
 *   declared knee range (135, `joints.json`): the squat stops at 130, inside it, and is shallower than the measured one;
 * - heels down or up: the ankle's weight-bearing dorsiflexion decides it (Yamasaki et al. 2010: no subject under 10 degrees could squat, every one over 20 could; Kasuyama et al. 2009:
 *   dorsiflexion was the strongest discriminator). The declared range is 20 degrees (`joints.json`), so the solver keeps the heels down only where 20 is enough for the body's proportions;
 * - cross-legged: hip flexion 87.7, abduction 28.9, external rotation 62 (Ganokroj et al. 2021, Table 3); the external rotation stops at the declared 45;
 * - kneeling: hip flexion 51.8 (toes tucked) and 67.4 (feet flat) when sitting back on the heels (Ganokroj et al. 2021); the tall kneel here keeps the hips over the knees;
 * - the rest of each posture (the trunk, the arms, the head) is declared, an estimate: no source gives it.
 */
export type GroundPostureId =
  | 'stand'
  | 'crouch_half'
  | 'squat_full'
  | 'kneel_one'
  | 'kneel_both'
  | 'sit_cross'
  | 'sit_long'

export const GROUND_SOURCES = {
  hemmerich2006: 'Hemmerich A et al. Hip, knee, and ankle kinematics of high range of motion activities of daily living. J Orthop Res 2006;24(4):770-781, doi:10.1002/jor.20114',
  ganokroj2021: 'Ganokroj P et al. Three-dimensional motion analysis of the hip in Asian sitting positions. BMC Musculoskelet Disord 2021;22:618, doi:10.1186/s12891-021-04487-z (Table 3)',
  yamasaki2010: 'Yamasaki H et al. Rigakuryoho Kagaku 2010;25(2):209-212, doi:10.1589/rika.25.209 (ankle dorsiflexion and the ability to squat)',
  kasuyama2009: 'Kasuyama T et al. J Phys Ther Sci 2009;21:195-199, doi:10.1589/jpts.21.195 (deep squat and ankle dorsiflexion)',
  schwickert2016: 'Schwickert L et al. Aging Clin Exp Res 2016;28(2):277-287, PMID 26130427 (lie-to-stand: median 3.7 s at 20 to 50 years, 5.7 s over 60)',
  vansant1988: 'VanSant AF. Rising from a supine position to erect stance. Phys Ther 1988;68(2):185-192; most common adult pattern (Phys Ther 1995;75:952-964): upper limbs push and reach, trunk forward with rotation, lower limbs asymmetric squat',
} as const

type Spec = GroundKeySpec
/** The span the cross-legged hip stays in around the measured mean (Ganokroj 2021, Table 3: flexion 87.7, abduction 28.9), wide enough for every body to seat its feet. */
const CROSS_LEGGED: Readonly<Record<string, readonly [number, number]>> = { 'hipL.flexion': [65, 110], 'hipR.flexion': [65, 110], 'hip.abduction': [15, 40] }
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

/** The postures, each a function of the body (none needs more than the measures today; the strategies of the clips do). */
export const GROUND_POSTURES: Readonly<Record<GroundPostureId, (m: BodyMeasures) => readonly Spec[]>> = {
  stand: () => [{ angles: {}, touch: FEET_FLAT, free: ['root.x', 'root.z'] }],
  crouch_half: () => crouch(100, 75, 45, armsForward(45, 25)),
  squat_full: () => crouch(100, 130, 20, armsForward(60, 30)),
  // one knee down (the right), the left foot flat in front: the genuflection that starts and ends the floor transfers (VanSant's asymmetric squat, half kneel)
  kneel_one: () => [
    {
      angles: { 'hipL.flexion': 85, 'kneeL.flexion': 95, 'hipR.flexion': -5, 'kneeR.flexion': 110, 'toesR.extension': 60, 'ankleR.dorsiflexion': 10, ...armsForward(15, 20) },
      free: ['pelvis.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'kneeR.flexion', 'ankleR.dorsiflexion', 'toesR.extension', 'root.x', 'root.z'],
      touch: ['heelL', 'ballL', 'kneeR', 'toesR'],
      balance: true,
    },
  ],
  // both knees, the hips over the knees, the toes tucked under (the position the floor transfers pass through)
  kneel_both: () => [
    {
      angles: { 'hip.flexion': 0, 'knee.flexion': 110, 'toes.extension': 60, 'ankle.dorsiflexion': 10, ...armsForward(10, 15) },
      free: ['pelvis.flexion', 'hip.flexion', 'knee.flexion', 'ankle.dorsiflexion', 'toes.extension', 'root.x', 'root.z'],
      touch: ['kneeL', 'kneeR', 'toesL', 'toesR'],
      balance: true,
    },
  ],
  // the legs crossed in front, the knees out and up, the feet on their outer borders: the external rotation the source measured (62) is past the declared range (45), so the
  // shanks cannot lie flat under the opposite thighs; they cross in front, the left over the right, and the feet carry them
  sit_cross: (): readonly Spec[] => [
    {
      angles: { 'pelvis.flexion': -15, 'hipL.flexion': 80, 'hipR.flexion': 70, 'hip.abduction': 30, 'hip.internalRotation': -40, 'kneeL.flexion': 120, 'kneeR.flexion': 128, 'ankle.dorsiflexion': -10, 'ankle.inversion': 3, 'lumbar.flexion': 15, 'thoracic.flexion': 10, 'shoulder.flexion': 30, 'elbow.flexion': 60 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hipL.flexion', 'hipR.flexion', 'hip.abduction', 'kneeL.flexion', 'kneeR.flexion', 'ankle.dorsiflexion', 'root.x', 'root.z'],
      // Ganokroj 2021: hip flexion 87.7, abduction 28.9 cross-legged
      bounds: CROSS_LEGGED,
      touch: ['buttockL', 'buttockR', ['heelL', 'archL', 'ballL', 'toesL', 'shankL'], ['heelR', 'archR', 'ballR', 'toesR', 'shankR']],
      balance: true,
    },
    // a body whose weight sits behind the seat (a child's big head, a heavy trunk) props itself on the hands beside the hips
    {
      angles: { 'pelvis.flexion': -15, 'hipL.flexion': 80, 'hipR.flexion': 70, 'hip.abduction': 30, 'hip.internalRotation': -40, 'kneeL.flexion': 120, 'kneeR.flexion': 128, 'ankle.dorsiflexion': -10, 'ankle.inversion': 3, 'lumbar.flexion': 15, 'thoracic.flexion': 10, 'shoulder.flexion': -25, 'shoulder.abduction': 15, 'elbow.flexion': 5, 'forearm.pronation': 80, 'wrist.flexion': -60 },
      free: ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'hipL.flexion', 'hipR.flexion', 'hip.abduction', 'kneeL.flexion', 'kneeR.flexion', 'ankle.dorsiflexion', 'shoulder.flexion', 'shoulder.abduction', 'shoulder.internalRotation', 'elbow.flexion', 'forearm.pronation', 'wrist.flexion', 'root.x', 'root.z'],
      // Ganokroj 2021: hip flexion 87.7, abduction 28.9 cross-legged
      bounds: CROSS_LEGGED,
      touch: ['buttockL', 'buttockR', ['heelL', 'archL', 'ballL', 'toesL', 'shankL'], ['heelR', 'archR', 'ballR', 'toesR', 'shankR'], ['handL', 'fingersL'], ['handR', 'fingersR']],
      balance: true,
    },
  ],
  sit_long: (): readonly Spec[] => [
    {
      angles: { 'pelvis.flexion': -25, 'hip.flexion': 65, 'ankle.dorsiflexion': -20, 'lumbar.flexion': 10, 'shoulder.flexion': -10, 'shoulder.abduction': 15, 'elbow.flexion': 5, 'forearm.pronation': 80, 'wrist.flexion': -60, 'neck.flexion': 10 },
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
