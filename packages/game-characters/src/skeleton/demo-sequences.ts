import { gaitLiftOf, RUN_PUSH } from './gait-spring'
import { monotone as curveThrough } from './monotone'
import { shapeMotion } from './motion'
import { sideGaitLegs } from './side-step'
import { crouchLegs, plantStance, WALK_STANCE } from './stance'
import { treadLegs } from './tread'
import type { Tread } from './tread'
import type { SideGait } from './side-step'
import type { Motion } from './motion'
import type { Crouch, Stance } from './stance'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * Demo sequences for the anatomical mannequin (spec 027 T1.3c): pure data, joint-angle keyframes on the new skeleton, in degrees, `joint.axis` names as in `joints.json`.
 * An angle a key does not name is 0 (the reference pose). Both sides read the same numbers for the same movement (the right side is the mirror); opposite signs make an
 * asymmetric movement. These are DEMO keys to read the skeleton's movement, not the final animation: the run and walk cycles are hand-authored (feet alternate; the pelvis
 * height is not keyed: `poseSkeleton` stands the body on its sole, so no frame puts a foot under the floor). Every key stays inside the ranges of `joints.json`: `tests/skeleton-demo-sequences.test.ts` poses every sequence and counts zero clamped angles.
 */
export type SequenceKey = {
  /** Seconds from the start. The first key is at 0 and the last at `duration`. */
  readonly t: number
  /** Angles by `joint.axis` (`shoulderL.flexion`). */
  readonly angles: Readonly<Record<string, number>>
  /** Pelvis translation from the reference position, metres (default 0). */
  readonly root?: readonly [number, number, number]
  /** Pelvis height above the reference position as a share of the hip height, added to `root` (the ported strike clips carry it; the gait cycles do not: `poseSkeleton` stands the body on its sole). */
  readonly rootOfLeg?: number
  /** Eyelids, 0 open to 1 closed (default 0). */
  readonly lids?: number
  /** A caption that holds until the next key that has one. */
  readonly label?: string
  /**
   * An in-between key the body passes through without stopping. The keys between two stopping keys make one transition: its progress u eases (smoothstep) from the first to
   * the last, the in-between keys stand at even steps of u (their `t` is the stopping key's plus the transition's length times u), and the pose runs through them on a
   * Catmull-Rom curve: no stop and no kink at an in-between.
   */
  readonly through?: boolean
}

export type DemoSequence = {
  readonly id: string
  readonly name: Readonly<Record<'en' | 'pt-BR', string>>
  readonly duration: number
  readonly keys: readonly SequenceKey[]
  /** A gait cycle: the last key continues into the first, so the keys are joined by a periodic cubic (position and velocity continuous through every key and across the seam) instead of easing to rest at each key. */
  readonly cyclic?: boolean
  /** A walk: the supporting legs are planted at the pelvis path of `Stance` when the sequence is compiled for a body (`plantStance`). */
  readonly stance?: Stance
  /** A crouched gait: the legs of the keys are lowered and moved forward before they are planted (`crouchLegs`). */
  readonly crouch?: Crouch
  /** A sideways gait (the step-close walk, the gallop): the legs of the keys are solved for the body from the feet's paths when the sequence is compiled for it (`sideGaitLegs`). */
  readonly side?: SideGait
  /** The legs of the cycle told by where its feet are set down (`treadLegs`), whatever the trunk does over them. */
  readonly tread?: Tread
  /** A move of the whole body over the floor (a crouch down or up, a jump, a landing): the legs and the root of every key are solved for the body from the pelvis' drop and reach and the flight (`shapeMotion`). */
  readonly motion?: Motion
  /** A run: the body leaves the floor between one foot and the other, no more than what the legs may push it up by (`gaitLiftOf`, m/s^2) allows. */
  readonly push?: number
  /** The keys are joined by one C1 curve (no stop at a key), at rest at both ends: the sequence's keys are dense samples of a smooth movement (default false; a cycle is always joined so). */
  readonly continuous?: boolean
  /** The sequence plays once (default: it loops). */
  readonly loop?: boolean
  /** The root of every key is a place in the world (an obstacle move: the body crosses a box that stands where the plan put it), so the body is posed by forward kinematics alone, not stood on the floor. */
  readonly absolute?: boolean
}

/** How the body is stood on the floor to pose a sequence (`poseSkeleton`'s `stand`): a flight leaves it, so the root height is the sole's height over the floor. */
export const standOf = (source: DemoSequence): boolean | 'airborne' => (source.absolute ? false : source.motion?.flight || source.side?.flight || source.push ? 'airborne' : true)

const lr = (name: string, value: number, right = value): Record<string, number> => {
  const [joint, axis] = name.split('.') as [string, string]
  return { [`${joint}L.${axis}`]: value, [`${joint}R.${axis}`]: right }
}
const mix = (...parts: Record<string, number>[]): Record<string, number> => Object.assign({}, ...parts)
const key = (t: number, angles: Record<string, number>, extra: Partial<SequenceKey> = {}): SequenceKey => ({ t, angles, ...extra })
const FINGERS = ['index', 'middle', 'ring', 'little'] as const
const fingers = (mcp: number, pip: number, dip: number): Record<string, number> =>
  mix(...FINGERS.flatMap((f) => [lr(`${f}MCP.flexion`, mcp), lr(`${f}PIP.flexion`, pip), lr(`${f}DIP.flexion`, dip)]))
const thumb = (cmcFlex: number, cmcAbd: number, mcp: number, ip: number): Record<string, number> =>
  mix(lr('thumbCMC.flexion', cmcFlex), lr('thumbCMC.abduction', cmcAbd), lr('thumbMCP.flexion', mcp), lr('thumbIP.flexion', ip))
const sequence = (id: string, en: string, pt: string, keys: readonly SequenceKey[], cyclic = false, stance?: Stance, crouch?: Crouch): DemoSequence => ({ id, name: { en, 'pt-BR': pt }, duration: keys[keys.length - 1]!.t, keys, ...(cyclic ? { cyclic } : {}), ...(stance ? { stance } : {}), ...(crouch ? { crouch } : {}) })

/** Keys per gait cycle: the sampling of the leg curves (22 ms at the walk's 1.1 s), fine enough that the periodic cubic between keys follows them. */
const CYCLE_KEYS = 50

/** The value at `phase` (0..1, wrapping) of the periodic cubic (Catmull-Rom) through `values` spread evenly over one cycle: continuous in value and slope through every point and across the seam. */
const periodicAt = (values: readonly number[], phase: number): number => {
  const n = values.length
  const x = (((phase % 1) + 1) % 1) * n
  const i = Math.floor(x)
  const u = x - i
  const at = (k: number): number => values[((k % n) + n) % n]!
  const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)] as const
  return p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)))
}

/** A cycle of leg rows `[phase, hip, knee, ankle]` (left leg, phase 0..1, closed at 1), the right leg half a cycle later, arms against the legs; `toes` is the toes joint's extension at 8 evenly spaced phases of the left foot (the right foot half a cycle later). Sampled at `CYCLE_KEYS` and joined by a periodic cubic (`cyclic`), never eased to rest at a key: a walker's joints do not stop 8 times per stride. */
const cycle = (id: string, en: string, pt: string, seconds: number, rows: readonly (readonly [number, number, number, number])[], arm: { swing: number; elbow: number; hold?: number }, trunk: { lean: number; twist: number; spine?: number; gaze?: number; headShare?: number }, toes: readonly number[], stance?: Stance, crouch?: Crouch, held: Record<string, number> = {}): DemoSequence => {
  const at = (phase: number, column: 1 | 2 | 3): number => {
    const p = ((phase % 1) + 1) % 1
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1]!
      const b = rows[i]!
      if (p <= b[0]) return a[column] + ((b[column] - a[column]) * (p - a[0])) / (b[0] - a[0])
    }
    return rows[rows.length - 1]![column]
  }
  const keys: SequenceKey[] = []
  for (let i = 0; i <= CYCLE_KEYS; i++) {
    const p = i / CYCLE_KEYS
    const hipL = at(p, 1)
    const hipR = at(p + 0.5, 1)
    const swingL = hipR / 30 // the left arm goes forward while the right leg does
    keys.push(
      key(
        p * seconds,
        mix(
          lr('hip.flexion', hipL, hipR),
          lr('knee.flexion', at(p, 2), at(p + 0.5, 2)),
          lr('ankle.dorsiflexion', at(p, 3), at(p + 0.5, 3)),
          lr('toes.extension', periodicAt(toes, p), periodicAt(toes, p + 0.5)),
          lr('shoulder.flexion', (arm.hold ?? 0) + arm.swing * swingL, (arm.hold ?? 0) + arm.swing * (hipL / 30)),
          lr('elbow.flexion', arm.elbow),
          {
            'pelvis.flexion': trunk.lean,
            ...(trunk.spine ? { 'lumbar.flexion': trunk.spine * 0.6, 'thoracic.flexion': trunk.spine * 0.4, 'neck.flexion': -(trunk.gaze ?? 0) * (1 - (trunk.headShare ?? 0)), ...(trunk.headShare ? { 'head.flexion': -(trunk.gaze ?? 0) * trunk.headShare } : {}) } : {}),
            'thoracic.twist': -trunk.twist * Math.sin(p * 2 * Math.PI),
            'pelvis.twist': trunk.twist * Math.sin(p * 2 * Math.PI),
          },
          held,
        ),
        i === 0 ? { label: en } : {},
      ),
    )
  }
  return sequence(id, en, pt, keys, true, stance, crouch)
}

// Foot: heel strike with the foot dorsiflexed and the toes a little up, flat foot, the shank rolling over the foot, heel-off and push-off with the toes extended so that they lie flat on
// the floor while the rest of the foot rotates over them (the extension at each key is the one that makes the toes horizontal: 60 degrees at the walk's push-off, 64 in the run, inside
// the joint's -45 to 70), toe-off with the ankle plantarflexed, then the toes come back to neutral in swing. Demo keys, solved on the average adult male.
const WALK_ROWS = [[0, 28, 5, 6], [0.1, 28, 17, -4], [0.15, 25, 17, -2], [0.4, 0, 5, 8], [0.5, -15, 20.5, -12], [0.6, -7, 40, -18], [0.72, 9, 57, -10], [0.8, 20, 40, -2], [0.92, 28, 10, 5], [1, 28, 5, 6]] as const
const WALK = cycle('walk', 'Walk cycle (demo keys)', 'Ciclo de caminhada (quadros de demonstração)', 1.1, [[0, 28, 5, 6], [0.1, 28, 17, -4], [0.15, 25, 17, -2], [0.4, 0, 5, 8], [0.5, -15, 20.5, -12], [0.6, -7, 40, -18], [0.72, 9, 57, -10], [0.8, 20, 40, -2], [0.92, 28, 10, 5], [1, 28, 5, 6]], { swing: 20, elbow: 20 }, { lean: 3, twist: 5 }, [8, 0.3, 3, 0.5, 50.5, 60, 40, 8], WALK_STANCE)
const RUN_ROWS = [[0, 40, 20, 5], [0.12, 25, 35, -5], [0.35, -10, 20, -10], [0.5, -20, 70, -25], [0.65, 10, 115, -10], [0.82, 45, 80, 5], [0.92, 48, 35, 8], [1, 40, 20, 5]] as const
const RUN: DemoSequence = { ...cycle('run', 'Run cycle (demo keys)', 'Ciclo de corrida (quadros de demonstração)', 0.7, RUN_ROWS, { swing: 45, elbow: 90 }, { lean: 12, twist: 10 }, [10, 27, 41, 64, 53, 25, 5, 5]), push: RUN_PUSH }

