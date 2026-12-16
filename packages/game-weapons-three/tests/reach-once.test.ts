import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// The arms reach for the hands once a frame. The tool is seated in the drawn hand (`HandSeat`) and the arms reach again only when that moved it: a gun never moves (it keeps its aim), a
// blade whose hand came to its grip does not either. Seating every frame made the body's arms reach two or three times a frame with any weapon, and read the targets again each time
// (review of #705, 2026-12-01).

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const reachesPerFrame = (camera: 'first' | 'third', tool: string): number[] => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, {})
  const avatar = toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }))
  let reaches = 0
  const reach = avatar.reach?.bind(avatar)
  const counted = { ...avatar, reach: reach ? (...args: Parameters<NonNullable<typeof avatar.reach>>): ReturnType<NonNullable<typeof avatar.reach>> => ((reaches += 1), reach(...args)) : undefined }
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(counted)
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(tool)
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  const counts: number[] = []
  for (let i = 0; i < 30; i++) {
    reaches = 0
    room.update(1 / 60)
    counts.push(reaches)
  }
  return counts
}

describe('the arms reach once a frame while a tool is held still', () => {
  for (const camera of ['third', 'first'] as const) {
    it.each(['glock_17', 'colt_m4a1', 'remington_870'])(`${camera} person, %s: a gun keeps its aim, one reach in every frame`, (tool) => {
      expect(new Set(reachesPerFrame(camera, tool))).toEqual(new Set([1]))
    })
  }
  // a blade rests where the hand the arm brought to it rests (its pose kept in the body's frame): seated once, then asked for where it already is
  it.each(['knife', 'machete', 'baseball_bat', 'axe', 'shovel'])('third person, %s: one reach in every frame', (tool) => {
    expect(new Set(reachesPerFrame('third', tool))).toEqual(new Set([1]))
  })
  it.each(['knife', 'machete', 'baseball_bat', 'axe', 'shovel'])('first person, %s: one reach in every frame', (tool) => {
    expect(new Set(reachesPerFrame('first', tool))).toEqual(new Set([1]))
  })
})
