import { describe, expect, it } from 'vitest'

import { createFlightPath, createFlyBy, flyAlong } from '../src'
import type { FlightPose, FlyByOptions } from '../src'

const bounds = { minX: -100, maxX: 100, minZ: -80, maxZ: 80 }
const inside = (p: { x: number; z: number }): boolean => p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ
const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const poses = (o: FlyByOptions, step = 0.1): FlightPose[] => {
  const f = createFlyBy(o)
  const out: FlightPose[] = [{ ...f.pose }]
  for (let i = 0; i < 10000 && !f.done; i++) out.push({ ...f.step(step) })
  return out
}

describe('flight path', () => {
  it('is deterministic by seed and independent of the order of sampling', () => {
    const a = createFlyBy({ kind: 'plane', bounds, seed: 'abc' }).path
    const b = createFlyBy({ kind: 'plane', bounds, seed: 'abc' }).path
    const c = createFlyBy({ kind: 'plane', bounds, seed: 'other' }).path
    expect(a.waypoints).toEqual(b.waypoints)
    expect(a.waypoints).not.toEqual(c.waypoints)
    const t = a.duration * 0.37
    const first = { ...a.sample(t) }
    a.sample(1)
    expect(a.sample(t)).toEqual(first)
    expect(b.sample(t)).toEqual(first)
  })

  for (const kind of ['plane', 'helicopter'] as const) {
    it(`${kind}: enters and leaves outside the scene and crosses it`, () => {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const list = poses({ kind, bounds, seed, hover: kind === 'helicopter' ? 4 : 0 })
        expect(inside(list[0]!)).toBe(false)
        expect(inside(list[list.length - 1]!)).toBe(false)
        expect(list.some(inside)).toBe(true)
        expect(list[list.length - 1]!.done).toBe(true)
      }
    })
  }

  it('a plane keeps its speed and stays within the bank limit', () => {
    const list = poses({ kind: 'plane', bounds, seed: 9, weave: 0.2, speed: 60, maxBank: 0.5 })
    for (const p of list) expect(p.speed).toBeCloseTo(60, 6)
    const top = Math.max(...list.map((p) => Math.abs(p.roll)))
    expect(top).toBeGreaterThan(0.01)
    expect(top).toBeLessThanOrEqual(0.5 + 1e-9)
  })

  for (const kind of ['plane', 'helicopter'] as const) {
    it(`${kind}: banks into its turns (the sign of the roll is the side of the turn, every step outside a dead band)`, () => {
      let checked = 0
      for (let seed = 1; seed <= 30; seed++) {
        const list = poses({ kind, bounds, seed, weave: 0.2 }, 1 / 60)
        for (let i = 1; i < list.length - 1; i++) {
          // central difference of the heading: turning right (heading falling) is a positive roll
          const dyaw = wrap(list[i + 1]!.yaw - list[i - 1]!.yaw)
          if (Math.abs(dyaw) < 5e-4 || Math.abs(list[i]!.roll) < 0.003) continue
          checked++
          expect(Math.sign(list[i]!.roll), `seed ${seed} step ${i}`).toBe(-Math.sign(dyaw))
        }
      }
      expect(checked).toBeGreaterThan(500)
    })

    it(`${kind}: the roll is continuous (no jump between two 1/60 s steps) across seeds`, () => {
      let worst = 0
      for (let seed = 1; seed <= 30; seed++) {
        const list = poses({ kind, bounds, seed, weave: 0.2, hover: kind === 'helicopter' ? 3 : 0 }, 1 / 60)
        for (let i = 1; i < list.length; i++) worst = Math.max(worst, Math.abs(list[i]!.roll - list[i - 1]!.roll) * 60)
      }
      expect(worst).toBeLessThanOrEqual(1.5)
    })
  }

  it('a plane that takes off from beyond the edge climbs with its nose up', () => {
    const list = poses({ kind: 'plane', bounds, seed: 4, startAltitude: 5, altitude: 100, weave: 0 })
    expect(list[0]!.y).toBeCloseTo(5, 3)
    expect(Math.max(...list.map((p) => p.pitch))).toBeGreaterThan(0.01)
    expect(list.every((p) => Math.abs(p.pitch) <= 0.5 + 1e-9)).toBe(true)
  })

  it('a helicopter stops over the scene for the hover time, bobbing gently, and then leaves', () => {
    const f = createFlyBy({ kind: 'helicopter', bounds, seed: 7, hover: 6, speed: 30, accel: 4 })
    const list = poses({ kind: 'helicopter', bounds, seed: 7, hover: 6, speed: 30, accel: 4 })
    const hovering = list.filter((p) => p.hovering)
    expect(hovering.length * 0.1).toBeGreaterThan(5.5)
    expect(hovering.length * 0.1).toBeLessThan(6.5)
    for (const p of hovering) expect(p.speed).toBe(0)
    const mid = f.path.waypoints.find((w) => w.hold)!
    const ys = hovering.map((p) => p.y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.05)
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.7)
    for (const p of hovering) expect(Math.hypot(p.x - mid.x, p.z - mid.z)).toBeLessThan(1.5)
    const moving = list.filter((p) => !p.hovering && p.speed > 0)
    expect(Math.max(...moving.map((p) => p.speed))).toBeLessThanOrEqual(30 + 1e-9)
    expect(list.every((p) => Math.abs(p.pitch) <= 0.3 + 1e-9 && Math.abs(p.roll) <= 0.4 + 1e-9)).toBe(true)
    // leaning nose down while accelerating away from the hover
    const after = list.filter((p) => !p.hovering && p.speed > 1 && p.speed < 25)
    expect(after.some((p) => p.pitch < -0.01)).toBe(true)
  })

  it('the rotor runs at flight speed: nominal at cruise, a little slower when hovering', () => {
    const list = poses({ kind: 'helicopter', bounds, seed: 7, hover: 3, speed: 20, accel: 4 })
    const hover = list.find((p) => p.hovering)!
    const cruise = list[0]!
    expect(cruise.rotor).toBeCloseTo(1, 6)
    expect(hover.rotor).toBeCloseTo(0.85, 6)
  })

  it('samples without allocating into the given pose and rejects bad input', () => {
    const path = createFlyBy({ kind: 'plane', bounds, seed: 1 }).path
    const out: FlightPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, rotor: 0, hovering: false, done: false }
    expect(path.sample(1, out)).toBe(out)
    expect(path.sample(-5).done).toBe(false)
    expect(path.sample(path.duration + 5).done).toBe(true)
    expect(() => createFlightPath({ kind: 'plane', waypoints: [{ x: 0, y: 0, z: 0 }] })).toThrow(RangeError)
    expect(() => createFlightPath({ kind: 'plane', waypoints: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] })).toThrow(RangeError)
    expect(() => createFlyBy({ kind: 'plane', bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 1 } })).toThrow(RangeError)
  })

  it('a fly-by steps by fixed steps, keeps the previous pose and resets', () => {
    const f = createFlyBy({ kind: 'plane', bounds, seed: 3 })
    const p0 = { ...f.pose }
    f.step(0.5)
    expect(f.previous).toEqual(p0)
    expect(f.time).toBeCloseTo(0.5, 9)
    f.reset()
    expect(f.time).toBe(0)
    expect(f.pose).toEqual(p0)
  })
})

describe('flyAlong', () => {
  it('flies a path the host wrote: it hovers over the hold and leaves', () => {
    const path = createFlightPath({ kind: 'helicopter', waypoints: [{ x: -300, y: 40, z: 0 }, { x: 0, y: 25, z: 0, hold: 10 }, { x: 300, y: 60, z: 0 }] })
    const flight = flyAlong(path)
    let hovered = 0
    while (!flight.done && flight.time < path.duration + 1) if (flight.step(1 / 30).hovering) hovered += 1 / 30
    expect(hovered).toBeGreaterThan(8)
    expect(flight.done).toBe(true)
    expect(flight.pose.x).toBeCloseTo(300, 0)
  })
})
