import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-contracts'
import { makeRoom } from './helpers'
import type { TestRoom } from '../src'

const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) room.update(1 / 60)
}

const charge = (room: TestRoom, at: Vec3, tnt: number): void => {
  room.world.add(
    { parts: [{ id: 'charge', material: 'steel', shape: { kind: 'box', size: [0.2, 0.2, 0.2] }, position: [0, 0.1, 0], explodes: { energy: tnt * 830_000, radius: 15, lethalRadius: 0, tnt } }] },
    { id: 'probe_charge', position: at },
  )
  room.world.hitPart('probe_charge', 'charge', { type: 'blunt', point: [at[0], at[1] + 0.1, at[2]], direction: [0, -1, 0], energy: 1e9, radius: 0.2 })
}

/** Whether something is under the box `own` (a drawn box of an object): the ground, or the top of a box of another object, within 5 cm below its lowest point. */
const held = (own: readonly number[], others: ReadonlyArray<readonly number[]>): boolean =>
  own[1]! < 0.05 || others.some((o) => o[4]! >= own[1]! - 0.05 && o[4]! <= own[1]! + 0.05 && o[0]! < own[3]! && o[3]! > own[0]! && o[2]! < own[5]! && o[5]! > own[2]!)

describe('a steel sheet whose feet the blast takes does not stay in the air (§12)', () => {
  it.each([0, 1])('charge at height %d: what is left of the sheet comes down and rests', { timeout: 60000 }, (height) => {
    const room = makeRoom({ frameBudgetMs: Infinity, debris: { eventBudgetMs: Infinity } })
    room.look([0, 1.7, -2], [0, 1.7, -6])
    const sheet = room.spawn('steel_sheet', [0, 0, -3.3], 0).objectId
    run(room, 0.5)
    charge(room, [0, height, -0.8], 5)
    run(room, 10)
    const ids = [sheet, ...room.renderer.pieces().map((p) => p.objectId)]
    // the sheet and what came off it lie within a metre or two of where it stood (the table and the shelf the room also has are other objects)
    const near = (box: readonly number[]): boolean => box[0]! > -2 && box[3]! < 2 && box[2]! > -5 && box[5]! < -2
    const boxes = ids.flatMap((id) => room.renderer.shownBoxes(id).filter(near).map((box) => ({ id, box })))
    const sheetBox = room.renderer.shownBoxes(sheet)
    // the panel is still drawn by the sheet: an empty list would pass the check below on nothing
    expect(sheetBox.length).toBeGreaterThan(0)
    // the panel itself is on the floor, not hanging at the 0.6 m it had over its feet
    for (const box of sheetBox) expect(box[1]).toBeLessThan(0.05)
    // and so is every other piece of it: on the floor or on the top of another
    for (const id of new Set(boxes.map((b) => b.id))) {
      const own = boxes.filter((b) => b.id === id).map((b) => b.box)
      const lowest = own.reduce((low, box) => (box[1]! < low[1]! ? box : low))
      const others = boxes.filter((o) => o.id !== id).map((o) => o.box)
      expect(held(lowest, others), `${id} hangs with its lowest point at ${lowest[1]!.toFixed(2)} m`).toBe(true)
    }
  })
})
