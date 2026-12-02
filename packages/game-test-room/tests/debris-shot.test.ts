import * as THREE from 'three'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-destruction'

import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import type { TestRoom } from '../src'

const FRAME = 1 / 60
const WALL_Z = -11
const SPOT: Vec3 = [0.4, 1.4, WALL_Z]

const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += FRAME) room.update(FRAME)
}

const fire = (room: TestRoom, weapon: string, from: Vec3, target: Vec3): void => {
  room.setTool(weapon)
  run(room, 0.5)
  for (let fired = false; !fired; ) {
    room.tool.refill()
    room.look(from, target)
    fired = room.use() === 'ok'
    room.update(FRAME)
  }
}

/** The bricks a grenade threw out of the wall, lying still on the ground behind it: big pieces (a brick or a clump), far enough from the wall to be shot from aside. */
const lyingBricks = (room: TestRoom): THREE.Object3D[] => {
  const out: THREE.Object3D[] = []
  room.scene.traverse((node) => {
    if (node.name !== 'fragment' || !node.visible) return
    const p = node.position
    if (p.z < WALL_Z - 0.6 && p.y < 0.25 && Math.max(node.scale.x, node.scale.y, node.scale.z) > 0.15) out.push(node)
  })
  return out
}

describe('a brick a grenade threw out of the wall of the houses', () => {
  it('is struck by a rifle round, which stops on it instead of passing through to the world, and breaks it into pieces of brick or chips it', () => {
    const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
    const room = makeRoom({ scenery: { target_wall: { spec: wall.spec, position: [0, 0, WALL_Z], build: wall.build, follow: wall.follow }, table: null, shelf: null } })
    run(room, 1)
    fire(room, 'm32_mgl', [0.3, 1.6, -6], SPOT)
    run(room, 5)
    const bricks = lyingBricks(room)
    expect(bricks.length).toBeGreaterThan(0)
    const brick = bricks[0]!
    const at = brick.position.clone()
    // shot from a metre and a half off it, behind the wall, down onto its middle
    const from: Vec3 = [at.x + 1.2, at.y + 0.9, at.z - 0.3]
    const before = room.renderer.debrisOnRay(from, new THREE.Vector3(at.x - from[0], at.y - from[1], at.z - from[2]).normalize().toArray() as Vec3, 3)
    expect(before, 'the round meets the brick').not.toBeNull()
    const fragments = (): number => {
      let n = 0
      room.scene.traverse((node) => { if (node.name === 'fragment' && node.visible) n++ })
      return n
    }
    const count = fragments()
    // what the renderer was told: the round struck a piece of debris, and it broke
    const struck: { object: string; broke: boolean }[] = []
    const renderer = room.renderer
    const strike = renderer.strikeDebris.bind(renderer)
    renderer.strikeDebris = (object, blow) => {
      const broke = strike(object, blow)
      struck.push({ object, broke })
      return broke
    }
    fire(room, 'akm', from, [at.x, at.y, at.z])
    run(room, 0.3)
    // a brick breaks under it; a clump of bricks still in their mortar holds and loses a chip: either way the round met the piece and stopped there
    expect(struck).toEqual([{ object: expect.stringMatching(/^debris#/), broke: expect.any(Boolean) }])
    expect(fragments(), 'the pieces it broke into, or the chip it lost').toBeGreaterThan(count)
  })
})
