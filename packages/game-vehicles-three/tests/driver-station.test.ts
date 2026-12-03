import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createVehicleDestructible, createVehicleKit } from '@adatechnology/game-vehicles'
import type { VehicleContext } from '@adatechnology/game-vehicles'
import { fleetVehicleIds, installFleet } from '@adatechnology/game-vehicles-fleet'

import { controlPlaceOf, createVehicleBody, createVehiclesThree, driverStation, leverGate } from '../src'
import { fakeDocument } from './fake-dom'

/* the builds are long synchronous loops: let the worker report between tests */
afterEach(() => new Promise((resolve) => setImmediate(resolve)))

/**
 * Where the driver sits and what the body reaches from there, on every vehicle of the fleet: the rule is of the driver's place, not of a model, so no
 * vehicle is named. A vehicle with a steering wheel has its rim where two hands hold it from the seat; one whose driver's seat has a door the body opens
 * has that door's handle on the seat's side, outside, and a pull that swings with the door; one with a gear lever has its knob at the other hand.
 */

const kit = createVehicleKit({ THREE: THREE as never, locale: 'en', document: fakeDocument as never })
installFleet(kit)

/** How far a seated adult's hand goes from the hip point, metres: the trunk leant forward and the arm stretched (about 0.45 m of trunk to the shoulder, 0.65 m of arm). */
const SEATED_REACH = 1.1
/** A shoulder over the hip point of a seated adult, metres. */
const SHOULDER_UP = 0.5
/** An arm from the shoulder to the palm, metres. */
const ARM = 0.72

const setUp = (id: string) => {
  const built = createVehiclesThree(THREE, { kit }).build(id, { quality: 'high' })
  const destructible = createVehicleDestructible(kit, built.context as VehicleContext, { id, frame: built.group })
  const body = createVehicleBody(built, { THREE, clips: destructible.animations() })
  built.group.updateMatrixWorld(true)
  return { built, body, station: driverStation(THREE, built) }
}
const v = (p: readonly [number, number, number]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2])
const local = (group: THREE.Object3D, p: readonly [number, number, number]): THREE.Vector3 => group.worldToLocal(v(p))

