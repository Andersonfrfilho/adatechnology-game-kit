import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { squatShoulder } from '@adatechnology/game-contracts'
import type { ItemControls, ItemControlsHost, ModuleHost } from '@adatechnology/game-contracts'

import type { RoomAvatar, TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

/** A body with shoulders and hands: the room's gestures play a hand. A body squatted is drawn with its shoulders that much lower (`squat`: how deep it is), as the reach plans from them. */
const bodyWithArms = (squat: () => number = () => 0): RoomAvatar => {
  const root = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.45, 0)
  shoulders.L.position.set(-0.2, 1.45, 0)
  root.add(shoulders.R, shoulders.L)
  const lower = (): void => void [shoulders.R, shoulders.L].forEach((shoulder) => (shoulder.position.y = 1.45 - squatShoulder(squat(), [0, 0])[0]))
  return { root, update: lower, hand: (side = 'R') => shoulders[side === 'L' ? 'L' : 'R'], shoulder: (side) => shoulders[side] }
}

/** Two cups on the floor before the player, a cup taken in the working hand: the room ready for the second. */
const twoCups = (body: boolean) => {
  const room = makeRoom({ catalog: demoItems('en'), scenery: { table: null, shelf: null } })
  if (body) room.setAvatar(bodyWithArms(() => room.avatarState().squat ?? 0))
  const first = room.spawn('coffee_cup', [0.25, 0, -0.9], 0)
  const second = room.spawn('coffee_cup', [-0.25, 0, -0.9], 0)
  for (let k = 0; k < 30; k++) room.update(1 / 60)
  room.look([0.25, 1.0, 0], [0.25, 0.05, -0.9])
  expect(room.grab()).toBe(true)
  for (let k = 0; k < 120; k++) room.update(1 / 60)
  expect(room.log.entries({ type: 'grab' })).toHaveLength(1)
  // the body is still down from the first take (it keeps its posture a moment): its eye is lower by the squat, so the look is raised by that much to be the same one
  room.look([-0.25, 1.0, 0], [-0.25, 0.05 + squatShoulder(room.avatarState().squat ?? 0, [0, 0])[0], -0.9])
  return { room, first, second }
}

describe('two hands (CLAUDE.md §5, §18): a thing in each hand', () => {
  it('with a cup in the working hand, E takes the second with the other hand, and the first stays held', () => {
    const { room, second } = twoCups(true)
    expect(room.grab()).toBe(true)
    // the hand goes to it first: not held when E is pressed
    expect(room.log.entries({ type: 'grab' })).toHaveLength(1)
    for (let k = 0; k < 120; k++) room.update(1 / 60)
    const grabs = room.log.entries({ type: 'grab' })
    expect(grabs).toHaveLength(2)
    expect(grabs[1]?.objectId).toBe(second.objectId)
    expect(grabs[1]?.data).toMatchObject({ hand: 'L' })
    expect(room.log.entries({ type: 'drop' })).toEqual([])
  })

  it('G throws the thing of the hand that aims (the working one) first, then the other', () => {
    const { room, first, second } = twoCups(false)
    expect(room.grab()).toBe(true)
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    expect(room.throwHeld()).toBe(true)
    expect(room.throwHeld()).toBe(true)
    expect(room.throwHeld()).toBe(false)
    expect(room.log.entries({ type: 'throw' }).map((e) => e.objectId)).toEqual([first.objectId, second.objectId])
  })

  it('both hands full (a cup in each): another E puts the working hand\'s into the bag and takes the new one with it, and the other keeps its own', () => {
    const { room } = twoCups(false)
    room.grab()
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    const third = room.spawn('coffee_cup', [0, 0, -0.9], 0)
    room.look([0, 1.0, 0], [0, 0.05, -0.9])
    expect(room.grab()).toBe(true)
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    expect(room.log.entries({ type: 'drop' }), 'nothing let fall, the bag took it').toEqual([])
    expect(room.log.entries({ type: 'grab' }).at(-1)?.objectId).toBe(third.objectId)
    expect(room.handsHeld()).toEqual({ working: 'R', other: 'L' })
    expect(room.throwHeld()).toBe(true)
  })
})

/** A basin that only says whether the hands are free for the cupped hands (`ItemControlsHost.handsFree`), as a sink asks before offering it. */
const basin = (seen: { free: boolean | null }): TestRoomItem => ({
  id: 'test_basin',
  name: 'test_basin',
  group: 'Furniture',
  build: (T) => {
    const root = new T.Group()
    const body = new T.Mesh(new T.BoxGeometry(0.6, 0.9, 0.5), new T.MeshStandardMaterial())
    body.position.set(0, 0.45, 0)
    root.add(body)
    return root
  },
  movable: false,
  controls: (): ItemControls => ({
    list: (host: ItemControlsHost) => {
      seen.free = host.handsFree?.() ?? null
      return [{ id: 'drink_hands', label: 'Drink from the hands', available: seen.free === true }]
    },
    run: () => ({ ok: true, text: '' }),
    update: () => undefined,
    dispose: () => undefined,
  }),
})

