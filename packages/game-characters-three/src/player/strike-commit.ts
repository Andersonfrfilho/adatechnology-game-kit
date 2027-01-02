import type { BlowPhases, HandStrike } from '@adatechnology/game-contracts'

import type { RichRig } from '../rich/animator'
import type { Three, THREE_NS } from '../three'
import { ARM_REACH } from './arm-reach'

/**
 * The body's own ranges a blow commits a share of (specs/golpe-na-mira-design.md §2.6), radians and shares of the leg: the pelvis turns on the stance hip at most `hipTurn` (a hip's
 * internal and external rotation together, about 45 degrees), the trunk bends forward over the hips at most `lean` (the thoracolumbar flexion a standing blow uses, about 30 degrees),
 * and the hips step toward the blow at most `stepShare` of the leg's length (a lunge carries the pelvis about half a stride, a stride about a leg).
 */
export const BODY_COMMIT = { hipTurn: Math.PI / 4, lean: Math.PI / 6, stepShare: 0.5 } as const

/** Where a blow is in its clip (`BlowPhases`) and how much of the commit it carries: `turn` 0 through the windup → 1 at impact → 1 + follow-through → 0, `step` 0 → 1 at impact, held, → 0. */
export type CommitWeights = { turn: number; step: number }

const smooth = (from: number, to: number, at: number): number => {
  if (to <= from) return at >= to ? 1 : 0
  const k = Math.max(0, Math.min(1, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/**
 * The commit's weights at `time` seconds of a blow whose clip lasts `duration`: the step loads through the windup into the strike, the turn through the strike alone (the windup turns the
 * trunk the other way, and a turn that rose through it gave the clip's windup back: a bat was swung from a trunk square to the target); both peak at the impact with no speed (so the body
 * at the impact is the one the trial saw), the turn is carried on through the follow-through and everything given back through the recovery.
 */
export const commitWeightsInto = (phases: BlowPhases, duration: number, time: number, followTurn: number, out: CommitWeights): CommitWeights => {
  const rise = smooth(0, phases.impact, time)
  const back = 1 - smooth(phases.recover, duration, time)
  out.step = time <= phases.impact ? rise : back
  out.turn = time <= phases.impact ? smooth(phases.strike, phases.impact, time) : (1 + followTurn * smooth(phases.impact, phases.recover, time)) * back
  return out
}

/** The commit of one blow as the module asks it (`HandStrike`): its shares, the hips' step, the working side. */
export type StrikeCommitAsk = { readonly strike: HandStrike; readonly working: 'R' | 'L' }

export type StrikeCommit = {
  /** Turns the hips and the chest toward the working side, bends the trunk and steps the hips forward by the weights (`CommitWeights`), saving what it changes. */
  apply(ask: StrikeCommitAsk, weights: CommitWeights): void
  /** Puts back what the last `apply` changed. */
  restore(): void
  /** The most the hips step toward a blow, metres of the world: `BODY_COMMIT.stepShare` of the leg measured on the rig. */
  stepRange(): number
}

/** The procedural part of a blow's body animation (§18): what the clip's own turn and lean leave out, so the blow reaches as far as the body really can. */
export const createStrikeCommit = (THREE: Three, rig: RichRig): StrikeCommit => {
  const fig = rig.fig as unknown as THREE_NS.Object3D
  const upper = rig.upper as unknown as THREE_NS.Object3D
  const thigh = rig.legs[0]!.g as unknown as THREE_NS.Object3D
  const shin = rig.legs[0]!.kn as unknown as THREE_NS.Object3D
  const foot = (shin.children[0] as THREE_NS.Object3D | undefined) ?? shin
  const saved = { figYaw: 0, figX: 0, figZ: 0, chestYaw: 0, lean: 0, applied: false }
  const scale = new THREE.Vector3()
  const at = { hip: new THREE.Vector3(), knee: new THREE.Vector3(), ankle: new THREE.Vector3() }
  const legLength = (): number => {
    fig.updateWorldMatrix(true, true)
    thigh.getWorldPosition(at.hip)
    shin.getWorldPosition(at.knee)
    foot.getWorldPosition(at.ankle)
    return at.hip.distanceTo(at.knee) + at.knee.distanceTo(at.ankle)
  }
  return {
    apply({ strike, working }, weights) {
      const commit = strike.commit
      if (!commit || saved.applied) return
      saved.figYaw = fig.rotation.y
      saved.figX = fig.position.x
      saved.figZ = fig.position.z
      saved.chestYaw = upper.rotation.y
      saved.lean = upper.rotation.x
      saved.applied = true
      // +y brings the right shoulder forward (arm-reach `turnChest`), -y the left
      const toward = working === 'R' ? 1 : -1
      // carried on past the impact, neither turns past its own range
      fig.rotation.y += toward * Math.min(1, commit.hipTurn * weights.turn) * BODY_COMMIT.hipTurn
      upper.rotation.y += toward * Math.min(1, commit.chestTurn * weights.turn) * ARM_REACH.chestTurn
      upper.rotation.x += commit.lean * BODY_COMMIT.lean * weights.step
      // the figure's front is its +z; the step is in world metres, the figure's parent may be scaled
      const parent = fig.parent
      const perUnit = parent ? parent.getWorldScale(scale).z : 1
      fig.position.z += (strike.commitStep * weights.step) / Math.max(1e-6, perUnit)
      fig.updateMatrixWorld(true)
    },
    restore() {
      if (!saved.applied) return
      saved.applied = false
      fig.rotation.y = saved.figYaw
      fig.position.x = saved.figX
      fig.position.z = saved.figZ
      upper.rotation.y = saved.chestYaw
      upper.rotation.x = saved.lean
      fig.updateMatrixWorld(true)
    },
    stepRange: () => BODY_COMMIT.stepShare * legLength(),
  }
}
