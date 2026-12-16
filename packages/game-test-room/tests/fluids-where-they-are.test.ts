// The owner's validation of the liquids in the room (2026-12-12): the water of a bottle that moved, the size and edge of a puddle, and stains over uneven ground.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createGoodsItems, goodsItemUse, goodsText } from '@adatechnology/game-items-goods'
import { createItemsTestModule } from '@adatechnology/game-items-three/testing'
import { terrainLotsGround } from '@adatechnology/game-terrain-three'

import { createHeadlessRoom } from '../src'
import type { HeadlessRoom, TestRoomOptions } from '../src'
import { demoItems } from './fixtures/demo-items'
import { roomPhysics } from './support/room-physics'

const BOTTLE = 'item_water_bottle'

const run = (room: HeadlessRoom, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) room.update(1 / 60)
}

function roomWithGoods(extra: Partial<TestRoomOptions> = {}): HeadlessRoom {
  const room = createHeadlessRoom({ THREE, catalog: demoItems('en'), physics: roomPhysics(), scenery: { table: null, shelf: null }, ...extra })
  room.loadModule(createItemsTestModule({ translate: goodsText, itemUse: goodsItemUse, catalog: createGoodsItems(), locale: 'en' }))
  return room
}

const centreOf = (object: THREE.Object3D): THREE.Vector3 => new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3())

/** A blow that breaks the body of the bottle standing at `root`: all it holds spills where it is. */
function smash(room: HeadlessRoom, objectId: string, root: THREE.Object3D): void {
  const at = centreOf(root)
  room.world.hitPart(objectId, 'shell', { type: 'blunt', point: [at.x, at.y, at.z], direction: [0, 0, -1], energy: 4000, radius: 0.1 })
}

/** World positions of the drawn pools (the outer film of every visible stain). */
function drawnPools(room: HeadlessRoom): THREE.Vector3[][] {
  const pools: THREE.Vector3[][] = []
  room.scene.traverse((o) => {
    if (o.name !== 'fluid_stain_film' || !o.parent?.visible) return
    const position = (o as THREE.Mesh).geometry.getAttribute('position')
    pools.push(Array.from({ length: position.count }, (_, i) => new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i))))
  })
  return pools
}

describe('liquids lie where they are', () => {
  it('the water of a holed bottle lies under its jet, not in a puddle left a step away, and follows the bottle carried off', () => {
    const room = roomWithGoods()
    const bottle = room.spawn(BOTTLE, [0, 0, 0], 0)
    run(room, 0.5)
    const at = centreOf(bottle.root as THREE.Object3D)
    // a small puddle of water already there, 13 cm beside where the jet will land
    room.fluids.splash('water', [at.x + 0.13, 0.05, at.z + 0.11], 0.01)
    run(room, 1)
    const [left] = room.fluids.stains()
    const before = left!.liters
    room.world.shoot([at.x, at.y, at.z + 0.6], [0, 0, -1], 500, 9)
    run(room, 1)
    const landing = room.fluids.streams().find((s) => s.landing)!.landing!
    expect(room.fluids.stains().find((s) => s.id === left!.id)!.liters).toBeLessThanOrEqual(before)
    const under = room.fluids.stains().filter((s) => Math.hypot(s.center[0] - landing[0], s.center[2] - landing[2]) < 0.03)
    expect(under.length, 'a puddle of its own under the jet').toBeGreaterThan(0)

    room.look([at.x, 1.6, at.z + 1], [at.x, at.y, at.z])
    expect(room.grab()).toBe(true)
    room.look([at.x + 0.6, 1.6, at.z + 1], [at.x + 0.6, 0.9, at.z])
    run(room, 2)
    const stream = room.fluids.streams().find((s) => s.landing)
    expect(stream, 'the bottle still leaks').toBeDefined()
    const held = centreOf(bottle.root as THREE.Object3D)
    expect(Math.hypot(stream!.origin[0] - held.x, stream!.origin[2] - held.z)).toBeLessThan(0.1)
    const [x, , z] = stream!.landing!
    expect(room.fluids.stains().some((s) => Math.hypot(s.center[0] - x, s.center[2] - z) < 0.08), 'water under where it pours now').toBe(true)
    room.dispose()
  }, 60000)

  it('half a litre spilt is a small puddle a few millimetres thick with a rounded edge, and two spilt apart stay two', () => {
    const room = roomWithGoods()
    const bottles = [-0.3, 0.3].map((x) => room.spawn(BOTTLE, [x, 0, 0], 0))
    run(room, 0.5)
    const liters = room.fluids.containers().map((c) => c.liters)
    for (const b of bottles) smash(room, b.objectId, b.root as THREE.Object3D)
    run(room, 8)
    const pools = drawnPools(room)
    expect(pools).toHaveLength(2)
    pools.forEach((pool, i) => {
      const box = new THREE.Box3().setFromPoints(pool)
      // the floor is at 0: the top of the pool stands at its film thickness above the edge that touches the floor
      const thickness = box.max.y - box.min.y
      expect(thickness).toBeGreaterThan(0.003)
      expect(thickness).toBeLessThan(0.005)
      expect(box.min.y).toBeLessThan(0.005)
      // no wider than the disc the litres cover 3 mm deep, plus the irregular outline
      const across = Math.sqrt((box.max.x - box.min.x) * (box.max.z - box.min.z))
      expect(across).toBeLessThan(2 * 1.15 * Math.sqrt(liters[i]! / 1000 / 0.003 / Math.PI))
    })
    room.dispose()
  }, 60000)

  it('water spilt over a hole in the ground lies in the hole, every point of it on the ground', () => {
    const room = roomWithGoods({ ground: terrainLotsGround('en'), arenaSize: 40 })
    const spot: [number, number] = [-13, -9]
    for (let i = 0; i < 4; i++) room.terrain.dig({ x: spot[0], z: spot[1], size: [1, 1], depth: 0.2 })
    run(room, 0.5)
    expect(room.terrain.heightAt(spot[0], spot[1])).toBeLessThan(-0.3)
    room.fluids.splash('water', [spot[0], 1, spot[1]], 0.5)
    run(room, 3)
    const [pool] = drawnPools(room)
    expect(pool).toBeDefined()
    const landed = room.fluids.stains()[0]!.center[1]
    for (const p of pool!) {
      // water does not climb the walls of the hole: at most the foot of them is wet, not a tenth of the way up its 0.8 m
      expect(p.y - landed).toBeLessThan(0.08)
      const above = p.y - room.terrain.heightAt(p.x, p.z)
      expect(above).toBeGreaterThan(-0.001)
      expect(above).toBeLessThan(0.01)
    }
    room.dispose()
  }, 60000)
})