/**
 * The crouched gait (owner, 2026-12-15): the walk and the run of the same generator (`cycle`: the same rows, toe curves and, for the walk, stance), the legs then lowered and moved forward by `crouchLegs`
 * (the foot keeps the path it has in the pelvis' frame; the pelvis sits `dropOfHipHeight` lower, behind the feet) and the trunk bent forward with the gaze kept level, so the stance legs of the walk
 * are planted by `plantStance` at the pelvis height the flexed leg gives: the sole is on the floor at every frame of the stance and the pelvis path has no corner, as in the walk.
 * Source of the pattern: crouch gait is the one whose knee stays flexed through the stance, 15 to 30 degrees at the least in a mild crouch and 30 to 50 in a moderate one, with the ankle dorsiflexed over
 * 5 degrees (Steele KM, van der Krogt MM, Schwartz MH, Delp SL. How much muscle strength is required to walk in a crouch gait? J Biomech 2012;45(15):2564-2569, doi:10.1016/j.jbiomech.2012.07.028); the
 * timing of the stance and the swing, the pelvis path and the toe clearance are the walk's (`walk-gait.json`, Perry & Burnfield 2010). Declared as design choices (no source gives them for a voluntary
 * crouch walk or run): the depth (the pelvis 20% of the hip height lower in the walk, 8% in the run: a knee flexed past 30 in the stance, the ankle at its
 * 20 degrees of dorsiflexion keeping the foot flat), the feet's reach (25% in the walk, none in the run: a deeper run flexes the hip past what the muscle level of the mannequin draws inside the skin), the stride shortened to 75% and 85% (the stride of a crouch gait is shorter than the upright one's: Steele et al.
 * 2012 report no step lengths; a stroke study that walked healthy adults in erect and crouch gait at 0.3 m/s found the patients' steps at 61 to 84% of the controls': Int J Rehabil Res, doi:10.1097/MRR.0000000000000236), the time of
 * the stride (1.15 s, a little slower than the walk's 1.1 s; 0.72 s for the run), the trunk bent 5 at the pelvis and 24 at the spine (14 and 20 in the run), the arms' swing.
 */
/** The hands of a crouched gait: relaxed and half closed, held ready (the open dangling hand of the upright walk reads as a limp one in a crouch). */
const READY_HANDS = mix(fingers(25, 30, 20), thumb(10, 10, 15, 10))
const TOES = [8, 0.3, 3, 0.5, 50.5, 60, 40, 8]
const SNEAK_WALK = cycle('sneak_walk', 'Sneak', 'Esgueirar', 1.3, WALK_ROWS, { swing: 4, elbow: 80, hold: 40 }, { lean: 10, twist: 3, spine: 32, gaze: 39, headShare: 0.35 }, TOES, { ...WALK_STANCE, fromKeyed: true, swingUnderBody: true, excursionOfHipHeight: 0.06, clearanceOfHipHeight: 0.07 }, { dropOfHipHeight: 0.10, reachOfHipHeight: 0.0, stepScale: 0.74, liftCapOfHipHeight: 0.06, pitchScale: 0.4 }, READY_HANDS)
const CROUCH_WALK = cycle('crouch_walk', 'Crouched walk', 'Andar agachado', 1.0, WALK_ROWS, { swing: 6, elbow: 80, hold: 38 }, { lean: 9, twist: 4, spine: 26, gaze: 32, headShare: 0.35 }, TOES, { ...WALK_STANCE, fromKeyed: true, swingUnderBody: true, excursionOfHipHeight: 0.022, clearanceOfHipHeight: 0.06 }, { dropOfHipHeight: 0.26, reachOfHipHeight: 0.36, stepScale: 0.55, liftCapOfHipHeight: 0.06, pitchScale: 0.3 }, READY_HANDS)
const CROUCH_RUN_STANCE: Stance = { midstance: 0.25, toeOff: 0.5, initialSwingEnd: 0.6, excursionOfHipHeight: 0.03, midSwingEnd: 0.85, clearanceOfHipHeight: 0.09, fromKeyed: true, swingUnderBody: true }
const CROUCH_RUN = cycle('crouch_run', 'Crouched run', 'Correr agachado', 0.66, RUN_ROWS, { swing: 18, elbow: 100, hold: 34 }, { lean: 12, twist: 6, spine: 26, gaze: 36, headShare: 0.35 }, [10, 27, 41, 64, 53, 25, 5, 5], CROUCH_RUN_STANCE, { dropOfHipHeight: 0.2, reachOfHipHeight: 0.3, stepScale: 0.5, liftCapOfHipHeight: 0.12, pitchScale: 0.6 }, READY_HANDS)
/**
 * The sideways gaits (owner, 2026-12-18): the step-close walk and the gallop, the body travelling to its left (`side_step`, `side_run`) or its right (`side_step_right`, `side_run_right`: the left clips mirrored, see
 * `mirrorSequence`). The legs are the generator's (`sideGaitLegs`, with the numbers it cites); what the keys carry is the rest of the body, from the same measurements (the 100STYLE Dataset - Ian Mason, CC BY 4.0;
 * CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu; ACCAD Open Motion Project, Ohio State, CC BY 3.0: medians over the styles, one actor, so proportions): the pelvis turned about 15 degrees toward the travel
 * (the direction of the travel is 75 degrees from the pelvis' front, not 90) and swinging 4.4 (walk) and 8.8 degrees (gallop) round it, the shoulders following the pelvis (they sit -1.3 degrees from it, 3.5 and 3.9
 * degrees of swing against it), the head turned back to the front (the player's view decides where it looks), the trunk leaning 6.3 degrees forward in the walk and 2.6 in the gallop, the arms' fore-aft swing 0.56 of
 * the walk's (the walk's 20 degrees) and 0.93 of the run's (SR/FR amplitude 0.95/1.02). The cycle: 1.15 s for the walk (a cadence of 1.74 steps/s at 0.56 m/s: the measured 1.44 steps/s at 0.47 m/s and the range
 * 0.91 to 2.70, the step 0.32 m against 0.39 m), 0.62 s for the gallop (3.2 steps/s, the measured 2.86 in 2.55 to 3.52).
 */
const sideSteps = (id: string, en: string, pt: string, seconds: number, arms: { swing: number; hold: number; elbow: number }, pelvisSwing: number, shoulderSwing: number, lean: number, gait: SideGait): DemoSequence => {
  const keys: SequenceKey[] = []
  for (let i = 0; i <= CYCLE_KEYS; i++) {
    const p = i / CYCLE_KEYS
    const c = Math.cos(2 * Math.PI * p)
    const sway = Math.sin(2 * Math.PI * p)
    keys.push(
      key(
        p * seconds,
        mix(
          lr('shoulder.flexion', arms.hold + arms.swing * c, arms.hold - arms.swing * c),
          lr('elbow.flexion', arms.elbow),
          {
            'pelvis.twist': SIDE_PELVIS_TURN + pelvisSwing * c,
            'pelvis.flexion': lean * 0.3,
            'lumbar.flexion': lean * 0.4,
            'thoracic.flexion': lean * 0.3,
            'lumbar.twist': -shoulderSwing * 0.4 * c,
            'thoracic.twist': -shoulderSwing * 0.6 * c,
            'neck.twist': -SIDE_PELVIS_TURN * 0.6,
            'head.twist': -SIDE_PELVIS_TURN * 0.4,
            'thoracic.lateralFlexion': -1.6 * sway,
          },
        ),
        i === 0 ? { label: en } : {},
      ),
    )
  }
  return { ...sequence(id, en, pt, keys, true), side: gait }
}
/** How far the pelvis is turned toward the travel, degrees: the travel is 75 degrees from the pelvis' front (73 to 75 in both gaits, the 100STYLE Dataset), so the pelvis is 15 round. */
const SIDE_PELVIS_TURN = 15
const SIDE_STEP = sideSteps('side_step', 'Side step', 'Passo lateral', 1.05, { swing: 8, hold: 0, elbow: 20 }, 4.4, 3.5, 6.3, {
  lead: 'L',
  strideOfHipHeight: 0.533,
  leadLandOfHipHeight: 0.34,
  closeGapOfHipHeight: 0.15,
  trailLand: 0.47,
  stance: [0.64, 0.64],
  clearanceOfHipHeight: 0.064,
})
const SIDE_RUN: DemoSequence = { ...sideSteps('side_run', 'Side gallop', 'Galope lateral', 0.62, { swing: 42, hold: 0, elbow: 90 }, 8.8, 3.9, 2.6, {
  lead: 'L',
  strideOfHipHeight: 1.0,
  leadLandOfHipHeight: 0.5,
  closeGapOfHipHeight: 0.21,
  trailLand: 0.37,
  stance: [0.37, 0.37],
  clearanceOfHipHeight: 0.055,
  flight: true,
}), push: RUN_PUSH }

/** The name of `joint.axis` as seen in a mirror: the sided joint swaps with its other side (`shoulderL.flexion` is `shoulderR.flexion`), a central one keeps its name. */
const mirrorName = (name: string): string => {
  const [joint, axis] = name.split('.') as [string, string]
  const side = joint.slice(-1)
  if (side === 'L' || side === 'R') return `${joint.slice(0, -1)}${side === 'L' ? 'R' : 'L'}.${axis}`
  return name
}
/** Whether a joint's angle changes sign in a mirror: a central joint's turn about the long axis or bend to a side (a sided joint reads the same number on the other side). */
const mirrorNegates = (name: string): boolean => {
  const [joint, axis] = name.split('.') as [string, string]
  const side = joint.slice(-1)
  return side !== 'L' && side !== 'R' && (axis === 'twist' || axis === 'lateralFlexion')
}
/** The angles of a key as seen in a mirror (`mirrorSequence`). */
export const mirrorAngles = (angles: Readonly<Record<string, number>>): Record<string, number> =>
  Object.fromEntries(Object.entries(angles).map(([name, value]) => [mirrorName(name), mirrorNegates(name) ? -value : value]))

