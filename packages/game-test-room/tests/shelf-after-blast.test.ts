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

type Box = readonly number[]

/** Whether something is under the box `own`: the ground, or the top of a box of another object, within 5 cm below its lowest point. */
const held = (own: Box, others: readonly Box[]): boolean =>
  own[1]! < 0.05 || others.some((o) => o[4]! >= own[1]! - 0.05 && o[4]! <= own[1]! + 0.05 && o[0]! < own[3]! && o[3]! > own[0]! && o[2]! < own[5]! && o[5]! > own[2]!)

/** Every drawn box of every object of the room, by object (the loose pieces too), except the probe's charge. */
const everything = (room: TestRoom): Array<{ id: string; box: Box }> =>
  [...room.world.ids(), ...room.renderer.pieces().map((p) => p.objectId)]
    .filter((id, i, all) => all.indexOf(id) === i && id !== 'probe_charge')
    .flatMap((id) => room.renderer.shownBoxes(id).map((box) => ({ id, box })))

/** Every object whose lowest drawn box is neither on the ground nor on the top of a box of another object. */
const hanging = (room: TestRoom): string[] => {
  const boxes = everything(room)
  return [...new Set(boxes.map((b) => b.id))].filter((id) => {
    const own = boxes.filter((b) => b.id === id).map((b) => b.box)
    const lowest = own.reduce((low, box) => (box[1]! < low[1]! ? box : low))
    return !held(lowest, boxes.filter((o) => o.id !== id).map((o) => o.box))
  })
}

describe('the shelf of the room after a blast (§12)', () => {
  it('nothing of the room hangs: the top board that came off rests on the uprights that still stand', { timeout: 60000 }, () => {
    const room = makeRoom({ frameBudgetMs: Infinity, debris: { eventBudgetMs: Infinity } })
    room.look([0, 1.7, -2], [0, 1.7, -6])
    room.spawn('steel_sheet', [0, 0, -3.3], 0)
    run(room, 0.5)
    charge(room, [0, 1, -0.8], 5)
    run(room, 10)
    const board = room.renderer.pieces().find((p) => p.objectId !== 'shelf' && room.world.state(p.objectId)?.parts.some((part) => part.id === 'board_1'))
    expect(board, 'the top board is a loose piece of its own').toBeDefined()
    expect(hanging(room)).toEqual([])
  })

  it('and when the uprights go, the board that rested on them comes down', { timeout: 60000 }, () => {
    const room = makeRoom({ frameBudgetMs: Infinity, debris: { eventBudgetMs: Infinity } })
    room.look([0, 1.7, -2], [0, 1.7, -6])
    room.spawn('steel_sheet', [0, 0, -3.3], 0)
    run(room, 0.5)
    charge(room, [0, 1, -0.8], 5)
    run(room, 10)
    for (const [part, x] of [['upright_1', -4.1], ['upright_2', -2.9]] as const) {
      for (let i = 0; i < 30 && room.world.part('shelf', part)?.status !== 'broken'; i++) {
        room.world.hitPart('shelf', part, { type: 'blunt', point: [x, 0.85, 0], direction: [0, 0, -1], energy: 20000, radius: 0.05 })
        run(room, 0.1)
      }
    }
    run(room, 10)
    expect(['upright_1', 'upright_2'].map((part) => room.world.part('shelf', part)?.status)).toEqual(['broken', 'broken'])
    expect(hanging(room)).toEqual([])
    const board = room.renderer.pieces().find((p) => room.world.state(p.objectId)?.parts.some((part) => part.id === 'board_1'))
    expect(room.renderer.shownBoxes(board!.objectId)[0]![1]).toBeLessThan(1.5)
  })
})
