import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createMannequinAvatar } from '../src/avatar/mannequin-avatar'
import { createMannequin } from '../src/mannequin'
import { createAvatarStruggle } from '../src/test-area/avatar-struggle'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

const DT = 1 / 60
const STILL = { speed: 0, running: false, crouch: false, down: false }

// the owner: "continua com a guarda alta" (seized by the dead just after a blow, the arm they pull stayed up at the face)
it('a body seized just after it struck has its arm where the one that pulls it has it, not up in the guard', () => {
  const body = GRID_ROW.find((entry) => entry.id === 'average_m')!
  const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
  const clips = pure.bodyAnimationsOf(skeleton)
  const avatar = createMannequinAvatar({ skeleton, mannequin: createMannequin(skeleton, { THREE }), THREE, sex: body.sex, animationOf: (id) => clips.find((clip) => clip.id === id) })
  const held = pure.biteHoldOf(skeleton, skeleton, 'forearm_side', 'R')
  let seen: readonly number[] = []
  avatar.setHeld({ apply: () => undefined, slack: (pose) => void (seen = [...pose]) })
  expect(avatar.strike('jab')).not.toBeNull()
  while (avatar.fight.state !== 'guard') avatar.update(DT, STILL)
  createAvatarStruggle(avatar, { pose: held.victim, side: 'R' })
  for (let n = 0; n < 40; n++) avatar.update(DT, STILL)
  expect(avatar.fight.state).toBe('guard')
  for (const [joint, axis] of [['shoulderR', 'flexion'], ['shoulderR', 'abduction'], ['elbowR', 'flexion']] as const) {
    const slot = pure.poseSlot(skeleton, joint, axis)
    expect(Math.abs(seen[slot]! - held.victim[slot]!)).toBeLessThan(6)
  }
  avatar.dispose()
})
