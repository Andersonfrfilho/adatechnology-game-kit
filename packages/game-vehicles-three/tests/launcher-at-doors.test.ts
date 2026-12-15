// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { HostEvent } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'

import { VEHICLES_AREA_ID, createVehiclesTestModule } from '../src'
import { defaultVehicleFleet } from './default-fleet'
import { fakeDocument } from './fake-dom'
import { breathe, stubRenderer } from './vehicles-room'
import { roomPhysics } from './support/room-physics'

type Explosion = Extract<HostEvent, { type: 'explosion' }>

const FRAME = 1 / 60
/** One vehicle of each kind with doors that swing (`door_*` leaves): hatch, sedan, coupe, SUV, pickup, van, military 4x4. */
const VEHICLES = ['compact_hatch', 'midsize_sedan', 'v8_coupe', 'midsize_suv', 'crossover_pickup', 'cargo_van', 'light_4x4']
/** The eye stands this far out from the door, metres. */
const STAND_OFF = 8
/** How far from the drawn surface the round may burst, metres: its own length and the step it took in its last frame. */
const AT_SURFACE = 0.3
/** Where on the door the round is aimed: the share of the door's height above its bottom (the panel under the window). */
const AIM_HEIGHT = 0.45
/** The M32's 40 mm round leaves the barrel at 76 m/s; the aim is raised by what it falls on the way, so it meets the door at the height aimed at. */
const MUZZLE_SPEED = 76
const GRAVITY = 9.81

/** How far along `direction` from `eye` the first thing the vehicle draws is: its own node, and any piece of `door` that came off it (wherever the fling or the engine put it). */
const drawnAlong = (root: THREE.Object3D, vehicle: THREE.Object3D, door: string, eye: THREE.Vector3, direction: THREE.Vector3): number => {
  root.updateMatrixWorld(true)
  // what hides a mesh is below the vehicle's node or the door's (the vehicle's LOD hides the full model above it, and the rays still read it)
  const counts = (o: THREE.Object3D): boolean => {
    for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) {
      if (q === vehicle) return true
      if (!q.visible || q.userData.decal || q.userData.ghost || q.userData.noSurfaceRay) return false
      if (q.name === door) return true
    }
    return false
  }
  const hit = new THREE.Raycaster(eye, direction, 0, STAND_OFF * 3).intersectObject(root, true).find((h) => (h.object as THREE.Mesh).isMesh && h.face && counts(h.object))
  return hit?.distance ?? Infinity
}

const roomOf = (): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  return createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, scenery: { target_wall: null, table: null, shelf: null } } as never)
}

/**
 * An M32 round fired at each door of a car bursts on the door, and so do the next ones: the first blast breaks the door, which stays drawn (its skin on the body until its
 * cut is hung, then a piece the engine holds), and the rounds after it went through it ("o tiro do M32 na porta atravessa a porta"). The vehicle's surface ray skipped every
 * surface of a part already lost and never read the pieces that came off. Each door is shot on a car of its own: three rounds, the second at once (the launcher's rate of fire)
 * and the third once the door came off.
 */
describe('an M32 round at a car door bursts on the door', () => {
  it('every door of one vehicle of each kind, the first round and the ones after it', { timeout: 900_000 }, async () => {
    const room = roomOf()
    const module = createVehiclesTestModule({ fleet: defaultVehicleFleet(), locale: 'en', document: fakeDocument as never, three: THREE, vehicles: VEHICLES, wrecks: [] })
    expect((await room.loadModuleAsync(module as never, breathe)).problems).toEqual([])
    room.openArea(VEHICLES_AREA_ID)
    const explosions: Explosion[] = []
    room.loadModule({ id: 'blasts', name: 'blasts', group: 'blasts', items: () => [], attach: (host) => host.on((event) => event.type === 'explosion' && explosions.push(event)) })
    const missed: string[] = []
    const shotVehicles: string[] = []
    for (const [index, key] of VEHICLES.entries()) {
      const item = module.items('en')[index]!
      const lay = (): { objectId: string; root: THREE.Object3D } => {
        room.clear()
        const spawned = room.spawn(item.id, [0, 0, 0], 0)
        for (let f = 0; f < 30; f++) room.update(FRAME)
        return { objectId: spawned.objectId, root: spawned.root as THREE.Object3D }
      }
      const doors = room.leaves(lay().objectId).filter((part) => part.startsWith('door_'))
      for (const door of doors) {
        const { root } = lay()
        const vehicle = (root.userData.vehicle as { vehicle: THREE.Object3D }).vehicle
        const node = root.getObjectByName(door)
        if (!node) {
          missed.push(`${key} ${door}: not drawn`)
          continue
        }
        if (!shotVehicles.includes(key)) shotVehicles.push(key)
        const box = new THREE.Box3().setFromObject(node)
        const middle = new THREE.Box3().setFromObject(vehicle).getCenter(new THREE.Vector3())
        const centre = box.getCenter(new THREE.Vector3())
        // the door faces out across its thin side, away from the middle of the vehicle (a side door, a back door)
        const size = box.getSize(new THREE.Vector3())
        const out = size.x < size.z ? new THREE.Vector3(Math.sign(centre.x - middle.x) || 1, 0, 0) : new THREE.Vector3(0, 0, Math.sign(centre.z - middle.z) || 1)
        const target = new THREE.Vector3(centre.x, box.min.y + AIM_HEIGHT * (box.max.y - box.min.y), centre.z)
        const eye = target.clone().addScaledVector(out, STAND_OFF)
        const direction = out.clone().negate()
        const flight = STAND_OFF / MUZZLE_SPEED
        const aim = target.clone().setY(target.y + 0.5 * GRAVITY * flight * flight)
        room.setTool('m32_mgl')
        for (let f = 0; f < 30; f++) room.update(FRAME)
        for (const [round, wait] of [[1, 0], [2, 0], [3, 120]] as const) {
          for (let f = 0; f < wait; f++) room.update(FRAME)
          room.tool.refill()
          room.look(eye.toArray(), aim.toArray())
          const surface = drawnAlong(root, vehicle, door, eye, direction)
          const before = explosions.length
          if (room.use() !== 'ok') {
            missed.push(`${key} ${door} round ${round}: not fired`)
            continue
          }
          for (let f = 0; f < 120 && explosions.length === before; f++) room.update(FRAME)
          const blast = explosions[before]
          const along = blast ? (blast.point[0] - eye.x) * direction.x + (blast.point[2] - eye.z) * direction.z : Infinity
          // the third round may meet another piece the blasts threw on its way (a pane, a door of the far side): it must not get past what is drawn
          const isMet = round < 3 ? Math.abs(along - surface) <= AT_SURFACE : along <= surface + AT_SURFACE
          if (!blast || blast.cause !== 'impact' || !isMet) missed.push(`${key} ${door} round ${round}: drawn at ${surface.toFixed(2)} m, burst ${blast ? `${blast.cause} at ${along.toFixed(2)} m` : 'never'}`)
        }
      }
      room.clear()
      await breathe()
    }
    expect(shotVehicles).toEqual(VEHICLES)
    expect(missed).toEqual([])
  })
})