/**
 * A sequence as seen in a mirror (owner, 2026-12-18): left and right swap (`shoulderL.flexion` is `shoulderR.flexion`: both sides read the same numbers for the same movement) and the central joints' twist and lateral
 * flexion change sign. The mirrored sideways gait travels to the other side with the other foot leading. It is made once, here, in the data: no clip is mirrored while it plays.
 */
export const mirrorSequence = (source: DemoSequence, id: string, en: string, pt: string): DemoSequence => ({
  ...source,
  id,
  name: { en, 'pt-BR': pt },
  keys: source.keys.map((k) => ({ ...k, angles: mirrorAngles(k.angles), ...(k.label === source.name.en ? { label: en } : {}) })),
  ...(source.side ? { side: { ...source.side, lead: source.side.lead === 'L' ? ('R' as const) : ('L' as const) } } : {}),
})
const SIDE_STEP_RIGHT = mirrorSequence(SIDE_STEP, 'side_step_right', 'Side step (right)', 'Passo lateral (direita)')
const SIDE_RUN_RIGHT = mirrorSequence(SIDE_RUN, 'side_run_right', 'Side gallop (right)', 'Galope lateral (direita)')

/**
 * The crouch held still is a deep bodyweight squat (owner, 2026-12-17, from two profile photos of a person squatting from standing): the pelvis at about half the standing height, the thigh near horizontal (hip about 100 and
 * knee about 115 degrees of flexion), the trunk leaning 35 forward with the neck and head extended against it so the gaze is level, the arms held forward of the chest for balance, the feet flat and shoulder width apart
 * (the ankle's 20 degrees of dorsiflexion is its limit, `joints.json`: a squat this deep leaves the heel a few centimetres up at the bottom, as the photos allow), the weight over the middle of the foot. The sneak and the crouched gaits
 * keep their own heights (70 to 77%: a walk at half height is a duck walk). The chest and the shoulders breathe on the three-second cycle the room's breath uses (the key at 1.5 s is the full breath in).
 */
const SQUAT_DROP = 0.5
const SQUAT_REACH = 0.38
/** The squat's trunk, neck, head and arms, in degrees: the trunk leans 10 at the pelvis, 14 at the lumbar and 11 at the thoracic spine (35), the neck and the head take the bend back (the neck 65%, as `NECK_SHARE`), the arms are held forward with the elbows bent. */
const SQUAT_POSTURE: Record<string, number> = {
  ...Object.fromEntries(Object.entries(SNEAK_WALK.keys[0]!.angles).filter(([name]) => !/^(hip|knee|ankle|toes|shoulder)[LR]\./.test(name) && !name.endsWith('.twist'))),
  'pelvis.flexion': 10,
  'lumbar.flexion': 14,
  'thoracic.flexion': 11,
  'neck.flexion': -0.65 * 33.5,
  'head.flexion': -0.35 * 33.5,
  ...lr('shoulder.flexion', 55),
}
const CROUCH_IDLE = ((): DemoSequence => {
  const keys = [0, 0.25, 0.5, 0.75, 1].map((p, i) => {
    const breath = (1 - Math.cos(2 * Math.PI * p)) / 2
    return key(p * 3, { ...SQUAT_POSTURE, 'thoracic.flexion': SQUAT_POSTURE['thoracic.flexion']! - 2 * breath, 'lumbar.flexion': SQUAT_POSTURE['lumbar.flexion']! - breath, ...lr('clavicle.elevation', 2 * breath) }, i === 0 ? { label: 'breathe' } : {})
  })
  return sequence('crouch_idle', 'Crouched, still', 'Agachado parado', keys, true, undefined, { dropOfHipHeight: SQUAT_DROP, reachOfHipHeight: SQUAT_REACH, stepScale: 1, pitchScale: 0 })
})()

/**
 * Moves of the body over the floor (owner, 2026-12-17): crouching down and standing up (the two ends are the standing rest pose and the crouch held still, so they chain), a standing jump with the arms swinging, a
 * jump forward and a landing from a drop. They are dense keys of smooth curves (every 10 ms) with the pelvis' drop and reach and the flight in `motion`: the legs and the root of each are solved for the body (`shapeMotion`).
 * The numbers are the owner's design targets, declared estimates (no opened source gives the joint angles of these moves): a counter-movement of 0.38 of the hip height lasting 0.4 s, a push of 0.22 s, a flight
 * of 0.6 s (0.44 m of rise), a landing absorbed in 0.16 to 0.3 s. What is not an estimate is the flight: the pelvis falls at 9.81 m/s^2.
 */
const MOVE_HZ = 100
/** A smooth curve through the points `[t, value]`: it never overshoots them and is at rest at both ends. */
const track = (...points: readonly (readonly [number, number])[]): ((t: number) => number) => {
  const first = points[0]!
  const end = points[points.length - 1]!
  return curveThrough([first[0] - 1, ...points.map(([t]) => t), end[0] + 1], [first[1], ...points.map(([, v]) => v), end[1]])
}
const moveKeys = (seconds: number, angles: (t: number) => Record<string, number>, labels: readonly (readonly [number, string])[]): SequenceKey[] =>
  Array.from({ length: Math.round(seconds * MOVE_HZ) + 1 }, (_, k) => {
    const t = k / MOVE_HZ
    const label = labels.find(([at]) => Math.abs(at - t) < 1e-9)
    return key(t, angles(t), label ? { label: label[1] } : {})
  })
const move = (id: string, en: string, pt: string, seconds: number, angles: (t: number) => Record<string, number>, labels: readonly (readonly [number, string])[], motion: Motion): DemoSequence => {
  // the take-off and the touch-down are keys twice (the same pose at the same time): the legs and the root change their speed there, and each side keeps its own
  const breaks = motion.flight ? [motion.flight.takeoff, motion.flight.touchdown].filter((t) => t > 0) : []
  const keys = moveKeys(seconds, angles, labels).flatMap((k) => (breaks.some((t) => Math.abs(t - k.t) < 1e-9) ? [k, { t: k.t, angles: k.angles }] : [k]))
  return { ...sequence(id, en, pt, keys), motion, continuous: true, loop: false }
}
/** The neck takes this share of a bend the head has to undo, the head the rest (the neck's range of extension is twice the head's, `joints.json`). */
const NECK_SHARE = 0.65
/** The trunk's, the neck's and the head's flexions for the trunk bent `pelvis`, `lumbar` and `thoracic` degrees: the neck and the head take the bend back, so the head looks ahead (the sum of the five is 0). */
const levelHead = (pelvis: number, lumbar: number, thoracic: number): Record<string, number> => ({
  'pelvis.flexion': pelvis,
  'lumbar.flexion': lumbar,
  'thoracic.flexion': thoracic,
  'neck.flexion': -NECK_SHARE * (pelvis + lumbar + thoracic),
  'head.flexion': -(1 - NECK_SHARE) * (pelvis + lumbar + thoracic),
})
/** The foot pitched down by `ankle` degrees (heel up: the toes joint bends with it so the ball stays on the floor). */
const heelUp = (ankle: number): Record<string, number> => mix(lr('ankle.dorsiflexion', ankle), lr('toes.extension', -0.9 * Math.min(0, ankle)))

const CROUCH_POSE: Record<string, number> = { ...CROUCH_IDLE.keys[0]!.angles, ...lr('shoulder.abduction', 8) }
const CROUCH_MOTION = { drop: CROUCH_IDLE.crouch!.dropOfHipHeight, reach: CROUCH_IDLE.crouch!.reachOfHipHeight }

/** Down into the crouch of `crouch_idle` (or up out of it): the upper body goes from the rest pose to that crouch's pose (or back) with the trunk leaning a little further over the feet on the way, the neck and head taking it back. */
const crouchMove = (id: string, en: string, pt: string, seconds: number, down: boolean): DemoSequence => {
  const lead = down ? track([0, 0], [seconds * 0.875, 1], [seconds, 1]) : track([0, 1], [seconds * 0.13, 1], [seconds * 0.91, 0], [seconds, 0])
  const lean = down ? track([0, 0], [seconds / 2, 7], [seconds, 0]) : track([0, 0], [seconds / 3, 8], [seconds, 0])
  const [from, to] = down ? [0, 1] : [1, 0]
  const legs = (value: number): readonly (readonly [number, number])[] => [[0, value * from], [seconds, value * to]]
  return move(
    id,
    en,
    pt,
    seconds,
    (t) => {
      const q = lead(t)
      const bump = lean(t)
      return Object.fromEntries(Object.entries(CROUCH_POSE).map(([name, value]) => [name, value * q + (name === 'thoracic.flexion' ? bump : name === 'neck.flexion' ? -NECK_SHARE * bump : name === 'head.flexion' ? -(1 - NECK_SHARE) * bump : 0)]))
    },
    down ? [[0, 'stand'], [seconds, 'crouched']] : [[0, 'crouched'], [seconds, 'stand']],
    { drop: legs(CROUCH_MOTION.drop), reach: legs(CROUCH_MOTION.reach), anchor: down ? 'start' : 'end' },
  )
}
const STAND_TO_CROUCH = crouchMove('stand_to_crouch', 'Crouch down', 'Agachar', 1.0, true)
const CROUCH_TO_STAND = crouchMove('crouch_to_stand', 'Stand up', 'Levantar', 1.1, false)

/**
 * A standing jump of `air` seconds in the air (the counter-movement to 0.4 s, the push to the take-off at 0.62 s, the flight with the knees drawn up, the landing on the forefoot absorbed by the hip, knee and
 * ankle in 0.28 s, then standing at `touchdown + 0.88`). The numbers are measured on the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu; free for all uses; a single subject per trial, so a range, not a norm):
 * standing jumps 16_01..16_05 and 13_39..13_41 give a flight of 0.29 to 0.53 s, the pelvis' apex 26 to 31 cm over the upright pelvis for the plain jump (0.29 to 0.36 s of flight) and 39 to 52 cm for the high
 * one (0.43 to 0.53 s), the dip before the take-off to 65 to 82% of the upright pelvis, the knee 58 to 98 degrees at the landing. `dip` is the counter-movement's drop and `landing` the absorption's, both as a
 * share of the hip height (`crouchLegs`); the flight is physics (9.81 m/s^2), so its rise follows from its length and from the heights of the pelvis at the take-off and the touch-down.
 */
