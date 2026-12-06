// What the body stands in is used without aiming at it: under a shower the eye looks at the wall, and E (with the bottle of shampoo in the hand, or with the hands
// free) does the stall's use. Before, E only read the aim: with a piece in the hand it always let the piece go, and with the eye on the wall it did nothing.
import { describe, expect, it } from 'vitest'
import type { ItemControls } from '@adatechnology/game-contracts'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'
import type { TestRoomItem } from '../src'

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) room.update(1 / 60)
}

/** A shower stall: a tray on the floor and a post at a back corner, with one use of its own. */
const stall = (ran: string[]): TestRoomItem => {
  const controls = (): ItemControls => ({
    list: () => [{ id: 'shampoo_hair', label: 'Shampoo your hair', available: true }],
    run: (id) => (ran.push(id), { ok: true, text: `did ${id}` }),
    update: () => undefined,
    dispose: () => undefined,
  })
  return {
    id: 'stall',
    name: 'stall',
    group: 'Bathroom',
    build: (T) => {
      const root = new T.Group()
      const tray = new T.Mesh(new T.BoxGeometry(1.2, 0.04, 1.2), new T.MeshStandardMaterial())
      tray.position.set(0, 0.02, 0)
      const post = new T.Mesh(new T.BoxGeometry(0.04, 2.1, 0.04), new T.MeshStandardMaterial())
      post.position.set(-0.58, 1.05, -0.58)
      root.add(tray, post)
      return root
    },
    spec: {
      name: 'stall',
      parts: [
        { id: 'tray', material: 'mdf', mass: 20, shape: { kind: 'box', size: [1.2, 0.04, 1.2] }, position: [0, 0.02, 0] },
        { id: 'post', material: 'mdf', mass: 2, shape: { kind: 'box', size: [0.04, 2.1, 0.04] }, position: [-0.58, 1.05, -0.58] },
      ],
      joints: [{ id: 'fix', a: 'tray', b: 'post', kind: 'hinge' }],
    },
    movable: false,
    controls,
  }
}

describe('the uses of what the body stands in', () => {
  it('E with the hands free and the eye on nothing does the stall’s use', () => {
    const ran: string[] = []
    const room = makeRoom({ catalog: [...demoItems('en'), stall(ran)], scenery: { table: null, shelf: null } })
    room.spawn('stall', [0, 0, -3], 0)
    room.look([0, 1.7, -3], [0, 1.7, 10])
    run(room, 0.2)
    press('KeyE')
    expect(ran).toEqual(['shampoo_hair'])
  })

  it('E with a piece in the hand under the stall does its use and keeps the piece in the hand', () => {
    const ran: string[] = []
    const room = makeRoom({ catalog: [...demoItems('en'), stall(ran)], scenery: { table: null, shelf: null } })
    room.spawn('stall', [0, 0, -3], 0)
    room.spawn('coffee_cup', [0, 0, -1.5], 0)
    room.look([0, 1.0, 0], [0, 0.06, -1.5])
    press('KeyE')
    expect(room.log.entries({ type: 'grab' }).length).toBe(1)
    run(room, 1)
    room.look([0, 1.7, -3], [0, 1.7, 10])
    run(room, 0.2)
    press('KeyE')
    expect(ran).toEqual(['shampoo_hair'])
    expect(room.log.entries({ type: 'drop' })).toEqual([])
  })

  it('away from the stall, E with a piece in the hand still lets it go', () => {
    const ran: string[] = []
    const room = makeRoom({ catalog: [...demoItems('en'), stall(ran)], scenery: { table: null, shelf: null } })
    room.spawn('stall', [0, 0, -3], 0)
    room.spawn('coffee_cup', [0, 0, -1.5], 0)
    room.look([0, 1.0, 0], [0, 0.06, -1.5])
    press('KeyE')
    run(room, 1)
    press('KeyE')
    expect(ran).toEqual([])
    expect(room.log.entries({ type: 'drop' }).length).toBe(1)
  })
})
