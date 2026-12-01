import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandTargets } from '@adatechnology/game-contracts'

import type { CameraMode, TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

/** Pills drawn as the demo glass bottle: a use in the hand without a liquid. */
const PILLS: TestRoomItem = (() => {
  const bottle = demoItems('en').find((item) => item.id === 'glass_bottle')!
  const { fluid: _fluid, seal: _seal, ...dry } = bottle
  return { ...dry, id: 'test_pills', name: 'test_pills', use: { clip: 'take_medicine', consumes: false, effect: { id: 'heal', params: { amount: 15 } } } }
})()

/** Plays the use with a body whose hand socket stays far off (the hand the pose would carry it to is not where the use aims), and answers how far the held item's middle ends from the use's point, and the right hand's target from the item it holds. */
const missOf = (mode: CameraMode): { item: number; hand: number } => {
  const room = makeRoom({ catalog: demoItems('en', [PILLS]) })
  const body = new THREE.Group()
  const socket = new THREE.Object3D()
  socket.position.set(-0.3, 1, 0.3)
  body.add(socket)
  let reached: HandTargets | null = null
  room.setAvatar({ root: body, update: () => undefined, hand: () => socket, reach: (targets) => void (reached = targets), setView: () => undefined })
  room.look([0, 1.7, 0], [0, 0.1, -1.5])
  room.spawn('test_pills', [0, 0, -1.5], 0)
  expect(room.grab()).toBe(true)
  room.setCameraMode(mode)
  for (let i = 0; i < 48; i++) room.update(1 / 60)
  expect(room.useItem('take_medicine')).toBe(true)
  // past the use's lift, where its pose holds still
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const use = room.avatarState().itemUse
  expect(use?.id).toBe('take_medicine')
  // the pose is in the eye's frame and the view looks down -z (yaw 0): the point is the eye plus the pose
  const eye = room.camera.position
  const aim = new THREE.Vector3(eye.x + use!.position[0], eye.y + use!.position[1], eye.z + use!.position[2])
  const root = room.spawned()[0]!.root
  const hand = reached as HandTargets | null
  return { item: new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()).distanceTo(aim), hand: hand?.R ? new THREE.Vector3(...hand.R.position).distanceTo(root.getWorldPosition(new THREE.Vector3())) : Infinity }
}

describe('a use in the hand puts the item where its pose aims, in both views', () => {
  it.each(['first', 'third'] as const)('in %s person the item goes to the pose point and the right hand onto it', (mode) => {
    const miss = missOf(mode)
    expect(miss.item).toBeLessThan(0.03)
    expect(miss.hand).toBeLessThan(0.01)
  })
})
