import { skeleton as pure } from '@adatechnology/game-characters'

import type { AvatarDownSource, AvatarPostureSource } from '../avatar/mannequin-avatar'
import { stepGroundKicked } from './mannequin-ground-kick'
import type { GroundKicked } from './mannequin-ground-kick'

/**
 * The player's body struck on the floor or as it gets up: the reaction of any body of the room (`GroundKicked`) laid over the pose of whatever has it down (its fall and rise, or its own keys: `ProneDriver`), the
 * pelvis where that pose has it, so the limbs drawn in do not drag the rest after them.
 */
export const createPlayerFloor = (options: { readonly skeleton: () => pure.Skeleton | null; /** Moves the player's place over the floor (world metres): the push of a kick. */ readonly moveBy: (dx: number, dz: number) => void }) => {
  let kicked: GroundKicked | null = null
  let made: { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton } | null = null
  const sources = new WeakMap<AvatarDownSource, AvatarPostureSource>()
  const push = { x: 0, z: 0 }
  const lay = (pose: Float64Array, laid: NonNullable<ReturnType<AvatarDownSource>>, blow: GroundKicked): ReturnType<AvatarDownSource> => {
    const skeleton = options.skeleton()
    if (!skeleton) return laid
    if (made?.skeleton !== skeleton) made = { skeleton, posed: pure.createPosedSkeleton(skeleton) }
    const { posed } = made
    const { volume } = pure.ground.groundOf(skeleton)
    const pelvis = skeleton.index.get('pelvis')! * 3
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(volume, laid.animation, laid.t, posed)
    laid.placed?.(posed)
    const [x, z] = [posed.position[pelvis]!, posed.position[pelvis + 2]!]
    pure.layGroundKickReaction(skeleton, pose, blow.region, blow.side, pure.groundKickReactionWeightOf(blow.t), blow.prone)
    return {
      ...laid,
      placed(drawn) {
        laid.placed?.(drawn)
        pure.ground.shiftBody(volume, drawn, x - drawn.position[pelvis]!, z - drawn.position[pelvis + 2]!)
      },
    }
  }
  return {
    get kicked() {
      return kicked
    },
    /** A blow taken on the floor; one still showing goes on from as far as the last has the body. */
    strike(blow: GroundKicked): void {
      const left = kicked ? pure.groundKickReactionWeightOf(kicked.t) : 0
      kicked = left > 0 ? { ...blow, t: left * pure.GROUND_KICK.rise, held: true } : blow
    },
    reset(): void {
      kicked = null
    },
    /** `source` with the reaction over it (the same one for the same source). */
    over(source: AvatarPostureSource): AvatarPostureSource {
      let laid = sources.get(source)
      if (!laid) {
        const struck: AvatarDownSource = (pose, dt) => {
          const down = source(pose, dt)
          if (!kicked || !down) {
            kicked = null
            return down
          }
          push.x = push.z = 0
          const blow = kicked
          if (!stepGroundKicked(blow, push, dt)) kicked = null
          if (push.x !== 0 || push.z !== 0) options.moveBy(push.x, push.z)
          return lay(pose, down, blow)
        }
        sources.set(source, (laid = Object.assign(struck, source.byChoice ? { byChoice: true } : {})))
      }
      return laid
    },
  }
}
