import { skeleton as pure } from '@adatechnology/game-characters'

import type { AvatarStumbleSource } from './mannequin-avatar'
import { legSlotsOf } from './mannequin-fight'
import type { StepClip, StepPlanId } from './mannequin-npc'

/**
 * The shove in the play mode (owner, 2026-12-20: "uma tecla nova de empurrar e a queda por empurrão"): the player pushes the body in front of it with both hands (Shift + left click), the bodies of
 * a fight push each other apart when they are pressed together, and each one that takes a push stumbles in real steps, stands firm or falls (`pure.shoveOutcomeOf`: the SDK decides by the push's
 * energy, how the body stands, the way it is pushed and how tired it is). This file holds what the area adds to the SDK: the reach of the player's two hands, the balance a body brings (read off
 * what it is doing), the layer that opens the arms and sets the trunk back over the steps' legs, and the stumble of the player's own body. No three.js, no state of the mode: the mode's closures
 * call these.
 */

/** How far the player's two palms reach (metres, place to place of the two bodies: an arm's length and the two bodies' depth), and the cone it pushes within (degrees, each side of its front). Declared. */
export const SHOVE_REACH = 1.05
export const SHOVE_CONE = 40
/** The impulse a push of the player gives (N s: `pure.SHOVE_NPC.impulse`), less as it tires: `SHOVE_TIRED_LOSS` of it gone at no stamina (chosen). */
export const SHOVE_TIRED_LOSS = 0.4
/** Seconds the plan of a stumble is asked for ahead and the longest a body waits for its steps' clip before it stumbles without them (declared: the clip is solved off the frame, a few samples a frame). */
export const SHOVE_CLIP_WAIT = 0.35
/** The samples of a step clip a body that waits for its stumble solves in a frame (a sample is a millisecond or a few once the solver is warm). */
export const SHOVE_CLIP_SAMPLES = 16
/** The steps a stumble may take, and the ways (sectors) the clips are asked for ahead: straight back and to each side, the ones a shove from the front makes. */
export const SHOVE_COUNTS: readonly number[] = [1, 2, 3]
export const SHOVE_SECTORS_AHEAD: readonly number[] = [4, 2, 6]

/** The id of the clip of the steps of a stumble toward `sector` with `count` steps (the `stance:` ids are given their plan with them: `StepClips.want`). */
export const shovePlanIdOf = (sector: number, count: number): StepPlanId => `stance:shove:${sector}:${count}`
/** The plan of a stumble the SDK makes for a way and a count: the way of its sector, an outcome that takes `count` steps. */
export const shovePlanOf = (sector: number, count: number): pure.Stepping => pure.shoveSectorPlanOf(sector, count)

/** A world way (unit, x and z of the floor) in the frame of a body facing `yaw`: x its left, z its front (the SDK's `direction`). */
export const wayInFrame = (way: readonly [number, number], yaw: number): readonly [number, number] => {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [way[0] * c - way[1] * s, way[0] * s + way[1] * c]
}

/** What a body shows of how it stands when it is shoved. */
export type ShoveStance = { readonly guarding: boolean; readonly onOneLeg: boolean; readonly turnedAway: boolean; readonly tiredness: number }
/** The balance the SDK reads from it: braced in guard, on one leg (kicking or checking), turned away from the one who pushes, else at ease. */
export const shoveBalanceOf = (stance: ShoveStance): pure.ShoveBalance => ({
  base: stance.onOneLeg ? 'one-leg' : stance.turnedAway ? 'turned' : stance.guarding ? 'guard' : 'standing',
  tiredness: stance.tiredness,
})

/** The impulse of a push (N s) by who throws it, the thrower's breath (0 spent to 1 fresh) taking `SHOVE_TIRED_LOSS` off it at the least. */
export const shoveImpulseOf = (who: 'player' | 'fighter' | 'untrained', fresh: number): number => pure.SHOVE_NPC.impulse[who] * (1 - SHOVE_TIRED_LOSS * (1 - Math.min(1, Math.max(0, fresh))))

/** A body's stumble as it plays: seconds in, what the SDK made (null: it stands firm), and the clip of its steps while it is waited for. */
export type Shoved = {
  t: number
  readonly recovery: pure.ShoveRecovery | null
  readonly outcome: pure.ShoveOutcome
  /** The clip the steps play, asked for: started once it is solved (`started`), or given up after `SHOVE_CLIP_WAIT` s. */
  readonly clip: { readonly id: StepPlanId; readonly plan: pure.Stepping } | null
  started: boolean
  /** A bump's jolt of the trunk (`pure.bumpTwistOf`: no steps, the body stands where it is), played over its length instead of the sway. */
  readonly twist?: pure.BumpTwist
}

/**
 * The layer a stumble lays over a body's own pose (`pure.shoveLayerWeightAt`): the arms open for balance and the trunk goes back (or forward) by the weight of the moment, the legs left to the
 * steps' clip. Built for a skeleton: the angles are turned into a pose once (the base names move both sides together).
 */