describe("the driver's place on every vehicle of the fleet", () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const { built, body, station } = setUp(id)
    const seats = (built.context as unknown as { seats: Array<{ role: string }> }).seats
    // a vehicle someone drives or rides has a place for that someone
    if (!seats.some((s) => s.role === 'driver' || s.role === 'rider' || s.role === 'pilot')) {
      expect(station).toBeNull()
      return
    }
    expect(station).not.toBeNull()
    const s = station!
    const hips = v(s.seat.pos)
    // the body gets up beside the vehicle, on the seat's side, clear of the flank
    expect(Math.abs(s.seat.exit[0])).toBeGreaterThan(Math.abs(hips.x) + 0.8)
    expect(Math.sign(s.seat.exit[0]) === Math.sign(hips.x) || hips.x === 0).toBe(true)

    if (s.wheel) {
      const left = s.rimGrip('L')!
      const right = s.rimGrip('R')!
      const centre = s.wheel.getWorldPosition(new THREE.Vector3())
      const shoulder = hips.clone().add(new THREE.Vector3(0, SHOULDER_UP, 0))
      for (const grip of [left, right]) {
        // on the rim (the palm a little outside its centre line), and where the arm of a driver seated there gets to
        expect(v(grip.position).distanceTo(centre)).toBeGreaterThan(s.wheelRadius)
        expect(v(grip.position).distanceTo(centre)).toBeLessThan(s.wheelRadius + 0.04)
        expect(local(built.group, grip.position).distanceTo(shoulder)).toBeLessThan(ARM + 0.25)
      }
      // the controls a hand leaves the rim for: the horn on the hub, a stalk on each side of the column, the panel toward the middle of the vehicle
      const other = s.doorHand === 'L' ? 'R' : 'L'
      const doorSide = s.doorHand === 'L' ? 1 : -1
      const c = local(built.group, [centre.x, centre.y, centre.z])
      const horn = local(built.group, s.controlGrip('horn')!.position)
      const lights = local(built.group, s.controlGrip('stalk_door')!.position)
      const wipers = local(built.group, s.controlGrip('stalk_lever')!.position)
      const panel = local(built.group, s.controlGrip('panel')!.position)
      expect(horn.distanceTo(c)).toBeLessThan(0.06)
      expect((lights.x - c.x) * doorSide).toBeGreaterThan(s.wheelRadius * 0.5)
      expect((wipers.x - c.x) * doorSide).toBeLessThan(-s.wheelRadius * 0.5)
      expect(lights.distanceTo(c)).toBeLessThan(s.wheelRadius + 0.02)
      expect(wipers.distanceTo(c)).toBeLessThan(s.wheelRadius + 0.02)
      expect(Math.abs(panel.x)).toBeLessThanOrEqual(Math.abs(c.x) + 1e-6)
      expect(panel.distanceTo(c)).toBeLessThan(0.45)
      expect([s.controlHand('horn'), s.controlHand('stalk_door'), s.controlHand('stalk_lever'), s.controlHand('panel')]).toEqual([s.doorHand, s.doorHand, other, other])
      for (const place of [horn, lights, wipers, panel]) expect(place.distanceTo(shoulder)).toBeLessThan(ARM + 0.25)
      // the stalks and the panel stay where they are when the wheel turns
      s.turnWheel(1.2)
      built.group.updateMatrixWorld(true)
      expect(local(built.group, s.controlGrip('stalk_door')!.position).distanceTo(lights)).toBeLessThan(1e-6)
      expect(local(built.group, s.controlGrip('panel')!.position).distanceTo(panel)).toBeLessThan(1e-6)
      s.turnWheel(0)
      built.group.updateMatrixWorld(true)
      // the left hand on the driver's left (the vehicle's +x in the group's frame, its front on +z), level with the right one
      const l = local(built.group, left.position)
      const r = local(built.group, right.position)
      expect(l.x - r.x).toBeGreaterThan(s.wheelRadius * 1.5)
      expect(Math.abs(l.y - r.y)).toBeLessThan(0.02)
      // the rim is in front of the driver, and turning the wheel takes a hand that stays on it round with it, while a hand that keeps its place stays
      expect((l.z + r.z) / 2).toBeGreaterThan(hips.z)
      s.turnWheel(0.8)
      built.group.updateMatrixWorld(true)
      const stayed = local(built.group, s.rimGrip('L', 0)!.position)
      const carried = local(built.group, s.rimGrip('L', 0.8)!.position)
      expect(stayed.distanceTo(l)).toBeLessThan(1e-6)
      // to the left the top of the wheel goes to the driver's left: the left hand goes down
      expect(carried.y).toBeLessThan(l.y - 0.05)
      s.turnWheel(0)
      built.group.updateMatrixWorld(true)
    }

    const opens = !!s.door && body.parts.includes(s.door)
    if (opens) {
      const handle = s.doorHandle()
      const hinge = s.doorHinge()
      expect(handle, 'the door the driver gets in by has a handle').not.toBeNull()
      expect(hinge).not.toBeNull()
      const h = local(built.group, handle!)
      // on the seat's side, outside the seat, at a height a hand takes it standing
      expect(Math.sign(h.x)).toBe(Math.sign(hips.x))
      expect(Math.abs(h.x)).toBeGreaterThan(Math.abs(hips.x))
      // the pull inside the door: between the handle and the seat, within the seated driver's reach, and it swings out with the door
      const pull = local(built.group, s.doorPull()!.position)
      expect(Math.abs(pull.x)).toBeLessThan(Math.abs(h.x))
      expect(pull.distanceTo(hips)).toBeLessThan(SEATED_REACH)
      for (const event of body.toggle(s.door!)) expect(event.type).toBe('sound')
      for (let t = 0; t < 2; t += 1 / 30) body.update(1 / 30)
      built.group.updateMatrixWorld(true)
      const swung = local(built.group, s.doorHandle()!)
      expect(swung.distanceTo(h)).toBeGreaterThan(0.3)
      expect(s.clearWayToDoor([...built.group.localToWorld(new THREE.Vector3(h.x + Math.sign(h.x) * 1.5, 0, h.z)).toArray()] as [number, number, number], 4)).toBe(true)
      expect(s.clearWayToDoor([...built.group.localToWorld(new THREE.Vector3(-h.x - Math.sign(h.x) * 1.5, 0, h.z)).toArray()] as [number, number, number], 8)).toBe(false)
    }

    if (s.lever) {
      const knob = local(built.group, s.leverGrip()!.position)
      // at the hand away from the door, within the seated driver's reach
      expect(s.leverHand).not.toBe(s.doorHand)
      expect(Math.abs(knob.x)).toBeLessThan(Math.abs(hips.x))
      expect(knob.distanceTo(hips)).toBeLessThan(SEATED_REACH)
      // the lever leans to the gate of the gear: forward for first, back for second, and the knob goes with it
      s.setLever(leverGate('manual', 1))
      built.group.updateMatrixWorld(true)
      const first = local(built.group, s.leverGrip()!.position)
      s.setLever(leverGate('manual', 2))
      built.group.updateMatrixWorld(true)
      const second = local(built.group, s.leverGrip()!.position)
      expect(first.z - second.z).toBeGreaterThan(0.04)
      s.setLever({ along: 0, across: 0 })
    }
  })

  // one test a model, tallied, then the fleet verdict: a single loop blocks the worker past vitest's 60 s report window
  const tally = { wheels: 0, levers: 0 }
  it.each([...fleetVehicleIds])('%s: counted for the steering wheels and gear levers of the fleet', (id) => {
    const { station } = setUp(id)
    if (!station?.wheel) return
    tally.wheels++
    if (station.lever) tally.levers++
  })
  it('most of the fleet with a steering wheel has a gear lever drawn', () => {
    expect(tally.wheels).toBeGreaterThan(25)
    expect(tally.levers).toBeGreaterThan(0)
  })
})

