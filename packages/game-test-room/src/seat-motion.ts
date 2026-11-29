/** The numbers and the easing of sitting and lying down: how long the body takes, how far the view may turn seated, and which keys get up. */
import type { ItemSeat, Vec3 } from '@adatechnology/game-contracts'

/** Seconds from the feet to the seat (and back): lying down takes longer, the body sits first and then lies back. */
export const SEAT_SECONDS: Readonly<Record<ItemSeat['pose'], number>> = { sit: 0.6, lie: 1.1 }

/**
 * The view seated: `range` radians of yaw either side of the seat's facing, and the pitch between `pitchMin` and `pitchMax`, starting at `pitch`.
 * Lying face up the view starts up over the feet and never goes below the chest (it would look through the body); sitting it reaches the knees.
 */
export const SEAT_LOOK: Readonly<Record<ItemSeat['pose'], { readonly range: number; readonly pitch: number; readonly pitchMin: number; readonly pitchMax: number }>> = {
  sit: { range: 1.6, pitch: -0.1, pitchMin: -1.15, pitchMax: 1.3 },
  lie: { range: 1.2, pitch: 0.45, pitchMin: 0.12, pitchMax: 1.5 },
}

/** Seated, the third-person boom looks down at the body from at least this pitch (radians): lying face up the view looks up, and a boom that followed it would go under the bed. */
export const SEATED_BOOM_PITCH = -0.35

/** Seated, these keys get up (a walk key does too); they never reach the room's own use of them (E would grab the seat itself). */
export const STAND_KEYS: readonly string[] = ['KeyE', 'Space']

/** Smoothstep of `t` clamped to 0..1. */
export const ease = (t: number): number => {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}

/** From angle `a` to `b` by the short way, `k` of it. */
export const lerpAngle = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

export const lerpVec = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
