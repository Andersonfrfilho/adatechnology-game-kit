// The pool of a house's lot (the mansion's and the high-end house's backyards) is dug into the ground: the host digs its pit, its ladder is climbed out of the water, and
// no cover of the lot (the lawn, the deck round it) is laid over its water. Before, it was a flat slab on the lawn ("Piscina totalmente errada").
import { describe, expect, it } from 'vitest'

import { POOL } from '@adatechnology/game-props3d'

import { houseSolids } from '../src/test-area/blocker-solids'

import { THREE, houseOf, planOf } from './helpers/houses'

type PlanItem = { readonly type: string; readonly outdoor?: boolean; readonly floor: number; readonly x: number; readonly z: number; readonly w: number; readonly d: number }

/** Whether the object is drawn: it and every group over it shown (a pipe in a wall is in a hidden group until the wall breaks). */
const drawn = (object: THREE.Object3D): boolean => {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false
  return true
}

const CASES: ReadonlyArray<readonly [string, number]> = [['mansion', 1], ['mansion', 2], ['high_end_contemporary', 1]]

describe.each(CASES)('the pool of the lot of %s (seed %s)', (template, seed) => {
  const plan = planOf(template, seed)
  const piece = (plan as unknown as { items: PlanItem[] }).items.find((item) => /^pool(_|$)/.test(item.type))!
  const { house } = houseOf(plan, {}, { quality: 'game' })
  house.show({ floor: -1, cut: false, lot: true })
  house.group.updateMatrixWorld(true)
  const pits = (house.excavations?.() ?? []).filter((pit) => pit.water)
  const ladders = house.ladders?.() ?? []

  it('is in the plan, and its pit is dug to the bottom of its shell with water in it', () => {
    expect(piece).toBeDefined()
    expect(pits).toHaveLength(1)
    const [x0, z0, x1, z1] = pits[0]!.rect
    expect(x1 - x0).toBeCloseTo(piece.w + 2 * (POOL.wall + POOL.tile), 6)
    expect(z1 - z0).toBeCloseTo(piece.d + 2 * (POOL.wall + POOL.tile), 6)
    expect(pits[0]!.depth).toBeCloseTo(POOL.waterDepth + POOL.freeboard - POOL.copingThickness + POOL.tile + POOL.slab, 6)
    expect(pits[0]!.water!.level).toBeCloseTo(POOL.freeboard - POOL.copingThickness, 6)
  })

  it('has a ladder from the floor of the water to the deck outside the pit', () => {
    expect(ladders).toHaveLength(1)
    const [x0, z0, x1, z1] = pits[0]!.rect
    const inside = (p: readonly number[]): boolean => p[0]! > x0 && p[0]! < x1 && p[2]! > z0 && p[2]! < z1
    expect(inside(ladders[0]!.foot)).toBe(true)
    expect(ladders[0]!.foot[1]).toBeLessThan(-1.3)
    expect(inside(ladders[0]!.exit)).toBe(false)
    expect(ladders[0]!.exit[1]).toBeCloseTo(POOL.copingThickness, 3)
  })

  it('nothing is drawn over its water: looking down anywhere on it, the first thing seen is the water, under the coping', () => {
    const [x0, z0, x1, z1] = pits[0]!.rect
    const inset = POOL.wall + POOL.tile + 0.1
    const ray = new THREE.Raycaster()
    const over: string[] = []
    for (let i = 0; i <= 6; i++) for (let k = 0; k <= 4; k++) {
      const x = x0 + inset + ((x1 - x0 - 2 * inset) * i) / 6
      const z = z0 + inset + ((z1 - z0 - 2 * inset) * k) / 4
      // (the ladder's rails and treads are over the water where they are)
      if (Math.abs(x - ladders[0]!.foot[0]) < 0.6 && Math.abs(z - ladders[0]!.foot[2]) < 1) continue
      ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0))
      const hit = ray.intersectObject(house.group, true).find((h) => (h.object as THREE.Mesh).isMesh && drawn(h.object))
      if (!hit || hit.point.y > POOL.copingThickness - POOL.freeboard + 1e-3 || hit.point.y < -POOL.freeboard) over.push(`${x.toFixed(2)},${z.toFixed(2)}: ${hit?.object.name ?? 'nothing'} at ${hit?.point.y.toFixed(3) ?? '-'}`)
    }
    expect(over).toEqual([])
  })

  it('nothing the walking body is stopped by or stands on is over its floor: the body goes down into the water', () => {
    const [x0, z0, x1, z1] = pits[0]!.rect
    const floor = POOL.freeboard - POOL.copingThickness - POOL.waterDepth
    const inset = POOL.wall + POOL.tile + 0.3
    const over: string[] = []
    for (const solid of houseSolids(THREE, house, true)) {
      const [qx, qy, qz, qw] = solid.rotation ?? [0, 0, 0, 1]
      const q = new THREE.Quaternion(qx, qy, qz, qw)
      const box = new THREE.Box3(new THREE.Vector3(-solid.half[0], -solid.half[1], -solid.half[2]), new THREE.Vector3(solid.half[0], solid.half[1], solid.half[2]))
      box.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(solid.center[0], solid.center[1], solid.center[2]), q, new THREE.Vector3(1, 1, 1)))
      const meets = box.max.x > x0 + inset && box.min.x < x1 - inset && box.max.z > z0 + inset && box.min.z < z1 - inset
      if (meets && box.max.y > floor + 1e-3) over.push(`${solid.key ?? '?'} top at ${box.max.y.toFixed(3)}`)
    }
    expect(over).toEqual([])
  })

  it('the body stands on its floor where the floor is drawn, not on the dug ground under its slab', () => {
    const [x0, z0, x1, z1] = pits[0]!.rect
    const floor = ladders[0]!.foot[1]
    const inset = POOL.wall + POOL.tile + 0.3
    const solids = houseSolids(THREE, house, true).map((solid) => {
      const [qx, qy, qz, qw] = solid.rotation ?? [0, 0, 0, 1]
      const box = new THREE.Box3(new THREE.Vector3(-solid.half[0], -solid.half[1], -solid.half[2]), new THREE.Vector3(solid.half[0], solid.half[1], solid.half[2]))
      return box.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(solid.center[0], solid.center[1], solid.center[2]), new THREE.Quaternion(qx, qy, qz, qw), new THREE.Vector3(1, 1, 1)))
    })
    const wrong: string[] = []
    for (let i = 0; i <= 4; i++) for (let k = 0; k <= 2; k++) {
      const x = x0 + inset + ((x1 - x0 - 2 * inset) * i) / 4
      const z = z0 + inset + ((z1 - z0 - 2 * inset) * k) / 2
      const under = solids.filter((box) => x > box.min.x && x < box.max.x && z > box.min.z && z < box.max.z)
      const top = under.length ? Math.max(...under.map((box) => box.max.y)) : null
      if (top === null || Math.abs(top - floor) > 1e-3) wrong.push(`${x.toFixed(2)},${z.toFixed(2)}: stands at ${top?.toFixed(3) ?? 'nothing (the dug ground)'}, the floor is at ${floor.toFixed(3)}`)
    }
    expect(wrong).toEqual([])
  })

  it('with the lot hidden there is no pit and no ladder: nothing of the lot is drawn', () => {
    house.show({ floor: -1, cut: false, lot: false })
    expect((house.excavations?.() ?? []).filter((pit) => pit.water)).toEqual([])
    expect(house.ladders?.() ?? []).toEqual([])
    expect(house.groundSolids?.() ?? []).toEqual([])
    house.show({ floor: -1, cut: false, lot: true })
  })
})
