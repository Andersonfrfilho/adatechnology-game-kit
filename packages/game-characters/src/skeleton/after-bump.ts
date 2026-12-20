/**
 * What a body does with its arms and head after a bump (owner, 2026-12-20: "uns param e reclamam, outros reclamam e continuam, outros só seguem"). Pure poses, no drawing and no decision (who does what is
 * `aftermath.ts` of game-crowd): `afterGestureAt` gives the angles of a gesture at a time (degrees by `joint.axis`, sided joints named `shoulderL.flexion`), laid over the body's pose (standing or walking).
 *
 * Nothing here is measured (no source opened gives the angles of a shrug of complaint): every number of `AFTER_GESTURES` is CHOSEN, one exported object a game patches.
 *   - `complain`: the body stopped and turned to the other: the arm out to the side, the forearm up and the palm up (the open hand of "what was that?"), the trunk leaning forward, the head shaking.
 *   - `glance`: walking on: the head and chest turned back over the shoulder, a short lift of the arm of that side.
 *   - `apologise`: the one who bumped raises a hand, palm out, and nods.
 */
export type AfterGesture = 'complain' | 'glance' | 'apologise'

/** One gesture's numbers: the angles at the peak (base names `joint.axis`; `arm` ones are for the arm of the gesture's side), the seconds up and down, and the shake of the head (degrees, hertz). */
export type AfterGestureRules = {
  readonly body: Readonly<Record<string, number>>
  /** The arm on the side of the other body (`side`): `shoulder.abduction`, `elbow.flexion`, `forearm.pronation`... */
  readonly arm: Readonly<Record<string, number>>
  readonly up: number
  readonly down: number
  /** The head's shake about the neck (degrees of `neck.twist` at the peak; 0 none) and its frequency (Hz). */
  readonly shake: number
  readonly shakeHz: number
}

/** The gestures, chosen. */
export const AFTER_GESTURES: Readonly<Record<AfterGesture, AfterGestureRules>> = Object.freeze({
  complain: Object.freeze({
    body: Object.freeze({ 'thoracic.flexion': 10, 'lumbar.flexion': 6, 'neck.flexion': 4 }),
    arm: Object.freeze({ 'shoulder.flexion': 30, 'shoulder.abduction': 48, 'elbow.flexion': 85, 'forearm.pronation': -75 }),
    up: 0.3,
    down: 0.3,
    shake: 16,
    shakeHz: 2.2,
  }),
  glance: Object.freeze({
    body: Object.freeze({ 'thoracic.twist': 14, 'lumbar.twist': 4, 'neck.twist': 30, 'head.twist': 12 }),
    arm: Object.freeze({ 'shoulder.flexion': 28, 'shoulder.abduction': 16, 'elbow.flexion': 70, 'forearm.pronation': -45 }),
    up: 0.25,
    down: 0.3,
    shake: 0,
    shakeHz: 0,
  }),
  apologise: Object.freeze({
    body: Object.freeze({ 'thoracic.flexion': 5, 'neck.flexion': 12 }),
    // the hand up at the chest, a little out to the side, the palm to the other (an open "sorry", not a salute at the brow)
    arm: Object.freeze({ 'shoulder.flexion': 32, 'shoulder.abduction': 24, 'elbow.flexion': 105, 'forearm.pronation': -35 }),
    up: 0.25,
    down: 0.3,
    shake: 0,
    shakeHz: 0,
  }),
})

/**
 * How far the arm of a gesture reaches when the other body is near (metres between the two bodies' SURFACES: the centres' distance minus the two radii, so a wide pair and a thin one fold at the same
 * touch): at `near` or less the arm is only `least` of its peak (hanging: it does not go into the other's body), from `far` all of it, smooth between. The body and the head are not scaled.
 */
export const AFTER_GESTURE_REACH = Object.freeze({ near: 0.05, far: 0.7, least: 0 })

const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** The weight (0 to 1) of a gesture `seconds` into its `duration`: up in its `up`, held, down in its `down` before the end. */
export const afterGestureWeightAt = (gesture: AfterGesture, seconds: number, duration: number, rules: Readonly<Record<AfterGesture, AfterGestureRules>> = AFTER_GESTURES): number => {
  const r = rules[gesture]
  if (seconds <= 0 || seconds >= duration) return 0
  return Math.min(smooth(seconds / r.up), smooth((duration - seconds) / r.down))
}

/**
 * The angles of `gesture` `seconds` into its `duration` for a body whose other party is on `side` (+1 its left, -1 its right): the peak angles times the weight (`afterGestureWeightAt`), the arm of that
 * side named `L` or `R`, the head's shake on top. Turn (`.twist`) angles of the body follow the side's sign. Empty before and after. `gap` is the distance between the surfaces of the two bodies (centres' distance minus the radii): the arm folds in when it is near (`AFTER_GESTURE_REACH`).
 */
export const afterGestureAt = (
  gesture: AfterGesture,
  side: 1 | -1,
  seconds: number,
  duration: number,
  rules: Readonly<Record<AfterGesture, AfterGestureRules>> = AFTER_GESTURES,
  gap = Infinity,
): Readonly<Record<string, number>> => {
  const w = afterGestureWeightAt(gesture, seconds, duration, rules)
  if (w <= 0) return {}
  const r = rules[gesture]
  const arm: 'L' | 'R' = side > 0 ? 'L' : 'R'
  const angles: Record<string, number> = {}
  for (const [name, value] of Object.entries(r.body)) angles[name] = value * w * (name.endsWith('.twist') ? side : 1)
  const reach = AFTER_GESTURE_REACH.least + (1 - AFTER_GESTURE_REACH.least) * smooth((gap - AFTER_GESTURE_REACH.near) / (AFTER_GESTURE_REACH.far - AFTER_GESTURE_REACH.near))
  for (const [name, value] of Object.entries(r.arm)) angles[name.replace('.', `${arm}.`)] = value * w * reach
  if (r.shake > 0) angles['neck.twist'] = (angles['neck.twist'] ?? 0) + r.shake * w * Math.sin(2 * Math.PI * r.shakeHz * seconds)
  return angles
}
