import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import { installFleet } from '@adatechnology/game-vehicles-fleet'
import { createFlyBy } from '@adatechnology/game-vehicles-driving'

import { createAircraftFlight, createVehiclesThree } from '../src'
import { fakeDocument } from './fake-dom'

const kit = createVehicleKit({ THREE: THREE as never, locale: 'en', document: fakeDocument as never })
installFleet(kit)
const vt = createVehiclesThree(THREE, { kit })
const bounds = { minX: -60, maxX: 60, minZ: -60, maxZ: 60 }
const STEP = 1 / 60

const spinning = (built: ReturnType<typeof vt.build>) => kit.spinners(built.context!)

describe('aircraft flight', () => {
  it('the kit tick turns the rotors of a helicopter and the propeller of a plane', () => {
    for (const key of ['attack_helicopter', 'transport_helicopter', 'light_attack_turboprop']) {
      const built = vt.build(key, { quality: 'high' })
      const spins = spinning(built)
      expect(spins.length, key).toBeGreaterThan(0)
      const before = spins.map((s) => s.o.rotation[s.axis])
      kit.tick(built.context!, 0.1)
      spins.forEach((s, i) => expect(s.o.rotation[s.axis], key).not.toBe(before[i]))
      built.dispose()
    }
  })

  it('flies a helicopter across: poses the group by interpolation, spins the rotors at the flight speed, then hides it', () => {
    const built = vt.build('attack_helicopter', { quality: 'high' })
    const spins = spinning(built)
    const flyBy = createFlyBy({ kind: 'helicopter', bounds, seed: 5, hover: 2, speed: 25, accel: 4 })
    let left = 0
    const flight = createAircraftFlight(THREE, kit, built, flyBy, { leave: () => left++ })
    expect(flight.rotors).toBe(spins.length)
    const nominal = spins.map((s) => s.v)
    const scene = new THREE.Group()
    scene.add(flight.root)
    let hoverSeen = false
    let steps = 0
    while (flight.step(STEP)) {
      steps++
      flight.render(0.5)
      const pose = flyBy.pose
      const mid = { x: (flyBy.previous.x + pose.x) / 2, y: (flyBy.previous.y + pose.y) / 2, z: (flyBy.previous.z + pose.z) / 2 }
      expect(flight.root.position.x).toBeCloseTo(mid.x, 6)
      expect(flight.root.position.y).toBeCloseTo(mid.y, 6)
      expect(flight.root.position.z).toBeCloseTo(mid.z, 6)
      spins.forEach((s, i) => expect(s.v).toBeCloseTo(nominal[i]! * pose.rotor, 9))
      if (pose.hovering) {
        hoverSeen = true
        // a hovering rotor still turns, a little slower than at speed
        expect(spins[0]!.v).toBeGreaterThan(nominal[0]! * 0.8)
        expect(spins[0]!.v).toBeLessThan(nominal[0]!)
      }
    }
    expect(hoverSeen).toBe(true)
    expect(steps).toBeGreaterThan(60)
    expect(flight.active).toBe(false)
    expect(flight.root.visible).toBe(false)
    expect(flight.step(STEP)).toBe(false)
    expect(left).toBe(1)
    // the rotor turned by about v * flight time
    const s = spins[0]!
    expect(Math.abs(s.o.rotation[s.axis])).toBeGreaterThan(10)
  })

  it('shows the rotor between two steps: its angle is interpolated like the pose', () => {
    const built = vt.build('attack_helicopter', { quality: 'high' })
    const flight = createAircraftFlight(THREE, kit, built, createFlyBy({ kind: 'helicopter', bounds, seed: 5 }))
    const s = [...kit.spinners(built.context!)].sort((a, b) => b.v - a.v)[0]!
    flight.step(STEP)
    flight.render(1)
    const start = s.o.rotation[s.axis]
    flight.step(STEP)
    flight.render(0)
    expect(s.o.rotation[s.axis]).toBeCloseTo(start, 9)
    flight.render(0.5)
    const mid = s.o.rotation[s.axis]
    flight.render(1)
    const end = s.o.rotation[s.axis]
    expect(end - start).toBeGreaterThan(0.1)
    expect(mid).toBeCloseTo((start + end) / 2, 9)
    // the next step goes on from the angle of the step, not from the one shown
    flight.render(0.25)
    flight.step(STEP)
    flight.render(1)
    expect(s.o.rotation[s.axis] - end).toBeCloseTo(end - start, 6)
    flight.dispose()
  })

  it('banks right into a right turn and pitches nose up in the climb of a plane', () => {
    const built = vt.build('light_attack_turboprop', { quality: 'high' })
    const flyBy = createFlyBy({ kind: 'plane', bounds, seed: 11, startAltitude: 5, altitude: 80, weave: 0.2 })
    const flight = createAircraftFlight(THREE, kit, built, flyBy)
    let climbed = false
    let banked = false
    while (flight.step(STEP)) {
      flight.render(1)
      const e = flight.root.rotation
      if (flyBy.pose.pitch > 0.02) {
        climbed = true
        // front is +z: the nose goes up when the turn about x is negative
        expect(new THREE.Vector3(0, 0, 1).applyEuler(e).y).toBeGreaterThan(0)
      }
      if (flyBy.pose.roll > 0.1) {
        banked = true
        // banking right: the right wing (-x) goes down, the left (+x) goes up
        const w = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, 0, e.z, 'YXZ'))
        expect(w.y).toBeGreaterThan(0)
      }
    }
    expect(climbed).toBe(true)
    expect(banked).toBe(true)
    flight.dispose()
  })

  it('reuses a hidden aircraft for another pass, and frees it on dispose', () => {
    const built = vt.build('transport_helicopter', { quality: 'high' })
    const flight = createAircraftFlight(THREE, kit, built, createFlyBy({ kind: 'helicopter', bounds, seed: 1, speed: 60, accel: 6 }))
    const scene = new THREE.Group()
    scene.add(flight.root)
    while (flight.step(0.1));
    expect(flight.root.visible).toBe(false)
    flight.restart(createFlyBy({ kind: 'helicopter', bounds, seed: 2, speed: 60, accel: 6 }))
    expect(flight.active).toBe(true)
    expect(flight.root.visible).toBe(true)
    expect(flight.step(0.1)).toBe(true)
    const geometries: THREE.BufferGeometry[] = []
    flight.root.traverse((o) => {
      if ((o as THREE.Mesh).geometry) geometries.push((o as THREE.Mesh).geometry)
    })
    let disposed = 0
    for (const g of geometries) g.addEventListener('dispose', () => disposed++)
    flight.dispose()
    expect(scene.children).toHaveLength(0)
    expect(disposed).toBeGreaterThan(0)
    expect(flight.active).toBe(false)
    expect(flight.step(0.1)).toBe(false)
    expect(() => flight.restart(createFlyBy({ kind: 'helicopter', bounds }))).toThrow()
    flight.dispose()
  })

  it('frees the aircraft when it leaves with onLeave dispose', () => {
    const built = vt.build('attack_helicopter', { quality: 'high' })
    const scene = new THREE.Group()
    const flight = createAircraftFlight(THREE, kit, built, createFlyBy({ kind: 'helicopter', bounds, seed: 3, speed: 60, accel: 6 }), { onLeave: 'dispose' })
    scene.add(flight.root)
    while (flight.step(0.1));
    expect(scene.children).toHaveLength(0)
  })

  it('a lite aircraft flies without turning rotors', () => {
    const built = vt.build('attack_helicopter', { quality: 'lite' })
    const flight = createAircraftFlight(THREE, kit, built, createFlyBy({ kind: 'helicopter', bounds, seed: 3 }))
    expect(flight.rotors).toBe(0)
    expect(flight.step(0.1)).toBe(true)
    flight.dispose()
  })
})
