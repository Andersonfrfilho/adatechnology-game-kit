import type { Vec3 } from '@adatechnology/game-contracts'

import { createRng, sampleCone } from './rng'

/**
 * The arrows taken back from the world, by calibre (owner, 2026-12-08): each goes into the quiver on top of the others, and the next one loosed of that calibre is the last one put
 * back (the hand finds it first). A straight one flies as any round of the calibre; a bent one (`ArrowImpact.spreadDeg`) is thrown off its aim by its kink, inside a cone of that
 * half-angle. Points that came off broken shafts are kept apart (`points`): a spare point each, to head a new shaft. Deterministic from its seed.
 */
export class ArrowQuiver {
  private readonly stacks = new Map<string, number[]>()
  private readonly spare = new Map<string, number>()
  private readonly rng: () => number

  constructor(seed = 1) {
    this.rng = createRng(seed)
  }

  /** Puts an arrow of `caliberId` back on top, with the extra half-angle its kink throws it off by (0 for a straight one). */
  put(caliberId: string, spreadDeg = 0): void {
    const stack = this.stacks.get(caliberId) ?? []
    stack.push(Math.max(0, spreadDeg))
    this.stacks.set(caliberId, stack)
  }

  /** Keeps a point that came off a broken shaft. */
  putPoint(caliberId: string): void {
    this.spare.set(caliberId, (this.spare.get(caliberId) ?? 0) + 1)
  }

  /** Arrows of the calibre taken back and not loosed again. */
  count(caliberId: string): number {
    return this.stacks.get(caliberId)?.length ?? 0
  }

  /** Bent ones among them. */
  bent(caliberId: string): number {
    return this.stacks.get(caliberId)?.filter((spread) => spread > 0).length ?? 0
  }

  points(caliberId: string): number {
    return this.spare.get(caliberId) ?? 0
  }

  /**
   * An arrow of the calibre leaves the string along `direction`: the last one put back when there is one (taken out of the quiver), thrown off by its kink when it is bent.
   * Answers the direction it flies (the same one for a straight arrow or one the quiver had none of).
   */
  loose(caliberId: string, direction: Vec3): Vec3 {
    const spread = this.stacks.get(caliberId)?.pop() ?? 0
    return spread > 0 ? sampleCone(direction, spread, this.rng) : direction
  }

  clear(): void {
    this.stacks.clear()
    this.spare.clear()
  }
}
