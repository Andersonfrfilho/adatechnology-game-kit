import * as THREE from 'three'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '@adatechnology/game-destruction'
import type { MaterialDef, Vec3 } from '@adatechnology/game-destruction'
import explosives from '../../game-weapons/src/data/explosives.json'

import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import type { TestRoom } from '../src'

const FRAME = 1 / 60
const WALL_Z = -11
/** Just off the face of the 15 cm wall, on the player's side. */
const FACE: Vec3 = [0.4, 1.4, WALL_Z + 0.2]
/** Side of the square each ray of the grid stands for, m. */
const STEP = 0.05

/** Brick as it was before it had a shot value of its own: what the blast of a charge opens must not depend on it. */
const soft = (): MaterialDef => {
  const { hits: _hits, ...brick } = MATERIALS.find((material) => material.id === 'brick')!
  return brick
}

const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += FRAME) room.update(FRAME)
}

/** Area (m²) of the wall near the charge that a ray through it no longer meets. */
const openArea = (room: TestRoom): number => {
  let open = 0
  for (let y = 0.4; y < 2.6; y += STEP)
    for (let x = -1.1; x < 1.9; x += STEP) if (room.world.raycast([x, y, -9], [0, 0, -1], 3)?.object !== 'target_wall') open++
  return open * STEP * STEP
}

const houseWallRoom = (materials: MaterialDef[]): TestRoom => {
  const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
  const room = makeRoom({ worldOptions: { materials }, scenery: { target_wall: { spec: wall.spec, position: [0, 0, WALL_Z], build: wall.build, follow: wall.follow }, table: null, shelf: null } })
  run(room, 1)
  return room
}

const openedByCharge = (id: string, materials: MaterialDef[]): number => {
  const room = houseWallRoom(materials)
  const charge = explosives.find((entry) => entry.id === id)!
  room.world.explode(FACE, charge.energy!, charge.injuryRadius, 'player', { charge: { tnt: charge.tnt, casing: charge.casing } as never })
  run(room, 3)
  return openArea(room)
}

const openedByLauncher = (weapon: string, materials: MaterialDef[]): number => {
  const room = houseWallRoom(materials)
  room.setTool(weapon)
  run(room, 0.5)
  room.tool.refill()
  room.look([0.3, 1.6, -6], [0.4, 1.4, WALL_Z])
  expect(room.use()).toBe('ok')
  run(room, 6)
  return openArea(room)
}

const CASES: ReadonlyArray<readonly [string, (id: string, materials: MaterialDef[]) => number]> = [
  ...['m67', 'pipe_bomb', 'dynamite', 'c4'].map((id) => [id, openedByCharge] as const),
  ...['m203', 'm32_mgl', 'rpg_7'].map((id) => [id, openedByLauncher] as const),
]
/** How far apart the two areas may be, m²: a few bricks (one face is 0.017 m²). */
const APART = 0.1

describe('the wall of the houses opened by a charge, whatever a shot takes out of a brick', () => {
  for (const [id, openedBy] of CASES) {
    it(`${id} opens about the same area as before`, () => {
      const before = openedBy(id, [soft()])
      const after = openedBy(id, [])
      process.stdout.write(`${id}: open area ${before.toFixed(3)} m² before, ${after.toFixed(3)} m² after\n`)
      expect(before).toBeGreaterThan(0)
      expect(Math.abs(after - before)).toBeLessThanOrEqual(APART)
    })
  }
})
