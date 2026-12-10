/**
 * The tool the module lends to the hands (`ModuleHost.setHandTargets`) and where the drawn hands really ended (`HandSeat`): an arm stops where a person's does and a strike's clip may
 * carry a hand off the tool, so the room tells the module where the hand is and the tool rigid in it goes with it; the hands are then drawn again on the tool where it now is.
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandSeat, HandTargetSource, HandTargets, HeldTool } from '@adatechnology/game-contracts'

import type { RoomFirstPersonArms } from './types'

export type LentHands = {
  /** The module's targets, or null while it lends none. */
  readonly source: HandTargetSource | null
  /** `ModuleHost.setHandTargets`: lends the source (and the seat and the held tool) until the returned function is called. */
  lend(source: HandTargetSource | null, seat?: HandSeat, held?: HeldTool): () => void
  /** The tool a hand holds as drawn (`HeldTool`), a three.js `Object3D`; null while the module lends none. */
  tool(hand: Parameters<HeldTool>[0]): unknown
  /** Tells the module where the hands ended and answers its targets read again when the tool moved; undefined when it did not or lends no seat (nothing to read again). */
  reseat(reached: Parameters<HandSeat>[0]): HandTargets | null | undefined
  /** The hand the first-person arms draw now, in world space and in the frame of `HandPose` (the same object each call); null for arms that do not say. */
  drawnHand(arms: RoomFirstPersonArms | null, side: 'R' | 'L'): HandPose | null
}

export const createLentHands = (THREE: typeof THREE_NS): LentHands => {
  let source: HandTargetSource | null = null
  let seat: HandSeat | null = null
  let held: HeldTool | null = null
  const at = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  // read every frame: one pose per hand, written in place
  const drawn: Record<'R' | 'L', HandPose> = { R: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }, L: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } }
  return {
    get source() {
      return source
    },
    lend(next, nextSeat, nextHeld) {
      source = next
      seat = next ? (nextSeat ?? null) : null
      held = next ? (nextHeld ?? null) : null
      return () => {
        if (source !== next) return
        source = null
        seat = null
        held = null
      }
    },
    tool: (hand) => (held ? held(hand) : null),
    reseat(reached) {
      if (!seat || !source || !seat(reached)) return undefined
      return source()
    },
    drawnHand(arms, side) {
      const pose = arms?.handPose?.(side)
      if (!pose || !arms) return null
      arms.root.updateWorldMatrix(true, false)
      at.copy(pose.position).applyMatrix4(arms.root.matrixWorld)
      arms.root.getWorldQuaternion(turn).multiply(pose.quaternion)
      const out = drawn[side]
      at.toArray(out.position)
      turn.toArray(out.quaternion)
      return out
    },
  }
}
