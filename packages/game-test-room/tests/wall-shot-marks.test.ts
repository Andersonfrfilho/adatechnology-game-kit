import * as THREE from 'three'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-destruction'

import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import type { TestRoom } from '../src'

const FRAME = 1 / 60
/** The wall of the houses the page puts 11 m ahead (`wallPiece`, examples/test-room): its face to the player at z = -10.925, its baseboard tiles on it. */
const WALL_Z = -11
const STAND_Z = -8.5

const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += FRAME) room.update(FRAME)
}

const houseWallRoom = (): TestRoom => {
  const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
  const room = makeRoom({ scenery: { target_wall: { spec: wall.spec, position: [0, 0, WALL_Z], build: wall.build, follow: wall.follow }, table: null, shelf: null } })
  run(room, 1)
  return room
}

const fire = (room: TestRoom, weapon: string, target: Vec3, rounds: number): void => {
  room.setTool(weapon)
  run(room, 0.5)
  for (let fired = 0; fired < rounds; ) {
    room.tool.refill()
    room.look([target[0], 1.6, STAND_Z], target)
    if (room.use() === 'ok') fired++
    run(room, 0.2)
  }
  run(room, 0.5)
}

/** The flat marks (decals) the destruction renderer laid on the meshes whose name has `name`: their colours, as hex. */
const marksOn = (room: TestRoom, name: RegExp): string[] => {
  const out: string[] = []
  room.scene.traverse((node) => {
    const mark = node as THREE.Mesh
    if (!mark.userData.destructionDebris || node.name === 'fragment' || !node.parent || !name.test(node.parent.name)) return
    const material = mark.material as THREE.MeshBasicMaterial | undefined
    out.push(material?.color?.getHexString() ?? 'vertex')
  })
  return out
}

/** Whether a colour is the dark of a bullet's hole (a pit), not the coloured ring of a patch around it. */
const isDark = (hex: string): boolean => {
  const c = new THREE.Color(`#${hex}`)
  return Math.max(c.r, c.g, c.b) < 0.15
}

describe('the marks of rounds on the wall of the houses', () => {
  it('a rifle at a baseboard tile breaks a hole through the tile, with depth, not a beige ring with a dark middle stuck on it', () => {
    const room = houseWallRoom()
    const target: Vec3 = [0.4, 0.15, WALL_Z + 0.08]
    fire(room, 'akm', target, 3)
    let tile: THREE.Mesh | undefined
    room.scene.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && /^f0\/plaster\/baseboard:/.test(mesh.name) && new THREE.Box3().setFromObject(mesh).containsPoint(new THREE.Vector3(target[0], target[1], -10.915))) tile = mesh
    })
    expect(tile, 'the tile the rounds struck').toBeDefined()
    // no patch on its face (the biscuit ring and the shadow in it)
    expect(marksOn(room, /baseboard:/).filter((hex) => !isDark(hex))).toEqual([])
    // the tile is drawn with the hole in it: more than its one box, and a ray through where the rounds went no longer meets it
    expect(tile!.geometry.getAttribute('position').count).toBeGreaterThan(24)
    const hits = new THREE.Raycaster(new THREE.Vector3(target[0], target[1], -10.5), new THREE.Vector3(0, 0, -1)).intersectObject(tile!, false)
    const raysThrough = [-0.01, 0, 0.01].flatMap((dx) => [-0.01, 0, 0.01].map((dy) => new THREE.Raycaster(new THREE.Vector3(target[0] + dx, target[1] + dy, -10.5), new THREE.Vector3(0, 0, -1)).intersectObject(tile!, false).length === 0))
    expect(hits.length === 0 || raysThrough.some(Boolean), 'a ray through the hole in the tile').toBe(true)
    // broken along cracks: the sides of the hole run every way, not along a grid of squares (a side's normal leans between the tile's two axes)
    const normals = tile!.geometry.getAttribute('normal')
    let leaning = 0
    for (let i = 0; i < normals.count; i++) if (Math.abs(normals.getX(i)) > 0.2 && Math.abs(normals.getY(i)) > 0.2) leaning++
    expect(leaning, 'sides of the hole off the grid').toBeGreaterThan(8)
    // what fell of it is the pieces its cracks made, each its own outline (not boxes or shards of any shape): two or three a round
    let pieces = 0
    room.scene.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && node.name === 'fragment' && mesh.geometry.userData.fragmentOwn === true) pieces++
    })
    expect(pieces, 'pieces of the tile that fell').toBeGreaterThanOrEqual(3)
    expect(pieces, 'pieces of the tile that fell').toBeLessThanOrEqual(3 * 4)
    // and what is left of it collides as it is drawn
    expect((tile!.userData.solids as unknown[]).length).toBeGreaterThan(1)
  })

  for (const gun of ['glock_17', 'akm', 'colt_m4a1'] as const) it(`${gun} at the plastered wall leaves its holes; the coloured crater around them is the wall the breach draws, not an orange ring laid on the plaster`, () => {
    const room = houseWallRoom()
    for (const [x, y] of [[0.4, 1.4], [-2.5, 1.1], [2.8, 2.2], [0.4, 0.42], [-0.6, 0.6]] as const) fire(room, gun, [x, y, WALL_Z], 2)
    const marks = marksOn(room, /^f0\/plaster\/wall_/)
    expect(marks.filter((hex) => !isDark(hex))).toEqual([])
  })
})
