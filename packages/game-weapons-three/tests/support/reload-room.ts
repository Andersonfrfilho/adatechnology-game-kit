import { expect } from 'vitest'
import * as THREE from 'three'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar, TestRoom } from '@adatechnology/game-test-room'

type HandState = ReturnType<TestRoom['handState']>
import { createArsenal } from '@adatechnology/game-weapons'
import { roomPhysics } from './room-physics'
import { createWeaponsTestModule } from '../../src'
export function stubRenderer(): THREE.WebGLRenderer {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

export const arsenal = createArsenal({ seed: 1, rules: { faults: false } })

// a room kept alive keeps its listeners: the next case's KeyR reloads every room still alive, and the heap grew past 3 GB over the reload tests
const rooms: TestRoom[] = []
/** Disposes the rooms of the cases that ran (the tests call it in afterEach). */
export function disposeRooms(): void {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
}

export function setup(): { room: TestRoom; last: () => HandState } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  const avatar: RoomAvatar = { root: new THREE.Group(), update: () => undefined, strike: () => null }
  room.setAvatar(avatar)
  room.look([0, 1.7, 5], [0, 1.2, -11])
  return { room, last: () => room.handState() }
}
export const step = (room: TestRoom, frames: number, each?: () => void): void => {
  for (let i = 0; i < frames; i++) {
    room.update(1 / 60)
    each?.()
  }
}
export const keyR = (): boolean => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }))

/** A room with the player's real body (its pouches, its arms): `view` is the camera the reload is watched from. */
export function setupWithBody(view: 'first' | 'third'): { room: TestRoom; last: () => HandState; slotAt: (name: string) => THREE.Vector3 | null } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  const avatar = createPlayerAvatar(THREE, { phasesOfClip })
  room.setAvatar(toRoomAvatar(avatar))
  room.look([0, 1.7, 5], [0, 1.2, -11])
  room.setCameraMode(view)
  const slotAt = (name: string): THREE.Vector3 | null => {
    const socket = (avatar.slot as (name: string) => THREE.Object3D | undefined)(name)
    if (!socket) return null
    socket.updateWorldMatrix(true, false)
    return socket.getWorldPosition(new THREE.Vector3())
  }
  return { room, last: () => room.handState(), slotAt }
}