type JumpShape = { readonly id: string; readonly en: string; readonly pt: string; readonly air: number; readonly dip: number; readonly landing: number; readonly swing: number; readonly forward?: boolean; readonly touchdownDrop?: number }
const jumpOf = ({ id, en, pt, air, dip, landing, swing: swingPeak, forward, touchdownDrop = 0.02 }: JumpShape): DemoSequence => {
  const takeoff = 0.62
  const touchdown = takeoff + air
  const mid = takeoff + air / 2
  const settle = touchdown + 0.28
  const end = touchdown + 0.88
  const release = touchdown + 0.12
  const swing = track([0, 0], [0.4, -40], [takeoff, 115], [mid, swingPeak], [touchdown, forward ? 70 : 75], [settle, 45], [end, 0])
  const elbow = track([0, 0], [0.4, 15], [takeoff, 5], [mid, 2], [touchdown, 10], [settle, 30], [end, 0])
  const out = track([0, 0], [0.2, 10], [0.4, 10], [takeoff, 15], [mid, 20], [touchdown, 15], [settle, 10], [end, 0])
  const pelvis = forward ? track([0, 0], [0.4, 12], [takeoff, 8], [mid, 6], [touchdown, -2], [settle, 10], [end, 0]) : track([0, 0], [0.4, 10], [takeoff, -2], [touchdown, 0], [settle, 12], [end, 0])
  const lumbar = forward ? track([0, 0], [0.4, 14], [takeoff, 2], [mid, 2], [touchdown, -2], [settle, 14], [end, 0]) : track([0, 0], [0.4, 14], [takeoff, -5], [mid, -3], [touchdown, 2], [settle, 14], [end, 0])
  const thoracic = forward ? track([0, 0], [0.4, 10], [takeoff, 0], [mid, 0], [touchdown, -2], [settle, 10], [end, 0]) : track([0, 0], [0.4, 10], [takeoff, -5], [mid, -4], [touchdown, 2], [settle, 10], [end, 0])
  const ankle = forward ? track([0, 0], [0.5, 0], [takeoff, -35], [mid, -25], [touchdown, -12], [release, 0], [end, 0]) : track([0, 0], [0.5, 0], [takeoff, -35], [mid, -30], [touchdown - 0.03, -25], [release, 0], [end, 0])
  return move(
    id,
    en,
    pt,
    end,
    (t) => mix(lr('shoulder.flexion', swing(t)), lr('elbow.flexion', Math.max(0, elbow(t))), lr('shoulder.abduction', out(t)), levelHead(pelvis(t), lumbar(t), thoracic(t)), heelUp(ankle(t))),
    [[0, 'stand'], [0.4, 'push off'], [takeoff, 'flight'], [touchdown, 'landing'], [settle, 'recover']],
    forward
      ? {
          drop: [[0, 0], [0.4, dip], [takeoff, 0.03], [mid, 0.2], [touchdown, 0.12], [settle, landing], [end, 0]],
          reach: [[0, 0], [0.4, 0.3], [takeoff, -0.1], [touchdown, 0.4], [settle, 0.2], [end, 0]],
          flight: { takeoff, touchdown, speed: 1.1 / air },
        }
      : {
          drop: [[0, 0], [0.4, dip], [takeoff, 0], [mid, 0.2], [touchdown, touchdownDrop], [settle, landing], [end, 0]],
          reach: [[0, 0], [0.4, 0.3], [takeoff, 0], [touchdown, 0], [settle, 0.3], [end, 0]],
          flight: { takeoff, touchdown },
        },
  )
}
const JUMP = jumpOf({ id: 'jump', en: 'Jump', pt: 'Pular', air: 0.45, dip: 0.27, landing: 0.3, swing: 165 })
/** The high jump: the same move with a deeper counter-movement and a longer flight (0.52 s: the high end of the CMU standing jumps, 0.43 to 0.53 s). */
const JUMP_HIGH = jumpOf({ id: 'jump_high', en: 'Jump high', pt: 'Pular alto', air: 0.53, dip: 0.33, landing: 0.3, swing: 170, touchdownDrop: 0 })
/** A jump forward: the standing jump with the push leaning forward (the hips ahead of the feet at the take-off, which sets the root moving at 2.2 m/s), the legs reaching forward for the landing and the body carried over the feet as it absorbs it. */
const JUMP_FORWARD = jumpOf({ id: 'jump_forward', en: 'Jump forward', pt: 'Pular à frente', air: 0.5, dip: 0.27, landing: 0.21, swing: 150, forward: true })

/** A landing from a drop of about a metre: the body is let go in the standing pose, gets its arms out and its feet ready in the 0.44 s of the fall, and the hip, knee and ankle take the speed in 0.16 s. */
const LAND = ((): DemoSequence => {
  const swing = track([0, 0], [0.44, 20], [0.62, 55], [1.1, 20], [1.5, 0])
  const out = track([0, 0], [0.25, 55], [0.44, 45], [0.7, 30], [1.5, 0])
  const elbow = track([0, 0], [0.44, 20], [0.62, 45], [1.5, 0])
  const pelvis = track([0, 0], [0.44, 4], [0.62, 12], [1.5, 0])
  const lumbar = track([0, 0], [0.44, 3], [0.62, 14], [1.5, 0])
  const thoracic = track([0, 0], [0.44, 3], [0.62, 12], [1.5, 0])
  const ankle = track([0, 0], [0.3, -18], [0.44, -22], [0.5, -8], [0.56, 0], [1.5, 0])
  return move(
    'land',
    'Land from a drop',
    'Cair / aterrissar',
    1.5,
    (t) => mix(lr('shoulder.flexion', swing(t)), lr('elbow.flexion', elbow(t)), lr('shoulder.abduction', out(t)), levelHead(pelvis(t), lumbar(t), thoracic(t)), heelUp(ankle(t))),
    [[0, 'fall'], [0.44, 'contact'], [0.6, 'absorb'], [0.9, 'recover']],
    {
      drop: [[0, 0], [0.44, 0.12], [0.6, 0.42], [1.5, 0]],
      reach: [[0, 0], [0.44, 0.05], [0.6, 0.35], [1.5, 0]],
      flight: { takeoff: 0, touchdown: 0.44, takeoffSpeed: 0 },
    },
  )
})()


/*
 * Undead gaits. Design values, no source: a body that no longer balances itself. The dead leg swings stiff and late, the trunk hunches and lurches onto the other one, the head
 * hangs to a side and both arms reach at different heights. The feet are told apart from it (`undeadTread`): the one that carries the body stays where it was set down.
 */
/** A stride on two uneven legs, shares of the hip height and of the stride: the dead one carries the body for less, is set down short and comes forward along the floor; the good one hurries over. */
const undeadTread = (dead: 'L' | 'R', severity: number): Tread => {
  const bad = { touchdown: 0, duty: 0.58 - 0.06 * severity, ahead: 0.27 - 0.03 * severity, lift: 0.012, heelRise: 14, droop: 16 }
  const good = { touchdown: 0.5 - 0.02 * severity, duty: 0.64 + 0.04 * severity, ahead: 0.34, lift: 0.06, heelRise: 26, droop: 4 }
  return { ...(dead === 'L' ? { L: bad, R: good } : { L: good, R: bad }), stride: 1.02 - 0.2 * severity, sink: 0.075, bob: 0.02, sway: 0.045 + 0.02 * severity }
}

/** The head and the neck of a slack body hang at the end of their range, never past it. */
const CONE = 0.98
const NECK_RANGE: Readonly<Record<string, number>> = { 'thoracic.flexion': 36, 'lumbar.flexion': 54, 'head.flexion': 15, 'head.lateralFlexion': 15, 'neck.flexion': 30, 'neck.lateralFlexion': 30, 'thoracic.lateralFlexion': 7, 'lumbar.lateralFlexion': 7 }
const withinNeck = (angles: Record<string, number>): Record<string, number> => {
  const within = { ...angles }
  for (const joint of ['head', 'neck', 'thoracic', 'lumbar']) {
    const names = [`${joint}.flexion`, `${joint}.lateralFlexion`]
    // flexion and side bend share one cone at the joint: both are scaled together back inside it
    const reach = Math.hypot(...names.map((name) => (within[name] ?? 0) / (NECK_RANGE[name] ?? 30)))
    if (reach <= CONE) continue
    for (const name of names) if (within[name] !== undefined) within[name] = within[name] * (CONE / reach)
  }
  return within
}

/** One moment of the bite: seconds, trunk, neck, head, its roll, jaw, both shoulders' reach and spread, elbows. It ends as it is at the contact (0.44 s), the mouth open again: a hold goes round from there. The trunk leans in and the neck goes back against it: the face is on the prey, not on the floor. */
const BITE = [
  [0, 14, -8, -6, 8, 6, 80, 12, 25],
  [0.3, -4, -10, -8, 4, 33, 118, 42, 18],
  [0.44, 26, -12, 0, 0, 33, 82, 56, 82],
  [0.5, 28, -12, 6, -4, 0, 72, 70, 100],
  [0.62, 26, -12, 0, -15, 0, 70, 74, 104],
  [0.74, 26, -10, 2, 15, 0, 70, 74, 104],
  [0.88, 22, -18, -10, -10, 24, 68, 72, 100],
  [0.98, 28, -10, 6, 8, 0, 70, 72, 102],
  [1.3, 26, -12, 0, 0, 33, 82, 56, 82],
] as const

/** The right hand works on its own: a beat behind the left one, round the hold once it has it (`BITE_HOLD`, where the hold's loop begins). */
const [BITE_HOLD, BITE_BEHIND] = [0.44, 0.17]
const biteAt = (t: number, column: number): number => {
  const end = BITE[BITE.length - 1]![0]
  const at = t >= BITE_HOLD && t - BITE_BEHIND < BITE_HOLD ? t - BITE_BEHIND + end - BITE_HOLD : Math.max(0, t - BITE_BEHIND)
  const k = Math.max(1, BITE.findIndex(([time]) => time >= at))
  const [a, b] = [BITE[k - 1]!, BITE[k]!]
  return a[column]! + ((b[column]! - a[column]!) * (at - a[0])) / (b[0] - a[0])
}
/** How far the head rolls as it tears: the neck of a dead body pulls, it does not shake. */
const TEAR_ROLL = 0.55

