import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { ItemControl, ModuleHost } from '@adatechnology/game-contracts'

import type { RoomAvatar, TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

/** A body with shoulders: what the room's gesture needs to play a hand. */
const bodyWithArms = (): RoomAvatar => {
  const root = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.45, 0)
  shoulders.L.position.set(-0.2, 1.45, 0)
  root.add(shoulders.R, shoulders.L)
  return { root, update: () => undefined, hand: () => shoulders.R, shoulder: (side) => shoulders[side] }
}

const hostOf = (room: ReturnType<typeof makeRoom>): ModuleHost => {
  let host: ModuleHost | null = null
  const attach = (h: ModuleHost): (() => void) => {
    host = h
    return () => undefined
  }
  room.loadModule({ id: 'probe', name: 'Probe', group: 'Probe', items: () => [], attach })
  if (!host) throw new Error('the module was not attached')
  return host
}

describe('ModuleHost.gesture of the room (CLAUDE.md §18): the body works the thing, or says why not', () => {
  it('a room without a body leaves the gesture out, so the module works the thing at once', () => {
    const room = makeRoom()
    expect(hostOf(room).gesture).toBeUndefined()
  })

  it('with a body, the hand goes and the thing is worked once, when the hand gets there', () => {
    const room = makeRoom()
    room.setAvatar(bodyWithArms())
    room.look([0, 1.7, 0], [0, 1.7, -10])
    const host = hostOf(room)
    let acted = 0
    expect(host.gesture?.({ gesture: 'flip', at: () => [0.2, 1.3, -0.45], onAct: () => void acted++ })).toBe(true)
    expect(acted).toBe(0)
    for (let k = 0; k < 90; k++) room.update(1 / 60)
    expect(acted).toBe(1)
  })

  it('a second gesture while one goes on: false, nothing worked, and the refusal is in the log', () => {
    const room = makeRoom()
    room.setAvatar(bodyWithArms())
    room.look([0, 1.7, 0], [0, 1.7, -10])
    const host = hostOf(room)
    let second = 0
    expect(host.gesture?.({ gesture: 'press', at: () => [0.2, 1.3, -0.45], onAct: () => undefined })).toBe(true)
    expect(host.gesture?.({ gesture: 'press', at: () => [0.2, 1.3, -0.45], onAct: () => void second++ })).toBe(false)
    for (let k = 0; k < 90; k++) room.update(1 / 60)
    expect(second).toBe(0)
    expect(room.log.entries({ type: 'hands_refused' }).map((e) => e.data?.reason)).toEqual(['busy'])
  })

  it('a pistol in each hand: no hand is free, false, nothing worked, "hands full" in the log', () => {
    const room = makeRoom()
    room.setAvatar(bodyWithArms())
    room.setTool('glock_17')
    expect(room.setOffTool('glock_17')).toBe(true)
    for (let k = 0; k < 40; k++) room.update(1 / 60)
    const host = hostOf(room)
    let acted = 0
    expect(host.gesture?.({ gesture: 'press', at: () => [0.2, 1.3, -0.45], onAct: () => void acted++ })).toBe(false)
    for (let k = 0; k < 90; k++) room.update(1 / 60)
    expect(acted).toBe(0)
    expect(room.log.entries({ type: 'hands_refused' }).map((e) => e.data?.reason)).toEqual(['hands_full'])
  })

  it('the body knocked down in the middle: the gesture stops and the thing is not worked', () => {
    const room = makeRoom()
    room.setAvatar(bodyWithArms())
    room.look([0, 1.7, 0], [0, 1.7, -10])
    const host = hostOf(room)
    let acted = 0
    expect(host.gesture?.({ gesture: 'turn', at: () => [0.2, 1.3, -0.45], onAct: () => void acted++ })).toBe(true)
    room.update(1 / 60)
    room.setAvatarState({ down: true })
    for (let k = 0; k < 90; k++) room.update(1 / 60)
    expect(acted).toBe(0)
  })
})

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}

