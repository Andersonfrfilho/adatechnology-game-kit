/**
 * Climbing onto an edge, as a body does it (a wall, a counter, the side of a pit, a post): it jumps (or only reaches, for a low top) and takes the edge with both
 * hands, hangs, pulls itself up until the hips are over the top, puts a knee on it and stands where `findLedge` found room. It is the ladder's climb with the edge
 * for the rails: the same steps (`LadderClimbStep`), so the host drives, poses and holds the hands the same way. Pure.
 */
import type { Vec3 } from '@adatechnology/game-contracts'

import { CLIMB_BODY } from './climb-body'
import type { ClimbBody, Ledge } from './climb-body'
import type { LadderClimb, LadderClimbStep } from './ladder-climb'

export interface LedgeClimbRules {
  /** The jump to the edge (or the reach to a low top), seconds. */
  readonly reachSeconds: number
  /** How fast the hanging body pulls itself up, metres a second. */
  readonly pullSpeed: number
  /** The knee onto the top and the stand, seconds. */
  readonly exitSeconds: number
  /** How far out of the face the feet are while the body hangs and pulls (m). */
  readonly standOff: number
  /** Hands this far apart or less (m) on a wide top; a narrow one (a post) is taken round both sides. */
  readonly handSpan: number
}

export const LEDGE_CLIMB_DEFAULTS: LedgeClimbRules = { reachSeconds: 0.35, pullSpeed: 1.1, exitSeconds: 0.6, standOff: 0.32, handSpan: 0.44 }

export interface LedgeClimbParams {
  /** An edge `climbVerdict` said yes to: with an edge and a landing. */
  readonly ledge: Ledge & { readonly edge: Vec3; readonly landing: Vec3 }
  readonly from: Vec3
  readonly yaw: number
  readonly body?: ClimbBody
  readonly rules?: Partial<LedgeClimbRules>
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
const lerpAngle = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

/** Climbs onto the edge from `from`: `mount` the jump to the edge, `climb` the pull, `exit` the knee and the stand on top, `done`. */
export function createLedgeClimb({ ledge, from, yaw, body = CLIMB_BODY, rules }: LedgeClimbParams): LadderClimb {
  const r = { ...LEDGE_CLIMB_DEFAULTS, ...rules }
  const { edge, landing, facing } = ledge
  const [fx, fz] = facing
  const top = edge[1]
  // hanging, the arms straight up from the shoulders: the feet that far under the hands, never under the floor
  const hang = Math.max(from[1], top - body.reach)
  const pullSeconds = Math.max(0.25, (top - hang) / r.pullSpeed)
  const total = r.reachSeconds + pullSeconds + r.exitSeconds
  const faceYaw = Math.atan2(-fx, -fz)
  const half = Math.min(r.handSpan, Math.max(ledge.width, 0.1)) / 2
  const handAt = (side: 1 | -1): Vec3 => [edge[0] - fz * side * half, top, edge[2] + fx * side * half]
  const hands = { R: handAt(1), L: handAt(-1) }
  const standAt = (y: number): Vec3 => [edge[0] - fx * r.standOff, y, edge[2] - fz * r.standOff]
  const onTop: Vec3 = [edge[0] + fx * 0.1, top, edge[2] + fz * 0.1]
  const step = (phase: LadderClimbStep['phase'], feet: Vec3, held: boolean, stride: number, seconds: number, turn = 1): LadderClimbStep => ({
    phase,
    feet,
    yaw: lerpAngle(yaw, faceYaw, turn),
    hands: held ? hands : { R: null, L: null },
    feetOn: { R: null, L: null },
    stride,
    progress: Math.min(1, seconds / total),
  })
  let seconds = 0
  const at = (): LadderClimbStep => {
    if (seconds >= total) return step('done', [landing[0], landing[1], landing[2]], false, (top - hang) / 0.3, total)
    if (seconds < r.reachSeconds) {
      const k = ease(seconds / r.reachSeconds)
      const to = standAt(hang)
      return step('mount', [lerp(from[0], to[0], k), lerp(from[1], hang, k), lerp(from[2], to[2], k)], k > 0.5, 0, seconds, k)
    }
    const pulled = seconds - r.reachSeconds
    if (pulled < pullSeconds) {
      const y = lerp(hang, top, ease(pulled / pullSeconds))
      return step('climb', standAt(y), true, (y - hang) / 0.3, seconds)
    }
    // the knee onto the top, then to where the body stands (on the top, or down past a thin wall)
    const k = ease((seconds - r.reachSeconds - pullSeconds) / r.exitSeconds)
    const feet: Vec3 = k < 0.5 ? [lerp(standAt(top)[0], onTop[0], k * 2), top, lerp(standAt(top)[2], onTop[2], k * 2)] : [lerp(onTop[0], landing[0], k * 2 - 1), lerp(top, landing[1], k * 2 - 1), lerp(onTop[2], landing[2], k * 2 - 1)]
    return step('exit', feet, k < 0.6, (top - hang) / 0.3, seconds)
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
