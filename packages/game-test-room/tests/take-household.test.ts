import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { interactionHandsFor, liftCheckFor } from '@adatechnology/game-player'
import { furnitureSpec } from '@adatechnology/game-floorplan-three'
import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import { householdItems, householdRoom } from './support/household-room'

// The guard of the class "a free household piece, or a book, taken off the floor or the shelf" (owner, 2026-12-10; the map of what can be taken, bugs-prints/mapa-pegar-do-chao.md):
// EVERY free piece of the household module (not pushed, not fixed) is taken or refused by the lift rules, in the first person and the third, the hands one or two by the rule of hands.ts,
// and the body goes down for it; every book of the room's bookcase comes off the shelf in one hand. A refusal carries its reason and the body stays up.

type Mode = 'first' | 'third'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const withBody = (room: TestRoom): void => {
  const body = new THREE.Group()
  const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  shoulders.R.position.set(0.2, 1.3, 0)
  shoulders.L.position.set(-0.2, 1.3, 0)
  body.add(shoulders.R, shoulders.L)
  room.setAvatar({ root: body, update: () => undefined, hand: () => new THREE.Object3D(), shoulder: (side) => shoulders[side], setView: () => undefined })
}

const free = (await householdItems()).filter((item) => !item.pushable)

describe.each(['first', 'third'] as const)('every free household piece, in %s person', (mode: Mode) => {
  it.each(free.map((item) => [item.id] as const))('%s', async (id) => {
    const { room } = await householdRoom()
    rooms.push(room)
    withBody(room)
    const piece = room.spawn(id, [0, 0.005, -0.8], 0)
    for (let k = 0; k < 40; k++) room.update(1 / 60)
    const box = new THREE.Box3().setFromObject(piece.root)
    const middle = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    room.look([middle.x, 1.7, middle.z + 0.8], [middle.x, middle.y, middle.z])
    const sizes: [number, number, number] = [size.x, size.y, size.z]
    const taken = room.grab()
    room.setCameraMode(mode)
    const crouch: number[] = []
    for (let k = 0; k < 480; k++) {
      room.update(1 / 60)
      crouch.push(room.avatarState().squat ?? 0)
    }
    if (!taken) {
      // refused with its reason (the lift rules' from the mass and box the room measured, the reach's, or `fixed` for what is built into the house), and the body never went down for it
      const refused = room.log.entries({ type: 'grab_refused' }).at(-1)?.data as { reason: string; massKg?: number; size?: [number, number, number] } | undefined
      if (refused?.reason === 'fixed') expect(piece.movable, 'fixed to the house: not a loose piece').toBe(false)
      else if (refused) expect(refused.reason, 'the lift rules say so too').toBe(liftCheckFor({ massKg: refused.massKg ?? 0, size: refused.size ?? sizes }).verdict)
      else if (room.log.entries({ type: 'hands_refused' }).length > 0) expect(room.log.entries({ type: 'hands_refused' }).at(-1)?.data, 'the reach says why').toMatchObject({ reason: expect.stringMatching(/too_high|no_room/) })
      else expect(piece.movable, 'not even offered for taking: heavier than the room carries').toBe(false)
      expect(room.spawned().map((spawned) => spawned.objectId), 'still there, to be used').toContain(piece.objectId)
      expect(Math.max(...crouch), 'never went down for it').toBe(0)
      return
    }
    if (!piece.movable) {
      // a fixed piece is never lifted; what the hand took is something out of it (a bottle in a sink's cupboard), and the piece stays where it is
      expect(room.log.entries({ type: 'take_contents' }), 'the hand took a content of it').toHaveLength(1)
      expect(room.spawned().map((spawned) => spawned.objectId), 'the piece stays').toContain(piece.objectId)
      return
    }
    const grabs = room.log.entries({ type: 'grab' })
    expect(grabs, 'the hand closed on it').toHaveLength(1)
    const massKg = (grabs[0]?.data as { massKg: number }).massKg
    expect(liftCheckFor({ massKg, size: sizes }).verdict, 'the lift rules let it go up').toBe('ok')
    expect(room.handsHeld(), 'one hand or two by the rule of hands.ts').toEqual({ working: interactionHandsFor({ massKg, size: sizes }) === 2 ? 'both' : 'R', other: null })
    expect(crouch.at(-1), 'standing again').toBeLessThan(0.01)
  })
})

describe('what is built into the house is refused as fixed, with its reason', () => {
  const builtIn = ['wall_socket', 'wall_switch', 'electrical_panel', 'power_meter', 'conduit_run', 'bathroom_cabinet', 'blinds', 'curtain', 'clothesline', 'fireplace', 'well']
  it.each(builtIn.map((id) => [id] as const))('%s', async (id) => {
    const { room } = await householdRoom()
    rooms.push(room)
    withBody(room)
    const piece = room.spawn(id, [0, 0.005, -0.8], 0)
    for (let k = 0; k < 40; k++) room.update(1 / 60)
    expect(piece.movable, 'fixed to the house').toBe(false)
    const spawnedKg = (room.log.entries({ type: 'spawn' }).at(-1)?.data as { massKg: number }).massKg
    if (id === 'fireplace' || id === 'well') expect(spawnedKg, 'masonry, far over what a person lifts').toBeGreaterThan(500)
  })
})

describe.each(['first', 'third'] as const)('every book of the bookcase, in %s person', (mode: Mode) => {
  const spec = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument }).spec
  const books = (typeof spec === 'function' ? [] : spec.parts).filter((part) => part.hands === 1 && part.tags?.includes('book')).map((part) => part.id)
  it('the bookcase has books', () => expect(books.length).toBeGreaterThan(0))
  it.each(books.map((book) => [book] as const))('%s', (book) => {
    const shelf = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument })
    const room = makeRoom({ scenery: { table: null, shelf: { spec: shelf.spec, position: [0, 0, -0.8], build: shelf.build, free: true } } as never })
    rooms.push(room)
    withBody(room)
    for (let k = 0; k < 40; k++) room.update(1 / 60)
    const box = room.renderer.shownBoxes('shelf', book)[0]
    expect(box, 'the book is drawn').toBeDefined()
    const at: [number, number, number] = [(box![0] + box![3]) / 2, (box![1] + box![4]) / 2, (box![2] + box![5]) / 2]
    room.look([at[0], 1.7, at[2] + 0.8], at)
    const taken = room.grab()
    room.setCameraMode(mode)
    for (let k = 0; k < 300; k++) room.update(1 / 60)
    if (!taken || room.log.entries({ type: 'hands_refused' }).length > 0) {
      // not within what the body reaches (a low shelf behind the case's front): said to the player with its reason, never a hand through the case
      expect(room.log.entries({ type: 'hands_refused' }).at(-1)?.data, 'the reach says why').toMatchObject({ reason: expect.stringMatching(/too_high|no_room/) })
      return
    }
    const grabs = room.log.entries({ type: 'grab' })
    expect(grabs, 'in the hand').toHaveLength(1)
    expect(grabs[0]?.data).toMatchObject({ hands: 1 })
  })
})
