import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { describe, expect, it } from 'vitest'

import { THREE, houseOf, planOf } from './helpers/houses'

/**
 * Construction test (CLAUDE.md §11): in the finished house the water pipes are out of sight. What runs in the walls stays under the render (a fitting at a tap's
 * point stood 2-3 mm out of it, a brown ring behind the taps and by the switches), and the feed of a sink stays in its cabinet, under the basin (it rose through the
 * middle of the basin, a pipe standing in its drain).
 */

const interactives = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree }
type Staged = ReturnType<typeof houseOf>['house'] & { setConstructionLevel(level: number, options?: { waterLayer?: boolean; roofLayer?: boolean; lotLayer?: boolean }): number }
/** Metres a pipe may graze past the box of its wall (the box takes the render in): under that it does not show. */
const RENDER = 0
/** Height (m) under which the feed of a sink stays, in its cabinet: under any basin. */
const UNDER_BASIN = 0.7

const visible = (o: THREE.Object3D): boolean => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

describe('the pipes of the finished house are out of sight', () => {
  it.each([['single_storey_a', 1], ['single_storey_a', 2], ['townhouse', 1]] as const)('%s, seed %i: no pipe of water stands out of a wall into a room, nor up through a basin', (template, seed) => {
    const plan = planOf(template, seed)
    const house = houseOf(plan, { interactives }, { quality: 'game', constructionStages: true, constructionLevel: 8 }).house as Staged
    house.setConstructionLevel(8)
    house.group.updateMatrixWorld(true)
    const walls = house.structure.parts.filter((p) => p.role === 'wall' || p.role === 'partition').map((p) => p.aabb)
    const inWall = (x: number, z: number): boolean => walls.some((a) => x > a[0]! - RENDER && x < a[2]! + RENDER && z > a[1]! - RENDER && z < a[3]! + RENDER)
    const inverse = house.group.matrixWorld.clone().invert()
    const found = new Map<string, string>()
    const v = new THREE.Vector3()
    house.group.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || !visible(mesh)) return
      const index = mesh.geometry.index, position = mesh.geometry.attributes.position as THREE.BufferAttribute | undefined
      if (!position) return
      const count = index ? index.count : position.count
      const ranges = (mesh.userData.ranges as { id: string; i0: number; i1: number }[] | undefined) ?? (typeof mesh.userData.destructionPart === 'string' ? [{ id: mesh.userData.destructionPart as string, i0: 0, i1: count }] : [])
      for (const range of ranges) {
        if (!/^pipe:/.test(range.id) || found.has(range.id)) continue
        const underSink = /^pipe:run_under_/.test(range.id)
        for (let i = range.i0; i < range.i1; i++) {
          v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse)
          const room = plan.rooms.find((r) => r.parts.some((p) => v.x > p[0] && v.x < p[2] && v.z > p[1] && v.z < p[3]) && v.y >= house.y0(r.floor) && v.y < house.y0(r.floor) + (r.ceiling ?? 2.6) - 0.05)
          // (over the ceiling, in the attic or in a slab, a run is out of the rooms)
          if (!room) continue
          const height = v.y - house.y0(room.floor)
          if (underSink ? height > UNDER_BASIN : !inWall(v.x, v.z) && height > 0.05) {
            found.set(range.id, `${range.id} at ${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)}`)
            break
          }
        }
      }
    })
    expect([...found.values()]).toEqual([])
  }, 120_000)
})
