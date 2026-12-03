// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import { fleetVehicleIds } from '@adatechnology/game-vehicles-fleet'

import { DRIVER_SEAT_ID, createVehiclesTestModule } from '../src'
import { defaultVehicleFleet } from './default-fleet'
import { fakeDocument } from './fake-dom'
import { breathe, stubRenderer } from './vehicles-room'
import { roomPhysics } from './support/room-physics'

/** How far the room's seat may be from the hip point the kit recorded for the driver (m): the cushion's give, nothing more. */
const SEAT_TO_HIPS_M = 0.06

/**
 * Every vehicle of the fleet, laid in the test room as the vehicles area lays it, has a driver's seat the player sits on (`room.sit`): the item brings the
 * seat the kit recorded for the driver (the rider, the pilot), at that seat's hip point. No vehicle is named.
 */
describe("the driver's seat in the room", () => {
    it('every vehicle of the fleet is sat in at the wheel', { timeout: 900_000 }, async () => {
      const keys = fleetVehicleIds
      const container = document.createElement('div')
      document.body.appendChild(container)
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false })
      const module = createVehiclesTestModule({ fleet: defaultVehicleFleet(), locale: 'en', document: fakeDocument as never, three: THREE, vehicles: keys, wrecks: [] })
      const report = await room.loadModuleAsync(module as never, breathe)
      expect(report.problems).toEqual([])
      const unseated: string[] = []
      for (const key of keys) {
        // the items come in the order of the keys
        const item = module.items('en')[keys.indexOf(key)]!
        const spawned = room.spawn(item.id, [0, 0, 0])
        const seat = room.sit(spawned.objectId)
        if (!seat || seat.seatId !== DRIVER_SEAT_ID || seat.pose !== 'sit') unseated.push(key)
        else {
          // the seat is the driver's: at the hip point the kit recorded, in the vehicle as it stands in the room
          const vehicle = (spawned.root as THREE.Object3D).userData.vehicle as { seats: Array<{ role: string; hipPoint: [number, number, number] }>; vehicle: THREE.Object3D }
          const driver = vehicle.seats.find((s) => s.role === 'driver') ?? vehicle.seats.find((s) => s.role === 'rider') ?? vehicle.seats.find((s) => s.role === 'pilot')
          const root = spawned.root as THREE.Object3D
          root.updateMatrixWorld(true)
          const hips = vehicle.vehicle.localToWorld(new THREE.Vector3(...driver!.hipPoint))
          const at = root.localToWorld(new THREE.Vector3(...item.seats![0]!.pos))
          if (at.distanceTo(hips) > SEAT_TO_HIPS_M) unseated.push(`${key}: seat ${at.distanceTo(hips).toFixed(3)} m off the hips`)
        }
        room.stand()
        room.clear()
        await breathe()
      }
      expect(unseated).toEqual([])
    })
})