export type ShoveLayer = {
  /** Lays the recovery's arms and trunk, `seconds` after the push, over `pose` (the root left alone). */
  lay(pose: Float64Array, recovery: pure.ShoveRecovery, seconds: number): void
  /** Lays a bump's jolt (`pure.bumpTwistOf`: the pelvis, the trunk and the arms turning one after the other, the head late), `seconds` after the contact, over `pose`. */
  jolt(pose: Float64Array, twist: pure.BumpTwist, seconds: number): void
  /** Lays the sway of a body that stands firm, `seconds` after the push. */
  sway(pose: Float64Array, seconds: number): void
}
export const createShoveLayer = (skeleton: pure.Skeleton): ShoveLayer => {
  const cache = new Map<string, Float64Array>()
  const poseOf = (angles: Readonly<Record<string, number>>): Float64Array => {
    const key = JSON.stringify(angles)
    let pose = cache.get(key)
    if (!pose) cache.set(key, (pose = pure.ground.declaredPose(skeleton, angles)))
    return pose
  }
  const add = (pose: Float64Array, angles: Readonly<Record<string, number>>, weight: number): void => {
    if (weight <= 0.001) return
    const layer = poseOf(angles)
    for (let k = 3; k < pose.length; k++) if (layer[k] !== 0) pose[k] = pose[k]! + layer[k]! * weight
  }
  return {
    lay(pose, recovery, seconds) {
      const weight = pure.shoveLayerWeightAt(recovery, seconds)
      add(pose, recovery.arms, weight)
      add(pose, recovery.trunk, weight)
    },
    sway(pose, seconds) {
      const sway = pure.shoveResistAt(seconds)
      add(pose, sway.angles, sway.weight)
    },
    jolt(pose, twist, seconds) {
      // part after part up the body, the head last (`bumpTwistLayersAt`)
      for (const layer of pure.bumpTwistLayersAt(twist, seconds)) add(pose, layer.angles, layer.weight)
    },
  }
}

/** A push on the player from outside the area's bodies (`MannequinPlay.pushPlayer`): the way it is thrown (world x, z), the energy, the cause and, for a bump, the turn, the base and the give `pure.bumpOf` read. */
export type PlayerPush = {
  readonly away: readonly [number, number]
  readonly energy: number
  readonly cause: 'shove' | 'bump'
  readonly spin?: number
  readonly balance?: pure.ShoveBalance
  readonly give?: number
  /**
   * What the flow made of a bump on the player (`PedestrianBump`'s `outcome.kind`). Read for one thing only: a pressed crowd's fall (game-crowd's `packed`: a stumble with a body against it the way
   * it is thrown has nowhere to go) is the flow's alone, and the room's own read of the same push is a stumble (`pressedOutcomeOf`).
   */
  readonly flowKind?: pure.BumpKind
  /** Told how long the player's stumble lasts (seconds), when the push makes it stumble. */
  readonly took?: (seconds: number) => void
}

/**
 * The player's stumble of a bump the flow read as a fall (a pressed crowd, `PlayerPush.flowKind`) is that fall, as a walker's is (owner, 2026-12-21: "meu personagem correndo e trombando não está
 * caindo, mas os outros sim"), unless its own stance says more than the flow read (`stance`: a guard up, a kick on one leg).
 */
export const pressedOutcomeOf = (outcome: pure.ShoveOutcome, push: PlayerPush, stance: boolean): pure.ShoveOutcome =>
  push.cause === 'bump' && push.flowKind === 'fall' && outcome.kind === 'stagger' && !stance ? { ...outcome, kind: 'fall', steps: 0 } : outcome

/** The player's jolt of a bump as the avatar plays it (`MannequinAvatar.setStumble`): the layer's jolt over the gait as it is (the legs walk on), done at the jolt's end. */
export const twistSourceOf = (twist: pure.BumpTwist, layer: ShoveLayer): AvatarStumbleSource => {
  let t = 0
  return (pose, dt) => {
    t += dt
    layer.jolt(pose, twist, t)
    return { done: t >= twist.seconds }
  }
}

/**
 * The player's stumble as the avatar plays it (`MannequinAvatar.setStumble`): the legs of the steps' clip at its own clock laid over the gait's legs, the arms and the trunk of the layer, the legs
 * eased in over `blendIn` and out over `blendOut` seconds (the first and the last samples of the clip are the standing legs it starts and ends on, so the ease is not seen). Ends once the
 * recovery is over.
 */
export const stumbleSourceOf = (skeleton: pure.Skeleton, clip: StepClip, recovery: pure.ShoveRecovery, layer: ShoveLayer, blendIn = 0.1, blendOut = 0.25): AvatarStumbleSource => {
  let t = 0
  const legs = pure.createPose(skeleton)
  const mask = legSlotsOf(skeleton)
  return (pose, dt) => {
    t += dt
    pure.samplePose(clip.compiled, Math.min(t, clip.plan.duration - 1e-6), legs)
    const weight = Math.min(1, t / blendIn) * Math.min(1, Math.max(0, (recovery.end - t) / blendOut))
    for (let k = 3; k < pose.length; k++) if (mask[k]) pose[k] = pose[k]! + (legs[k]! - pose[k]!) * weight
    layer.lay(pose, recovery, t)
    return { done: t >= recovery.end }
  }
}
