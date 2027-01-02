/**
 * A person hidden behind a low wall (`pure.coverPoseOf`): laid over whatever the body does (`MannequinAvatar.setAction`), it goes down on a knee under the top of the wall, breathes there and
 * looks along it to one side and the other; `rise` lets it up over the wall for as long as it is asked (to look, to aim), and down again.
 */
import { skeleton as pure } from '@adatechnology/game-characters'

import type { MannequinAvatar } from '../avatar/mannequin-avatar'

/** Seconds down under the wall and up over it: it goes down faster than it dares to come up. Design values, no source. */
export const COVER_SECONDS = { down: 0.32, up: 0.4 } as const
const BREATH_SECONDS = 2.6
const LOOK_SECONDS = 5.3
const BREATH = { 'thoracic.flexion': -2.5, 'clavicleL.elevation': 3, 'clavicleR.elevation': 3 }
const LOOK = { 'neck.twist': 20, 'head.twist': 9, 'thoracic.twist': 4 }

export type AvatarCover = {
  /** How far from the body's place its shoulder at the wall is: how near the wall it can be (metres). */
  readonly aside: number
  /** How far down it is: 0 as the walk has it, 1 hidden. */
  readonly share: number
  /** Up over the wall (true), or under it. */
  rise(isUp: boolean): void
  /** It leaves the wall: back to what the body does. */
  end(): void
}

export const createAvatarCover = (avatar: Pick<MannequinAvatar, 'root' | 'skeleton' | 'setAction'>, wall: { readonly height: number; readonly side: 'L' | 'R'; readonly away: readonly [x: number, z: number] }): AvatarCover => {
  const { pose: hidden, aside } = pure.coverPoseOf(avatar.skeleton, wall.height, wall.side)
  const [breath, look] = [BREATH, LOOK].map((angles) => pure.ground.declaredPose(avatar.skeleton, angles)) as [Float64Array, Float64Array]
  // side on to the wall whatever the view looks at, and round to it as it comes up
  const [awayX, awayZ] = wall.away
  const along = wall.side === 'L' ? Math.atan2(awayZ, -awayX) : Math.atan2(-awayZ, awayX)
  let seconds = 0
  let share = 0
  let isUp = false
  let isOver = false
  avatar.setAction((pose, dt) => {
    seconds += dt
    share = isUp || isOver ? Math.max(0, share - dt / COVER_SECONDS.up) : Math.min(1, share + dt / COVER_SECONDS.down)
    if (isOver && share === 0) avatar.setAction(null)
    const air = 0.5 - 0.5 * Math.cos((seconds / BREATH_SECONDS) * Math.PI * 2)
    // a look to a side, held, and to the other
    const way = Math.tanh(2.2 * Math.sin((seconds / LOOK_SECONDS) * Math.PI * 2))
    for (let k = 0; k < pose.length; k++) pose[k] = hidden[k]! + breath[k]! * air + look[k]! * way
    const weight = share * share * (3 - 2 * share)
    const turn = along - avatar.root.rotation.y
    avatar.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * weight
    return { weight, lids: 0, takesArms: !isUp && !isOver }
  })
  return {
    aside,
    get share() { return share },
    rise: (next) => void (isUp = next),
    end: () => void (isOver = true),
  }
}
