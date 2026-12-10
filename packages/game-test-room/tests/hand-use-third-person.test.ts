import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { HAND_FIST } from '@adatechnology/game-contracts'
import type { HandTargets } from '@adatechnology/game-contracts'

import type { CameraMode, TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

/** The demo glass bottle without its liquid, used by `clip`: pills (into the mouth) or a radio (to the face). */
const dryBottle = (id: string, clip: string): TestRoomItem => {
  const bottle = demoItems('en').find((item) => item.id === 'glass_bottle')!
  const { fluid: _fluid, seal: _seal, ...dry } = bottle
  return { ...dry, id, name: id, use: { clip, consumes: false, effect: { id: 'heal', params: { amount: 15 } } } }
}
const PILLS = dryBottle('test_pills', 'take_medicine')
const RADIO = dryBottle('test_radio', 'use_radio')

/** The farthest the palm sits from the middle of what it holds: the fist hollow across the palm (`HAND_FIST`) with a little room. */
const HAND_REACH_OF_ITEM = Math.hypot(HAND_FIST.along, HAND_FIST.depth) + 0.02

/**
 * Plays the use with a body whose arm brings its hand socket to the targets the room sends (`reach`), or (`reaches` false) one whose hand stays where it is, as an arm that
 * cannot follow the pose; answers how far the held item's middle ends from the use's point and from the drawn hand, the right hand's target from the use's point, and the
 * bottle's longest side.
 */
const missOf = (mode: CameraMode, reaches: boolean, item: TestRoomItem): { item: number; inHand: number; hand: number; long: number } => {
  const clip = item.use!.clip
  const room = makeRoom({ catalog: demoItems('en', [item]) })
  const body = new THREE.Group()
  const socket = new THREE.Object3D()
  socket.position.set(-0.3, 1, 0.3)
  body.add(socket)
  let reached: HandTargets | null = null
  const reach = (targets: HandTargets | null): void => {
    reached = targets
    // the body moves with the player: the target is world space, the socket the body's
    if (reaches && targets?.R) socket.position.copy(body.worldToLocal(new THREE.Vector3(...targets.R.position)))
  }
  room.setAvatar({ root: body, update: () => undefined, hand: () => socket, reach, setView: () => undefined })
  room.look([0, 1.7, 0], [0, 0.1, -1.5])
  room.spawn(item.id, [0, 0, -1.5], 0)
  expect(room.grab()).toBe(true)
  room.setCameraMode(mode)
  for (let i = 0; i < 48; i++) room.update(1 / 60)
  expect(room.useItem(clip)).toBe(true)
  // past the use's lift, where its pose holds still
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const use = room.avatarState().itemUse
  expect(use?.id).toBe(clip)
  // the pose is in the eye's frame and the view looks down -z (yaw 0): the point is the eye plus the pose
  const eye = room.camera.position
  const aim = new THREE.Vector3(eye.x + use!.position[0], eye.y + use!.position[1], eye.z + use!.position[2])
  const root = room.spawned()[0]!.root
  const middle = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3())
  const hand = reached as HandTargets | null
  return {
    item: new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()).distanceTo(aim),
    inHand: middle.distanceTo(socket.getWorldPosition(new THREE.Vector3())),
    hand: hand?.R ? new THREE.Vector3(...hand.R.position).distanceTo(aim) : Infinity,
    long: Math.max(...new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).toArray()),
  }
}

describe('a use in the hand sends the hand to where its pose aims, and the item rides the hand, in both views (docs/checklist-ajustes.md §0 grupo B)', () => {
  it.each(['first', 'third'] as const)('in %s person the right hand goes to the pose point and the item comes with it', (mode) => {
    const miss = missOf(mode, true, RADIO)
    // the pose aims at the item's middle; the hand goes where its palm holds the item there, a fist hollow and a palm away (`HAND_FIST`)
    expect(miss.item).toBeLessThan(0.08)
    expect(miss.hand).toBeLessThan(HAND_REACH_OF_ITEM)
    expect(miss.inHand).toBeLessThan(0.08)
  })

  it.each(['first', 'third'] as const)('in %s person, an arm that cannot follow the pose keeps the item in its hand: it never floats off to the pose point', (mode) => {
    const miss = missOf(mode, false, RADIO)
    expect(miss.hand).toBeLessThan(HAND_REACH_OF_ITEM)
    expect(miss.inHand).toBeLessThan(0.08)
  })

  // a use into the mouth names where the end goes (game-player `itemPoseIntoMouth`): the hand holds the middle, half the bottle back from the point; this body's socket
  // follows the place and not the turn, so the end itself is measured on the real body (game-characters-three `hand-bite-real-room`, the mouth sweep)
  it.each(['first', 'third'] as const)('in %s person, pills: the hand goes half the bottle back from the pose point, and the bottle rides the hand', (mode) => {
    for (const reaches of [true, false]) {
      const miss = missOf(mode, reaches, PILLS)
      expect(miss.hand).toBeLessThan(miss.long / 2 + HAND_REACH_OF_ITEM)
      expect(miss.hand).toBeGreaterThan(miss.long / 2 - HAND_REACH_OF_ITEM)
      expect(miss.inHand).toBeLessThan(0.08)
    }
  })
})