/** A box with one button the menu lists (`Turn on`), available while `power.on`; `runs` counts what the button did. */
const tvWith = (power: { on: boolean }, runs: { count: number }): TestRoomItem => ({
  id: 'tv_box',
  name: 'TV',
  group: 'Test',
  build: (T) => {
    const root = new T.Group()
    const body = new T.Mesh(new T.BoxGeometry(0.8, 0.5, 0.2), new T.MeshStandardMaterial())
    body.name = 'body'
    body.position.set(0, 0.25, 0)
    root.add(body)
    return root
  },
  spec: { name: 'tv', parts: [{ id: 'body', material: 'plastic', mass: 8, shape: { kind: 'box', size: [0.8, 0.5, 0.2] }, position: [0, 0.25, 0] }], joints: [] },
  movable: false,
  controls: () => ({
    list: (): readonly ItemControl[] => [{ id: 'power', label: 'Turn on', gesture: 'press', at: [0.3, 0.4, 0.1], available: power.on, ...(power.on ? {} : { reason: 'No power' }) }],
    run: () => {
      runs.count++
      return { ok: true, text: 'The TV is on' }
    },
    update: () => undefined,
    dispose: () => undefined,
  }),
})

describe('a control worked from the menu (runControl of the room)', () => {
  const setup = () => {
    const power = { on: true }
    const runs = { count: 0 }
    const room = makeRoom({ catalog: [...demoItems('en'), tvWith(power, runs)], scenery: { table: null, shelf: null } })
    room.setAvatar(bodyWithArms())
    room.spawn('tv_box', [0, 0.6, -1.2], 0)
    room.look([0, 1.6, 0], [0, 0.85, -1.2])
    return { room, power, runs }
  }

  it('the power cut between the menu and the pick: refused at once with its reason, the hand never goes and the TV never runs', () => {
    const { room, power, runs } = setup()
    press('KeyU')
    power.on = false
    press('Digit1')
    for (let k = 0; k < 90; k++) room.update(1 / 60)
    expect(runs.count).toBe(0)
    expect(room.log.entries({ type: 'control' }).map((e) => [e.text, e.data?.ok])).toEqual([['No power', false]])
  })

  it('with power: the hand goes to the button and the TV runs once, when the hand is there', () => {
    const { room, runs } = setup()
    press('KeyU')
    press('Digit1')
    expect(runs.count).toBe(0)
    for (let k = 0; k < 120; k++) room.update(1 / 60)
    expect(runs.count).toBe(1)
  })

  it('a pistol in each hand: the button is not pressed, and the player is told the hands are full', () => {
    const { room, runs } = setup()
    room.setTool('glock_17')
    expect(room.setOffTool('glock_17')).toBe(true)
    for (let k = 0; k < 40; k++) room.update(1 / 60)
    room.look([0, 1.6, 0], [0, 0.85, -1.2])
    press('KeyU')
    press('Digit1')
    for (let k = 0; k < 120; k++) room.update(1 / 60)
    expect(runs.count).toBe(0)
    expect(room.log.entries({ type: 'hands_refused' }).map((e) => e.data?.reason)).toEqual(['hands_full'])
  })
})

describe('a piece put in the bag from the menu (stowAimed of the room)', () => {
  it('the hand closes on the cup and it goes in the bag when the hand is there, not when the menu is picked', () => {
    const room = makeRoom({ catalog: demoItems('en'), scenery: { table: null, shelf: null } })
    room.setAvatar(bodyWithArms())
    room.spawn('coffee_cup', [0, 0, -1.5], 0)
    room.look([0, 1.0, 0], [0, 0.06, -1.5])
    press('KeyU')
    press('Digit2')
    expect(room.log.entries({ type: 'pickup_bag' })).toHaveLength(0)
    for (let k = 0; k < 120; k++) room.update(1 / 60)
    expect(room.log.entries({ type: 'pickup_bag' })).toHaveLength(1)
  })

  it('a pistol in each hand: the cup stays where it is and the player is told the hands are full', () => {
    const room = makeRoom({ catalog: demoItems('en'), scenery: { table: null, shelf: null } })
    room.setAvatar(bodyWithArms())
    room.setTool('glock_17')
    expect(room.setOffTool('glock_17')).toBe(true)
    for (let k = 0; k < 40; k++) room.update(1 / 60)
    room.spawn('coffee_cup', [0, 0, -1.5], 0)
    room.look([0, 1.0, 0], [0, 0.06, -1.5])
    press('KeyU')
    press('Digit2')
    for (let k = 0; k < 120; k++) room.update(1 / 60)
    expect(room.log.entries({ type: 'pickup_bag' })).toHaveLength(0)
    expect(room.log.entries({ type: 'hands_refused' }).map((e) => e.data?.reason)).toEqual(['hands_full'])
  })
})
