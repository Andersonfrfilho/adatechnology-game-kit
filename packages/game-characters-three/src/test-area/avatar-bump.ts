/**
 * A person of the rooms bumped by another body (a walker, one of the dead): the kit's bump between two bodies (`skeleton.bumpOf`: the shoulder of the contact goes back, the trunk turns part after
 * part, the head looks at the other late), played over the gait. No hand goes to the chest: that is a blow (`hitBy`).
 */
import { skeleton as pure } from '@adatechnology/game-characters'

import type { MannequinAvatar } from '../avatar/mannequin-avatar'
import { createShoveLayer, twistSourceOf } from './mannequin-shove'

export type AvatarBump = {
  /** The person `self` and the `other` meet: the person plays its side of it; both reactions are returned, for whoever moves the other. `least` (0 to 1) keeps a slow bump from being too small to see. */
  meet(self: pure.BumpBody, other: pure.BumpBody, least?: number): pure.Bump
}

export const createAvatarBump = (avatar: Pick<MannequinAvatar, 'skeleton' | 'setStumble' | 'stumbling'>): AvatarBump => {
  const layer = createShoveLayer(avatar.skeleton)
  return {
    meet(self, other, least = 0) {
      const bump = pure.bumpOf(self, other)
      const { outcome, request } = bump.a
      const most = pure.BUMP_RULES.twistBelow
      const ratio = Math.min(most, Math.max(outcome.ratio, least * most))
      if (!avatar.stumbling) avatar.setStumble(twistSourceOf(pure.bumpTwistOf(request.direction, { ratio, spin: outcome.spin }), layer))
      return bump
    },
  }
}
