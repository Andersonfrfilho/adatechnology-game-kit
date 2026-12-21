/**
 * The reactions of a physical fall (prototype `poc/queda-fisica`, owner 2026-12-21): each one a short list of target poses the joint motors pull to (`FallPhase`), one after another, each held
 * until a part of the body touches the floor or its time runs out. No clips: the body goes down by its own weight and the motors only shape it. Angles in degrees on the reference pose, by
 * `joint.axis` (`skeleton/joints.json`), the side written out (`shoulderL.flexion`); the body's own frame is x to its left, y up, z forward. All the numbers are declared, tuned on the page.
 */

export type Side = 'L' | 'R'

/** A part of the body the phases wait for on the floor. */
export type FallTouch = 'hand' | 'knee' | 'hip' | 'trunk' | 'head'

export type FallPhase = {
  /** The target pose (degrees by `joint.axis`); joints left out stand straight. */
  readonly angles: Readonly<Record<string, number>>
  /** The motors' strength at the start of the phase (0..1) and at its end (`fadeTo`, linear over `seconds`; the same when left out). */
  readonly strength: number
  readonly fadeTo?: number
  /** The phase runs at least this long (seconds). */
  readonly seconds: number
  /** And then until this part touches the floor, `most` seconds at the longest. */
  readonly until?: FallTouch
  readonly most?: number
  /** An impulse (N s) on the chest at the start of the phase, in the body's frame. */
  readonly push?: readonly [number, number, number]
}

export type FallScript = {
  readonly id: string
  readonly phases: readonly FallPhase[]
  /** When the phases end: `guard` holds the last pose weakly (a conscious body on the floor), `limp` lets go (the motors off). */
  readonly after: 'guard' | 'limp'
}

/** The ways a body breaks a fall forward. */
export type BraceKind = 'two-hands' | 'one-hand' | 'knees' | 'roll'
export const BRACE_KINDS: readonly BraceKind[] = ['two-hands', 'one-hand', 'knees', 'roll']

/** The rule that picks the way (`braceOf`): the share of the fall that has to be forward, the share sideways that rolls, the speed under which the knees go first, the odds of one hand only, and the hand a body favours. */
export type BraceRule = { readonly forwardAbove: number; readonly rollSide: number; readonly kneesBelow: number; readonly oneHand: number; readonly dominant: Side }
export const BRACE_RULE: BraceRule = { forwardAbove: 0.6, rollSide: 0.4, kneesBelow: 1.2, oneHand: 0.35, dominant: 'R' }

const other = (side: Side): Side => (side === 'L' ? 'R' : 'L')
/** + toward the body's left for the axes that lean (`lateralFlexion`): + bends to the left. */
const toward = (side: Side): number => (side === 'L' ? 1 : -1)

/**
 * How a body falling toward `way` (its own frame, x left and z forward, unit) at `speed` m/s breaks the fall, `draw` a number in 0..1 from the fall's seed. Null when the fall is not forward enough
 * (the general protective pose takes it). Sideways enough it rolls onto the forearm of that side; slow, the knees go first; else one hand (the side it falls to, or the favoured one) or both.
 */
export const braceOf = (way: readonly [number, number], speed: number, draw: number, rule: BraceRule = BRACE_RULE): { readonly kind: BraceKind; readonly side: Side } | null => {
  if (way[1] < rule.forwardAbove) return null
  const leaning: Side | null = Math.abs(way[0]) > 0.15 ? (way[0] > 0 ? 'L' : 'R') : null
  if (Math.abs(way[0]) > rule.rollSide) return { kind: 'roll', side: leaning ?? rule.dominant }
  if (speed < rule.kneesBelow) return { kind: 'knees', side: leaning ?? rule.dominant }
  if (draw < rule.oneHand) return { kind: 'one-hand', side: leaning ?? rule.dominant }
  return { kind: 'two-hands', side: leaning ?? rule.dominant }
}

