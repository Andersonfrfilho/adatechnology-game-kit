/**
 * Climbing a ladder, as a body does it (the ladder out of a swimming pool, a loft ladder): the body walks into the foot of the ladder facing it, takes the rails
 * with both hands, goes up rung by rung (one foot, then the other; one hand over the other along the rails) and steps off on top. Engine-agnostic and pure: the
 * host hands the ladder in world space (`ItemLadder` of game-contracts) and moves the body where each step says; a ledge or a wall to mantle over is another
 * mechanic that can start where this one ends (`done` leaves the feet on top, on their own).
 */
import type { ItemLadder, Vec3 } from '@adatechnology/game-contracts'

/** `mount` the body goes to the foot and turns to the ladder; `climb` it goes up the rungs; `exit` it steps off onto the top; `done` it stands there. */
export type LadderClimbPhase = 'mount' | 'climb' | 'exit' | 'done'

export interface LadderClimbRules {
  /** How fast the body goes up, metres a second. */
  readonly climbSpeed: number
  readonly mountSeconds: number
  readonly exitSeconds: number
  /** How far behind the rungs the body's feet point stands (the toes are on the rungs, the heels out). */
  readonly standOff: number
  /** A body whose feet are this close to the rungs, horizontally, and that walks toward them takes the ladder. */
  readonly reach: number
  /** ...and whose feet are this much under the top at least (a body on top does not climb it again). */
  readonly under: number
  /** How high over the feet the hands take the rails, at most the top of the rails. */
  readonly handHeight: number
}

export const LADDER_CLIMB_DEFAULTS: LadderClimbRules = { climbSpeed: 0.5, mountSeconds: 0.4, exitSeconds: 0.8, standOff: 0.3, reach: 0.9, under: 0.4, handHeight: 1.2 }

export interface LadderClimbStep {
  readonly phase: LadderClimbPhase
  /** Where the body's feet are (the point under the body). */
  readonly feet: Vec3
  /** The view's yaw that faces the ladder (the view looks down -z at yaw 0). */
  readonly yaw: number
  /** Where each hand holds a rail; null when it holds nothing (off the ladder). */
  readonly hands: { readonly R: Vec3 | null; readonly L: Vec3 | null }
  /** The rung each foot stands on; null for a foot on the floor or on top. */
  readonly feetOn: { readonly R: Vec3 | null; readonly L: Vec3 | null }
  /** Rungs climbed so far, with the fraction of the next: the legs and arms alternate by it. */
  readonly stride: number
  /** 0 at the start of the mount to 1 on top. */
  readonly progress: number
}

export interface LadderClimb {
  /** One step of `dt` seconds. */
  step(dt: number): LadderClimbStep
  readonly state: LadderClimbStep
  readonly done: boolean
}

type Flat = readonly [number, number]

/** The way the body faces on the ladder: from its foot to its rungs, on the floor. */
function facingOf(ladder: ItemLadder): Flat {
  const first = ladder.rungs[0] ?? ladder.grip
  const dx = first[0] - ladder.foot[0]
  const dz = first[2] - ladder.foot[2]
  const length = Math.hypot(dx, dz) || 1
  return [dx / length, dz / length]
}

