import * as THREE from 'three'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-destruction'

import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'

const FRAME = 1 / 60
const WALL_Z = -11
const SPOT: Vec3 = [0.4, 1.4, WALL_Z]

interface Seen {
  readonly at: Vec3
  readonly t: number
}

describe('the smoke of a grenade that opens a hole in the wall of the houses', () => {
  it('stays on its side of the wall and crosses only through the hole', () => {
    const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
    const room = makeRoom({ scenery: { target_wall: { spec: wall.spec, position: [0, 0, WALL_Z], build: wall.build, follow: wall.follow }, table: null, shelf: null } })
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += FRAME) room.update(FRAME)
    }
    run(1)
    type Puff = { x: number; y: number; z: number; t: number; kind: number }
    const vfx = (room as unknown as { vfx: { pools: () => { puffs: { items: readonly Puff[] } }; explosion: (id: string, point: readonly number[], ...rest: unknown[]) => unknown } }).vfx
    const blasts: Vec3[] = []
    const explosion = vfx.explosion.bind(vfx)
    vfx.explosion = (id, point, ...rest) => {
      blasts.push([point[0]!, point[1]!, point[2]!])
      return explosion(id, point, ...rest)
    }
    /** Whether the straight way from `a` to `b` runs into the wall (the world's ray passes the hole). */
    const throughWall = (a: Vec3, b: Vec3): boolean => {
      const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const length = Math.hypot(d[0], d[1], d[2])
      if (!(length > 1e-6)) return false
      const hit = room.world.raycast(a, [d[0] / length, d[1] / length, d[2] / length], length)
      return hit !== null && hit.object === 'target_wall' && hit.distance > 1e-4
    }
    room.setTool('m32_mgl')
    run(0.5)
    for (let fired = false; !fired; ) {
      room.tool.refill()
      room.look([0.3, 1.6, -6], SPOT)
      fired = room.use() === 'ok'
      room.update(FRAME)
    }
    const seen = new Map<Puff, Seen>()
    const crossed: string[] = []
    let behind = 0
    let clock = 0
    let followed = false
    for (let k = 0; k < 60 * 6; k++) {
      room.update(FRAME)
      clock += FRAME
      const blast = blasts[0]
      if (!blast) continue
      const firstFrame = !followed
      followed = true
      for (const puff of vfx.pools().puffs.items) {
        const now: Vec3 = [puff.x, puff.y, puff.z]
        const before = seen.get(puff)
        // the blast throws all its smoke out in the frame it goes off; a puff born later (the trail of a flying chunk) is followed from where it is first seen
        const from = before && before.t <= puff.t ? before.at : firstFrame ? blast : undefined
        if (from && throughWall(from, now)) crossed.push(`${clock.toFixed(2)} s: ${from.map((v) => v.toFixed(2)).join(',')} → ${now.map((v) => v.toFixed(2)).join(',')}`)
        if (puff.z < WALL_Z - 0.1) behind++
        seen.set(puff, { at: now, t: puff.t })
      }
    }
    expect(blasts.length, 'the grenade went off').toBeGreaterThan(0)
    expect(crossed.slice(0, 5), `${crossed.length} steps of smoke went through the wall`).toEqual([])
    // the hole lets some of it through: the far side is not sealed either
    expect(behind, 'smoke through the hole').toBeGreaterThan(0)
  })
})
