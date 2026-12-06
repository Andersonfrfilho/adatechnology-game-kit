// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { VEHICLES_AREA_ID } from '../src'
import { roomWithVehicles } from './vehicles-room'

vi.setConfig({ testTimeout: 600_000 })

const DOORS = ['door_front_left', 'door_front_right', 'door_rear_left', 'door_rear_right']
/** Seconds a door is given to swing; the eye stands this far out from the side of the car, metres. */
const SWING = 4
const STAND_OFF = 1.2

const pressE = (): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
}

// One clip moving all the doors was one leaf to the room, led by the front left door: E on any other door, or on its window, opened nothing, and when a
// door did open the four swung together with the hand reaching across the car.
describe('the doors of a car in the room', () => {
  it('each door is a leaf of its own: E on its panel or on its window opens that door and no other', () => {
    const { room } = roomWithVehicles('en', 'sedan')
    room.openArea(VEHICLES_AREA_ID)
    room.clear()
    const sedan = room.spawn('sedan', [0, 0, -4], 0)
    room.update(1 / 60)
    expect(room.leaves(sedan.objectId).filter((part) => part.startsWith('door_')).sort()).toEqual(DOORS)
    const middle = new THREE.Box3().setFromObject(sedan.root).getCenter(new THREE.Vector3())
    const opened: string[][] = []
    for (const door of DOORS) {
      const box = new THREE.Box3().setFromObject(sedan.root.getObjectByName(door)!)
      const center = box.getCenter(new THREE.Vector3())
      const out = new THREE.Vector3(center.x - middle.x, 0, center.z - middle.z)
      // the side of the car is the shorter way out of its box
      if (Math.abs(out.x) > Math.abs(out.z)) out.set(Math.sign(out.x), 0, 0)
      else out.set(0, 0, Math.sign(out.z))
      for (const height of [0.35, 0.85]) {
        const target = new THREE.Vector3(center.x, box.min.y + height * (box.max.y - box.min.y), center.z)
        room.look(target.clone().addScaledVector(out, STAND_OFF).toArray(), target.toArray())
        pressE()
        for (let f = 0; f < SWING * 60; f++) room.update(1 / 60)
        opened.push([door, String(height), ...DOORS.filter((d) => room.leafOpening(sedan.objectId, d) > 0.5)])
        for (const d of DOORS) if (room.leafOpening(sedan.objectId, d) > 0) room.useLeaf(sedan.objectId, d)
        for (let f = 0; f < SWING * 60; f++) room.update(1 / 60)
      }
    }
    expect(opened).toEqual(DOORS.flatMap((door) => [[door, '0.35', door], [door, '0.85', door]]))
  })
})
