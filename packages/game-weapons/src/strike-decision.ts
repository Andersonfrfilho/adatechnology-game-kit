/**
 * Where a melee blow lands, decided once at the strike's start (specs/golpe-na-mira-design.md §2.3, §2.7). The body's own trial (`fits`, the solver the blow is drawn with) is
 * asked about the impact pose at a distance along the aim; the answer is the farthest point it accepts, never past the surface the aim is on. A surface beyond the arm is reached
 * by the least step in that does; a surface too near by the least choke up the handle that does, and nearer still by the haft or the pommel: the blow is never refused.
 * Pure and three.js-free: the trial is a closure the host's hand gives.
 */

/** The body's answer about the impact pose at a distance: the hands land on their grips, the grip is beyond the arm, or it is inside the body's comfort. */
export type StrikeFit = 'fits' | 'too-far' | 'too-near'

/** How the impact pose is tried: choked up the handle (0 the full tool, 1 the shortest grip it allows), the hips stepped in by `commitStep` metres, closed on the haft or pommel. */
export interface StrikeProbe {
  choke: number
  commitStep: number
  close: boolean
}

export interface StrikeQuery {
  /** Distance along the aim to what it is on, metres; null: open air. */
  readonly surface: number | null
  /** The reach envelope (`HoldFrame.strike`): only the bracket the search runs in, never the answer. */
  readonly bounds: { readonly near: number; readonly far: number }
  /** The most the hips may step in, metres; 0 for a blow that never steps. */
  readonly stepRange: number
  readonly fits: (distance: number, probe: Readonly<StrikeProbe>) => StrikeFit
}

export interface StrikeDecision {
  /** Along the aim: the impact point. */
  distance: number
  /** The impact point is the surface (the stroke meets it), else air. */
  onSurface: boolean
  choke: number
  commitStep: number
  /** The blow closes on the haft or the pommel (`MeleeAttack.closeWith`). */
  close: boolean
}

/** The search's resolution: 5 mm along the aim, 1 cm of step, 2 % of the choke. */
const DISTANCE_TOLERANCE = 0.005
const STEP_TOLERANCE = 0.01
const CHOKE_TOLERANCE = 0.02

export const createStrikeDecision = (): StrikeDecision => ({ distance: 0, onSurface: false, choke: 0, commitStep: 0, close: false })

const probe: StrikeProbe = { choke: 0, commitStep: 0, close: false }

const tryAt = (query: StrikeQuery, distance: number, choke: number, commitStep: number, close = false): StrikeFit => {
  probe.choke = choke
  probe.commitStep = commitStep
  probe.close = close
  return query.fits(distance, probe)
}

/** The least value in `[from, to]` that `passes`, knowing `to` does. */
const leastPassing = (from: number, to: number, tolerance: number, passes: (value: number) => boolean): number => {
  let low = from
  let high = to
  while (high - low > tolerance) {
    const middle = (low + high) / 2
    if (passes(middle)) high = middle
    else low = middle
  }
  return high
}

/** The farthest distance in `[near, far]` the body reaches with that step. */
const farthestReached = (query: StrikeQuery, near: number, far: number, commitStep: number): number => {
  let low = near
  let high = far
  while (high - low > DISTANCE_TOLERANCE) {
    const middle = (low + high) / 2
    if (tryAt(query, middle, 0, commitStep) === 'too-far') high = middle
    else low = middle
  }
  return low
}

const decided = (out: StrikeDecision, distance: number, onSurface: boolean, choke: number, commitStep: number, close = false): StrikeDecision => {
  out.distance = distance
  out.onSurface = onSurface
  out.choke = choke
  out.commitStep = commitStep
  out.close = close
  return out
}

const tooFar = (query: StrikeQuery, want: number, out: StrikeDecision): StrikeDecision => {
  const { surface, stepRange } = query
  if (surface !== null && stepRange > 0 && tryAt(query, want, 0, stepRange) === 'fits') {
    return decided(out, want, true, 0, leastPassing(0, stepRange, STEP_TOLERANCE, (step) => tryAt(query, want, 0, step) === 'fits'))
  }
  // in the air the arm swings out to its reach; a surface beyond the step is missed by the stepping body's reach
  const step = surface === null ? 0 : stepRange
  return decided(out, farthestReached(query, Math.min(query.bounds.near, want), want, step), false, 0, step)
}

const tooNear = (query: StrikeQuery, want: number, out: StrikeDecision): StrikeDecision => {
  const onSurface = query.surface !== null
  if (tryAt(query, want, 1, 0) === 'fits') return decided(out, want, onSurface, leastPassing(0, 1, CHOKE_TOLERANCE, (choke) => tryAt(query, want, choke, 0) === 'fits'), 0)
  return decided(out, want, onSurface, 1, 0, true)
}

/** Decides the blow into `out` (scratch, reused): a few trials, once per blow. */
export const decideStrike = (query: StrikeQuery, out: StrikeDecision): StrikeDecision => {
  const want = query.surface ?? query.bounds.far
  const first = tryAt(query, want, 0, 0)
  if (first === 'fits') return decided(out, want, query.surface !== null, 0, 0)
  return first === 'too-far' ? tooFar(query, want, out) : tooNear(query, want, out)
}
