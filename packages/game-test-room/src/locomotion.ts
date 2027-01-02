import type { Knock } from '@adatechnology/game-contracts'
import type { Blocked } from './module-blockers'
import type { Vec3 } from '@adatechnology/game-destruction'
import type { BodyId } from '@adatechnology/game-physics'

/** Horizontal radius of the player, metres: what the colliders and a trip wire see. */
export const PLAYER_RADIUS = 0.3
/** Share of the radius the feet stand on: at the edge of a heap the player steps down instead of hovering on its corner. */
export const FOOT = 0.5

/** Slower than this (m/s) a thrown body meeting something only stops: no slam. */
export const SLAM_MIN_SPEED = 1.5

/** Below this fall speed (m/s) a touch of the floor is a step down, not a landing. */
export const LANDING_MIN_SPEED = 1

/** What the body's motion needs from the room: the places to stay out of, the ground, and what to tell when the feet hit something. */
export interface LocomotionContext {
  readonly colliders: Array<[number, number, number, number]>
  readonly blockers?: ReadonlySet<Blocked>
  readonly bodiedBlockers?: ReadonlySet<Blocked>
  readonly footing?: (x: number, z: number, radius: number, feet: number, bodiless?: boolean) => { floor: number; blocked: boolean }
  readonly limit: number
  readonly floorAt?: (x: number, z: number) => number
  readonly speedAt?: (x: number, z: number) => number
  readonly onSlam?: (event: LocomotionSlam) => void
  readonly onFeet?: (event: LocomotionFeet) => void
}

export type LocomotionSlam = { readonly against: 'obstacle' | 'ground'; readonly speed: number; readonly direction: Vec3 }
export type LocomotionFeet = { readonly type: 'jump' } | { readonly type: 'land'; readonly speed: number }

/** What the keys ask of one step on foot or in flight. */
export interface LocomotionInput {
  readonly walkX: number
  readonly walkZ: number
  /** Metres per second asked along `walk`, before the ground's own factor (flying: the whole speed). */
  readonly speed: number
  readonly running: boolean
  readonly jump: boolean
  readonly walkHeld: boolean
  readonly crouched: boolean
  /** Flying only: up (1), down (-1) or still (0). */
  readonly rise: number
}

/**
 * The point where the player's body moves: `own` (the room's colliders, footing and its own jump) or `engine` (a walker in the physics world). The view, the
 * keys and the knock's timeline stay in the player; this decides where the feet are.
 */
export interface Locomotion {
  readonly x: number
  readonly z: number
  /** Where the view stands: x and z of the feet as drawn (the same as `x`, `z` when nothing is interpolated). */
  readonly drawnX: number
  readonly drawnZ: number
  /** The feet's height: a jump lifts it. */
  readonly feet: number
  /** The feet as the body is drawn: after a step up they climb it over a few frames. */
  readonly drawnFeet: number
  readonly speed: number
  readonly running: boolean
  readonly grounded: boolean
  readonly flying: boolean
  readonly seated: boolean
  /** The body cannot stand up here (a low beam above a crouch): the player stays crouched. */
  readonly mustCrouch: boolean
  toggleFly(): boolean
  setFly(enabled: boolean): void
  /** Seated, the body stays where the pose put it: it does not fall and takes nothing from the floor. */
  setSeated(seated: boolean): void
  /** Afloat (swimming), the body is held in the water where the pose put its eye, the floor far under it or not: it does not fall nor stand on what is below. */
  setAfloat(afloat: boolean): void
  canStand(x: number, z: number): boolean
  /** Whether nothing solid is within `radius` of (x, z) over the floor: a wall, a piece of furniture, a vehicle. Who stands or lies there does not count. */
  hasRoom(x: number, z: number, radius: number): boolean
  moveBy(dx: number, dz: number, beyondEdge?: boolean): void
  /** Where `moveBy` would take a body standing at `from` (x, z), nothing moved. */
  wayOf(from: readonly [number, number], dx: number, dz: number, beyondEdge?: boolean): [number, number]
  takeWish(): [number, number]
  /** Puts the feet at `position` (x, z; the floor is under them) with no speed; returns the floor level there. */
  place(position: Vec3): number
  /** A module (a vehicle, an aircraft) holds the player and places it itself: the body leaves the world while it lasts. */
  hold(held: boolean): void
  /** The blast's throw joins the body: `knock` is the whole of the knock now, `added` the velocity this blast gave. */
  knocked(knock: Knock, added: readonly [number, number, number]): void
  /** One step of a knock: moves the body, tells the slam or the landing. True when the knock can be dropped. */
  stepKnock(knock: Knock, dt: number): boolean
  /** One step on foot or flying. */
  update(dt: number, input: LocomotionInput): void
  /** The feet at the display moment, `alpha` of the way between two fixed steps (engine only). */
  present?(alpha: number): void
  /** The body the world sees of the player (engine only): what a thrown piece or a casing must not hit on leaving the hand. */
  shadowBody?(): BodyId | undefined
  dispose(): void
}