const UNDEAD_BITE: DemoSequence = { ...sequence('undead_bite', 'Undead grab and bite', 'Agarrão e mordida de morto-vivo', BITE.map(([t, trunk, neck, head, roll, jaw, reach, spread, elbow]) => key(t, withinNeck({
  'pelvis.flexion': trunk * 0.3, 'lumbar.flexion': trunk * 0.4, 'thoracic.flexion': trunk * 0.5,
  'neck.flexion': neck, 'head.flexion': head, 'head.lateralFlexion': roll * TEAR_ROLL, 'neck.lateralFlexion': roll * TEAR_ROLL, 'jaw.opening': jaw,
  'shoulderL.flexion': reach, 'shoulderR.flexion': biteAt(t, 6) - 8, 'shoulderL.abduction': spread, 'shoulderR.abduction': biteAt(t, 7),
  'elbowL.flexion': elbow, 'elbowR.flexion': biteAt(t, 8) + 8, 'wristL.flexion': 30, 'wristR.flexion': 30,
  // its weight hangs on the other: the knees give, one more than the other, the feet flat
  'hipL.flexion': 14 + trunk * 0.5, 'kneeL.flexion': 22 + trunk * 0.5, 'ankleL.dorsiflexion': 8 + trunk * 0.3, 'hipR.flexion': 9 + trunk * 0.3, 'kneeR.flexion': 15 + trunk * 0.3, 'ankleR.dorsiflexion': 6 + trunk * 0.3,
  'hipL.internalRotation': 12, 'hipR.internalRotation': -8,
}), t === 0 ? { label: 'bite' } : {}))), loop: false }

type UndeadGait = { readonly id: string; readonly en: string; readonly pt: string; readonly seconds: number; readonly dead: 'L' | 'R'; readonly severity: number; readonly arms?: Partial<Record<'L' | 'R', UndeadArm>> }
/** What an arm does while the body walks: hangs and swings late, hangs with the elbow locked half bent, or is held out at the prey. */
type UndeadArm = 'hang' | 'hooked' | 'reach'

/** How far from the side a hooked arm hangs, degrees. */
const HOOKED_OUT = 16
/** `aside`: degrees farther out it hangs, clear of the thigh of a leg that drags wide. */
const undeadArm = (side: 'L' | 'R', arm: UndeadArm, turn: number, aside = 0): Record<string, number> => {
  // the two arms never move together, and in each the forearm trails the arm and the hand the forearm: a pendulum of three
  const late = side === 'L' ? 0 : 1.9
  const swing = (degrees: number, behind: number): number => degrees * (Math.sin(turn - behind - late) + 0.28 * Math.sin(2 * (turn - behind) - late * 1.7))
  if (arm === 'reach') return { [`shoulder${side}.flexion`]: 74 + swing(6, 1.1), [`shoulder${side}.abduction`]: 8 + swing(2, 1.6), [`elbow${side}.flexion`]: 34 + swing(8, 1.8), [`wrist${side}.flexion`]: 46 + swing(10, 2.6) }
  // the forearm across the front of the hip: out as far as the widest hips take
  if (arm === 'hooked') return { [`shoulder${side}.flexion`]: 14 + swing(6, 2), [`shoulder${side}.abduction`]: HOOKED_OUT + swing(2, 2.3), [`elbow${side}.flexion`]: 58 + swing(8, 2.6), [`wrist${side}.flexion`]: 54 + swing(12, 3.4) }
  return { [`shoulder${side}.flexion`]: 8 + swing(11, 2.4), [`shoulder${side}.abduction`]: 13 + aside + swing(2.5, 2.8), [`elbow${side}.flexion`]: 31 + swing(9, 3.1), [`wrist${side}.flexion`]: 20 + swing(11, 3.8) }
}

const undeadGait = ({ id, en, pt, seconds, dead, severity, arms = {} }: UndeadGait): DemoSequence => {
  const good = dead === 'L' ? 'R' : 'L'
  const towards = dead === 'L' ? 1 : -1
  // (the leg of a plain walk swings under the arm as it hangs; that of a limp goes wider)
  const aside = Math.max(0, 8 * (severity - 0.55))
  const keys: SequenceKey[] = []
  for (let i = 0; i <= CYCLE_KEYS; i++) {
    const p = i / CYCLE_KEYS
    const turn = p * 2 * Math.PI
    const lurch = Math.pow(Math.max(0, Math.sin(turn)), 2)
    const bow = 10 + 5 * lurch
    const angles: Record<string, number> = {
      [`hip${dead}.abduction`]: 6 + 8 * severity,
      // the leg it drags is turned out, the other knee falls in
      [`hip${dead}.internalRotation`]: -16,
      [`hip${good}.internalRotation`]: 12,
      'pelvis.flexion': bow,
      'pelvis.twist': towards * (8 + 6 * Math.sin(turn)),
      'pelvis.lateralFlexion': towards * severity * (3 - 9 * lurch),
      'lumbar.flexion': 12,
      'lumbar.lateralFlexion': towards * (-3 + 12 * severity * lurch),
      'thoracic.flexion': 14,
      'thoracic.twist': -towards * (6 + 5 * Math.sin(turn - 0.7)),
      'thoracic.lateralFlexion': towards * (6 + 8 * severity * lurch),
      // bent over, the neck goes back against the trunk: it stares at its prey (within 15 degrees of level), the head hung to a side
      'neck.flexion': -23 + 4 * lurch,
      'neck.lateralFlexion': -towards * (15 + 4 * Math.sin(turn - 1.4)),
      'head.flexion': -6 + 3 * lurch,
      'head.lateralFlexion': -towards * (9 + 3 * Math.sin(turn - 2)),
      'jaw.opening': 8 + 4 * Math.sin(turn - 1.2),
      ...undeadArm('L', arms.L ?? 'hang', turn, dead === 'L' ? aside : 0),
      ...undeadArm('R', arms.R ?? 'hang', turn, dead === 'R' ? aside : 0),
    }
    keys.push(key(p * seconds, withinNeck(angles), i === 0 ? { label: en } : {}))
  }
  return { ...sequence(id, en, pt, keys, true), tread: undeadTread(dead, severity) }
}

type UndeadWalk = { readonly id: string; readonly dead: 'L' | 'R'; readonly arms: Readonly<Record<'L' | 'R', UndeadArm>> }
const ARM_SETS: readonly (readonly [string, UndeadArm, UndeadArm])[] = [
  ['hang', 'hang', 'hang'], ['hooked_left', 'hooked', 'hang'], ['hooked_right', 'hang', 'hooked'],
  ['reach', 'reach', 'reach'], ['reach_left', 'reach', 'hang'], ['reach_right', 'hang', 'reach'],
]
/** The walks of an unhurt dead body, a side that drags by what the arms do: a horde of one clip holds up the same hand. `undead_walk` drags the left and lets both arms hang. */
export const UNDEAD_WALKS: readonly UndeadWalk[] = (['L', 'R'] as const).flatMap((dead) =>
  ARM_SETS.map(([name, left, right]) => ({ id: dead === 'L' && name === 'hang' ? 'undead_walk' : `undead_walk_${dead === 'L' ? 'left' : 'right'}_${name}`, dead, arms: { L: left, R: right } })))

/*
 * The run of a fast dead body: a sprint nobody steers. Design values over a runner's numbers: each foot is down for a third of the stride or less and the body flies between them, as at 5 to 6 m/s. What is the
 * dead's: it falls forward and its legs only keep up, one stride is longer than the other, and no arm pumps: nothing holds them, so they are left behind by the speed and flap there, the forearm after the arm and
 * the hand after the forearm. With no arms to balance the legs it is the hips that keep it straight: each uneven step throws it to a side, they turn and roll in
 * under it, and the chest, a little late, stays upright and square to its prey. The face stays on its prey.
 */