const viewYawOf = (facing: Flat): number => Math.atan2(-facing[0], -facing[1])
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpVec = (a: Vec3, b: Vec3, k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
const lerpAngle = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

export interface LadderReachParams {
  readonly ladders: readonly ItemLadder[]
  /** The body's feet now. */
  readonly feet: Vec3
  /** Where the walk asks to go on the floor (a unit `[x, z]`, or `[0, 0]`). */
  readonly wish: Flat
  readonly rules?: Partial<LadderClimbRules>
}

/** The ladder a body walking at its foot takes: close to its rungs, under its top and walking toward it. Null when there is none. Pure. */
export function ladderToClimb({ ladders, feet, wish, rules }: LadderReachParams): ItemLadder | null {
  const r = { ...LADDER_CLIMB_DEFAULTS, ...rules }
  if (!wish[0] && !wish[1]) return null
  let best: ItemLadder | null = null
  let bestDistance = r.reach
  for (const ladder of ladders) {
    const rung = ladder.rungs[0] ?? ladder.grip
    const facing = facingOf(ladder)
    if (feet[1] > ladder.exit[1] - r.under || wish[0] * facing[0] + wish[1] * facing[1] < 0.5) continue
    const distance = Math.hypot(rung[0] - feet[0], rung[2] - feet[2])
    if (distance < bestDistance) {
      best = ladder
      bestDistance = distance
    }
  }
  return best
}

export interface LadderClimbParams {
  readonly ladder: ItemLadder
  /** Where the body's feet are when it takes the ladder. */
  readonly from: Vec3
  /** The view's yaw then: the body turns from it to the ladder. */
  readonly yaw: number
  readonly rules?: Partial<LadderClimbRules>
}

/** Climbs `ladder` from `from`: mount, climb, exit, done. */
export function createLadderClimb({ ladder, from, yaw, rules }: LadderClimbParams): LadderClimb {
  const r = { ...LADDER_CLIMB_DEFAULTS, ...rules }
  const facing = facingOf(ladder)
  const right: Flat = [-facing[1], facing[0]]
  const line = ladder.rungs[0] ?? ladder.grip
  const bottom = ladder.foot[1]
  const top = ladder.exit[1]
  const rise = Math.max(0, top - bottom)
  const spacing = ladder.rungs.length > 1 ? (ladder.rungs[ladder.rungs.length - 1]![1] - ladder.rungs[0]![1]) / (ladder.rungs.length - 1) : Math.max(0.25, rise / 4)
  const climbSeconds = rise / r.climbSpeed
  const total = r.mountSeconds + climbSeconds + r.exitSeconds
  const faceYaw = viewYawOf(facing)
  const standAt = (y: number): Vec3 => [line[0] - facing[0] * r.standOff, y, line[2] - facing[1] * r.standOff]
  const railAt = (side: 1 | -1, y: number): Vec3 => [line[0] + right[0] * side * ladder.railHalfWidth, Math.min(y, ladder.grip[1]), line[2] + right[1] * side * ladder.railHalfWidth]
  /** The highest rung under `y` (a foot on it), or null under the first. */
  const rungUnder = (y: number): Vec3 | null => {
    let found: Vec3 | null = null
    for (const rung of ladder.rungs) if (rung[1] <= y + 1e-6) found = rung
    return found
  }
  let seconds = 0
  const at = (): LadderClimbStep => {
    if (seconds < r.mountSeconds) {
      const k = ease(seconds / r.mountSeconds)
      return { phase: 'mount', feet: lerpVec(from, standAt(bottom), k), yaw: lerpAngle(yaw, faceYaw, k), hands: { R: k > 0.5 ? railAt(1, bottom + r.handHeight) : null, L: k > 0.5 ? railAt(-1, bottom + r.handHeight) : null }, feetOn: { R: null, L: null }, stride: 0, progress: seconds / total }
    }
    const climbed = seconds - r.mountSeconds
    if (climbed < climbSeconds) {
      const y = bottom + climbed * r.climbSpeed
      const stride = (y - bottom) / spacing
      // one foot leads by a rung and the hand on the other side by half one: the right foot goes first, then the left
      const even = Math.floor(stride) % 2 === 0
      const lead = rungUnder(y + spacing / 2)
      const trail = rungUnder(y)
      return {
        phase: 'climb',
        feet: standAt(y),
        yaw: faceYaw,
        hands: { R: railAt(1, y + r.handHeight + (even ? spacing / 2 : 0)), L: railAt(-1, y + r.handHeight + (even ? 0 : spacing / 2)) },
        feetOn: { R: even ? lead : trail, L: even ? trail : lead },
        stride,
        progress: seconds / total,
      }
    }
    const out = climbed - climbSeconds
    if (out < r.exitSeconds) {
      const k = ease(out / r.exitSeconds)
      // the hands keep the top of the rails until the body is past them, then let go
      const holding = k < 0.6
      return { phase: 'exit', feet: lerpVec(standAt(top), ladder.exit, k), yaw: faceYaw, hands: { R: holding ? railAt(1, ladder.grip[1]) : null, L: holding ? railAt(-1, ladder.grip[1]) : null }, feetOn: { R: null, L: null }, stride: rise / spacing, progress: seconds / total }
    }
    return { phase: 'done', feet: [ladder.exit[0], ladder.exit[1], ladder.exit[2]], yaw: faceYaw, hands: { R: null, L: null }, feetOn: { R: null, L: null }, stride: rise / spacing, progress: 1 }
  }
  let state = at()
  return {
    step(dt) {
      seconds = Math.min(total, seconds + Math.max(0, dt))
      state = at()
      return state
    },
    get state() {
      return state
    },
    get done() {
      return state.phase === 'done'
    },
  }
}