const both = (angles: Record<string, number>): Record<string, number> => {
  const out: Record<string, number> = {}
  for (const [name, value] of Object.entries(angles)) {
    if (name.includes('*')) {
      out[name.replace('*', 'L')] = value
      out[name.replace('*', 'R')] = value
    } else out[name] = value
  }
  return out
}

const arm = (side: Side, flexion: number, abduction: number, elbow: number, wrist = 0): Record<string, number> => ({
  [`shoulder${side}.flexion`]: flexion,
  [`shoulder${side}.abduction`]: abduction,
  [`elbow${side}.flexion`]: elbow,
  [`wrist${side}.flexion`]: wrist,
})

/** The face lifts off the floor going forward (the neck extends a little). */
const FACE_UP = { 'neck.flexion': -20, 'head.flexion': -10 }
const CHIN_IN = { 'neck.flexion': 30, 'head.flexion': 15 }

/** A forward fall broken the way `kind` says, on `side` (the hand that goes alone, the side it rolls to). `strength` is the conscious strength. */
export const braceScript = (kind: BraceKind, side: Side, strength: number): FallScript => {
  const o = other(side)
  if (kind === 'two-hands')
    return {
      id: 'brace-two-hands',
      after: 'guard',
      phases: [
        { angles: { ...both({ 'shoulder*.flexion': 80, 'shoulder*.abduction': 15, 'elbow*.flexion': 20, 'wrist*.flexion': -45, 'hip*.flexion': 15, 'knee*.flexion': 20 }), ...FACE_UP, 'lumbar.flexion': 5 }, strength, seconds: 0.05, until: 'hand', most: 1.2 },
        // the elbows give: they take the fall over a few tenths instead of locking
        { angles: { ...both({ 'shoulder*.flexion': 80, 'shoulder*.abduction': 20, 'elbow*.flexion': 50, 'wrist*.flexion': -45, 'hip*.flexion': 30, 'knee*.flexion': 35 }), 'neck.flexion': -30, 'head.flexion': -15 }, strength: strength * 0.9, seconds: 0.25, until: 'trunk', most: 1 },
      ],
    }
  if (kind === 'one-hand')
    return {
      id: `brace-one-hand-${side}`,
      after: 'guard',
      phases: [
        { angles: { ...arm(side, 85, 20, 20, -45), ...arm(o, 25, 10, 70), ...both({ 'hip*.flexion': 15, 'knee*.flexion': 20 }), ...FACE_UP, 'thoracic.lateralFlexion': 8 * toward(side) }, strength, seconds: 0.05, until: 'hand', most: 1.2 },
        // the hand's elbow gives and the other shoulder comes down after it
        { angles: { ...arm(side, 70, 25, 85, -45), ...arm(o, 85, 20, 30, -40), ...both({ 'hip*.flexion': 15, 'knee*.flexion': 20 }), ...FACE_UP }, strength: strength * 0.65, seconds: 0.2, until: 'trunk', most: 1 },
      ],
    }
  if (kind === 'knees')
    return {
      id: 'brace-knees',
      after: 'guard',
      phases: [
        // the knees fold first: the thighs stay under the body, the shins go back
        { angles: { ...both({ 'hip*.flexion': 5, 'knee*.flexion': 115, 'ankle*.dorsiflexion': -35, 'shoulder*.flexion': 45, 'elbow*.flexion': 50 }), 'lumbar.flexion': 10, 'neck.flexion': -10 }, strength, seconds: 0.1, until: 'knee', most: 1.2 },
        // then the hips and the hands: on all fours
        { angles: { ...both({ 'hip*.flexion': 75, 'knee*.flexion': 100, 'ankle*.dorsiflexion': -35, 'shoulder*.flexion': 80, 'shoulder*.abduction': 10, 'elbow*.flexion': 15, 'wrist*.flexion': -50 }), 'lumbar.flexion': 20, ...FACE_UP }, strength: strength * 0.9, seconds: 0.1, until: 'hand', most: 1 },
        { angles: { ...both({ 'hip*.flexion': 75, 'knee*.flexion': 100, 'ankle*.dorsiflexion': -35, 'shoulder*.flexion': 75, 'shoulder*.abduction': 15, 'elbow*.flexion': 60, 'wrist*.flexion': -50 }), 'lumbar.flexion': 20, ...FACE_UP }, strength: strength * 0.55, seconds: 0.3, until: 'trunk', most: 0.8 },
      ],
    }
  return {
    id: `brace-roll-${side}`,
    after: 'guard',
    phases: [
      // the forearm of the side goes down flat, the other arm across the chest, the head away, the body curled
      { angles: { ...arm(side, 55, 45, 85), ...arm(o, 45, -20, 110), ...both({ 'hip*.flexion': 40, 'knee*.flexion': 50 }), 'lumbar.flexion': 15, 'neck.lateralFlexion': -20 * toward(side), 'neck.flexion': 10 }, strength, seconds: 0.05, until: 'hand', most: 1.2 },
      // the trunk turns over the forearm: it rolls to the side
      { angles: { ...arm(side, 60, 60, 70), ...arm(o, 50, -20, 110), ...both({ 'hip*.flexion': 45, 'knee*.flexion': 60 }), 'lumbar.flexion': 15, 'lumbar.lateralFlexion': 12 * toward(side), 'thoracic.lateralFlexion': 12 * toward(side), 'thoracic.twist': 20 * toward(side), 'neck.lateralFlexion': -20 * toward(side) }, strength: strength * 0.45, seconds: 0.3, until: 'trunk', most: 1 },
    ],
  }
}

