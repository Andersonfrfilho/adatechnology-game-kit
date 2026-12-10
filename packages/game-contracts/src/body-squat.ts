/**
 * The squat of a body getting a hand down to a low point (owner, 2026-12-08: a thing on the floor is taken with the body down to it): the thighs forward, the knees bent
 * twice as far (the shins come back under the hips, the feet stay on the floor) and the trunk over the knees. One geometry for the body that draws it (the avatar of
 * game-characters-three turns its joints by these angles) and for the plan that sends the hand (`planReach` of game-player moves the shoulder by `squatShoulder`): the hand
 * the plan sends to the point gets there.
 */
export const BODY_SQUAT = {
  /** How far the thighs come forward at the deepest squat, radians (the knees bend twice this). */
  thigh: 1.35,
  /** How far the trunk leans forward over the knees at the deepest squat, radians. */
  lean: 1.05,
  /** Hip to sole of the leg standing straight, metres of the reference body. */
  legs: 0.74,
  /** The shoulder above the hips' pivot and ahead of it, standing, metres of the reference body. */
  shoulderAboveHip: 0.506,
  shoulderAheadOfHip: 0.0197,
} as const

/** How far the hips go down at a squat `depth` deep (0 standing, 1 the deepest), metres of the reference body: the bent legs, the feet on the floor. */
export const squatHipDrop = (depth: number): number => BODY_SQUAT.legs * (1 - Math.cos(BODY_SQUAT.thigh * depth))

/** How far the shoulder goes down and forward at a squat `depth` deep, metres of the reference body, written into `out` ([down, forward]). */
export function squatShoulder(depth: number, out: [number, number] = [0, 0]): [number, number] {
  const lean = BODY_SQUAT.lean * depth
  const { shoulderAboveHip: up, shoulderAheadOfHip: ahead } = BODY_SQUAT
  out[0] = squatHipDrop(depth) + up * (1 - Math.cos(lean)) - ahead * Math.sin(lean)
  out[1] = up * Math.sin(lean) + ahead * (Math.cos(lean) - 1)
  return out
}

/** How deep a squat takes the shoulder `drop` metres down (the deepest when none does). */
export function squatForDrop(drop: number): number {
  const out: [number, number] = [0, 0]
  if (squatShoulder(1, out)[0] <= drop) return 1
  let low = 0
  let high = 1
  for (let k = 0; k < 24; k++) {
    const middle = (low + high) / 2
    if (squatShoulder(middle, out)[0] < drop) low = middle
    else high = middle
  }
  return high
}