/** What an arm does in the run, left behind by it: loose, thrown about by the trunk; trailing low, dead; all but straight out behind; bent and flapping wide; bent low behind its back; or folded over the chest behind the shoulder it charges with. */
type UndeadRunArm = 'flail' | 'trail' | 'stream' | 'flap' | 'behind' | 'tuck'
const undeadRunArm = (side: 'L' | 'R', arm: UndeadRunArm, turn: number): Record<string, number> => {
  // each goes forward with the leg of the other side
  const from = side === 'L' ? Math.PI : 0
  const swing = (degrees: number, behind: number): number => degrees * (Math.cos(turn - from - behind) + 0.18 * Math.sin(2 * (turn - from - behind)))
  const of = { flail: [-16, 24, 20, 8, 34, 17, 20, 24], trail: [-22, 15, 15, 6, 22, 13, 26, 22], stream: [-38, 9, 20, 7, 13, 9, 12, 26], flap: [-24, 15, 31, 10, 54, 18, 30, 24], behind: [-30, 11, 21, 6, 66, 13, 36, 20], tuck: [64, 6, 10, 2, 104, 6, 34, 8] }[arm]
  return {
    [`shoulder${side}.flexion`]: of[0]! + swing(of[1]!, 0.35), [`shoulder${side}.abduction`]: of[2]! + swing(of[3]!, 1.3),
    [`elbow${side}.flexion`]: of[4]! + swing(of[5]!, 0.95), [`wrist${side}.flexion`]: of[6]! + swing(of[7]!, 1.6),
  }
}
/** How the trunk and the head go in each run, degrees over the common one: how far it bends, the chest to the side of the long leg, the neck back, the head to a side, the mouth open; and how loose the neck is (1: it only gives a little to each foot), its head thrown about late by the trunk. */
type UndeadRunTrunk = { readonly bend: number; readonly tip: number; readonly gaze: number; readonly hang: number; readonly gape: number; readonly loose: number; /** How far the hips turn to each side with the leg that goes forward, and roll over the foot that carries it, degrees (left out: a charge, which holds them for its shoulder to arrive). */ readonly hips?: readonly [turn: number, roll: number]; /** A charge: how far the chest is turned to put the shoulder of the long leg first, and how much farther the hips bend. */ readonly lead?: number }
type UndeadRun = { readonly trunk: UndeadRunTrunk; readonly id: string; readonly short: 'L' | 'R'; readonly arms: Readonly<Record<'L' | 'R', UndeadRunArm>> }
const UNDEAD_RUN_SECONDS = 0.6
const undeadRun = ({ id, short, arms, trunk }: UndeadRun): DemoSequence => {
  const towards = short === 'L' ? 1 : -1
  const lead = trunk.lead ?? 0
  const [hips, roll] = trunk.hips ?? [9, 3]
  const keys: SequenceKey[] = []
  for (let i = 0; i <= CYCLE_KEYS; i++) {
    const p = i / CYCLE_KEYS
    const turn = p * 2 * Math.PI
    // the trunk gives over each foot as it takes the weight, more over the short one
    const give = Math.sin(2 * turn - 0.6)
    const lurch = towards * Math.cos(turn - 0.9)
    const angles: Record<string, number> = {
      'hipL.abduction': 3, 'hipR.abduction': 3, [`hip${short}.internalRotation`]: -10,
      'pelvis.flexion': 21 + lead * 0.3 + 2 * give, 'pelvis.twist': towards * lead * 0.4 - hips * Math.cos(turn), 'pelvis.lateralFlexion': roll * lurch,
      'lumbar.flexion': 8 + trunk.bend * 0.2 + 2 * Math.sin(2 * turn - 1.1), 'lumbar.lateralFlexion': lead ? -4 * lurch : -0.6 * roll * towards * Math.cos(turn - 1), 'lumbar.twist': lead ? 0 : 4 * Math.cos(turn - 0.1),
      'thoracic.flexion': (lead ? 10 : 12) + trunk.bend * 0.8 + 2 * Math.sin(2 * turn - 1.5), 'thoracic.twist': towards * lead * 0.5 + (lead ? 8 : hips - 4) * Math.cos(turn - (lead ? 0.45 : 0.25)), 'thoracic.lateralFlexion': lead ? -(4 + trunk.tip) * towards - 3 * lurch : -0.4 * trunk.tip * towards - 0.45 * roll * towards * Math.cos(turn - 1.2),
      'neck.flexion': -24 - trunk.gaze + 2.5 * trunk.loose * Math.sin(2 * turn - 2), 'neck.twist': -towards * lead * 0.9 - 6 * Math.cos(turn - 0.45) + 3 * (trunk.loose - 1) * Math.sin(turn - 1.9), 'neck.lateralFlexion': towards * ((lead ? 9 : 5) + trunk.hang) + 4 * trunk.loose * Math.sin(turn - 1.6),
      'head.flexion': -9 + 2 * trunk.loose * Math.sin(2 * turn - 2.7), 'head.lateralFlexion': towards * 5 + 2.5 * trunk.loose * Math.sin(turn - 2.3),
      'jaw.opening': 17 + trunk.gape + 6 * Math.sin(2 * turn - 2.6),
      ...undeadRunArm('L', arms.L, turn), ...undeadRunArm('R', arms.R, turn),
    }
    keys.push(key(p * UNDEAD_RUN_SECONDS, withinNeck(angles), i === 0 ? { label: 'Undead run' } : {}))
  }
  const long = { touchdown: 0, duty: 0.26, ahead: 0.38, lift: 0.34, heelRise: 40, droop: 56, carry: 0.35, peak: 0.42 }
  const brief = { touchdown: 0.52, duty: 0.25, ahead: 0.33, lift: 0.3, heelRise: 46, droop: 52, carry: 0.35, peak: 0.42 }
  const late = (leg: typeof long): typeof long => ({ ...leg, touchdown: (leg.touchdown + 0.5) % 1 })
  return {
    ...sequence(id, 'Undead run', 'Corrida de morto-vivo', keys, true), push: RUN_PUSH,
    tread: { ...(short === 'R' ? { L: long, R: brief } : { L: late(brief), R: late(long) }), stride: 3.1, sink: 0.11, bob: -0.03, sway: lead ? 0.012 : 0.03, isHeelFree: true },
  }
}
/** The runs of an unhurt dead body, the leg that falls short by what the arms do: no two of a pack alike. */
export const UNDEAD_RUNS: readonly UndeadRun[] = (['L', 'R'] as const).flatMap((short) =>
  ([
    ['flail', 'flail', 'flail', { bend: 0, tip: 0, gaze: 0, hang: 0, gape: 0, loose: 2, hips: [17, 4] }],
    ['stream', 'stream', 'stream', { bend: 9, tip: -1, gaze: 1, hang: -15, gape: 7, loose: 1.6, hips: [14, 4] }],
    ['trail', 'flail', 'trail', { bend: -9, tip: 2, gaze: -8, hang: 9, gape: -6, loose: 2.8, hips: [19, 4] }],
    ['flap', 'flap', 'stream', { bend: 4, tip: -2, gaze: 3, hang: -6, gape: 10, loose: 1.7, hips: [16, 3] }],
    ['wild', 'flap', 'flap', { bend: -3, tip: 0, gaze: -3, hang: 4, gape: 9, loose: 3, hips: [19, 4] }],
    ['behind', 'behind', 'flail', { bend: 6, tip: 1, gaze: 0, hang: -10, gape: 2, loose: 2.3, hips: [18, 3] }],
    ['low', 'stream', 'trail', { bend: 13, tip: 0, gaze: 5, hang: 2, gape: 4, loose: 1.4, hips: [12, 5] }],
  ] as const).map(([name, left, right, trunk]) => ({ id: short === 'L' && name === 'flail' ? 'undead_run' : `undead_run_${short === 'L' ? 'left' : 'right'}_${name}`, short, trunk, arms: short === 'L' ? { L: left, R: right } : { L: right, R: left } })))

/** The last strides of a charge, by the leg that falls short: the shoulder of the other side first and low, its arm folded behind it, the face on the prey over it. Same legs as the run. */
export const UNDEAD_CHARGES: readonly UndeadRun[] = (['L', 'R'] as const).map((short) => ({
  id: short === 'L' ? 'undead_charge_left' : 'undead_charge_right', short, arms: short === 'L' ? { L: 'trail', R: 'tuck' } : { L: 'tuck', R: 'trail' },
  trunk: { bend: 10, tip: 2, gaze: 1, hang: -4, gape: 9, loose: 1, lead: 32 },
}))

export const UNDEAD_GAITS: readonly DemoSequence[] = [
  ...UNDEAD_RUNS.map(undeadRun),
  ...UNDEAD_CHARGES.map(undeadRun),
  ...UNDEAD_WALKS.map(({ id, dead, arms }) => undeadGait({ id, en: 'Undead walk', pt: 'Andar de morto-vivo', seconds: 1.36, dead, severity: 0.55, arms })),
  undeadGait({ id: 'undead_limp_left', en: 'Undead limp (left leg)', pt: 'Morto-vivo manco (perna esquerda)', seconds: 1.5, dead: 'L', severity: 1, arms: { R: 'hooked' } }),
  undeadGait({ id: 'undead_limp_right', en: 'Undead limp (right leg)', pt: 'Morto-vivo manco (perna direita)', seconds: 1.5, dead: 'R', severity: 1, arms: { L: 'hooked' } }),
]

const UNDEAD_CLIPS: readonly DemoSequence[] = [...UNDEAD_GAITS, UNDEAD_BITE]

/** The same sequence with the arms held out by `degrees` of shoulder abduction (a key that sets its own abduction keeps it): the legs, the hips or the trunk move through where the arms hang. */
const armsOut = (source: DemoSequence, degrees: number): DemoSequence => ({ ...source, keys: source.keys.map((k) => ({ ...k, angles: { ...lr('shoulder.abduction', degrees), ...k.angles } })) })

const REST = {}
// arms straight (elbow 0) and pointing at the toes: the trunk folds 130 degrees in all (pelvis 80, lumbar 30, thoracic 20; at T12 that is 110, Esola et al. 1996, Spine 21(1):71-78, measured
// 111 = hip 69.4 + lumbar 41.6 at full forward bending: the total agrees, the split does not and stays as it is because the groin guard reads the hip), the arms swing 115 forward against it and
// the shoulder girdles follow the humeral flexion rhythm of Ludewig et al. 2009 (J Bone Joint Surg Am 91(2):378-389, Fig. 5-A, flexion curve read from its first sample at 15 to 115 degrees of
// humerothoracic elevation): the clavicle retracts 10 and elevates 4.5 at the sternoclavicular joint. Reach: tests/skeleton-demo-sequences.test.ts holds the fingertip against the
// fingertip-to-floor norm of Tveter et al. 2014 (the fingertips of an adult under 50 reach the floor), with the gap the clip still leaves pinned there
const toeTouch = mix({ 'pelvis.flexion': 80, 'lumbar.flexion': 30, 'thoracic.flexion': 20, 'neck.flexion': 20 }, lr('hip.flexion', 80), lr('clavicle.protraction', -10), lr('clavicle.elevation', 4.5), lr('shoulder.flexion', 115), lr('elbow.flexion', 0))

