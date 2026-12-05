import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

const SLOTS = ['torso', 'arms', 'legs'] as const
const COVERALLS: TestRoomItem = (() => {
  const bottle = demoItems('en').find((item) => item.id === 'glass_bottle')!
  const { fluid: _fluid, seal: _seal, ...dry } = bottle
  return { ...dry, id: 'test_coveralls', name: 'test_coveralls', use: { clip: 'wear', consumes: false, effect: { id: 'wear', params: { slots: [...SLOTS] } } } }
})()

const dressedRoom = () => {
  const room = makeRoom({ catalog: demoItems('en', [COVERALLS]) })
  const calls: string[] = []
  const worn: string[] = []
  const body = new THREE.Group()
  const socket = new THREE.Object3D()
  body.add(socket)
  room.setAvatar({
    root: body,
    update: () => undefined,
    hand: () => socket,
    setView: () => undefined,
    outfit: {
      worn,
      wear: (garment) => (calls.push(`wear ${garment.id} ${garment.slots.join('+')}`), worn.push(garment.id)),
      takeOff: (id) => (calls.push(`off ${id}`), worn.splice(worn.indexOf(id), 1).length > 0),
    },
  })
  room.look([0, 1.7, 0], [0, 0.1, -1.5])
  room.spawn('test_coveralls', [0, 0, -1.5], 0)
  expect(room.grab()).toBe(true)
  for (let i = 0; i < 48; i++) room.update(1 / 60)
  expect(room.useItem('wear')).toBe(true)
  for (let i = 0; i < 400; i++) room.update(1 / 60)
  return { room, calls, worn }
}

describe('a garment put on is drawn on the body and leaves the hand; taking it off brings it back', () => {
  it('draws the garment on every part the item covers, and the room lists it as worn', () => {
    const { room, calls } = dressedRoom()
    expect(calls).toEqual([expect.stringMatching(/^wear .+ torso\+arms\+legs$/)])
    expect(room.worn).toEqual(['test_coveralls'])
  })

  it('the item is gone from the hand and the world while it is worn', () => {
    const { room } = dressedRoom()
    expect(room.spawned().filter((entry) => entry.root.visible)).toEqual([])
  })

  it('taking it off removes it from the body and lays the item down again', () => {
    const { room, calls } = dressedRoom()
    expect(room.takeOff('test_coveralls')).toBe(true)
    expect(calls.at(-1)).toMatch(/^off /)
    expect(room.worn).toEqual([])
    expect(room.spawned().filter((entry) => entry.root.visible)).toHaveLength(1)
    expect(room.takeOff('test_coveralls')).toBe(false)
  })
})