describe('the hands free for the cupped hands count the thing in the other hand', () => {
  it('with the working hand empty and a cup in the other, the hands are not free', () => {
    const seen = { free: null as boolean | null }
    const room = makeRoom({ catalog: [...demoItems('en'), basin(seen)], scenery: { table: null, shelf: null } })
    room.spawn('coffee_cup', [0.25, 0, -0.9], 0)
    room.spawn('coffee_cup', [-0.25, 0, -0.9], 0)
    const sink = room.spawn('test_basin', [0, 0, -2.5], 0)
    for (let k = 0; k < 30; k++) room.update(1 / 60)
    room.look([0.25, 1.0, 0], [0.25, 0.05, -0.9])
    room.grab()
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    room.look([-0.25, 1.0, 0], [-0.25, 0.05, -0.9])
    room.grab()
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    // the working hand's cup thrown: one cup left, in the other hand
    expect(room.throwHeld()).toBe(true)
    room.look([0, 1.6, -1.6], [0, 0.6, -2.5])
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU' }))
    expect(sink.objectId).toBeTruthy()
    expect(seen.free).toBe(false)
  })
})

/** A small box item: a fork with its use, or a bowl of food that is eaten. */
const smallItem = (id: string, use: TestRoomItem['use']): TestRoomItem => ({
  id,
  name: id,
  group: 'Test',
  build: (T) => {
    const root = new T.Group()
    const body = new T.Mesh(new T.BoxGeometry(0.12, 0.04, 0.12), new T.MeshStandardMaterial())
    body.name = 'body'
    body.position.set(0, 0.02, 0)
    root.add(body)
    return root
  },
  spec: { name: id, parts: [{ id: 'body', material: 'plastic', mass: 0.2, shape: { kind: 'box', size: [0.12, 0.04, 0.12] }, position: [0, 0.02, 0] }], joints: [] },
  ...(use ? { use } : {}),
})
const FORK = smallItem('test_fork', { clip: 'eat_with_cutlery', consumes: false, effect: { id: 'eat_with' } })
const BOWL = smallItem('test_bowl', { clip: 'eat_food', consumes: true, effect: { id: 'consume_nutrition', satiety: 20, hydration: 0 } })

describe('eating with cutlery: the fork in the working hand, the food in the other', () => {
  const setup = (withFood: boolean) => {
    const room = makeRoom({ catalog: [...demoItems('en'), FORK, BOWL], scenery: { table: null, shelf: null } })
    room.spawn('test_fork', [0.25, 0, -0.9], 0)
    const bowl = withFood ? room.spawn('test_bowl', [-0.25, 0, -0.9], 0) : null
    for (let k = 0; k < 30; k++) room.update(1 / 60)
    room.look([0.25, 1.0, 0], [0.25, 0.02, -0.9])
    room.grab()
    for (let k = 0; k < 10; k++) room.update(1 / 60)
    if (withFood) {
      room.look([-0.25, 1.0, 0], [-0.25, 0.02, -0.9])
      room.grab()
      for (let k = 0; k < 10; k++) room.update(1 / 60)
    }
    return { room, bowl }
  }

  it('the fork eats the food of the other hand: its effect, and the food is gone at the end; the fork stays', () => {
    const { room, bowl } = setup(true)
    expect(room.useItem('eat_with_cutlery')).toBe(true)
    for (let k = 0; k < 300; k++) room.update(1 / 60)
    const used = room.log.entries({ type: 'used_item' })
    expect(used).toHaveLength(1)
    expect(used[0]?.text).toContain('test_bowl')
    expect(room.spawned().some((o) => o.objectId === bowl?.objectId)).toBe(false)
    expect(room.spawned().some((o) => o.itemId === 'test_fork')).toBe(true)
  })

  it('without food in the other hand the fork does nothing, and the player is told', () => {
    const { room } = setup(false)
    expect(room.useItem('eat_with_cutlery')).toBe(false)
    expect(room.log.entries({ type: 'used_item' })).toEqual([])
  })
})

describe('the body steps up to a point and stops at what stands in front, never shoving it (the table the second can was on tipped over)', () => {
  it('a hand sent to a point on the far side of a chair: the body stops at the chair and the chair stays where it was', () => {
    const room = makeRoom({ catalog: demoItems('en'), scenery: { table: null, shelf: null } })
    room.setAvatar(bodyWithArms())
    let host: ModuleHost | null = null
    room.loadModule({ id: 'probe', name: 'Probe', group: 'Probe', items: () => [], attach: (h) => ((host = h), () => undefined) })
    const chair = room.spawn('chair', [0, 0, -1.6], 0)
    for (let k = 0; k < 60; k++) room.update(1 / 60)
    const at = chair.root.position.clone()
    room.look([0, 1.65, -0.4], [0, 0.6, -2.3])
    let acted = 0
    expect((host as ModuleHost | null)?.gesture?.({ gesture: 'press', at: () => [0, 0.6, -2.3], onAct: () => void acted++ })).toBe(true)
    for (let k = 0; k < 240; k++) room.update(1 / 60)
    expect(acted).toBe(1)
    expect(chair.root.position.distanceTo(at)).toBeLessThan(0.01)
    expect(room.log.entries({ type: 'bump' })).toEqual([])
  })
})
