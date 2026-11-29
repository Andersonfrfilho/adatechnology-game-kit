import { describe, expect, it } from 'vitest'
import type { AnimationClipSpec, ItemControls } from '@adatechnology/game-contracts'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'
import { eActions } from '../src/aimed-actions'
import type { ActionEntry } from '../src/action-menu'
import type { TestRoomItem } from '../src'

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) room.update(1 / 60)
}
const menu = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('[data-action-menu]')].at(-1)
const listed = (): string[] => [...(menu()?.querySelectorAll<HTMLElement>('button') ?? [])].map((button) => button.dataset.action ?? '')
const picked = (): string | undefined => menu()?.querySelector<HTMLElement>('button.picked')?.dataset.action

const entry = (id: string, available = true): ActionEntry => ({ id, label: id, keyLabel: 'E', available, run: () => undefined })

const OPEN: AnimationClipSpec = { id: 'open_door', duration: 1, keys: [{ t: 0, parts: { door: { rotation: [0, 0, 0] } } }, { t: 1, parts: { door: { rotation: [0, -1.4, 0] } } }] }
/** A wardrobe: a body standing on the floor to be pushed, with a door that opens. */
const wardrobe = (controls?: TestRoomItem['controls']): TestRoomItem => ({
  id: 'wardrobe',
  name: 'wardrobe',
  group: 'Furniture',
  build: (T) => {
    const root = new T.Group()
    const body = new T.Mesh(new T.BoxGeometry(0.8, 1.6, 0.5), new T.MeshStandardMaterial())
    body.position.set(0, 0.8, 0)
    const door = new T.Group()
    door.name = 'door'
    door.position.set(-0.4, 0.8, 0.26)
    const leaf = new T.Mesh(new T.BoxGeometry(0.8, 1.5, 0.02), new T.MeshStandardMaterial())
    leaf.position.set(0.4, 0, 0)
    door.add(leaf)
    root.add(body, door)
    return root
  },
  spec: {
    name: 'wardrobe',
    parts: [
      { id: 'body', material: 'mdf', mass: 60, shape: { kind: 'box', size: [0.8, 1.6, 0.5] }, position: [0, 0.8, 0] },
      { id: 'door', material: 'mdf', mass: 6, shape: { kind: 'box', size: [0.8, 1.5, 0.02] }, position: [-0.4, 0.8, 0.26] },
    ],
    joints: [{ id: 'hinge', a: 'body', b: 'door', kind: 'hinge' }],
  },
  movable: false,
  pushable: true,
  animations: [OPEN],
  ...(controls ? { controls } : {}),
})

describe('what E does on the aimed piece', () => {
  it('orders opening and using before taking, and taking before pushing, leaving out what E does not do or cannot do now', () => {
    const order = eActions([entry('push'), entry('store'), entry('grab'), entry('control:tv', false), entry('control:wash'), entry('open'), entry('sit')])
    expect(order.map((e) => e.id)).toEqual(['open', 'control:wash', 'grab', 'push'])
  })

  it('on a piece that opens and is pushed, offers the choice with open picked first, and E opens it without pushing', () => {
    const room = makeRoom({ catalog: [...demoItems('en'), wardrobe()], scenery: { table: null, shelf: null } })
    const so = room.spawn('wardrobe', [0, 0, -4], 0)
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.74])
    press('KeyE')
    expect(listed()).toEqual(['open', 'push'])
    expect(picked()).toBe('open')
    expect(room.push.state).toBeNull()
    press('KeyE')
    run(room, 2)
    expect(menu()?.classList.contains('open')).toBe(false)
    expect(room.leafOpening(so.objectId)).toBe(1)
    expect(room.push.state).toBeNull()
  })

  it('does the one thing at once when the piece allows only one', () => {
    const room = makeRoom({ catalog: demoItems('en'), scenery: { table: null, shelf: null } })
    room.spawn('coffee_cup', [0, 0, -1.5], 0)
    room.look([0, 1.0, 0], [0, 0.06, -1.5])
    press('KeyE')
    expect(menu()?.classList.contains('open')).toBe(false)
    expect(room.log.entries({ type: 'grab' }).length).toBeGreaterThan(0)
  })
})

describe('the controls of a piece in the menu', () => {
  it('lists the piece’s own controls, greys the one it cannot do now with why, and runs the one picked', () => {
    const ran: string[] = []
    const controls = (): ItemControls => ({
      list: () => [
        { id: 'tv_on', label: 'Turn on the TV', available: true },
        { id: 'channel', label: 'Change channel', available: false, reason: 'Turn it on first' },
      ],
      run: (id) => (ran.push(id), { ok: true, text: `did ${id}` }),
      update: () => undefined,
      dispose: () => undefined,
    })
    const room = makeRoom({ catalog: [...demoItems('en'), wardrobe(controls)], scenery: { table: null, shelf: null } })
    room.spawn('wardrobe', [0, 0, -4], 0)
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.74])
    press('KeyU')
    expect(listed()).toEqual(['open', 'control:tv_on', 'control:channel', 'push'])
    const channel = menu()?.querySelector<HTMLButtonElement>('[data-action="control:channel"]')
    expect(channel?.disabled).toBe(true)
    expect(channel?.textContent).toContain('Turn it on first')
    press('Digit3')
    expect(ran).toEqual([])
    press('Digit2')
    expect(ran).toEqual(['tv_on'])
    expect(room.log.entries({ type: 'control' }).at(-1)?.text).toBe('did tv_on')
  })
})
