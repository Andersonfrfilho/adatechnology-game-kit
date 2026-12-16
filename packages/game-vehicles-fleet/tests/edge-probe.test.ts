import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Object3D } from 'three'
import { buildVehicleItem, createVehicleDestructible, edgeProbe } from '@adatechnology/game-vehicles'
import type { EdgeHit } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

const DOORS = /^door_(front|rear)_(left|right)$/

function bitsOf(hit: EdgeHit | undefined): string {
  if (!hit) return 'none'
  const bits = new Uint32Array(new Float64Array(hit.point.toArray()).buffer)
  return `${hit.object.uuid}:${Array.from(bits).join(',')}`
}

/** What a door's edge probes: the car and everything shown on it that is not a mark or a ghost (`doorEdges`). */
function targetsOf(vehicle: Object3D): Object3D[] {
  const targets: Object3D[] = [vehicle]
  const gather = (o: Object3D): void => {
    if (!o.visible || o.userData.decal || o.userData.ghost) return
    targets.push(o)
    for (const child of o.children) gather(child)
  }
  for (const child of vehicle.children) gather(child)
  return targets
}

describe('the probe along a door’s edge, on the whole fleet', () => {
  // one vehicle per test: a test holding the thread for the whole fleet starves vitest's own messages
  it.each(fleetVehicleIds)('%s: every ray over each door, shut and open, hits what the three.js raycaster hits, bit for bit', (key) => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, key)
    const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root })
    const doors: Object3D[] = []
    item.root.traverse((o) => DOORS.test(o.name) && doors.push(o))
    const ray = new THREE.Raycaster()
    ray.layers.enableAll()
    ray.far = 3
    const check = (): number => {
      item.root.updateMatrixWorld(true)
      const toWorld = (item.vehicle.vehicle as Object3D).matrixWorld
      const toVehicle = toWorld.clone().invert()
      const targets = targetsOf(item.vehicle.vehicle as Object3D)
      let hits = 0
      for (const door of doors) {
        const box = new THREE.Box3().setFromObject(door).applyMatrix4(toVehicle)
        for (const side of [1, -1]) {
          const down = new THREE.Vector3(0, 0, -side).transformDirection(toWorld)
          const rect = { x0: box.min.x, x1: box.max.x, y0: box.min.y, y1: box.max.y, start: side * (Math.max(Math.abs(box.min.z), Math.abs(box.max.z)) + 1), far: 3 }
          const probe = edgeProbe(THREE, targets, toWorld, down, rect)
          for (let i = 0; i <= 7; i++)
            for (let j = 0; j <= 4; j++) {
              const x = rect.x0 + ((rect.x1 - rect.x0) * i) / 7
              const y = rect.y0 + ((rect.y1 - rect.y0) * j) / 4
              ray.set(new THREE.Vector3(x, y, rect.start).applyMatrix4(toWorld), down)
              const want = ray.intersectObjects(targets, false).find((h) => !!h.face)
              const got = probe(x, y)
              expect(bitsOf(got), `${door.name} side ${side} at ${x}, ${y}`).toBe(bitsOf(want))
              if (got) hits++
            }
        }
      }
      return hits
    }
    const shut = check()
    for (const door of doors) door.rotation.y = 0.6
    d.update!(1 / 60)
    const open = check()
    if (doors.length) expect(shut + open).toBeGreaterThan(0)
    d.dispose?.()
  }, 120000)
})