export const DEMO_SEQUENCES: readonly DemoSequence[] = [
  sequence('fingers_open_close', 'Fingers: open and close', 'Dedos: abrir e fechar', [key(0, fingers(-25, 0, 0), { label: 'open' }), key(1.2, mix(fingers(80, 90, 65), thumb(25, 0, 45, 70)), { label: 'close' }), key(2.4, fingers(-25, 0, 0))]),
  sequence('fingers_pinch', 'Fingers: pinch', 'Dedos: pinça', [
    key(0, mix(lr('indexMCP.flexion', 0), thumb(0, 0, 0, 0)), { label: 'open' }),
    key(1.2, mix(thumb(15, 50, 20, 35), lr('indexMCP.flexion', 45), lr('indexPIP.flexion', 50), lr('indexDIP.flexion', 25), lr('middleMCP.flexion', 60), lr('middlePIP.flexion', 80), lr('middleDIP.flexion', 50), lr('ringMCP.flexion', 70), lr('ringPIP.flexion', 85), lr('ringDIP.flexion', 55), lr('littleMCP.flexion', 75), lr('littlePIP.flexion', 85), lr('littleDIP.flexion', 55)), { label: 'pinch' }),
    key(2.4, mix(lr('indexMCP.flexion', 0), thumb(0, 0, 0, 0))),
  ]),
  armsOut(sequence('wrists', 'Wrists', 'Punhos', [
    key(0, {}, { label: 'flexion' }),
    key(1, lr('wrist.flexion', 70)),
    key(2, lr('wrist.flexion', -60), { label: 'extension' }),
    key(3, lr('wrist.radialDeviation', 16), { label: 'deviation' }),
    key(4, lr('wrist.radialDeviation', -19)),
    key(5, mix(lr('wrist.flexion', 50), lr('wrist.radialDeviation', 11)), { label: 'circle' }),
    key(6, {}),
  ]), 20),
  sequence('elbows', 'Elbows and forearms', 'Cotovelos e antebraços', [
    key(0, lr('shoulder.flexion', 20), { label: 'flexion' }),
    key(1.5, mix(lr('shoulder.flexion', 20), lr('elbow.flexion', 145))),
    key(3, mix(lr('shoulder.flexion', 20), lr('elbow.flexion', 90), lr('forearm.pronation', 75)), { label: 'pronation' }),
    key(4.5, mix(lr('shoulder.flexion', 20), lr('elbow.flexion', 90), lr('forearm.pronation', -80)), { label: 'supination' }),
    key(6, lr('shoulder.flexion', 20)),
  ]),
  sequence('arms', 'Arms: raise, cross, behind the head', 'Braços: levantar, cruzar, atrás da cabeça', [
    key(0, {}, { label: 'raise forward' }),
    key(1.5, lr('shoulder.flexion', 170)),
    key(3, lr('shoulder.abduction', 170), { label: 'raise sideways' }),
    key(4.5, mix(lr('shoulder.flexion', 85), lr('shoulder.abduction', -30), lr('elbow.flexion', 40)), { label: 'cross' }),
    key(6, mix(lr('shoulder.abduction', 95), lr('shoulder.flexion', 20), lr('shoulder.internalRotation', -60), lr('elbow.flexion', 140), lr('wrist.flexion', 20)), { label: 'behind the head' }),
    key(7.5, mix(lr('shoulder.flexion', -55), lr('elbow.flexion', 10)), { label: 'back' }),
    key(9, {}),
  ]),
  armsOut(sequence('legs', 'Legs: hip, knee, ankle', 'Pernas: quadril, joelho, tornozelo', [
    key(0, {}, { label: 'hip flexion' }),
    key(1.5, mix(lr('hip.flexion', 115, 0), lr('knee.flexion', 110, 0))),
    key(3, mix(lr('hip.flexion', -20, 115), lr('knee.flexion', 0, 110)), { label: 'other leg' }),
    key(4.5, lr('hip.abduction', 40), { label: 'abduction' }),
    // adduction one leg at a time, the other out of its way (abducted), as the range is measured: two legs adducted together go through each other
    key(6, lr('hip.abduction', -20, 40), { label: 'adduction' }),
    key(7.5, lr('hip.abduction', 40, -20)),
    key(9, mix(lr('hip.abduction', 15), lr('hip.internalRotation', 40, -40)), { label: 'rotation' }),
    key(10.5, mix(lr('hip.abduction', 15), lr('hip.internalRotation', -40, 40))),
    // the knee one leg at a time, standing on the other: both knees bent with the hips straight leaves no foot under the body
    key(12, lr('knee.flexion', 135, 0), { label: 'knee' }),
    key(13.5, lr('knee.flexion', 0, 135)),
    key(15, mix(lr('ankle.dorsiflexion', 18), lr('toes.extension', 0)), { label: 'ankle' }),
    key(16.5, mix(lr('ankle.dorsiflexion', -45), lr('toes.extension', 60))),
    key(18, {}),
  ]), 25),
  sequence('touch_toes', 'Stretch: touch the toes', 'Alongamento: tocar os pés', [key(0, {}, { label: 'stand' }), key(2, toeTouch, { label: 'fold' }), key(3.5, toeTouch), key(5.5, {})]),
  armsOut(sequence('side_split', 'Stretch: legs apart, as far as the limits allow', 'Alongamento: abrir as pernas até onde o limite deixa', [key(0, {}, { label: 'stand' }), key(2, mix(lr('hip.abduction', 40), lr('ankle.inversion', 5)), { root: [0, -0.04, 0], label: 'apart' }), key(3.5, mix(lr('hip.abduction', 40), lr('ankle.inversion', 5)), { root: [0, -0.04, 0] }), key(5.5, {})]), 45),
  sequence('arm_behind_head', 'Stretch: arm behind the head', 'Alongamento: braço atrás da cabeça', [
    key(0, {}, { label: 'stand' }),
    key(1, mix({ 'shoulderL.abduction': 115, 'shoulderL.flexion': 25, 'shoulderL.internalRotation': -70, 'elbowL.flexion': 60 }, { 'shoulderR.abduction': 15, 'elbowR.flexion': 10 }), { label: 'raise the elbow' }),
    key(2, mix({ 'shoulderL.abduction': 115, 'shoulderL.flexion': 25, 'shoulderL.internalRotation': -70, 'elbowL.flexion': 120, 'thoracic.lateralFlexion': 12, 'lumbar.lateralFlexion': 10 }, { 'shoulderR.abduction': 15, 'elbowR.flexion': 10 }), { label: 'stretch' }),
    key(3.5, mix({ 'shoulderL.abduction': 115, 'shoulderL.flexion': 25, 'shoulderL.internalRotation': -70, 'elbowL.flexion': 120, 'thoracic.lateralFlexion': 12, 'lumbar.lateralFlexion': 10 }, { 'shoulderR.abduction': 15, 'elbowR.flexion': 10 })),
    key(4.4, mix({ 'shoulderL.abduction': 115, 'shoulderL.flexion': 25, 'shoulderL.internalRotation': -70, 'elbowL.flexion': 60 }, { 'shoulderR.abduction': 15, 'elbowR.flexion': 10 })),
    key(5.5, {}),
  ]),
  sequence('trunk_twist', 'Stretch: trunk twist', 'Alongamento: torção de tronco', [
    key(0, lr('shoulder.abduction', 80), { label: 'arms out' }),
    key(1.5, mix(lr('shoulder.abduction', 80), { 'lumbar.twist': 5, 'thoracic.twist': 25, 'neck.twist': 40, 'head.twist': 20 }), { label: 'twist left' }),
    key(4.5, mix(lr('shoulder.abduction', 80), { 'lumbar.twist': -5, 'thoracic.twist': -25, 'neck.twist': -40, 'head.twist': -20 }), { label: 'twist right' }),
    key(6, lr('shoulder.abduction', 80)),
  ]),
  armsOut(sequence('hip_turn', 'Hip turns (feet stay)', 'Viradas de quadril (pés ficam)', [
    key(0, {}, { label: 'centre' }),
    key(1.5, mix({ 'pelvis.twist': 30, 'thoracic.twist': -25, 'lumbar.twist': -5, 'neck.twist': -30 }, lr('hip.internalRotation', 30, -30)), { label: 'left' }),
    key(4.5, mix({ 'pelvis.twist': -30, 'thoracic.twist': 25, 'lumbar.twist': 5, 'neck.twist': 30 }, lr('hip.internalRotation', -30, 30)), { label: 'right' }),
    key(6, {}),
    key(7.5, mix({ 'pelvis.lateralFlexion': 15, 'lumbar.lateralFlexion': -10 }, lr('hip.abduction', 10, -10)), { label: 'hip sway' }),
    key(10.5, mix({ 'pelvis.lateralFlexion': -15, 'lumbar.lateralFlexion': 10 }, lr('hip.abduction', -10, 10))),
    key(12, {}),
  ]), 25),
  sequence('arm_sweep', 'Arm sweep', 'Varredura do braço', [
    key(0, {}, { label: 'down' }),
    key(1.5, lr('shoulder.flexion', 180, 0), { label: 'forward' }),
    key(3, mix(lr('shoulder.flexion', 90, 0), lr('shoulder.abduction', 90, 0)), { label: 'out' }),
    key(4.5, mix(lr('shoulder.flexion', -55, 0), lr('shoulder.abduction', 0, 0)), { label: 'back' }),
    key(6, lr('shoulder.abduction', 172, 0), { label: 'overhead' }),
    key(7.5, {}),
  ]),
  armsOut(WALK, 8),
  armsOut(RUN, 12),
  armsOut(CROUCH_WALK, 8),
  armsOut(CROUCH_RUN, 12),
  armsOut(SIDE_STEP, 8),
  armsOut(SIDE_STEP_RIGHT, 8),
  SIDE_RUN,
  SIDE_RUN_RIGHT,
  armsOut(SNEAK_WALK, 8),
  armsOut(CROUCH_IDLE, 8),
  STAND_TO_CROUCH,
  CROUCH_TO_STAND,
  JUMP,
  JUMP_HIGH,
  JUMP_FORWARD,
  LAND,
  sequence('blink_jaw', 'Blink and open the jaw', 'Piscar e abrir a boca', [
    key(0, {}, { label: 'blink' }),
    key(0.15, {}, { lids: 1 }),
    key(0.3, {}, { lids: 0 }),
    key(1.5, {}),
    key(1.65, {}, { lids: 1 }),
    key(1.8, {}, { lids: 0 }),
    key(2.4, { 'jaw.opening': 33 }, { label: 'jaw open' }),
    key(3.6, {}),
    key(4.2, { 'eyeL.elevation': 15, 'eyeR.elevation': 15, 'eyeL.adduction': 25, 'eyeR.adduction': -30 }, { label: 'eyes' }),
    key(5.4, { 'eyeL.elevation': -20, 'eyeR.elevation': -20, 'eyeL.adduction': -25, 'eyeR.adduction': 25 }),
    key(6.6, {}),
  ]),
  ...UNDEAD_CLIPS,
]

/** Every joint axis swept from rest to each limit and back, one base joint at a time (the two sides to opposite limits), as ONE sequence of `seconds` per axis. */
export const jointSweeps = (skeleton: Skeleton, seconds = 1.6): DemoSequence => {
  const keys: SequenceKey[] = [key(0, REST)]
  let t = 0
  const done = new Set<string>()
  skeleton.defs.forEach((def) => {
    if (def.base === 'pelvis' || done.has(def.base)) return
    done.add(def.base)
    def.axes.forEach((axis) => {
      const name = `${def.base}.${axis.name}`
      // the two sides go to opposite limits (left to the minimum while the right goes to the maximum, then the other way): each side reaches both, and two limbs never head
      // into the midline together (both hips adducted, both shoulders across the chest), where they would pass through each other
      const at = (value: number, other: number): Record<string, number> => (def.side === null ? { [`${def.id}.${axis.name}`]: value } : lr(name, value, other))
      keys.push(key(t + seconds * 0.25, at(axis.min.deg, axis.max.deg), { label: `${def.base}.${axis.name} min ${axis.min.deg}` }))
      keys.push(key(t + seconds * 0.75, at(axis.max.deg, axis.min.deg), { label: `${def.base}.${axis.name} max ${axis.max.deg}` }))
      t += seconds
      keys.push(key(t, REST))
    })
  })
  return sequence('sweep_all', 'Every joint, limit to limit', 'Cada junta, de limite a limite', keys)
}

export type CompiledSequence = {
  readonly sequence: DemoSequence
  readonly times: Float64Array
  /** One dense pose per key. */
  readonly poses: readonly Float64Array[]
  readonly lids: Float64Array
  /** 1 where the body passes through the key (`through`, an in-between), 0 where it stops. */
  readonly through: Uint8Array
  /** For a cyclic sequence, the slope of every pose slot at each key (per second): the central difference of its neighbours, the seam wrapping round. */
  readonly slopes?: readonly Float64Array[]
  /** For a run (`push`), how far over the floor its lowest sole is through the cycle, metres, evenly spread: added to the root's height. */
  readonly lift?: Float64Array
}

