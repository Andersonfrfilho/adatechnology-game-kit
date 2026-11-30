import * as THREE from 'three'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-destruction'

import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'

const FRAME = 1 / 60
const WALL_Z = -11
const SPOT: Vec3 = [0.4, 1.4, WALL_Z]

describe('the hole a grenade opens in the wall of the houses', () => {
  it('crumbles from the wall left round it, never from the middle of the hole where nothing stands, and stops', () => {
    const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
    const room = makeRoom({ scenery: { target_wall: { spec: wall.spec, position: [0, 0, WALL_Z], build: wall.build, follow: wall.follow }, table: null, shelf: null } })
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += FRAME) room.update(FRAME)
    }
    run(1)
    /** Whether the wall is at a point grit falls from: in it, or touching it within 3 cm one way or another. */
    const wallAt = (point: Vec3): boolean =>
      ([[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as Vec3[]).some((d) => (room.world.raycast(point, d, 0.03)?.object ?? '') === 'target_wall')
    // what the trickles throw: a pinch of grit (`chips`, 0.3 m/s) and of dust (0.2 m/s) at a time
    const emitted: { at: number; point: Vec3 }[] = []
    let clock = 0
    const vfx = (room.renderer as unknown as { vfx: { burst: (kind: string, point: Vec3, dir: Vec3, count: number, speed: number, ...rest: unknown[]) => unknown } }).vfx
    const burst = vfx.burst.bind(vfx)
    vfx.burst = (kind, point, dir, count, speed, ...rest) => {
      if ((kind === 'chips' && speed === 0.3 && count <= 2) || (kind === 'dust' && speed === 0.2 && count === 1)) emitted.push({ at: clock, point: [point[0], point[1], point[2]] })
      return burst(kind, point, dir, count, speed, ...rest)
    }
    room.setTool('m32_mgl')
    run(0.5)
    for (let fired = false; !fired; ) {
      room.tool.refill()
      room.look([0.3, 1.6, -6], SPOT)
      fired = room.use() === 'ok'
      room.update(FRAME)
    }
    for (let k = 0; k < 60 * 8; k++) {
      room.update(FRAME)
      clock += FRAME
    }
    expect(emitted.length, 'the broken edge crumbles a while').toBeGreaterThan(0)
    const floating = emitted.filter((e) => !wallAt(e.point)).map((e) => `${e.at.toFixed(2)} s at ${e.point.map((v) => v.toFixed(2)).join(',')}`)
    expect(floating.slice(0, 5)).toEqual([])
    // and it runs out: nothing falls any more 6 s after the blast
    expect(emitted.filter((e) => e.at > 6).length).toBe(0)
  })
})