/** Where a sweep comes from (the body's own frame): from behind (the feet go forward, the body falls on its back), from the left or the right (it falls to that side). */
export type SweepFrom = 'behind' | 'left' | 'right'
export const SWEEP_FROM: readonly SweepFrom[] = ['behind', 'left', 'right']

/** The impulse (N s, body frame) a sweep gives each shin and each foot: forward from behind, across from a side. */
export const SWEEP_IMPULSE = { shin: 9, foot: 4, lift: 0.25 } as const

/** The way a sweep throws the feet (body frame, unit, x and z). From the left the feet go to the right (-x), so the body falls to its left. */
export const sweepWay = (from: SweepFrom): readonly [number, number] => (from === 'behind' ? [0, 1] : from === 'left' ? [-1, 0] : [1, 0])

/**
 * The reflexes of a conscious body whose feet were swept (`from`): the knees give and the hips sit into the fall (the hip lands first), the chin in, one hand back or to the side to the floor and
 * the other high (asymmetric: `hand` is the one that reaches back on a fall from behind; from a side it is the side's).
 */
export const sweepScript = (from: SweepFrom, hand: Side, strength: number): FallScript => {
  const fallSide: Side | null = from === 'left' ? 'L' : from === 'right' ? 'R' : null
  const reach = fallSide ?? hand
  const o = other(reach)
  const arms = fallSide ? { ...arm(reach, 15, 70, 15, -40), ...arm(o, 50, -10, 90) } : { ...arm(reach, -45, 30, 10, -60), ...arm(o, 30, 20, 60) }
  const lean: Record<string, number> = fallSide ? { 'lumbar.lateralFlexion': -10 * toward(fallSide), 'neck.lateralFlexion': -20 * toward(fallSide) } : {}
  return {
    id: `sweep-${from}`,
    after: 'guard',
    phases: [
      { angles: { ...arms, ...both({ 'hip*.flexion': 60, 'knee*.flexion': 60 }), ...CHIN_IN, 'lumbar.flexion': 20, 'thoracic.flexion': 10, ...lean }, strength, seconds: 0.05, until: 'hip', most: 1 },
      { angles: { ...arms, [`elbow${reach}.flexion`]: 40, ...both({ 'hip*.flexion': 50, 'knee*.flexion': 50 }), ...CHIN_IN, 'lumbar.flexion': 20, 'thoracic.flexion': 10, ...lean }, strength: strength * 0.6, seconds: 0.2, until: 'trunk', most: 1 },
    ],
  }
}

