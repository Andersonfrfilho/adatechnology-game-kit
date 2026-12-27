/**
 * What a blow decided at the click costs (its aim just moved, nothing prepared): the whole decision falls in one frame, and no action may take the game under 30 frames a second. Counted in the
 * turns worked out in that frame (`Math.cos`, `Math.sin`, `Math.atan2`: every pose of an arm asked is a handful of them) and in the times the drawn tool's nodes are placed, which are the
 * same on any machine; a loaded one stretches milliseconds. The search is the arm's joints' (specs/golpe-na-mira-design.md §13.12), and each ceiling is the most of it these aims take now,
 * with a tenth over: it only falls. (2026-12-26: the search had each blow ask 1.03 to 2.53 million turns and the tool placed 2 to 17 thousand times.)
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { ModuleHost, TestableModule } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DT = 1 / 60
const AIMS = [[-1.5, 1.2], [-0.5, 1.4], [0.5, 1.6], [1.5, 1.8]] as const
/** Thousands of turns worked out in the click's frame, the most of the aims. */
const TURNS = {
  third: { hammer: 388, baseball_bat: 509, katana: 466, knife: 599 },
  first: { hammer: 571, baseball_bat: 1172, katana: 586, knife: 621 },
} as const
/** Times one node of the drawn tool is placed in the click's frame: a few for the frame's own work, never one for each hold the decision asks. */
const PLACED = 60

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** Runs `work` and counts the turns worked out in it. */
const turnsIn = (work: () => void): number => {
  const kept = { cos: Math.cos, sin: Math.sin, atan2: Math.atan2 }
  let count = 0
  Math.cos = (x) => (count++, kept.cos(x))
  Math.sin = (x) => (count++, kept.sin(x))
  Math.atan2 = (y, x) => (count++, kept.atan2(y, x))
  try {
    work()
  } finally {
    Object.assign(Math, kept)
  }
  return count
}

const roomFor = (camera: 'first' | 'third'): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: 'R' })
  rooms.push(room)
  const weapons = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  // no deferred queues: every blow is decided at the click
  const loaded: TestableModule = { ...weapons, attach: (host: ModuleHost) => weapons.attach!(new Proxy(host, { get: (target, key) => (key === 'defer' ? undefined : Reflect.get(target, key)) })) }
  expect(room.loadModule(loaded).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  return room
}

describe('a blow decided at the click', () => {
  for (const camera of ['third', 'first'] as const) {
    for (const [id, most] of Object.entries(TURNS[camera])) {
      it(`${camera} person, ${id}: the search asks no more of the arm than it needs`, () => {
        const room = roomFor(camera)
        room.setTool(id)
        for (let frame = 0; frame < 40; frame++) room.update(DT)
        let mesh: THREE.Object3D | null = null
        room.scene.getObjectByName('weapon-in-hand')!.traverse((node) => void ((node as THREE.Mesh).isMesh && (mesh ??= node)))
        let placed = 0
        const place = mesh!.updateMatrixWorld
        mesh!.updateMatrixWorld = function (force) {
          placed++
          place.call(this, force)
        }
        let turns = 0
        let places = 0
        for (const [x, y] of AIMS) {
          room.look([0, 1.7, 5], [x, y, -11])
          placed = 0
          turns = Math.max(turns, turnsIn(() => {
            room.use()
            room.update(DT)
          }))
          places = Math.max(places, placed)
          for (let frame = 0; frame < 60; frame++) room.update(DT)
        }
        expect(turns / 1000, 'thousands of turns worked out in the frame').toBeLessThanOrEqual(most)
        expect(places, 'times the tool is placed in the frame').toBeLessThanOrEqual(PLACED)
      }, 60000)
    }
  }
})
