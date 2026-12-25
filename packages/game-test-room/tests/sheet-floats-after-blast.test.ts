import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-contracts'
import { makeRoom } from './helpers'
import { roomPhysics } from './support/room-physics'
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

type Boxes = ReadonlyMap<string, ReadonlyArray<readonly number[]>>

/** Gap (m) between two things that touch: the engine's contacts settle within a millimetre or two of the drawn faces. */
const TOUCH = 0.005

const lowestOf = (boxes: ReadonlyArray<readonly number[]>): readonly number[] => boxes.reduce((low, box) => (box[1]! < low[1]! ? box : low))

/** Whether the object's lowest box touches the ground, or the top of a box of an object that itself comes down to the ground the same way. */
const reachesGround = (id: string, all: Boxes, seen: ReadonlySet<string> = new Set()): boolean => {
  const low = lowestOf(all.get(id)!)
  if (low[1]! <= TOUCH) return true
  const path = new Set([...seen, id])
  return [...all].some(
    ([other, boxes]) =>
      !path.has(other) &&
      boxes.some((o) => Math.abs(o[4]! - low[1]!) <= TOUCH && o[0]! < low[3]! && o[3]! > low[0]! && o[2]! < low[5]! && o[5]! > low[2]!) &&
      reachesGround(other, all, path),
  )
}

/**
 * The rule is "nothing hangs in the air" (§12), not "the panel is on the floor": it was `box[1] < 0.05`, which failed a panel asleep on top of its own feet (6 cm high).
 * The scene is almost symmetric, so the order of the engine's bodies decides where the panel comes to rest, and one body 500 m away changes that order. Charge at height 1:
 *
 * | scene                                                        | panel's lowest point |
 * | a body per part of the wall behind                           | 0.000 m (floor)      |
 * | the wall's 48 bricks in one compound                         | 0.060 m (its feet)   |
 * | the compound + 47 far bodies (the indices of the first row)  | 0.000 m, same to the byte for 600 frames |
 * | a body per part + 1 far body                                 | 0.060 m (its feet)   |
 *
 * So the panel must be asleep, no higher than its feet are, and held by something that comes down to the ground.
 */
describe('a steel sheet whose feet the blast takes does not stay in the air (§12)', () => {
  it.each([
    { height: 0, farBodies: 0 },
    { height: 1, farBodies: 0 },
    // other body indices, the other resting place
    { height: 1, farBodies: 47 },
  ])('charge at height $height, $farBodies far bodies: what is left of the sheet comes down and rests', { timeout: 60000 }, ({ height, farBodies }) => {
    const physics = roomPhysics()
    for (let i = 0; i < farBodies; i++) physics.world.createBody({ shape: { kind: 'box', half: [0.1, 0.1, 0.1] }, motion: 'static', position: [500 + i, -400, 500], layer: 'static', user: 0 })
    const room = makeRoom({ physics, frameBudgetMs: Infinity, debris: { eventBudgetMs: Infinity } })
    room.look([0, 1.7, -2], [0, 1.7, -6])
    const sheet = room.spawn('steel_sheet', [0, 0, -3.3], 0).objectId
    run(room, 0.5)
    // the feet as they stand in the scene: the sheet's boxes on the ground
    const footTop = Math.max(...room.renderer.shownBoxes(sheet).filter((box) => box[1]! <= TOUCH).map((box) => box[4]!))
    charge(room, [0, height, -0.8], 5)
    run(room, 10)
    const ids = [sheet, ...room.renderer.pieces().map((p) => p.objectId)]
    // the sheet and what came off it lie within a metre or two of where it stood (the table and the shelf the room also has are other objects)
    const near = (box: readonly number[]): boolean => box[0]! > -2 && box[3]! < 2 && box[2]! > -5 && box[5]! < -2
    const boxes = ids.flatMap((id) => room.renderer.shownBoxes(id).filter(near).map((box) => ({ id, box })))
    const sheetBox = room.renderer.shownBoxes(sheet)
    // the panel is still drawn by the sheet: an empty list would pass the checks below on nothing
    expect(sheetBox.length).toBeGreaterThan(0)
    const lowest = lowestOf(sheetBox)[1]!
    // the panel came down from the 0.6 m it had over its feet: no higher than on top of them
    expect(lowest).toBeLessThanOrEqual(footTop + TOUCH)
    expect(room.renderer.pieces().find((p) => p.objectId === sheet)?.sleeping).toBe(true)
    const byId = new Map(ids.map((id) => [id, room.renderer.shownBoxes(id).filter(near)] as const).filter(([, own]) => own.length > 0))
    byId.set(sheet, sheetBox)
    expect(reachesGround(sheet, byId), `the panel hangs with its lowest point at ${lowest.toFixed(3)} m`).toBe(true)
    // the rule itself sees a gap: the same panel 2 cm higher is held by nothing
    const lifted = sheetBox.map(([x0, y0, z0, x1, y1, z1]): (typeof sheetBox)[number] => [x0, y0 + 0.02, z0, x1, y1 + 0.02, z1])
    expect(reachesGround(sheet, new Map(byId).set(sheet, lifted))).toBe(false)
    // and every other piece of it is on the floor or on the top of another
    for (const id of new Set(boxes.map((b) => b.id))) {
      const own = boxes.filter((b) => b.id === id).map((b) => b.box)
      const others = boxes.filter((o) => o.id !== id).map((o) => o.box)
      expect(held(lowestOf(own), others), `${id} hangs with its lowest point at ${lowestOf(own)[1]!.toFixed(2)} m`).toBe(true)
    }
  })
})
