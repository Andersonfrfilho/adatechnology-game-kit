/**
 * A tool held in one hand in third person is carried head up, as a person holds a hammer or a knife ready (owner's review of 2026-12-06, 10.10 and 10.11: the hammer and the knife
 * hung upside down, the hammer level). The way from the grip to the tool's head (its front end, the end a blow lands with) points up, within 45 degrees of the vertical, at rest in
 * either hand; the first person already carried them point up.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS } from '@adatechnology/game-characters-people'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** Held in one fist: the knives (`short_blade`) and the short tools chopped with one hand (`one_hand_swing`), and the hand tools that are not held by both hands. */
const ONE_HAND = new Set(MELEE_FAMILIES.filter((family) => family.id === 'short_blade' || family.id === 'one_hand_swing').flatMap((family) => family.weapons))
const ids = [...arsenal.weapons.values()]
  .filter((def) => ONE_HAND.has(def.id) || (def.action.kind === 'tool' && !((def as { tags?: readonly string[] }).tags ?? []).includes('two_handed')))
  .map((def) => def.id)
/** The head points up at least this much (the cosine of 45 degrees from the vertical). */
const UPRIGHT = Math.SQRT1_2

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The way from the tool's rear to its front end (its model's +x), world space, held at rest in third person by the `hand` the player works with. */
const headWay = (id: string, hand: 'R' | 'L'): THREE.Vector3 => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, dominantHand: hand })
  rooms.push(room)
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { cascade: false }), { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.7, -11])
  room.setTool(id)
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  const tool = room.scene.getObjectByName('weapon-in-hand')!
  const model = tool.children.find((child) => (child as THREE.Object3D).children.length > 0 || (child as THREE.Mesh).isMesh) ?? tool
  model.updateWorldMatrix(true, false)
  return new THREE.Vector3().setFromMatrixColumn(model.matrixWorld, 0).normalize()
}

describe('a one-hand tool in third person is carried head up', () => {
  it('the catalogue has the hammer and the knives', () => {
    expect(ids).toContain('hammer')
    expect(ids).toContain('utility_knife')
  })
  for (const hand of ['R', 'L'] as const) {
    it.each(ids)(`mão ${hand}, %s: the head above the grip`, (id) => {
      const way = headWay(id, hand)
      if (process.env.TOOL_UP_REPORT) console.log(`TOOLUP ${hand} ${id} ${way.toArray().map((v) => v.toFixed(2)).join(',')}`)
      expect(way.y, `${id}: from the grip to the head ${way.toArray().map((v) => v.toFixed(2)).join(', ')}`).toBeGreaterThan(UPRIGHT)
    }, 120000)
  }
})
