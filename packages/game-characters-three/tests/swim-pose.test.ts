// A body in the water (`AvatarUpdate.swim`): face down at a crawl with the eyes where they stand, the arms going over the head in turn; upright and sculling when it
// floats still.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createPlayerAvatar, toRoomAvatar } from '../src'
import type { PlayerAvatar } from '../src'

const world = (object: THREE.Object3D): THREE.Vector3 => object.getWorldPosition(new THREE.Vector3())
const settle = (avatar: PlayerAvatar, state: Parameters<PlayerAvatar['update']>[1], seconds = 1): void => {
  for (let i = 0; i < seconds * 60; i++) avatar.update(1 / 60, state)
}
const feetOf = (avatar: PlayerAvatar): THREE.Vector3 => {
  avatar.root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  for (const leg of avatar.rig.legs) box.expandByPoint(world(leg.kn as unknown as THREE.Object3D))
  return box.getCenter(new THREE.Vector3())
}

describe('a body swimming', () => {
  it('at a crawl it lies face down in the water: the knees come up from under it to behind it, and the eyes stay where a standing body has them', () => {
    const avatar = createPlayerAvatar(THREE)
    settle(avatar, {})
    const standingEye = avatar.eye().clone()
    const standingKnees = feetOf(avatar)
    settle(avatar, { swim: { stroke: 0.3, moving: 1 } })
    const knees = feetOf(avatar)
    // the body lies behind the eyes (the front is +z): the knees go back and up toward the water's line
    expect(knees.z).toBeLessThan(standingKnees.z - 0.5)
    expect(knees.y).toBeGreaterThan(standingKnees.y + 0.5)
    // the eye stays where the swim holds it (the camera's in first person): within 3 cm (a breath) of the standing body's, at a crawl and floating still
    expect(avatar.eye().distanceTo(standingEye)).toBeLessThan(0.03)
    settle(avatar, { swim: { stroke: 0.8, moving: 0 } })
    expect(avatar.eye().distanceTo(standingEye)).toBeLessThan(0.03)
  })

  it('the arms take turns over the head stroke by stroke', () => {
    const avatar = createPlayerAvatar(THREE)
    const handsZ = (): number[] => {
      avatar.root.updateMatrixWorld(true)
      return (['R', 'L'] as const).map((side) => world(avatar.hand(side)).z)
    }
    settle(avatar, { swim: { stroke: 0.5, moving: 1 } })
    const [rightA, leftA] = handsZ()
    settle(avatar, { swim: { stroke: 1.0, moving: 1 } })
    const [rightB, leftB] = handsZ()
    // one hand reaches out ahead of the head while the other is back by the hip, and the next half stroke they change over
    expect(Math.abs(rightA! - leftA!)).toBeGreaterThan(0.4)
    expect(Math.sign(rightA! - leftA!)).toBe(-Math.sign(rightB! - leftB!))
  })

  it('the room avatar hands the swim on to the body: at a crawl through the room adapter the knees come up behind as they do on the avatar itself', () => {
    const avatar = createPlayerAvatar(THREE)
    const room = toRoomAvatar(avatar)
    const still = { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 }
    for (let i = 0; i < 60; i++) room.update(1 / 60, still)
    const standingKnees = feetOf(avatar)
    for (let i = 0; i < 60; i++) room.update(1 / 60, { ...still, swim: { stroke: 0.3, moving: 1 } })
    expect(feetOf(avatar).y).toBeGreaterThan(standingKnees.y + 0.5)
  })

  it('floating still it is upright in the water with the arms sculling out to the sides', () => {
    const avatar = createPlayerAvatar(THREE)
    settle(avatar, {})
    const standingKnees = feetOf(avatar)
    settle(avatar, { swim: { stroke: 0, moving: 0 } })
    avatar.root.updateMatrixWorld(true)
    const right = world(avatar.hand('R'))
    const left = world(avatar.hand('L'))
    expect(Math.abs(right.x - left.x)).toBeGreaterThan(0.7)
    expect(Math.abs(feetOf(avatar).z - standingKnees.z)).toBeLessThan(0.35)
  })
})
