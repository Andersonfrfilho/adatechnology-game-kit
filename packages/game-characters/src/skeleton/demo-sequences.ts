import { crouchLegs, plantStance, WALK_STANCE } from './stance'
import type { Crouch, Stance } from './stance'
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
}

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
const RUN = cycle('run', 'Run cycle (demo keys)', 'Ciclo de corrida (quadros de demonstração)', 0.7, RUN_ROWS, { swing: 45, elbow: 90 }, { lean: 12, twist: 10 }, [10, 27, 41, 64, 53, 25, 5, 5])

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
const SNEAK_WALK = cycle('sneak_walk', 'Sneak', 'Esgueirar', 1.3, WALK_ROWS, { swing: 4, elbow: 80, hold: 40 }, { lean: 8, twist: 3, spine: 24, gaze: 29, headShare: 0.35 }, TOES, { ...WALK_STANCE, fromKeyed: true, swingUnderBody: true, excursionOfHipHeight: 0.018, clearanceOfHipHeight: 0.04 }, { dropOfHipHeight: 0.285, reachOfHipHeight: 0.4, stepScale: 0.35, liftCapOfHipHeight: 0.032, pitchScale: 0.15 }, READY_HANDS)
const CROUCH_WALK = cycle('crouch_walk', 'Crouched walk', 'Andar agachado', 1.0, WALK_ROWS, { swing: 6, elbow: 80, hold: 38 }, { lean: 9, twist: 4, spine: 26, gaze: 32, headShare: 0.35 }, TOES, { ...WALK_STANCE, fromKeyed: true, swingUnderBody: true, excursionOfHipHeight: 0.022, clearanceOfHipHeight: 0.04 }, { dropOfHipHeight: 0.26, reachOfHipHeight: 0.36, stepScale: 0.55, liftCapOfHipHeight: 0.05, pitchScale: 0.3 }, READY_HANDS)
const CROUCH_RUN_STANCE: Stance = { midstance: 0.25, toeOff: 0.5, initialSwingEnd: 0.6, excursionOfHipHeight: 0.022, midSwingEnd: 0.85, clearanceOfHipHeight: 0.04, fromKeyed: true, swingUnderBody: true }
const CROUCH_RUN = cycle('crouch_run', 'Crouched run', 'Correr agachado', 0.66, RUN_ROWS, { swing: 18, elbow: 100, hold: 34 }, { lean: 12, twist: 6, spine: 26, gaze: 36, headShare: 0.35 }, [10, 27, 41, 64, 53, 25, 5, 5], CROUCH_RUN_STANCE, { dropOfHipHeight: 0.2, reachOfHipHeight: 0.3, stepScale: 0.5, liftCapOfHipHeight: 0.12, pitchScale: 0.6 }, READY_HANDS)
/** The sneak held still: the same posture, the feet planted, the chest and shoulders breathing on the three-second cycle the room's breath uses (the key at 1.5 s is the full breath in). */
const CROUCH_IDLE = ((): DemoSequence => {
  // the sneak's trunk, head and arms (the legs are the crouch's: both feet side by side, planted; `crouchLegs` bends them from the standing keys)
  const upper = Object.fromEntries(Object.entries(SNEAK_WALK.keys[0]!.angles).filter(([name]) => !/^(hip|knee|ankle|toes|shoulder)[LR]\./.test(name) && !name.endsWith('.twist')))
  const posture = { ...upper, ...lr('shoulder.flexion', 40) }
  const keys = [0, 0.25, 0.5, 0.75, 1].map((p, i) => {
    const breath = (1 - Math.cos(2 * Math.PI * p)) / 2
    return key(p * 3, { ...posture, 'thoracic.flexion': posture['thoracic.flexion']! - 2 * breath, 'lumbar.flexion': posture['lumbar.flexion']! - breath, ...lr('clavicle.elevation', 2 * breath) }, i === 0 ? { label: 'breathe' } : {})
  })
  return sequence('crouch_idle', 'Crouched, still', 'Agachado parado', keys, true, undefined, { dropOfHipHeight: 0.285, reachOfHipHeight: 0.4, stepScale: 1, pitchScale: 0 })
})()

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
  armsOut(SNEAK_WALK, 8),
  armsOut(CROUCH_IDLE, 8),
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
}

/** Resolves the `joint.axis` names to pose slots once; throws on a name the skeleton does not have. */
export const compileSequence = (skeleton: Skeleton, source: DemoSequence): CompiledSequence => {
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
  if (source.crouch) crouchLegs(skeleton, source.crouch, poses)
  if (source.stance) plantStance(skeleton, source.stance, Array.from(times, (t) => t / source.duration), poses)
  const last = poses.length - 1
  const slopes = source.cyclic
    ? poses.map((pose, i) => {
        // the last key is the first again: the key before the first is the one before the last, a duration earlier, and the one after the last is the second
        const before = i === 0 ? poses[last - 1]! : poses[i - 1]!
        const after = i === last ? poses[1]! : poses[i + 1]!
        const hBefore = i === 0 ? source.duration - times[last - 1]! : times[i]! - times[i - 1]!
        const hAfter = i === last ? times[1]! : times[i + 1]! - times[i]!
        // the Fritsch-Butland slope (as `monotone`): the harmonic mean of the two secants, zero at a turning point, so no angle goes past the keys that bound it
        return pose.map((value, k) => {
          const left = (value - before[k]!) / hBefore
          const right = (after[k]! - value) / hAfter
          return left * right <= 0 ? 0 : (3 * (hBefore + hAfter)) / ((2 * hAfter + hBefore) / left + (hAfter + 2 * hBefore) / right)
        })
      })
    : undefined
  return { sequence: source, times, poses, lids: Float64Array.from(source.keys.map((k) => k.lids ?? 0)), through: Uint8Array.from(source.keys.map((k) => (k.through ? 1 : 0))), ...(slopes ? { slopes } : {}) }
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
