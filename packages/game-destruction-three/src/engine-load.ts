/**
 * The load resting on a piece: what it touches that lies over it, and what lies on those in turn (a wardrobe fallen on a chair, the books that were on the wardrobe).
 * A piece rests on another when its bottom is above the lower one's bottom by `RESTING_RISE` of the lower one's height and its middle is above the lower one's middle:
 * a fridge standing beside the chair touches it but stands on the floor, not on it.
 */
import type { BodyId } from '@adatechnology/game-physics'

/** How far up the lower piece (share of its height) the bottom of what rests on it is at least. */
export const RESTING_RISE = 0.25

/** The heights of a piece as it lies now (world metres): its lowest point, its middle and its highest point. */
export type PieceSpan = { readonly low: number; readonly mid: number; readonly high: number }

export type RestingLoadParams<TPiece extends { readonly mass: number }> = {
  /** The bodies a body touches now, resting contact included (`PhysicsWorld.contactBodies`). */
  readonly touching: (id: BodyId, out: BodyId[]) => number
  /** The piece a body is, undefined for a fixed body or someone else's. */
  readonly pieceOf: (id: BodyId) => TPiece | undefined
  /** The body of a piece, undefined while it has none. */
  readonly bodyOf: (piece: TPiece) => BodyId | undefined
  readonly spanOf: (piece: TPiece) => PieceSpan
  /** The piece whose load is asked for. */
  readonly piece: TPiece
}

export type RestingLoad<TPiece> = {
  /** Kilograms resting on the piece, all the stack above it. */
  readonly kg: number
  /** What rests on it, nearest first. */
  readonly pieces: readonly TPiece[]
}

/** Whether `upper` lies on `lower`: its bottom over the lower part of `lower` and its middle over the middle of `lower`. */
export const restsOver = (upper: PieceSpan, lower: PieceSpan): boolean => upper.low >= lower.low + RESTING_RISE * (lower.high - lower.low) && upper.mid > lower.mid

/** The stack resting on `params.piece`, walked through the bodies each one touches. */
export function restingLoad<TPiece extends { readonly mass: number }>(params: RestingLoadParams<TPiece>): RestingLoad<TPiece> {
  const seen = new Set<TPiece>([params.piece])
  const pieces: TPiece[] = []
  const queue: TPiece[] = [params.piece]
  const touched: BodyId[] = []
  let kg = 0
  for (let at = 0; at < queue.length; at++) {
    const lower = queue[at]!
    const body = params.bodyOf(lower)
    if (body === undefined) continue
    const lowerSpan = params.spanOf(lower)
    params.touching(body, touched)
    for (const id of touched) {
      const upper = params.pieceOf(id)
      if (!upper || seen.has(upper) || !restsOver(params.spanOf(upper), lowerSpan)) continue
      seen.add(upper)
      pieces.push(upper)
      queue.push(upper)
      kg += upper.mass
    }
  }
  return { kg, pieces }
}
