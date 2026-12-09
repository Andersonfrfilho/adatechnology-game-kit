/**
 * The things in the hands ride the hands as drawn (the arm may not take a hand where the carry or a use's pose asks), and the fingers of the hand that drew them (`by`: the body
 * or the first-person arms) close on them: the working hand's thing, the other hand's thing, and the tool the module lends (`HeldTool`).
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'

import type { RoomAvatar } from './avatar'
import { seatInReachedHand } from './hand-item-use'
import type { HeldHands } from './held-hands'
import type { OffHand } from './held-items'
import type { RoomFirstPersonArms } from './types'
import type { UseHands } from './use-hands'

/** What closes its fingers on a thing: the body or the first-person arms. */
export type Grasper = Pick<RoomAvatar, 'grasp'> | RoomFirstPersonArms

export type HandGraspDeps = {
  readonly THREE: typeof THREE_NS
  /** The root of the thing the working hand holds, or null. */
  readonly heldRoot: () => THREE_NS.Object3D | null
  /** Where the hold takes the thing from its root, in its own frame. */
  readonly heldLocal: THREE_NS.Vector3
  readonly heldHands: Pick<HeldHands, 'grip' | 'item' | 'seatHand' | 'hand'>
  readonly useHands: Pick<UseHands<never>, 'work' | 'inView'>
  readonly offHand: Pick<OffHand, 'seat' | 'hand' | 'piece'>
  /** A twist of the held thing going on: it is turned by the stroke, not seated. */
  readonly twisting: () => boolean
  /** The targets of the frame (`lastHand.targets`) and whether a push holds the hands. */
  readonly targets: () => HandTargets | null
  readonly pushing: () => boolean
  /** The tool the module lends to a hand (`LentHands.tool`). */
  readonly lentTool: (side: 'R' | 'L') => unknown
  /** What a gesture's hand holds now (an arrow being taken back: `GestureHands.held`): that hand's fingers close on it, not on the tool. */
  readonly gestureHeld: () => { readonly hand: 'R' | 'L'; readonly thing: unknown } | null
  /** Where `by` draws a hand (world, `HandPose`), and what a gesture's hand holds put on that hand as drawn (`GestureHands.drawn`): the arm may stop short of the gesture's target. */
  readonly drawnHand: (by: Grasper, side: 'R' | 'L') => HandPose | null
  readonly gestureDrawn: (side: 'R' | 'L', pose: HandPose | null) => void
}

export function createHandGrasp(deps: HandGraspDeps) {
  const { heldRoot, heldLocal, heldHands, useHands, offHand } = deps
  const keptLocal = new deps.THREE.Vector3()
  return {
    /** The working hand's thing (carried or used) in its grip on the hand as drawn; both hands' fingers for a thing held by its two edges. */
    seatUsed(reached: HandPose | null, by: Grasper | null): void {
      const root = heldRoot()
      if (!reached || !root || !heldHands.grip || deps.twisting()) return
      const using = useHands.work() !== null
      if (using ? !useHands.inView() : !heldHands.item) return
      seatInReachedHand(root, keptLocal.copy(heldLocal).multiplyScalar(useHands.work()?.kept ?? 1), reached, heldHands.grip)
      for (const side of ['R', 'L'] as const) if (side === heldHands.seatHand || heldHands.hand === 'both' || (useHands.work()?.byEdges && heldHands.seatHand)) by?.grasp?.(side, root)
    },
    /** The fingers of each hand the module's targets put on its tool close on it as drawn: the thumb of a pistol's grip stops on the frame instead of going through it. */
    graspLent(by: Grasper): void {
      const targets = deps.targets()
      if (!targets || deps.pushing() || heldRoot()) return
      const taken = deps.gestureHeld()
      // the thing the gesture's hand holds onto that hand as drawn first, then its fingers close on it there
      if (taken) deps.gestureDrawn(taken.hand, deps.drawnHand(by, taken.hand))
      for (const side of ['R', 'L'] as const) {
        const tool = taken?.hand === side ? taken.thing : targets[side] ? deps.lentTool(side) : null
        if (tool) by.grasp?.(side, tool as THREE_NS.Object3D)
      }
    },
    /** The other hand's thing on that hand as drawn. */
    seatOff(reached: HandPose | null | undefined, by: Grasper | null): void {
      if (!reached) return
      offHand.seat(reached)
      if (offHand.hand) by?.grasp?.(offHand.hand, offHand.piece?.root ?? null)
    },
  }
}
