import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { bayBoxOf, buildVehicleItem, cabinBoxOf, cabinEnclosure, createVehicleDestructible, knownRoofLine, roofLine, UNDER_SKIN } from '@adatechnology/game-vehicles'
import type { VehicleContext } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

/** The highest drawn point of the vehicle on its centre line at `x` (vehicle space), no higher than `limit`: a ray down from there. */
function drawnTop(c: VehicleContext, x: number, limit: number): number {
  const node = c.vehicle as unknown as THREE.Object3D
  node.updateWorldMatrix(true, true)
  const from = node.localToWorld(new THREE.Vector3(x, limit, 0))
  const hit = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0)).intersectObject(node, true)[0]
  return hit ? node.worldToLocal(hit.point.clone()).y : -Infinity
}

function car(key: string) {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, key)
  const scene = new THREE.Scene()
  scene.add(item.root as unknown as THREE.Object3D)
  scene.updateMatrixWorld(true)
  const destructible = createVehicleDestructible(kit, item.vehicle, { id: `${key}_1`, frame: item.root })
  return { c: item.vehicle as VehicleContext, destructible }
}

describe('the roof line of a closed space of a car', () => {
  for (const key of ['midsize_sedan', 'compact_hatch', 'police_sedan']) {
    it(`${key}: the air of the cabin ends under the roof and the glass all along, not at the top of its box`, () => {
      const { c, destructible } = car(key)
      const cabin = cabinBoxOf(c)!
      const box = { x0: cabin.x0, x1: cabin.x1, floor: cabin.y0, top: cabin.y1, z: cabin.z }
      const line = roofLine(c.vehicle as never, box)
      const mid = (cabin.y0 + cabin.y1) / 2
      let lowest = Infinity
      let highest = -Infinity
      for (let i = 0; i < line.length; i++) {
        const x = cabin.x0 + ((cabin.x1 - cabin.x0) * i) / (line.length - 1)
        const y = mid + line[i]!
        lowest = Math.min(lowest, y)
        highest = Math.max(highest, y)
        // never over the box, and under the skin drawn there (the light bar of a patrol car is over the box: it is not the roof)
        expect(y).toBeLessThanOrEqual(cabin.y1 + 1e-9)
        const top = drawnTop(c, x, cabin.y1 + 0.08)
        if (top > -Infinity) expect(y, `x ${x.toFixed(2)}`).toBeLessThanOrEqual(top - UNDER_SKIN + 1e-6)
      }
      // the middle of the roof is close under the top of the box; towards the glass at either end it comes down a good deal
      expect(highest).toBeGreaterThan(cabin.y1 - 0.12)
      expect(mid + line[1]!).toBeLessThan(highest - 0.1)
      expect(mid + line[line.length - 2]!).toBeLessThan(highest - 0.1)
      expect(lowest).toBeGreaterThan(cabin.y0)
      // the space the effects are told of carries it, and it is read once
      const space = cabinEnclosure(destructible as never)!
      expect(space.ceiling).toHaveLength(line.length)
      expect(space.ceiling![3]).toBeCloseTo(line[3]!, 9)
      const kept = knownRoofLine(c.vehicle, 'cabin')
      expect(kept).toBeDefined()
      cabinEnclosure(destructible as never)
      expect(knownRoofLine(c.vehicle, 'cabin')).toBe(kept)
    })
  }

  it('the engine bay needs no line: its box is under the hood all along the middle', () => {
    const { c } = car('midsize_sedan')
    const bay = bayBoxOf(c)!
    for (let i = 1; i < 8; i++) {
      const x = bay.x0 + ((bay.x1 - bay.x0) * i) / 8
      expect(drawnTop(c, x, bay.top + 1), `x ${x.toFixed(2)}`).toBeGreaterThan(bay.top)
    }
  })
})
