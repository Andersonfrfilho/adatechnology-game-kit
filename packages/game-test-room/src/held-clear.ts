/**
 * The carried item's step kept out of the scenery: the hand that carries it never takes it into a wall, a door or a window, nor past the arena's wall. The item is a
 * kinematic body while carried (it follows the hand, the engine does not push it back), so without this it went through the wall the player stood against.
 */
import type * as THREE_NS from 'three'
import type { RayHit, Vec3 } from '@adatechnology/game-contracts'

/** Metres the swept box is kept inside the item's own box and off what stops it. */
export const HELD_SKIN = 0.01

/** The parts of the scenery a carried item never goes into: walls, pillars, beams, doors, windows, slabs, the lot's walls and gates. */
export const HELD_STOPPED_BY = /^(wall|partition|column|pillar|beam|lintel|window|door|jamb|lot_wall|gate|slab)/

/** What of the destruction world the step needs: its box sweep. */
export interface HeldSweepWorld {
  sweepBox(box: { readonly min: Vec3; readonly max: Vec3 }, direction: Vec3, distance: number, options?: { readonly ignore?: string | readonly string[]; readonly spacing?: number }): RayHit | null
}

export interface HeldStepClearParams {
  readonly world: HeldSweepWorld
  /** The carried object: its own parts never stop it. */
  readonly objectId: string
  /** The item's box where it is now, world space. */
  readonly box: { readonly min: readonly number[]; readonly max: readonly number[] }
  /** The step the hand asks of it, world space (m). */
  readonly move: Vec3
  /** Half the arena's side (m): the item's middle stays inside its wall. */
  readonly arenaLimit: number
}

/** How much of a step (0..1) is free, and the face that stops it. */
interface Sweep {
  readonly free: number
  readonly normal: Vec3 | null
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** One axis of the box drawn in by the skin; an axis thinner than that is a sliver round its middle. */
function shrunk(lo: number, hi: number): [number, number] {
  if (hi - lo > 4 * HELD_SKIN) return [lo + HELD_SKIN, hi - HELD_SKIN]
  const middle = (lo + hi) / 2
  return [middle - HELD_SKIN, middle + HELD_SKIN]
}

function sweepOf(p: HeldStepClearParams, box: { readonly min: Vec3; readonly max: Vec3 }, move: Vec3): Sweep {
  const length = Math.hypot(move[0], move[1], move[2])
  if (length < 1e-6) return { free: 1, normal: null }
  const hit = p.world.sweepBox(box, move, length + HELD_SKIN, { ignore: p.objectId, spacing: 0.05 })
  // a floor or a top under it (a hit facing up or down) does not stop the hand: only what stands up in the way does
  if (!hit || !HELD_STOPPED_BY.test(hit.part) || Math.abs(hit.normal[1]) > 0.7) return { free: 1, normal: null }
  // already against it: only a step away from it goes
  if (hit.distance <= 1e-3) return { free: dot(move, hit.normal) >= 0 ? 1 : 0, normal: hit.normal }
  return { free: Math.max(0, Math.min(1, (hit.distance - HELD_SKIN) / length)), normal: hit.normal }
}

/** The step the carried item may take of the one asked: up to the wall in its way, then along it; its middle inside the arena. */
export function heldStepClear(p: HeldStepClearParams): Vec3 {
  const [x0, x1] = shrunk(p.box.min[0]!, p.box.max[0]!)
  const [y0, y1] = shrunk(p.box.min[1]!, p.box.max[1]!)
  const [z0, z1] = shrunk(p.box.min[2]!, p.box.max[2]!)
  const box = { min: [x0, y0, z0] as Vec3, max: [x1, y1, z1] as Vec3 }
  const first = sweepOf(p, box, p.move)
  const out: Vec3 = [p.move[0] * first.free, p.move[1] * first.free, p.move[2] * first.free]
  if (first.free < 1 && first.normal) {
    const n = first.normal
    const rest: Vec3 = [p.move[0] - out[0], p.move[1] - out[1], p.move[2] - out[2]]
    const into = Math.min(0, dot(rest, n))
    const slide: Vec3 = [rest[0] - n[0] * into, rest[1] - n[1] * into, rest[2] - n[2] * into]
    const moved = { min: [x0 + out[0], y0 + out[1], z0 + out[2]] as Vec3, max: [x1 + out[0], y1 + out[1], z1 + out[2]] as Vec3 }
    if (sweepOf(p, moved, slide).free >= 1) for (let i = 0; i < 3; i++) out[i] = out[i]! + slide[i]!
  }
  const centre = [(x0 + x1) / 2, (z0 + z1) / 2] as const
  const limit = p.arenaLimit - HELD_SKIN
  out[0] = Math.max(-limit, Math.min(limit, centre[0] + out[0])) - centre[0]
  out[2] = Math.max(-limit, Math.min(limit, centre[1] + out[2])) - centre[1]
  return out
}

export interface HeldStepHost {
  readonly world: HeldSweepWorld
  /** A box the step reuses for the carried item's bounds (no allocation per frame). */
  readonly bounds: THREE_NS.Box3
  /** Half the arena's side (m). */
  readonly arenaLimit: number
}

/** The room's step of the carried item: its bounds where it is now, and the step the hand asks of it kept out of the scenery (`heldStepClear`). */
export function createHeldStep(host: HeldStepHost): (root: THREE_NS.Object3D, objectId: string, move: Vec3) => Vec3 {
  return (root, objectId, move) => {
    root.updateMatrixWorld(true)
    host.bounds.setFromObject(root)
    return heldStepClear({ world: host.world, objectId, box: { min: host.bounds.min.toArray(), max: host.bounds.max.toArray() }, move, arenaLimit: host.arenaLimit })
  }
}
