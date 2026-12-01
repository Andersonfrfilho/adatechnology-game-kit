import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, CABIN_PARTS, cabinPartOf, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { CabinPart } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * The cabin's furniture on every vehicle of the fleet: a round that meets a seat, the dashboard or the wheel meets that part (cloth, plastic), not
 * the steel bodywork nearest to it and not nothing. The rule is of the interior, not of a model, so no vehicle is named here.
 */

/** A ray starts this far from the mesh it aims at, metres: inside the cabin for a seat, so the first thing it meets is the furniture. */
const STAND_OFF = 0.12
/** A 9 mm round (joules, mm): a seat does not stop it, and takes little of it. */
const ROUND = { energy: 500, caliber: 9 }
const KEEPS = 0.8

type Surface = { part: string; point: [number, number, number]; distance: number } | null
type Event = { type: string; part?: string; energyLeft?: number }
type Destructible = {
  vehicle: { vehicle: THREE.Object3D }
  model: { parts: Array<{ id: string; role: string; material: string }> }
  surfaceRay(ray: { origin: number[]; direction: number[]; maxDistance: number }): Surface
  hit(h: object): Event[]
}

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]

const drawn = (o: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) if (!q.visible || q.userData.decal || q.userData.ghost || q.userData.noSurfaceRay) return false
  return true
}

/** Rays at every mesh of the cabin's furniture, from the six sides: the ones whose first drawn surface is furniture, with the kind it is. */
function furnitureRays(root: THREE.Object3D): Array<{ kind: CabinPart; origin: THREE.Vector3; direction: THREE.Vector3 }> {
  const rays: Array<{ kind: CabinPart; origin: THREE.Vector3; direction: THREE.Vector3 }> = []
  const caster = new THREE.Raycaster()
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || !cabinPartOf(o, root) || !drawn(o, root)) return
    const box = new THREE.Box3().setFromObject(o)
    const centre = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    for (const axis of AXES) {
      const direction = axis.clone().negate()
      const origin = centre.clone().addScaledVector(axis, Math.abs(axis.dot(size)) / 2 + STAND_OFF)
      caster.set(origin, direction)
      caster.far = STAND_OFF + 0.5
      const first = caster.intersectObject(root, true).find((h) => h.face && (h.object as THREE.Mesh).isMesh && drawn(h.object, root))
      const kind = first ? cabinPartOf(first.object, root) : undefined
      if (kind) rays.push({ kind, origin, direction })
    }
  })
  return rays
}

describe('the cabin furniture of every vehicle answers a round as itself', () => {
  const kit = makeFleetKit('en')
  it.each(fleetVehicleIds)('%s', (key) => {
    const item = buildVehicleItem(kit, key)
    const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_cabin`, frame: item.root }) as unknown as Destructible
    item.root.updateMatrixWorld(true)
    const root = d.vehicle.vehicle
    const rays = furnitureRays(root)
    const kinds = new Set<CabinPart>()
    root.traverse((o) => {
      const kind = (o as THREE.Mesh).isMesh ? cabinPartOf(o, root) : undefined
      if (kind) kinds.add(kind)
    })
    // every kind of furniture the vehicle draws is a part of its model, with the material it is made of
    for (const kind of kinds) expect(d.model.parts.find((p) => p.id === CABIN_PARTS[kind].id)?.material, `${key}: ${kind}`).toBe(CABIN_PARTS[kind].material)
    for (const kind of kinds) expect(rays.some((r) => r.kind === kind), `${key}: a ray reaches the ${kind}`).toBe(true)
    const wrong: string[] = []
    for (const ray of rays) {
      const hit = d.surfaceRay({ origin: ray.origin.toArray(), direction: ray.direction.toArray(), maxDistance: STAND_OFF + 0.5 })
      if (hit?.part !== CABIN_PARTS[ray.kind].id) wrong.push(`${ray.kind} at ${ray.origin.toArray().map((v) => v.toFixed(2)).join(',')} answered ${hit?.part ?? 'nothing'}`)
    }
    expect(wrong, `${key}: ${wrong.length} of ${rays.length} rays`).toEqual([])
    // a pistol round into a seat goes on with most of its energy: no dent of sheet, no ricochet
    const seat = rays.find((r) => r.kind === 'seat')
    if (!seat) return
    const at = d.surfaceRay({ origin: seat.origin.toArray(), direction: seat.direction.toArray(), maxDistance: STAND_OFF + 0.5 })!
    const events = d.hit({ type: 'ballistic', part: at.part, point: at.point, direction: seat.direction.toArray(), ...ROUND })
    expect(events.map((e) => e.type)).not.toContain('dent')
    expect(events.map((e) => e.type)).not.toContain('ricochet')
    const hole = events.find((e) => e.type === 'hole')
    expect(hole?.part).toBe(CABIN_PARTS.seat.id)
    expect(hole?.energyLeft ?? 0).toBeGreaterThan(ROUND.energy * KEEPS)
  })
})
