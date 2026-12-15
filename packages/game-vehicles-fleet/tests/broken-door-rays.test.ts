import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * A door a blast broke stays drawn (its skin on the body until its cut is hung some steps later, then a piece thrown off the vehicle), and the vehicle's surface ray
 * meets it where it is drawn, as it meets the whole door: before, the ray skipped every surface of a part already lost and never read the pieces that came off, so a
 * second grenade, a rocket or a round went through a door still on the screen. No vehicle is named here: a new model is checked the day it enters the fleet.
 */

type Vec3 = [number, number, number]
type Ray = { origin: Vec3; direction: Vec3; maxDistance: number }
type Destructible = {
  vehicle: { vehicle: THREE.Object3D }
  describe(): { parts: Array<{ id: string }> }
  partWorldCenter(id: string): Vec3
  surfaceRay(ray: Ray): { part: string; distance: number } | null
  hit(h: object): unknown[]
  update(dt: number): unknown[]
}

/** A 40 mm HE grenade's blast (joules) and the radius its damage reaches (m), set off on the door's skin. */
const BLAST = { energy: 200000, radius: 15 }
/** The rounds in an M32's cylinder. */
const ROUNDS = 6
/** The ray starts this far out from the door, metres; it and the drawn surface agree within this. */
const STAND_OFF = 4
const SAME = 0.02
const STEP = 1 / 60

const kit = makeFleetKit('en')

/** The first thing drawn along the ray: the vehicle's own node, and any piece of `door` thrown off it. */
function drawnAlong(root: THREE.Object3D, vehicle: THREE.Object3D, door: string, ray: Ray): number {
  root.updateMatrixWorld(true)
  const counts = (o: THREE.Object3D): boolean => {
    for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) {
      if (q === vehicle) return true
      if (!q.visible || q.userData.decal || q.userData.ghost || q.userData.noSurfaceRay) return false
      if (q.name === door) return true
    }
    return false
  }
  const caster = new THREE.Raycaster(new THREE.Vector3(...ray.origin), new THREE.Vector3(...ray.direction), 0, ray.maxDistance)
  return caster.intersectObject(root, true).find((h) => (h.object as THREE.Mesh).isMesh && h.face && counts(h.object))?.distance ?? Infinity
}

describe('a door a blast broke is met by the rays where it is drawn, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (key) => {
    const doors = createVehicleDestructible(kit, buildVehicleItem(kit, key).vehicle, { id: `${key}_doors`, headless: true }).describe().parts.filter((p) => /^door_/.test(p.id))
    let broken = 0
    for (const { id: door } of doors) {
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_${door}`, frame: item.root }) as unknown as Destructible
      item.root.updateMatrixWorld(true)
      const vehicle = d.vehicle.vehicle
      const centre = d.partWorldCenter(door)
      const middle = new THREE.Box3().setFromObject(vehicle).getCenter(new THREE.Vector3())
      // the door faces out across its thin side, away from the middle of the vehicle (a side door, a back door)
      const size = new THREE.Box3().setFromObject(item.root.getObjectByName(door) ?? vehicle).getSize(new THREE.Vector3())
      const out: Vec3 = size.x < size.z ? [Math.sign(centre[0] - middle.x) || 1, 0, 0] : [0, 0, Math.sign(centre[2] - middle.z) || 1]
      const ray: Ray = { origin: [centre[0] + out[0] * STAND_OFF, centre[1], centre[2] + out[2] * STAND_OFF], direction: [-out[0], 0, -out[2]], maxDistance: STAND_OFF * 3 }
      const skin = d.surfaceRay(ray)
      // a door the ray does not reach from its side (a rear door under a ramp): nothing to break here
      if (skin?.part !== door) continue
      const at: Vec3 = [ray.origin[0] + ray.direction[0] * (skin.distance - 0.05), ray.origin[1], ray.origin[2] + ray.direction[2] * (skin.distance - 0.05)]
      // the rounds of an M32's cylinder, one after the other, until the door breaks
      let isBroken = false
      for (let round = 0; round < ROUNDS && !isBroken; round++) {
        const events = d.hit({ type: 'explosive', point: at, energy: BLAST.energy, radius: BLAST.radius }) as Array<{ type: string; part?: string }>
        isBroken = events.some((e) => e.type === 'fracture' && e.part === door)
      }
      if (!isBroken) continue
      broken++
      for (const [moment, steps] of [['as it breaks', 0], ['once thrown', 60]] as const) {
        for (let s = 0; s < steps; s++) d.update(STEP)
        const drawn = drawnAlong(item.root, vehicle, door, ray)
        const met = d.surfaceRay(ray)
        const along = met?.distance ?? Infinity
        expect(along === drawn || Math.abs(along - drawn) <= SAME, `${key} ${door} ${moment}: drawn at ${drawn.toFixed(2)} m, met ${met ? `${met.part} at ${along.toFixed(2)} m` : 'nothing'}`).toBe(true)
      }
    }
    // a vehicle with doors has one broken at least: a guard that breaks none proves nothing
    if (doors.length > 0) expect(broken, `${key}: no door broke`).toBeGreaterThan(0)
  })
})
