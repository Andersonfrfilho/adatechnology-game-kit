/**
 * A left-handed player carries every tool of the melee families as the mirror image of the right-handed carry, in first and third person: the grip, the tool's length and the way its
 * edge (a hammer's face, +z) faces, all across the body's middle. The left carry held a hammer's face backward, and the left blow, the right one's mirror, rolled it 110 degrees
 * out of the rest in three frames, the fist left behind on the haft (strike sheets, 2026-12-09).
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { holdOfProp } from '../src/fx/hand-hold'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** How far (m) the left carry's grip may be from the right one's mirror. */
const AT = 0.01
/** The most (degrees) the left carry's length or edge may be off the right one's mirror. */
const TURN = 3

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Carry = { readonly at: THREE.Vector3; readonly length: THREE.Vector3; readonly edge: THREE.Vector3 }

/**
 * The tool as it is carried, after the room settles, world space (the player at x = 0 looking along -z): a point of its handle on the plane the left hand's hold is mirrored across
 * (`Hold.mirrorPlane`; a left fist takes the mirror of the right one's grip across it), its length (+x) and its edge (+z), both in that plane.
 */
const carryOf = (id: string, view: 'first' | 'third', dominantHand: 'R' | 'L'): Carry => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(view)
  room.look([0, 1.7, 5], [0, 1.7, -11])
  room.setTool(id)
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  const found: THREE.Object3D[] = []
  room.scene.traverse((node) => {
    if (node.name !== 'weapon-in-hand' || !node.visible) return
    const model = node.children.find((child) => child.name === id || child.getObjectByName(id))
    if (model) found.push(model)
  })
  expect(found.length, `${id} is in a hand`).toBe(1)
  const tool = found[0]!
  tool.updateWorldMatrix(true, false)
  const plane = holdOfProp(THREE, tool, 'melee_blade', 1)
  const onPlane = plane.mirrorPlane === 'y' ? new THREE.Vector3(0, plane.mirrorAt ?? 0, 0) : new THREE.Vector3(0, 0, plane.mirrorAt ?? 0)
  return {
    at: onPlane.applyMatrix4(tool.matrixWorld),
    length: new THREE.Vector3(1, 0, 0).transformDirection(tool.matrixWorld),
    edge: new THREE.Vector3(0, 0, 1).transformDirection(tool.matrixWorld),
  }
}

const across = (v: THREE.Vector3): THREE.Vector3 => v.clone().setX(-v.x)
const degrees = (a: THREE.Vector3, b: THREE.Vector3): number => (a.angleTo(b) * 180) / Math.PI

const ids = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))

for (const view of ['first', 'third'] as const) {
  describe(`${view} person: the left-handed carry is the right-handed one's mirror`, () => {
    it('the families have tools', () => expect(ids.length).toBeGreaterThan(15))
    it.each(ids)(`${view} person, %s`, (id) => {
      const right = carryOf(id, view, 'R')
      const left = carryOf(id, view, 'L')
      const off = { at: left.at.distanceTo(across(right.at)), length: degrees(left.length, across(right.length)), edge: degrees(left.edge, across(right.edge)) }
      const said = `off the right one's mirror: ${(off.at * 100).toFixed(1)} cm, its length ${off.length.toFixed(1)} deg, its edge ${off.edge.toFixed(1)} deg`
      expect(off.at, said).toBeLessThan(AT)
      expect(off.length, said).toBeLessThan(TURN)
      expect(off.edge, said).toBeLessThan(TURN)
    }, 120000)
  })
}
