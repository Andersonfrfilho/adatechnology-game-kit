import { describe, expect, it } from 'vitest'

import { FEAST, FEAST_GONE as GONE, createFeast } from '../src'

// on its back at the origin, its head towards -z: its left is +x
const BODY = { x: 0, z: 0, headX: 0, headZ: -1 }

describe('a pack that eats one that lies there', () => {
  it('gives each a place of its own, facing the body', () => {
    const feast = createFeast()
    const places = Array.from({ length: 6 }, (_, id) => feast.join(id, BODY, { x: id % 2 ? 1 : -1, z: 0 })!)
    expect(feast.join(6, BODY, { x: 0, z: 1 })).toBeNull()
    for (const [n, a] of places.entries()) {
      expect(Math.sin(a.yaw) * -a.x).toBeGreaterThan(0)
      for (const b of places.slice(n + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.35)
    }
    // the left leg is eaten from its left
    expect(places.find(({ region }) => region === 4)!.x).toBeGreaterThan(0)
  })
  it('goes round the body to its place, never over it', () => {
    for (const region of [1, 4, 2]) {
      const feast = createFeast()
      // the places of its left are taken but the one asked: whoever stands at its right has to go round
      const at = { x: -0.9, z: region === 4 ? 0.5 : -0.3 }
      for (let id = 10; id < 15; id++) {
        const place = feast.join(id, BODY, { x: -2, z: 0 })!
        if (place.x > 0) feast.leave(id)
      }
      let left = 0
      for (; left < 6; left++) if (feast.join(left, BODY, at)?.region === region) break
      const goal = feast.placeOf(left, BODY)
      if (!goal || goal.x < 0) continue
      let steps = 0
      for (; steps < 400 && Math.hypot(goal.x - at.x, goal.z - at.z) > 0.03; steps++) {
        const way = feast.wayOf(left, BODY, at)!
        const length = Math.hypot(way.x - at.x, way.z - at.z) || 1
        at.x += ((way.x - at.x) / length) * Math.min(0.03, length)
        at.z += ((way.z - at.z) / length) * Math.min(0.03, length)
        // its head is at z -0.75, its feet at 0.95
        expect(Math.abs(at.x) < 0.2 && at.z > -0.6 && at.z < 0.85).toBe(false)
      }
      expect(steps).toBeLessThan(400)
    }
  })
  it('lets each go once it has had enough, not all at once, and none comes back', () => {
    const feast = createFeast()
    const roundsOf = (id: number): number => {
      feast.join(id, BODY, { x: 1, z: 0 })
      let rounds = 0
      for (; !feast.isSated(id); rounds++) feast.tear(id)
      feast.leave(id)
      expect(feast.join(id, BODY, { x: 1, z: 0 })).toBeNull()
      return rounds
    }
    expect([3, 4, 5].map(roundsOf)).toEqual([2, 3, 4])
  })
  it('goes on from what was torn while it stood', () => {
    const feast = createFeast(new Map([[4, 5], [5, GONE]] as const))
    expect(feast.join(1, BODY, { x: 0.6, z: 0.6 })!.region).toBe(4)
    expect(feast.tear(1)).toMatchObject({ region: 4, isOff: true })
    // the other leg is not there any more
    const regions = [2, 3, 4, 5, 6].map((id) => feast.join(id, BODY, { x: 0, z: 0.7 })?.region)
    expect(regions).not.toContain(5)
  })
  it('takes a limb off after its pieces, and leaves nothing to rise once the chest is hollow', () => {
    const feast = createFeast()
    const at = { x: 0.6, z: 0.6 }
    expect(feast.join(1, BODY, at)!.region).toBe(4)
    expect(Array.from({ length: FEAST.limb }, () => feast.tear(1)!.isOff)).toEqual([false, true])
    expect(feast.tear(1)).toBeNull()
    feast.leave(1)
    expect(feast.join(4, BODY, at)!.region).not.toBe(4)
    feast.leave(4)
    feast.join(2, BODY, { x: 0.5, z: -0.16 })
    for (let n = 1; n <= FEAST.hollow; n++) {
      expect(feast.isHollow).toBe(false)
      if (feast.isSated(2) && !feast.placeOf(5, BODY)) {
        feast.leave(2)
        feast.join(5, BODY, { x: 0.5, z: -0.16 })
      }
      expect(feast.tear(feast.isSated(2) ? 5 : 2)!.isOpened).toBe(n === FEAST.chest)
    }
    expect(feast.isHollow).toBe(true)
  })
})