describe('the gate of a gear', () => {
  it('manual: every gear of five and reverse has its own gate, neutral in the middle', () => {
    const gates = [-1, 0, 1, 2, 3, 4, 5].map((gear) => leverGate('manual', gear))
    expect(new Set(gates.map((g) => `${g.along},${g.across}`)).size).toBe(7)
    expect(leverGate('manual', 0)).toEqual({ along: 0, across: 0 })
    // the odd gears forward, the even ones back
    for (const gear of [1, 3, 5]) expect(leverGate('manual', gear).along).toBe(1)
    for (const gear of [2, 4]) expect(leverGate('manual', gear).along).toBe(-1)
  })
  it('automatic: reverse, neutral and drive in a row, every forward gear in drive', () => {
    const reverse = leverGate('automatic', -1)
    const neutral = leverGate('automatic', 0)
    const drive = leverGate('automatic', 1)
    expect(reverse.along).toBeGreaterThan(neutral.along)
    expect(neutral.along).toBeGreaterThan(drive.along)
    expect([reverse.across, neutral.across, drive.across]).toEqual([0, 0, 0])
    expect(leverGate('automatic', 4)).toEqual(drive)
  })
  it('every control a hand works has its place: lights and indicators on the door-side stalk, wipers on the other, the horn on the hub, switches on the panel', () => {
    for (const c of ['lights', 'high_beam', 'flash', 'fog_lights', 'indicator_left', 'indicator_right']) expect(controlPlaceOf(c), c).toBe('stalk_door')
    for (const c of ['wipers', 'washer']) expect(controlPlaceOf(c), c).toBe('stalk_lever')
    expect(controlPlaceOf('horn')).toBe('horn')
    for (const c of ['radio', 'radio_source', 'radio_track', 'hazard', 'siren', 'comm', 'talk', 'beacon', 'climate', 'demist', 'interior_light']) expect(controlPlaceOf(c), c).toBe('panel')
    // the pedals, the wheel and the gears are not a hand leaving the rim for a switch
    for (const c of ['throttle', 'brake', 'left', 'right', 'gear_up', 'gear_down', 'clutch', 'handbrake']) expect(controlPlaceOf(c), c).toBeNull()
  })
})
