import * as THREE from 'three'
import { furnitureSpec } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'

const STEP = 1 / 60
const AT: [number, number, number] = [-8, 0, 3]

/**
 * The room's test table (`gourmet_table_small`, six boards on four legs screwed under the corners) with `load` on its top (item id and where along the table, from its
 * middle), one leg shot off: how far it leant at most and how it ended, in degrees.
 */
const shootLeg = (leg: string, size: { w: number; d: number }, load: ReadonlyArray<readonly [string, number]>, type = 'gourmet_table_small'): { peak: number; end: number; isPiece: boolean } => {
  const table = furnitureSpec(THREE, type, { ...size, h: 0.78, options: { chairs: false }, document: fakeDocument })
  const room = makeRoom({ scenery: { target_wall: null, table: null, shelf: null, test_table: { spec: table.spec, position: AT, build: table.build, top: table.top ?? undefined } } as never })
  for (const [item, x] of load) room.spawn(item, [AT[0] + x, 0.78, AT[2]])
  for (let t = 0; t < 1; t += STEP) room.update(STEP)
  const part = table.spec.parts.find((p) => p.id === leg)!
  const aim: [number, number, number] = [AT[0] + part.position[0], 0.35, AT[2] + part.position[2]]
  room.equip('pistol_9mm')
  for (let shots = 0; shots < 20 && room.world.part('test_table', leg)?.status !== 'broken'; shots++) {
    room.look([aim[0] + 0.3, 1.5, aim[2] + 2.5], aim)
    for (let k = 0; k < 30 && room.use() !== 'ok'; k++) room.update(STEP)
    room.update(STEP)
  }
  expect(room.world.part('test_table', leg)?.status).toBe('broken')
  const lean = (): number => {
    const q = room.renderer.pieces().find((p) => p.objectId === 'test_table')?.root.quaternion
    return q ? (2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180) / Math.PI : 0
  }
  let peak = 0
  for (let t = 0; t < 6; t += STEP) {
    room.update(STEP)
    peak = Math.max(peak, lean())
  }
  return { peak, end: lean(), isPiece: room.renderer.pieces().some((p) => p.objectId === 'test_table') }
}

const LONG = { w: 4.4, d: 0.9 }
const SHORT = { w: 1.6, d: 0.8 }

describe('a table that loses a leg settles as its frame gives (spec 023)', () => {
  it('the long table goes over toward the corner that went: its top twists, and the weight goes past the line between two legs', () => {
    const empty = shootLeg('wood_4', LONG, [])
    expect(empty.isPiece).toBe(true)
    expect(empty.end).toBeGreaterThan(30)
    // down on its corner, not thrown: it does not roll over
    expect(empty.peak).toBeLessThan(60)
  })

  it('with a crate beside the leg that went it goes over too, though it starts slowly', () => {
    expect(shootLeg('wood_4', LONG, [['wooden_crate', 1.5]]).end).toBeGreaterThan(30)
  })

  it('the same table 1.6 m long hardly twists: it rocks on its three legs and stands', () => {
    const short = shootLeg('wood_4', SHORT, [])
    expect(short.isPiece).toBe(true)
    expect(short.peak).toBeLessThan(2)
    expect(short.end).toBeLessThan(0.5)
  })

  it('so does the room\'s dining table of 1.6 m, with its cloth tied over the top: the cloth is carried, it does not keep the frame from being told', () => {
    const dining = shootLeg('wood_4', SHORT, [], 'dining_table')
    expect(dining.isPiece).toBe(true)
    expect(dining.peak).toBeLessThan(2)
    expect(dining.end).toBeLessThan(0.5)
  })

  it('two crates on the far end hold the long table on three legs, level: their weight keeps its centre of mass inside the legs left', () => {
    const held = shootLeg('wood_4', LONG, [['wooden_crate', -1.9], ['wooden_crate', -1.5]])
    expect(held.peak).toBeLessThan(2)
    expect(held.end).toBeLessThan(0.5)
  })
})
