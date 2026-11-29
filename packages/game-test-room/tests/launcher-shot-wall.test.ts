import * as THREE from 'three'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import type { HostEvent } from '@adatechnology/game-contracts'
import type { Vec3 } from '@adatechnology/game-destruction'

import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import type { TestRoom } from '../src'

const FRAME = 1 / 60
/** The wall of the houses the page puts 11 m ahead (`wallPiece`, examples/test-room), 15 cm thick, its face to the player at z = -10.925. */
const WALL_Z = -11
const STAND_Z = -6
const SPOT: Vec3 = [0.4, 1.4, WALL_Z]
/** The owner's run (2026-11-29): rounds of a pistol, a shotgun and a rifle at one place of the wall, then a grenade launcher at that place. */
const GUNS = ['glock_17', 'shotgun_pump_12', 'colt_m4a1'] as const

type Explosion = Extract<HostEvent, { type: 'explosion' }>

const run = (room: TestRoom, seconds: number, until?: () => boolean): void => {
  for (let elapsed = 0; elapsed < seconds && !until?.(); elapsed += FRAME) room.update(FRAME)
}

const houseWallRoom = () => {
  const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
  const room = makeRoom({ scenery: { target_wall: { spec: wall.spec, position: [0, 0, WALL_Z], build: wall.build, follow: wall.follow }, table: null, shelf: null } })
  const explosions: Explosion[] = []
  room.loadModule({ id: 'spy', name: 'spy', group: 'spy', items: () => [], attach: (host) => host.on((event) => event.type === 'explosion' && explosions.push(event)) })
  run(room, 1)
  const fire = (weapon: string, target: Vec3, rounds: number): void => {
    room.setTool(weapon)
    run(room, 0.5)
    for (let fired = 0; fired < rounds; ) {
      room.tool.refill()
      room.look([0.3, 1.6, STAND_Z], target)
      if (room.use() === 'ok') fired++
      run(room, 0.3)
    }
  }
  return { room, explosions, fire }
}

const LAUNCHERS = ['m203', 'm32_mgl', 'rpg_7'] as const

describe('the wall of the houses after one round', () => {
  it('is still met by every ray, not only away from the hole: the engine no longer holds its plain mesh once the breach draws it again, so it is tried by its shape', () => {
    const { room, fire } = houseWallRoom()
    const met = () => {
      let count = 0
      for (let y = 0.7; y <= 2.8; y += 0.3) for (let x = -4.6; x <= 4.6; x += 0.4) if (room.world.raycast([x, y, -9], [0, 0, -1], 5)) count++
      return count
    }
    const before = met()
    fire('glock_17', SPOT, 1)
    run(room, 1)
    expect(met()).toBe(before)
  })
})

describe('the wall of the houses, shot at one place by every kind of gun, still stops a grenade at that place', () => {
  for (const launcher of LAUNCHERS) {
    it(`${launcher}: after a pistol, a shotgun and a rifle at the spot, the round bursts on the wall, not past it`, () => {
      const { room, explosions, fire } = houseWallRoom()
      for (const gun of GUNS) fire(gun, SPOT, 4)
      const before = explosions.length
      fire(launcher, SPOT, 1)
      run(room, 4, () => explosions.length > before)
      const blast = explosions[before]
      expect(blast, launcher).toMatchObject({ type: 'explosion', cause: 'impact' })
      // at the face of the wall (within the round's own length), not past it
      expect(blast!.point[2], launcher).toBeGreaterThan(WALL_Z + 0.075 - 0.3)
    })
  }
})