export type FootingKind = 'all' | 'bodiless' | 'solid' | 'none'

export interface BlockedTest {
  readonly outside: (x: number, z: number) => boolean
  /**
   * Whether a body of `radius` cannot stand at (x, z): the arena's edge, the colliders, the blockers and, by `footing`, what is taller than the feet can step on: `all` of it,
   * only what the physics world has no body for (`bodiless`), only what is solid and never somebody in the way (`solid`), or `none`. `from` is where the walker stands (`Blocked`).
   */
  readonly blocked: (x: number, z: number, radius: number, feet: number, footing: FootingKind, from?: readonly [number, number]) => boolean
  /** The same without the arena's edge: what is in the way at (x, z), wherever that is (an area laid beyond the arena has no edge to keep a body inside). */
  readonly obstructed: (x: number, z: number, radius: number, feet: number, footing: FootingKind, from?: readonly [number, number]) => boolean
}

export const createBlockedTest = (o: LocomotionContext): BlockedTest => {
  const outside = (x: number, z: number): boolean => Math.abs(x) > o.limit - PLAYER_RADIUS || Math.abs(z) > o.limit - PLAYER_RADIUS
  const blocked = (x: number, z: number, radius: number, feet: number, footing: FootingKind, from?: readonly [number, number]): boolean => outside(x, z) || obstructed(x, z, radius, feet, footing, from)
  const obstructed = (x: number, z: number, radius: number, feet: number, footing: FootingKind, from?: readonly [number, number]): boolean => {
    for (const c of o.colliders) if (x > c[0] - radius && x < c[2] + radius && z > c[1] - radius && z < c[3] + radius) return true
    // a blocker with its body in the world is left to the body only where the world moves the feet (`bodiless`: the walker's intent); a move the room places
    // itself (`moveBy`: a scripted walk, a teleport the world cannot stop) and `canStand` hold it too, or the house wall is walked through
    if (o.blockers) for (const isBlocked of o.blockers) {
      const isSolid = o.bodiedBlockers?.has(isBlocked) ?? false
      if (footing === (isSolid ? 'bodiless' : 'solid')) continue
      if (isBlocked(x, z, radius, from)) return true
    }
    if (footing === 'none' || !o.footing) return false
    return footing === 'bodiless' ? o.footing(x, z, radius, feet, true).blocked : o.footing(x, z, radius, feet).blocked
  }
  return { outside, blocked, obstructed }
}

/** Shares of the radius tried, widest first, to measure how deep something has come into a body. */
const CLEAR_SHARES = [1, 0.75, 0.5, 0.25] as const

/** What `stepOut` asks: whether a body of `radius` cannot stand at (x, z), and whether (x, z) is off the arena. */
export interface StepTest {
  blocked(x: number, z: number, radius: number): boolean
  outside(x: number, z: number): boolean
}

/**
 * A move of the body by (dx, dz) on the floor, in steps no longer than a third of its width (a long move cannot jump a thin obstacle), each axis on its own (it
 * slides along what stops it). A body something has come into (a door swung onto it, a piece fell on the spot) walks out of it and never deeper: it moves with
 * the widest body that fits where it stands, so a push out of the way is never refused for the overlap it is pushing out of.
 */
export function stepOut(test: StepTest, from: readonly [number, number], dx: number, dz: number): [number, number] {
  const radius = CLEAR_SHARES.map((share) => PLAYER_RADIUS * share).find((r) => !test.blocked(from[0], from[1], r)) ?? null
  const free = (x: number, z: number): boolean => (radius === null ? !test.outside(x, z) : !test.blocked(x, z, radius))
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (PLAYER_RADIUS / 3)))
  let x = from[0]
  let z = from[1]
  for (let i = 0; i < steps; i++) {
    if (free(x + dx / steps, z)) x += dx / steps
    if (free(x, z + dz / steps)) z += dz / steps
  }
  return [x, z]
}

