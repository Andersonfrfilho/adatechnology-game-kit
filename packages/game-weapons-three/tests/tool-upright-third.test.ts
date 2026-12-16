/**
 * A tool held by its handle in third person is carried head up, as a person holds a hammer, a knife, an axe or a pickaxe ready (owner's review of 2026-12-06, 10.10 and 10.11: the
 * hammer and the knife hung upside down, the hammer level; 2026-12-07, G10-1-pickaxe-D-3p: the two-hand tools were shouldered as a gun and hung head down, while the first person
 * carried them head up). The way from the grip to the tool's head (its front end, the end a blow lands with) points up, within 45 degrees of the vertical, at rest in either hand.
 * The tool is taken as the page takes it: picked up from the floor as the item it is (`TestRoomItem.weapon`), not handed to the room.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { TestRoomItem } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { weaponHandsOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** Held by a handle: every tool and melee weapon of the arsenal held in the hands, in one fist or in two (an axe, a pickaxe, a katana, a spear). */
const ids = [...arsenal.weapons.values()].filter((def) => (def.action.kind === 'tool' || def.action.kind === 'melee') && weaponHandsOf(arsenal, def.id).hands > 0).map((def) => def.id)
/** The tool lying on the floor as the item it is: what the hands pick up is the arsenal's tool (`pickUpTool`), drawn by the weapons module. */
const itemOf = (id: string): TestRoomItem => ({
  id: `item_${id}`,
  name: id,
  group: 'Tools',
  weapon: id,
  movable: true,
  build: (T) => new T.Mesh(new T.BoxGeometry(0.6, 0.05, 0.05)),
  spec: { name: id, parts: [{ id: 'body', material: 'wood_soft', mass: 1, shape: { kind: 'box', size: [0.6, 0.05, 0.05] }, position: [0, 0.025, 0] }], joints: [] },
})
/** The head points up at least this much (the cosine of 45 degrees from the vertical). */
const UPRIGHT = Math.SQRT1_2

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The way from the tool's rear to its front end (its model's +x), world space, held at rest in third person by the `hand` the player works with, picked up from the floor. */
const headWay = (id: string, hand: 'R' | 'L'): THREE.Vector3 => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [itemOf(id)], renderer: stubRenderer(), ui: false, arsenal, dominantHand: hand })
  rooms.push(room)
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
  // picked up as a player does, looking down at it from above
  room.setCameraMode('first')
  room.look([0, 1.7, 0.5], [0, 1.7, -11])
  room.spawn(`item_${id}`, [0, 0, -0.5], 0)
  for (let i = 0; i < 30; i++) room.update(1 / 60)
  room.look([0, 1.55, 0.5], [0, 0.03, -0.5])
  expect(room.grab(), `${id}: picked up from the floor`).toBe(true)
  for (let i = 0; i < 30; i++) room.update(1 / 60)
  room.setCameraMode('third')
  room.look([0, 1.7, 0.5], [0, 1.7, -11])
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  const tool = room.scene.getObjectByName('weapon-in-hand')!
  const model = tool.children.find((child) => (child as THREE.Object3D).children.length > 0 || (child as THREE.Mesh).isMesh) ?? tool
  model.updateWorldMatrix(true, false)
  return new THREE.Vector3().setFromMatrixColumn(model.matrixWorld, 0).normalize()
}

describe('a tool held by its handle in third person is carried head up', () => {
  it('the catalogue has the hammer and the knives', () => {
    expect(ids).toEqual(expect.arrayContaining(['hammer', 'utility_knife', 'pickaxe', 'axe', 'katana', 'improvised_spear']))
  })
  for (const hand of ['R', 'L'] as const) {
    it.each(ids)(`mão ${hand}, %s: the head above the grip`, (id) => {
      const way = headWay(id, hand)
      if (process.env.TOOL_UP_REPORT) console.log(`TOOLUP ${hand} ${id} ${way.toArray().map((v) => v.toFixed(2)).join(',')}`)
      expect(way.y, `${id}: from the grip to the head ${way.toArray().map((v) => v.toFixed(2)).join(', ')}`).toBeGreaterThan(UPRIGHT)
    }, 120000)
  }
})