/** Which way a fainting body ends: on its back, or to one side. */
export type FaintWay = 'back' | Side

/**
 * A faint: the tone goes where the body stands. The knees give first and the body folds down over its own feet, the trunk tips back or to a side as it goes; the motors only shape the
 * fold and fade fast (`fade` seconds), no reflex at all.
 */
export const faintScript = (way: FaintWay, fade = 0.6): FallScript => {
  const tip: Record<string, number> = way === 'back' ? { 'lumbar.flexion': -10, 'thoracic.flexion': -5 } : { 'lumbar.lateralFlexion': 15 * toward(way), 'thoracic.lateralFlexion': 10 * toward(way), 'lumbar.flexion': 15 }
  return {
    id: `faint-${way}`,
    after: 'limp',
    phases: [{ angles: { ...both({ 'hip*.flexion': 95, 'knee*.flexion': 125, 'ankle*.dorsiflexion': 20, 'shoulder*.abduction': 5 }), 'neck.flexion': 25, 'head.flexion': 10, ...tip }, strength: 0.5, fadeTo: 0, seconds: fade }],
  }
}

/** The draws of a blow to the stomach: one hand or both on it, the side it tips to, and whether a hand reaches the floor first. */
export type WindedDraws = { readonly hands: 1 | 2; readonly hand: Side; readonly side: Side; readonly support: boolean }

/** The small push of the blow itself (N s, backward at the chest): the body is winded where it stands, not thrown. */
export const WINDED_PUSH = 20

/**
 * Winded by a blow to the stomach: the trunk folds over the belly, the hands go to it, the knees give and the body goes to its knees, maybe a hand on the floor, then it tips to a side curled up
 * (almost the fetal position) with the arms still on the belly. Conscious, but the head is poorly guarded: the hands are busy.
 */
export const windedScript = (draws: WindedDraws, strength: number): FallScript => {
  const free = other(draws.hand)
  const belly = draws.hands === 2 ? { ...arm('L', 35, 5, 115, 20), ...arm('R', 35, 5, 115, 20) } : { ...arm(draws.hand, 35, 5, 115, 20), ...arm(free, 10, 10, 20) }
  const curl = { 'lumbar.flexion': 40, 'thoracic.flexion': 30, 'neck.flexion': 25, 'head.flexion': 10 }
  const s = toward(draws.side)
  const phases: FallPhase[] = [
    { angles: { ...belly, ...curl, ...both({ 'hip*.flexion': 30, 'knee*.flexion': 25 }) }, strength, seconds: 0.4 },
    { angles: { ...belly, ...curl, ...both({ 'hip*.flexion': 80, 'knee*.flexion': 115, 'ankle*.dorsiflexion': -30 }) }, strength: strength * 0.8, seconds: 0.25, until: 'knee', most: 1.5 },
  ]
  if (draws.support) {
    phases.push({ angles: { ...belly, ...arm(draws.side, 40, 30, 10, -50), ...curl, 'lumbar.lateralFlexion': 10 * s, ...both({ 'hip*.flexion': 80, 'knee*.flexion': 115, 'ankle*.dorsiflexion': -30 }) }, strength: strength * 0.7, seconds: 0.3, until: 'hand', most: 0.8 })
  }
  phases.push({
    angles: { ...belly, ...curl, 'lumbar.lateralFlexion': 15 * s, 'thoracic.lateralFlexion': 15 * s, ...both({ 'hip*.flexion': 110, 'knee*.flexion': 130, 'ankle*.dorsiflexion': -20 }) },
    strength: strength * 0.6,
    seconds: 0.3,
    until: 'trunk',
    most: 1.5,
    push: [6 * s, 0, 0],
  })
  return { id: `winded-${draws.hands}-${draws.side}${draws.support ? '-hand' : ''}`, after: 'guard', phases }
}
