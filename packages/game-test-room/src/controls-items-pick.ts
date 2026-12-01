/**
 * The choices the room makes when an object's use asks for an item (`ItemControlsHost.itemAt`): which catalogue id an item of the room answers to, which of the
 * items in reach is offered, whether a vessel already holds things, and the foam on the body as the avatar draws it. Pure, so they are tested without a room.
 */
import type { Vec3 } from '@adatechnology/game-contracts'

/**
 * The catalogue id among `ids` an item answers to: its own goods catalogue id (`TestableItem.catalogId`, `cup` for the items module's `item_cup`), else its room id
 * as it is. Never guessed from the end of a name: `coffee_cup` and `target_steel_plate` are other items, not a `cup` or a `plate`.
 */
export function matchItemId(catalogId: string, ids: readonly string[]): string | undefined {
  return ids.find((id) => catalogId === id)
}

/** The goods catalogue id of a room item: what its module says it stands for, else its own id. */
export const catalogIdOf = (roomId: string, item?: { readonly catalogId?: string }): string => item?.catalogId ?? roomId

/** One item a use could be lent. */
export interface ReachCandidate {
  readonly where: 'hand' | 'reach'
  readonly dirt: number
  /** Metres from the player's eye. */
  readonly distance: number
}

const WHERE_RANK = { hand: 0, reach: 1 } as const

/** The candidate offered: the hand first; at the same place a clean one before a dirty one (the clean cup on the counter, not the dirty one in the basin); then the nearest. */
export function pickReached<TCandidate extends ReachCandidate>(candidates: readonly TCandidate[]): TCandidate | undefined {
  let best: TCandidate | undefined
  for (const candidate of candidates) if (!best || reachedBefore(candidate, best)) best = candidate
  return best
}

const reachedBefore = (a: ReachCandidate, b: ReachCandidate): boolean => {
  if (WHERE_RANK[a.where] !== WHERE_RANK[b.where]) return WHERE_RANK[a.where] < WHERE_RANK[b.where]
  const aClean = a.dirt <= 0
  if (aClean !== b.dirt <= 0) return aClean
  return a.distance < b.distance
}

/** A box, world metres. */
export interface WorldBox {
  readonly min: Vec3
  readonly max: Vec3
}

/** Metres a thing must be inside a vessel's walls to count as standing in it (a toothbrush in a mug), not touching it from outside. */
const INSIDE_MARGIN = 0.001

/** Whether one of `points` (where drawn things stand) lies inside the vessel's `box`: a mug with a toothbrush in it is not a cup to drink from. */
export function holdsThings(box: WorldBox, points: readonly Vec3[]): boolean {
  return points.some((point) => point.every((value, axis) => value > (box.min[axis] ?? 0) + INSIDE_MARGIN && value < (box.max[axis] ?? 0) - INSIDE_MARGIN))
}

/** A part of the body foam is scrubbed onto (`ItemControlsHost.lather`). */
export type BodySurface = 'hands' | 'hair' | 'body' | 'mouth'

export const BODY_SURFACES: readonly BodySurface[] = ['hands', 'hair', 'body', 'mouth']

export const isBodySurface = (target: string): target is BodySurface => (BODY_SURFACES as readonly string[]).includes(target)

/** The foam on the body, by the regions the avatar draws it on (0 none to 1 covered): `body` foam covers the torso and the arms. */
export interface BodyFoam {
  readonly hands: number
  readonly hair: number
  readonly mouth: number
  readonly torso: number
  readonly arms: number
}

/** The body foam by region, from the foam on each surface. */
export function bodyFoamOf(foam: (surface: BodySurface) => number): BodyFoam {
  const body = foam('body')
  return { hands: foam('hands'), hair: foam('hair'), mouth: foam('mouth'), torso: body, arms: body }
}
