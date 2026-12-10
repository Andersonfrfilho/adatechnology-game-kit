/**
 * What a body can climb, from its own measures: one rule for every piece, never a list of pieces. A body jumps, takes an edge with its hands and pulls itself up
 * onto it; it cannot when the edge is higher than its jump and its arms reach, when there is no edge (a smooth face with no top within reach), when there is no
 * room on top for the body, when what it hangs on is too light or too weak to bear it (it tips or breaks instead), or when the piece itself says no.
 */
import type { Vec3 } from '@adatechnology/game-contracts'

import { PLAYER_MASS_KG } from './physics-controller'
import { WALKER_JUMP_SPEED } from './walker'

const GRAVITY = 9.81

export interface ClimbBody {
  /** Standing height (m). */
  readonly height: number
  /** How high over the feet the hands take hold, standing with the arms up (m): about 1.25 times the height of an adult. */
  readonly reach: number
  /** How high the feet leave the floor in a jump (m): the walker's jump, `WALKER_JUMP_SPEED`^2 / 2g. */
  readonly jumpRise: number
  readonly radius: number
  /** The body crouched on top, the least it needs over the top it lands on (m). */
  readonly crouchedHeight: number
  readonly massKg: number
  /** Hanging from an edge, how far out of the face the body's weight is (m): the lever that tips a free piece toward the body. */
  readonly hangOut: number
  /** Up to this rise (m) the hands press on the top and the knee follows: no hanging, the weight goes down on the top. */
  readonly handsOnTopUpTo: number
  /** What is this low or lower (m) is a step, walked onto. */
  readonly stepUp: number
  /** Area (m^2) of the two hands on an edge: the body's weight over it is the stress the edge bears. */
  readonly gripArea: number
}

export const CLIMB_BODY: ClimbBody = {
  height: 1.8,
  reach: 2.25,
  jumpRise: (WALKER_JUMP_SPEED * WALKER_JUMP_SPEED) / (2 * GRAVITY),
  radius: 0.3,
  crouchedHeight: 1.2,
  massKg: PLAYER_MASS_KG,
  hangOut: 0.3,
  handsOnTopUpTo: 1.1,
  stepUp: 0.45,
  gripArea: 0.016,
}

/** The highest edge (m over the feet) the body takes: its reach with the arms up plus its jump (2.25 + 0.81 = 3.06 m for the default body). */
export const climbReachOf = (body: ClimbBody = CLIMB_BODY): number => body.reach + body.jumpRise

/** Why a climb is refused. */
export type ClimbRefusal = 'too_high' | 'no_edge' | 'no_room' | 'too_light' | 'closed'

/** What the edge belongs to, when it is a piece (a wall of the ground or the house is none: it bears anything). */
export interface LedgeSupport {
  /** The piece is held where it is (built in, fixed to the floor or the wall): it does not tip. */
  readonly fixed: boolean
  readonly massKg: number
  /** Its depth (m) along the way the body faces: the lever of its own weight about its front foot. */
  readonly depth: number
  /** What the material of the part under the hands bears (MPa, `failureMPa` of game-destruction's materials); null for one that tears or crumbles (foam, paper, leaves). */
  readonly failureMPa: number | null
  /** The piece itself says it is not climbed (`climbable: false`). */
  readonly closed: boolean
}

type Flat = readonly [number, number]

/** An edge in front of a body, as `findLedge` measures it. */
export interface Ledge {
  /** The body's feet when it was measured. */
  readonly feet: Vec3
  /** The way the body faces the edge, on the floor (unit). */
  readonly facing: Flat
  /** The middle of the edge (the front of the top) in front of the body; null when the face goes on above anything a body takes. */
  readonly edge: Vec3 | null
  /** Where the body stands once up (on the top, or past a thin wall on the other side); null when nothing there holds it. */
  readonly landing: Vec3 | null
  /** How wide the top is where the hands take it (m): a post is taken round both sides. */
  readonly width: number
  readonly support: LedgeSupport | null
}

export type ClimbVerdict = { readonly ok: true; readonly rise: number } | { readonly ok: false; readonly reason: ClimbRefusal; readonly rise: number }

/** Whether the edge's piece holds the body: a fragile material gives way under the hands, a free piece lighter than the lever of the hanging body tips. */
export function supportBears(support: LedgeSupport | null, rise: number, body: ClimbBody = CLIMB_BODY): boolean {
  if (!support) return true
  const weight = body.massKg * GRAVITY
  if ((support.failureMPa ?? 0) * 1e6 * body.gripArea < weight) return false
  if (support.fixed) return true
  const out = rise > body.handsOnTopUpTo ? body.hangOut : 0
  return support.massKg * (support.depth / 2) >= body.massKg * out
}

/** Whether the body climbs `ledge`, and why not. The checks go from what the piece says to what the body can do. Pure. */
export function climbVerdict(ledge: Ledge, body: ClimbBody = CLIMB_BODY): ClimbVerdict {
  const rise = ledge.edge ? ledge.edge[1] - ledge.feet[1] : Infinity
  if (ledge.support?.closed) return { ok: false, reason: 'closed', rise }
  if (!ledge.edge) return { ok: false, reason: 'no_edge', rise }
  if (rise > climbReachOf(body)) return { ok: false, reason: 'too_high', rise }
  if (!ledge.landing) return { ok: false, reason: 'no_room', rise }
  if (!supportBears(ledge.support, rise, body)) return { ok: false, reason: 'too_light', rise }
  return { ok: true, rise }
}

/** How long (s) a body that takes an edge it cannot bear hangs on it before it lets go: its weight for that long is the impulse the piece gets. */
export const LEDGE_HANG_SECONDS = 0.4

/** The body's weight hung on the edge for `LEDGE_HANG_SECONDS`, as an impulse (N s) at the edge: down and toward the body (it tips a free piece over its front foot). */
export function hangImpulseOf(ledge: Ledge, body: ClimbBody = CLIMB_BODY): Vec3 {
  const weight = body.massKg * GRAVITY * LEDGE_HANG_SECONDS
  const pull = weight * (body.hangOut / Math.max(0.1, body.handsOnTopUpTo))
  return [-ledge.facing[0] * pull, -weight, -ledge.facing[1] * pull]
}