/** Writes into the keys (`poses`, at `times`) the legs a clip leaves to be solved for the body: its crouch, its stance, its sideways steps. */
export type LegSolve = (skeleton: Skeleton, source: DemoSequence, times: Float64Array, poses: readonly Float64Array[]) => void
export const solveLegs: LegSolve = (skeleton, source, times, poses) => {
  const phases = Array.from(times, (t) => t / source.duration)
  if (source.crouch) crouchLegs(skeleton, source.crouch, poses)
  if (source.stance) plantStance(skeleton, source.stance, phases, poses)
  if (source.tread) treadLegs(skeleton, source.tread, phases, poses)
  if (source.side) sideGaitLegs(skeleton, source.side, source.duration, phases, poses)
}

/** Resolves the `joint.axis` names to pose slots once; throws on a name the skeleton does not have. `legs`: who solves the legs (`sharedSequence` remembers them). */
export const compileSequence = (skeleton: Skeleton, source: DemoSequence, legs: LegSolve = solveLegs): CompiledSequence => {
  const poses = source.keys.map((k) => {
    const pose = new Float64Array(skeleton.poseSize)
    for (const [name, value] of Object.entries(k.angles)) {
      const [joint, axis] = name.split('.') as [string, string]
      const i = skeleton.index.get(joint)
      const n = i === undefined ? -1 : skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
      if (i === undefined || n < 0) throw new Error(`sequence ${source.id}: no joint axis ${name}`)
      pose[skeleton.slot[i]! + n] = value
    }
    if (k.root) pose.set(k.root, 0)
    if (k.rootOfLeg) pose[1] = pose[1]! + k.rootOfLeg * skeleton.measures.hipHeight
    return pose
  })
  const times = Float64Array.from(source.keys.map((k) => k.t))
  legs(skeleton, source, times, poses)
  if (source.motion) shapeMotion(skeleton, source.motion, times, poses)
  const last = poses.length - 1
  /** The Fritsch-Butland slope: the harmonic mean of the two secants (`left` over the step `hBefore` into the key, `right` over `hAfter` out of it), zero at a turning point, so no angle goes past the keys that bound it. */
  const slopeOf = (left: number, right: number, hBefore: number, hAfter: number): number => (left * right <= 0 ? 0 : (3 * (hBefore + hAfter)) / ((2 * hAfter + hBefore) / left + (hAfter + 2 * hBefore) / right))
  const slopes = source.continuous
    ? // dense keys of one smooth movement: no stop at a key, at rest at both ends. The slope is the mean of the two secants (weighted by the steps), zero where they turn back, so a body at the top of a flight keeps its
      // height (as `monotone`, the tangent of the through keys); the mean follows a parabola sampled at 10 ms to under a millimetre, which the harmonic mean of the cycles does not. Two keys at one time (the
      // take-off and the touch-down of a flight, where the legs and the root change their speed at once) are the two ends of a break: each has the slope of its own side, second order, from its three points.
      poses.map((pose, i) => {
        if (i === 0 || i === last) return new Float64Array(pose.length)
        const hBefore = times[i]! - times[i - 1]!
        const hAfter = times[i + 1]! - times[i]!
        if (hAfter === 0 && i >= 2) return pose.map((value, k) => (3 * value - 4 * poses[i - 1]![k]! + poses[i - 2]![k]!) / (2 * hBefore))
        if (hBefore === 0 && i < last - 1) return pose.map((value, k) => (-3 * value + 4 * poses[i + 1]![k]! - poses[i + 2]![k]!) / (2 * hAfter))
        return pose.map((value, k) => {
          const left = (value - poses[i - 1]![k]!) / hBefore
          const right = (poses[i + 1]![k]! - value) / hAfter
          const mean = (left * hAfter + right * hBefore) / (hBefore + hAfter)
          return left * right <= 0 ? 0 : Math.sign(mean) * Math.min(Math.abs(mean), 3 * Math.min(Math.abs(left), Math.abs(right)))
        })
      })
    : source.cyclic
    ? poses.map((pose, i) => {
        // the last key is the first again: the key before the first is the one before the last, a duration earlier, and the one after the last is the second
        const before = i === 0 ? poses[last - 1]! : poses[i - 1]!
        const after = i === last ? poses[1]! : poses[i + 1]!
        const hBefore = i === 0 ? source.duration - times[last - 1]! : times[i]! - times[i - 1]!
        const hAfter = i === last ? times[1]! : times[i + 1]! - times[i]!
        return pose.map((value, k) => slopeOf((value - before[k]!) / hBefore, (after[k]! - value) / hAfter, hBefore, hAfter))
      })
    : undefined
  const compiled: CompiledSequence = { sequence: source, times, poses, lids: Float64Array.from(source.keys.map((k) => k.lids ?? 0)), through: Uint8Array.from(source.keys.map((k) => (k.through ? 1 : 0))), ...(slopes ? { slopes } : {}) }
  if (!source.push) return compiled
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')! * 3 + 1
  const heightAt = (t: number): number => {
    samplePose(compiled, t, pose)
    poseSkeleton(skeleton, pose, posed, 'airborne')
    return posed.position[pelvis]!
  }
  return { ...compiled, lift: gaitLiftOf(source.duration, heightAt, source.push) }
}

/** The caption at time `t` (the last labelled key at or before it), allocation-free. */
const labelAt = (source: DemoSequence, t: number): string => {
  let label = ''
  for (const k of source.keys) {
    if (k.t > t) break
    if (k.label !== undefined) label = k.label
  }
  return label
}

/** Writes the pose at `t` seconds (smoothstep between keys, looping) into `pose` and returns the eyelids; allocates nothing, so every body of a row can play every frame. */
/** The tangent at a key between the steps `d0` (into it) and `d1` (out of it), per step: zero where they turn back, their mean otherwise, at most three times either. */
const monotone = (d0: number, d1: number): number => {
  if (d0 * d1 <= 0) return 0
  const m = (d0 + d1) / 2
  const limit = 3 * Math.min(Math.abs(d0), Math.abs(d1))
  return Math.abs(m) > limit ? Math.sign(m) * limit : m
}

export const samplePose = (compiled: CompiledSequence, t: number, pose: Float64Array): number => {
  const { times, poses, lids, through } = compiled
  const last = times.length - 1
  let time = ((t % times[last]!) + times[last]!) % times[last]!
  let i = 1
  while (i < last && time > times[i]!) i++
  const { slopes } = compiled
  if (slopes) {
    // a cyclic sequence: cubic Hermite through the keys with the slopes of `compileSequence`, no stop at a key, no step at the seam
    const span = times[i]! - times[i - 1]!
    const u = span > 0 ? (time - times[i - 1]!) / span : 1
    const u2 = u * u
    const u3 = u2 * u
    const h00 = 2 * u3 - 3 * u2 + 1
    const h10 = u3 - 2 * u2 + u
    const h01 = -2 * u3 + 3 * u2
    const h11 = u3 - u2
    const a = poses[i - 1]!
    const b = poses[i]!
    const ma = slopes[i - 1]!
    const mb = slopes[i]!
    for (let k = 0; k < pose.length; k++) pose[k] = h00 * a[k]! + h10 * span * ma[k]! + h01 * b[k]! + h11 * span * mb[k]!
    const { lift } = compiled
    if (lift) {
      const at = (time / times[last]!) * (lift.length - 1)
      const k = Math.min(lift.length - 2, Math.floor(at))
      pose[1] = pose[1]! + lift[k]! + (lift[k + 1]! - lift[k]!) * (at - k)
    }
    const s = u * u * (3 - 2 * u)
    return lids[i - 1]! + (lids[i]! - lids[i - 1]!) * s
  }
  if (through[i - 1] !== 1 && through[i] !== 1) {
    // between two stopping keys: smoothstep
    const span = times[i]! - times[i - 1]!
    const u = span > 0 ? (time - times[i - 1]!) / span : 1
    const s = u * u * (3 - 2 * u)
    const a = poses[i - 1]!
    const b = poses[i]!
    for (let k = 0; k < pose.length; k++) pose[k] = a[k]! + (b[k]! - a[k]!) * s
    return lids[i - 1]! + (lids[i]! - lids[i - 1]!) * s
  }
  // inside a transition with in-betweens: its progress eases over the whole of it, and the pose runs through the in-betweens (even in progress) on a Catmull-Rom curve
  let first = i - 1
  while (first > 0 && through[first] === 1) first--
  let end = i
  while (end < last && through[end] === 1) end++
  const span = times[end]! - times[first]!
  const tau = span > 0 ? (time - times[first]!) / span : 1
  time = times[first]! + span * tau * tau * (3 - 2 * tau)
  i = first + 1
  while (i < end && time > times[i]!) i++
  const step = times[i]! - times[i - 1]!
  const v = step > 0 ? (time - times[i - 1]!) / step : 1
  const v2 = v * v
  const h00 = 2 * v2 * v - 3 * v2 + 1
  const h10 = v2 * v - 2 * v2 + v
  const h01 = -2 * v2 * v + 3 * v2
  const h11 = v2 * v - v2
  const a = poses[i - 1]!
  const b = poses[i]!
  // the tangents (per step), monotone (Fritsch and Carlson): the mean of the steps on both sides, zero where the value turns back, at most three times either step; one-sided
  // at the ends of the transition. The curve never passes a key's value, so it stays inside the ranges the keys are in
  const before = i - 1 > first ? poses[i - 2]! : null
  const after = i < end ? poses[i + 1]! : null
  for (let k = 0; k < pose.length; k++) {
    const d = b[k]! - a[k]!
    const ma = before ? monotone(a[k]! - before[k]!, d) : d
    const mb = after ? monotone(d, after[k]! - b[k]!) : d
    pose[k] = h00 * a[k]! + h10 * ma + h01 * b[k]! + h11 * mb
  }
  return lids[i - 1]! + (lids[i]! - lids[i - 1]!) * v
}

/** Writes the pose at `t` seconds (as `samplePose`) and returns the eyelids and the caption. */
export const sampleSequence = (compiled: CompiledSequence, t: number, pose: Float64Array): { lids: number; label: string } => {
  const lids = samplePose(compiled, t, pose)
  const time = ((t % compiled.times[compiled.times.length - 1]!) + compiled.times[compiled.times.length - 1]!) % compiled.times[compiled.times.length - 1]!
  return { lids, label: labelAt(compiled.sequence, time) }
}
