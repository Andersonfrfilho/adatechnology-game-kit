// A body on a ladder (`AvatarUpdate.climb`): the arms up before the body to the rails, one leg lifted to the next rung while the other stands, the legs taking turns
// rung by rung.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createPlayerAvatar } from '../src'
import type { PlayerAvatar } from '../src'

const world = (object: THREE.Object3D): THREE.Vector3 => object.getWorldPosition(new THREE.Vector3())
const hands = (avatar: PlayerAvatar): THREE.Vector3[] => {
  avatar.root.updateMatrixWorld(true)
  return (['R', 'L'] as const).map((side) => world(avatar.hand(side)))
}
/** The height of each knee joint: a lifted leg brings its knee up. */
const knees = (avatar: PlayerAvatar): number[] => {
  avatar.root.updateMatrixWorld(true)
  return avatar.rig.legs.map((leg) => world(leg.kn as unknown as THREE.Object3D).y)
}
const settle = (avatar: PlayerAvatar, state: Parameters<PlayerAvatar['update']>[1], seconds = 1): void => {
  for (let i = 0; i < seconds * 60; i++) avatar.update(1 / 60, state)
}

describe('a body climbing a ladder', () => {
  it('raises both hands before the body, over the shoulders', () => {
    const avatar = createPlayerAvatar(THREE)
    settle(avatar, {})
    const [restR, restL] = hands(avatar)
    settle(avatar, { climb: { stride: 0.5, progress: 0.5 } })
    const [right, left] = hands(avatar)
    for (const [hand, rest] of [[right!, restR!], [left!, restL!]] as const) {
      expect(hand.y).toBeGreaterThan(rest.y + 0.5)
      expect(hand.z).toBeGreaterThan(rest.z + 0.1)
    }
  })

  it('lifts one leg, then the other, rung after rung', () => {
    const avatar = createPlayerAvatar(THREE)
    settle(avatar, { climb: { stride: 0.5, progress: 0.5 } })
    const [firstA, firstB] = knees(avatar)
    settle(avatar, { climb: { stride: 1.5, progress: 0.5 } })
    const [nextA, nextB] = knees(avatar)
    // one knee is well over the other, and on the next rung it is the other one
    expect(Math.abs(firstA! - firstB!)).toBeGreaterThan(0.15)
    expect(Math.abs(nextA! - nextB!)).toBeGreaterThan(0.15)
    expect(Math.sign(firstA! - firstB!)).toBe(-Math.sign(nextA! - nextB!))
  })

  it('keeps the eyes back from the ladder: the trunk leans out over the feet, so the hands on the rails before it are in the view', () => {
    const avatar = createPlayerAvatar(THREE)
    settle(avatar, { climb: { stride: 0.5, progress: 0.5 } })
    avatar.root.updateMatrixWorld(true)
    // the feet stand 0.3 m behind the rails (`LADDER_CLIMB_DEFAULTS.standOff` of game-player): eyes further out than 0.1 m are within 0.2 m of them, over the hands
    expect(avatar.eye().z).toBeLessThan(0.1)
  })
})
