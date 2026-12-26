import { FLINCH, FLINCH_RULES } from './hit-flinch'
import { bodyShellOf } from './interaction/shell'
import { poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * How a body takes a hit on a shoulder or an arm (owner, 2026-12-25: "quando atirei no ombro ele subiu"): the hit shoulder is thrown back and down with the trunk turning to that side, the hurt
 * arm hangs by the body and the other hand goes to hold it. It is NOT the blow to the ribs (that one bends the trunk over the side and closes the arm of the SAME side on it, which lifts the
 * shoulder that was hit). The trunk's jerk comes up in `attack` s and peaks `1 / rate` s after the hit, as `pushFlinch` of its twist does (83 ms); the neck, the elbow and the wrist follow it late
 * (`late`); part of the turn stays while the hand holds the wound.
 * DESIGN VALUES with no source, degrees at a whole hit, under the flinch's own (`hit-flinch.ts`: 25 + 5 of twist, 12 + 10 of lean by 0.4).
 */
export const ARM_HIT = Object.freeze({
  /** Toward the hit side (the twist: the hit shoulder goes back for a round from the front). */
  twist: Object.freeze({ lumbar: 4, thoracic: 17, neck: -8 }),
  /** The trunk over the hit side, which brings that shoulder down. */
  lean: Object.freeze({ lumbar: 3, thoracic: 4 }),
  /** The hit shoulder's girdle down and back, and the upper arm thrown after it. */
  clavicle: Object.freeze({ elevation: -5, protraction: -7 }),
  armBack: 12,
  elbow: 10,
  wrist: 12,
  /** Seconds the jerk takes to come up (3 frames: whole at once it was 44% of the way in the first one), and by how long the neck, the elbow and the wrist come after the trunk. */
  attack: 0.05,
  late: Object.freeze({ neck: 0.04, elbow: 0.05, wrist: 0.075 }),
  /** Share of the turn that stays while the wound is held, and seconds it takes to settle there. */
  kept: 0.35,
  settle: 0.25,
  /** The least a round that goes across the body still throws the shoulder back. */
  leastBack: 0.35,
  /** The hurt arm hanging, degrees of its joints (the rest of them zero). */
  hang: Object.freeze({ 'shoulder.flexion': 3, 'shoulder.abduction': 0, 'shoulder.internalRotation': 8, 'elbow.flexion': 18 }),
})

const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/** How far into the jerk a body is `t` seconds after the hit, 0 to 1. */
export const armJerkOf = (t: number): number => {
  const x = Math.max(0, t) * FLINCH_RULES.rates[FLINCH.TWIST]!
  return Math.min(1, Math.max(0, t) / ARM_HIT.attack) * x * Math.exp(1 - x)
}

/** Where the other hand holds a wounded shoulder: the front of the deltoid of `side`, on the upper arm's skin, carried by that shoulder; `side` of the answer is the hand that goes there. */
export const armHurtPlaceOf = (skeleton: Skeleton, side: 'L' | 'R'): { readonly joint: string; readonly at: readonly [number, number, number]; readonly side: 'L' | 'R' } => {
  const radius = bodyShellOf(skeleton).capsules[(side === 'L' ? 0 : 1) * 4 + 2]!
  const front = radius + skeleton.measures.sections.hand.thickness / 2
  return { joint: `shoulder${side}`, at: [0, -radius, front], side: side === 'L' ? 'R' : 'L' }
}

export type ArmHitLayer = {
  /**
   * Lays the hit on the arm of `side` over `pose`, `t` seconds after it. `back`: how much the round goes from the body's front to its back (1), or the other way (-1). `held`: how much of the
   * wound is being held (0 to 1, the hand's weight): the hurt arm hangs by it. `share`: how hard, 0 to 1.
   */
  lay(pose: Float64Array, side: 'L' | 'R', t: number, back: number, held: number, share: number): void
}

export const createArmHitLayer = (skeleton: Skeleton): ArmHitLayer => {
  const add = (pose: Float64Array, joint: string, axis: string, degrees: number): void => {
    const slot = poseSlot(skeleton, joint, axis)
    if (slot >= 0) pose[slot] = pose[slot]! + degrees
  }
  return {
    lay(pose, side, t, back, held, share) {
      const toSide = side === 'L' ? 1 : -1
      const way = Math.abs(back) < ARM_HIT.leastBack ? ARM_HIT.leastBack : back
      const jerk = armJerkOf(t)
      const turnAt = (at: number, jerked: number): number => share * (jerked + (1 - jerked) * ARM_HIT.kept * held * smooth(at / ARM_HIT.settle))
      const turn = turnAt(t, jerk)
      const neck = turnAt(t - ARM_HIT.late.neck, armJerkOf(t - ARM_HIT.late.neck))
      // the hurt arm first: it hangs, then the jerk throws what hangs
      const hang = held * smooth(t / ARM_HIT.settle)
      for (const [name, degrees] of Object.entries(ARM_HIT.hang)) {
        const [joint, axis] = name.split('.') as [string, string]
        const slot = poseSlot(skeleton, `${joint}${side}`, axis)
        if (slot >= 0) pose[slot] = pose[slot]! + (degrees - pose[slot]!) * hang
      }
      for (const [joint, degrees] of Object.entries(ARM_HIT.twist)) add(pose, joint, 'twist', toSide * way * degrees * (joint === 'neck' ? neck : turn))
      for (const [joint, degrees] of Object.entries(ARM_HIT.lean)) add(pose, joint, 'lateralFlexion', toSide * degrees * turn)
      for (const [axis, degrees] of Object.entries(ARM_HIT.clavicle)) add(pose, `clavicle${side}`, axis, degrees * turn)
      add(pose, `shoulder${side}`, 'flexion', -way * ARM_HIT.armBack * jerk * share)
      add(pose, `elbow${side}`, 'flexion', ARM_HIT.elbow * armJerkOf(t - ARM_HIT.late.elbow) * share)
      add(pose, `wrist${side}`, 'flexion', ARM_HIT.wrist * armJerkOf(t - ARM_HIT.late.wrist) * share)
    },
  }
}
