import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * A door that was hit and is opened afterwards leaves its opening clear, on every vehicle of the fleet: no sheet of the door stays on the body where
 * the door stood, whatever was done to it first (rounds through it, a blow that dented it, its window shot out). The door is cut from the body the first
 * time it swings, so everything that happened before that is in the sheet the cut reads. Measured against the same vehicle opened clean: a ray through
 * the opening meets no sheet nearer than it does there. No vehicle is named here.
 */

/** The rays cross the opening on a grid this far inside the door's zone along the car, and from this far over its foot, metres; this many each way. */
const INSET = 0.05
const GRID = 9
/** The grid goes this far over the top of the zone, metres: the door's skin goes on up to its window line, where a strip of it was once left. */
const OVER_TOP = 0.1
/** Sheet this much nearer than on the vehicle opened clean, metres, is a leftover (a dent pushes the sheet in, never out towards the ray). */
const CLEAR_BEHIND = 0.05
/** A ray starts this far outside the side of the vehicle and goes this far, metres. */
const STAND_OFF = 0.6
const REACH = 1.2

const DAMAGE = {
  rounds: (d: Destructible, id: string, at: THREE.Vector3, inward: THREE.Vector3): void => {
    for (const dy of [-0.1, 0.05]) d.hit({ type: 'ballistic', part: id, point: [at.x, at.y + dy, at.z], direction: inward.toArray(), energy: 500, caliber: 9 })
  },
  blow: (d: Destructible, id: string, at: THREE.Vector3, inward: THREE.Vector3): void => {
    d.hit({ type: 'blunt', part: id, point: at.toArray(), direction: inward.toArray(), energy: 900, radius: 0.04 })
  },
  glass: (d: Destructible): void => {
    for (const part of d.describe().parts) if (part.material === 'glass' && part.tags.includes('glass')) d.hit({ type: 'ballistic', part: part.id, point: d.partWorldCenter(part.id), direction: [0, -1, 0], energy: 3000, caliber: 7.62 })
  },
} as const

type ZoneBox = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
type Zone = { id: string; type: string; side: number; box: ZoneBox }
type Pose = { rotation?: [number, number, number] }
type Clip = { id: string; keys: Array<{ parts: Record<string, Pose> }> }
type Destructible = {
  vehicle: { vehicle: THREE.Object3D }
  describe(): { parts: Array<{ id: string; material: string; tags: string[] }> }
  animations(): Clip[]
  partWorldCenter(id: string): [number, number, number]
  hit(h: object): unknown[]
}

const sheetOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible || o.userData.decal || o.userData.glass) return
    const mesh = o as THREE.Mesh
    // the painted sheet: the body's skin and what was cut from it
    if (mesh.isMesh && (mesh.userData.cut || mesh.userData.doorSkin)) meshes.push(mesh)
    for (const child of o.children) walk(child)
  }
  walk(root)
  return meshes
}

/** With every door open, how far each ray through each door's zone goes before it meets sheet, after `damage` done with the doors still shut. */
function openDepths(kit: ReturnType<typeof makeFleetKit>, key: string, damage: keyof typeof DAMAGE | null): Map<string, number[]> {
  const item = buildVehicleItem(kit, key)
  const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_${damage ?? 'clean'}`, frame: item.root }) as unknown as Destructible
  item.root.updateMatrixWorld(true)
  const root = d.vehicle.vehicle
  const zones = (kit as unknown as { zonesOf(c: unknown): Zone[] }).zonesOf(d.vehicle)
  const poses = d.animations().find((clip) => clip.id === 'open_doors')?.keys.at(-1)?.parts ?? {}
  const doors = Object.keys(poses).flatMap((id) => {
    const zone = zones.find((z) => z.id === id && z.type === 'door' && z.side !== 0)
    const pivot = item.root.getObjectByName(id)
    return zone && pivot ? [{ id, zone, pivot, pose: poses[id]! }] : []
  })
  const caster = new THREE.Raycaster()
  const inwardOf = (zone: Zone): THREE.Vector3 => new THREE.Vector3(0, 0, -Math.sign(zone.side)).transformDirection(root.matrixWorld)
  if (damage === 'glass') DAMAGE.glass(d)
  else if (damage) for (const door of doors) DAMAGE[damage](d, door.id, new THREE.Vector3(...d.partWorldCenter(door.id)), inwardOf(door.zone))
  for (const door of doors) door.pivot.rotation.set(...(door.pose.rotation ?? [0, 0, 0]))
  item.root.updateMatrixWorld(true)
  const sheet = sheetOf(root)
  const depths = new Map<string, number[]>()
  for (const door of doors) {
    const B = door.zone.box
    const outside = Math.sign(door.zone.side) * (Math.max(Math.abs(B.z0), Math.abs(B.z1)) + STAND_OFF)
    const inward = inwardOf(door.zone)
    const row: number[] = []
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        const origin = new THREE.Vector3(B.x0 + INSET + ((B.x1 - B.x0 - 2 * INSET) * i) / (GRID - 1), B.y0 + INSET + ((B.y1 + OVER_TOP - B.y0 - INSET) * j) / (GRID - 1), outside).applyMatrix4(root.matrixWorld)
        caster.set(origin, inward)
        caster.far = STAND_OFF + REACH
        row.push(caster.intersectObjects(sheet, false)[0]?.distance ?? Infinity)
      }
    }
    depths.set(door.id, row)
  }
  return depths
}

describe('a door hit and then opened leaves its opening clear', () => {
  const kit = makeFleetKit('en')
  it.each(fleetVehicleIds)('%s', (key) => {
    const clean = openDepths(kit, key, null)
    if (clean.size === 0) return
    for (const damage of Object.keys(DAMAGE) as Array<keyof typeof DAMAGE>) {
      const left: string[] = []
      for (const [id, depths] of openDepths(kit, key, damage)) {
        // sheet nearer than what the same ray meets on the vehicle opened clean: a piece of the door's skin left standing in the opening
        const nearer = depths.filter((depth, at) => depth < clean.get(id)![at]! - CLEAR_BEHIND).length
        if (nearer > 0) left.push(`${id}: ${nearer} of ${depths.length} rays`)
      }
      expect(left, `${key}: after ${damage}`).toEqual([])
    }
  })
})
