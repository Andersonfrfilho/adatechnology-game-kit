import { createWornOutfit } from '../src/worn-outfit'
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

  it('taking it off plays the wear clip backwards: the garment leaves the body in the middle of it, and the item lies down when the hands are back', () => {
    const { room, calls } = dressedRoom()
    expect(room.takeOff('test_coveralls')).toBe(true)
    // the body is dressed until the clip reaches the place it was put on
    expect(room.worn).toEqual(['test_coveralls'])
    expect(room.spawned().filter((entry) => entry.root.visible)).toHaveLength(0)
    expect(room.takeOff('test_coveralls'), 'no second take-off while one plays').toBe(false)
    for (let i = 0; i < 2 * 60; i++) room.update(1 / 60)
    expect(calls.at(-1)).toMatch(/^off /)
    expect(room.worn).toEqual([])
    for (let i = 0; i < 6 * 60; i++) room.update(1 / 60)
    expect(room.spawned().filter((entry) => entry.root.visible)).toHaveLength(1)
    expect(room.takeOff('test_coveralls')).toBe(false)
  })
})

describe('the gloved hand of the first person is the glove model, not a skin colour', () => {
  it('hands the worn glove model to the first-person arms, and takes it off again with the glove', () => {
    const dressed: Array<{ skin?: number | null; gloves?: THREE.Object3D | null }> = []
    const outfit = createWornOutfit(() => null, { dress: (colors) => dressed.push(colors) })
    const glove = new THREE.Object3D()
    outfit.wear({ id: 'glove_1', itemId: 'item_gloves', clip: 'wear_hands', color: 0x8a5a2b, model: glove })
    expect(dressed.at(-1)).toMatchObject({ skin: null, gloves: glove })
    outfit.takeOff('glove_1')
    expect(dressed.at(-1)).toMatchObject({ skin: null, gloves: null })
  })

  it('the body is given the item as it is seen, though the hand hid it as the clip pulled it on (a scaled item hides the model inside its root)', () => {
    const built = new THREE.Group()
    built.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial()))
    const root = new THREE.Group()
    root.add(built)
    // the room's holder of a scaled item answers `visible` for the model it holds
    Object.defineProperty(root, 'visible', { get: () => built.visible, set: (value: boolean) => void (built.visible = value), configurable: true })
    root.visible = false
    const seen: boolean[] = []
    const avatar = { root: new THREE.Group(), update: () => undefined, outfit: { worn: [], wear: (garment: { model?: THREE.Object3D }) => void seen.push(garment.model!.visible && built.visible), takeOff: () => true } }
    const outfit = createWornOutfit(() => avatar as never, null)
    outfit.wear({ id: 'helmet_1', itemId: 'helmet', clip: 'wear_head', color: 0x333333, model: root })
    expect(seen, 'what the body copies is shown').toEqual([true])
    expect(root.visible, 'the item in the hand stays hidden').toBe(false)
  })
})
