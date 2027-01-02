import { describe, expect, it } from 'vitest'

import { SWARM_PHASE, SWARM_TOWER_DEFAULTS, createSwarmTower } from '../src'
import type { SwarmLeave, SwarmPlace } from '../src'

const STEP = 1 / 60
const ANCHOR = { x: 3, z: -2, nx: 0, nz: 1, y: 0, top: 3.9, half: 6 }
const place = (): SwarmPlace => ({ turn: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carries: 0 })
/** `count` bodies that come one after another, and come again a while after they fall. */
const world = (count: number, numbers = {}, top = ANCHOR.top) => {
  const left: { i: number; why: SwarmLeave; y: number; at: number }[] = []
  const back = new Float32Array(count)
  let clock = 0
  const tower = createSwarmTower({ capacity: count, bodies: count, anchor: { ...ANCHOR, top }, numbers, onLeave: (i, why, { y }) => { left.push({ i, why, y, at: clock }); back[i] = clock + (why === 'top' ? 1e9 : 2) } })
  const run = (seconds: number, each?: () => void): void => {
    for (let n = 0; n < seconds / STEP; n++) {
      clock += STEP
      for (let i = 0; i < count; i++) if (tower.phaseOf(i) === SWARM_PHASE.NONE && clock >= back[i]!) tower.join(i, 100 + i * 7, ANCHOR.x + ((i * 0.37) % 1 - 0.5) * 2, 0, ANCHOR.z + 0.9 + (i % 3) * 0.3)
      tower.step(STEP)
      each?.()
    }
  }
  return { tower, left, run, all: Array.from({ length: count }, (_, i) => i) }
}
/** None ever tires. */
const STRONG = { bears: [1e6, 1e6] } as const

describe('a tower of bodies up a wall', () => {
  it('goes up from its foot until some get in at the top', () => {
    const { tower, left, run } = world(45, STRONG)
    run(60)
    expect(tower.held).toBe(tower.places)
    expect(left.filter(({ why }) => why === 'top').length).toBeGreaterThan(3)
    expect(left.every(({ why }) => why === 'top')).toBe(true)
    // the sill within reach of whoever gets there
    for (const { y } of left) expect(ANCHOR.top - y).toBeLessThan(1.5)
  })

  it('nobody jumps, nobody holds the place of another, and nobody is in the air', () => {
    const { tower, run, all } = world(45, STRONG)
    const before = all.map(place)
    const wasOn = all.map(() => false)
    let [fastest, nearest] = [0, Infinity]
    const grips = new Int32Array(2)
    run(40, () => {
      const now = all.map((i) => tower.placeOf(i, place()))
      for (const i of all) {
        const isOn = tower.phaseOf(i) !== SWARM_PHASE.NONE
        if (isOn && wasOn[i]) fastest = Math.max(fastest, Math.hypot(now[i]!.x - before[i]!.x, now[i]!.y - before[i]!.y, now[i]!.z - before[i]!.z) / STEP)
        if (tower.phaseOf(i) === SWARM_PHASE.HOLDS) {
          tower.gripsOf(i, grips)
          if (now[i]!.y > 0.3) expect(Math.max(grips[0]!, grips[1]!)).toBeGreaterThanOrEqual(0)
          for (const k of all) if (k < i && tower.phaseOf(k) === SWARM_PHASE.HOLDS) nearest = Math.min(nearest, Math.hypot(now[i]!.x - now[k]!.x, now[i]!.y - now[k]!.y, now[i]!.z - now[k]!.z))
        }
        wasOn[i] = isOn
        before[i] = now[i]!
      }
    })
    expect(fastest).toBeLessThan(SWARM_TOWER_DEFAULTS.pace[1] + 0.1)
    // pressed into one another, never two in one place
    expect(nearest).toBeGreaterThan(0.17)
  })

  it('comes down from where its foot is taken, the rest stands', () => {
    const { tower, left, run, all } = world(45, STRONG)
    run(40)
    const before = tower.held
    const foot = all.filter((i) => tower.phaseOf(i) === SWARM_PHASE.HOLDS && tower.placeOf(i, place()).y < 0.1 && tower.placeOf(i, place()).x > ANCHOR.x - 0.1)
    left.length = 0
    for (const i of foot) tower.take(i)
    for (let n = 0; n < 90; n++) tower.step(STEP)
    const fell = left.filter(({ why }) => why === 'unsupported')
    expect(fell.length).toBeGreaterThan(0)
    expect(tower.held).toBeGreaterThan(0)
    expect(tower.held).toBeLessThan(before - foot.length)
    // from the bottom up: not all in the same frame
    expect(new Set(fell.map(({ y }) => y.toFixed(1))).size).toBeGreaterThan(1)
  })

  it('all of it comes down when all of its foot goes, and it starts over', () => {
    const { tower, left, run, all } = world(45, STRONG)
    run(40)
    for (const i of all) if (tower.phaseOf(i) === SWARM_PHASE.HOLDS && tower.placeOf(i, place()).y < 0.1) tower.take(i)
    for (let n = 0; n < 60 * 8; n++) tower.step(STEP)
    expect(tower.held).toBe(0)
    left.length = 0
    run(5)
    expect(tower.held).toBeGreaterThan(3)
  })

  it('tires in its lower half, where the weight is on few, and still gets somebody in', () => {
    const { left, run } = world(60, { bears: [1.2, 3], tires: 3.5, slips: 0 }, 6.8)
    run(120)
    const gave = left.filter(({ why }) => why === 'gave_way')
    expect(gave.length).toBeGreaterThan(0)
    expect(gave.reduce((sum, { y }) => sum + y, 0) / gave.length).toBeLessThan(6.8 * 0.4)
    expect(left.some(({ why }) => why === 'top')).toBe(true)
  })

  it('beats at what is in its way at the top before it goes in, and holds there meanwhile', () => {
    let [isOpen, asked] = [false, 0]
    const why: SwarmLeave[] = []
    const tower = createSwarmTower({ capacity: 30, bodies: 30, anchor: ANCHOR, numbers: STRONG, wayIn: () => { asked++; return isOpen }, onLeave: (_, reason) => why.push(reason) })
    const run = (seconds: number): void => {
      for (let n = 0; n < seconds / STEP; n++) {
        for (let i = 0; i < 30; i++) if (tower.phaseOf(i) === SWARM_PHASE.NONE) tower.join(i, 100 + i * 7, ANCHOR.x + ((i * 0.37) % 1 - 0.5) * 2, 0, ANCHOR.z + 0.9 + (i % 3) * 0.3)
        tower.step(STEP)
      }
    }
    run(25)
    expect(asked).toBeGreaterThan(60)
    expect(why).toEqual([])
    isOpen = true
    run(1)
    expect(why).toContain('top')
  })

  it('is as slender as the bodies there are for it, and never of more than there are', () => {
    const placesFor = (bodies: number): number => createSwarmTower({ capacity: 1, bodies, anchor: { ...ANCHOR, top: 6.8 }, onLeave: () => {} }).places
    expect(placesFor(35)).toBeLessThan(35)
    expect(placesFor(60)).toBeLessThan(60)
    expect(placesFor(60)).toBeGreaterThan(placesFor(35))
    expect(placesFor(300)).toBeLessThan(300)
    expect(placesFor(1e5)).toBe(placesFor(Infinity))
  })

  it('is a ramp: it grows from a foot far out of the wall to a top against it', () => {
    const { tower, run, all } = world(200, STRONG, 9.9)
    const farthest = (): { low: number; high: number; wide: number; tall: number } => {
      const held = all.filter((i) => tower.phaseOf(i) === SWARM_PHASE.HOLDS).map((i) => tower.placeOf(i, place()))
      const tall = Math.max(0, ...held.map(({ y }) => y))
      const foot = held.filter(({ y }) => y < 0.2)
      return { low: Math.max(0, ...foot.map(({ z }) => z - ANCHOR.z)), high: Math.max(0, ...held.filter(({ y }) => y > tall - 0.5).map(({ z }) => z - ANCHOR.z)), wide: Math.max(0, ...foot.map(({ x }) => x)) - Math.min(ANCHOR.x, ...foot.map(({ x }) => x)), tall }
    }
    run(6)
    const early = farthest()
    run(70)
    const late = farthest()
    expect(late.tall).toBeGreaterThan(early.tall + 2)
    expect(late.low).toBeGreaterThan(9.9 * 0.4)
    expect(late.high).toBeLessThan(late.low * 0.4)
    expect(late.wide).toBeGreaterThan(2)
  })

  it('loses some of those on the way up to their own footing', () => {
    const { left, run } = world(45, { ...STRONG, slips: 0.1 })
    run(40)
    expect(left.some(({ why }) => why === 'slipped')).toBe(true)
  })

  it('lets whoever passes against a window in at it, once it is open', () => {
    let isOpen = false
    const why: SwarmLeave[] = []
    // (more of them than it has places: there is always somebody on the way up)
    const tower = createSwarmTower({ capacity: 60, bodies: 12, anchor: { ...ANCHOR, top: 6.8 }, numbers: { ...STRONG, into: 1, slope: 0 }, holes: [{ u0: -1, u1: 1, y0: 2, y1: 3.5 }], through: () => isOpen, onLeave: (_, reason) => why.push(reason) })
    const run = (seconds: number): void => {
      for (let n = 0; n < seconds / STEP; n++) {
        for (let i = 0; i < 60; i++) if (tower.phaseOf(i) === SWARM_PHASE.NONE) tower.join(i, 100 + i * 7, ANCHOR.x + ((i * 0.37) % 1 - 0.5) * 2, 0, ANCHOR.z + 0.9)
        tower.step(STEP)
      }
    }
    run(20)
    expect(why).not.toContain('window')
    isOpen = true
    run(5)
    expect(why).toContain('window')
  })

  it('is the same twice, and when the store moves its agents about', () => {
    const [a, b] = [world(30), world(30)]
    a.run(30)
    b.run(30)
    expect(a.left).toEqual(b.left)
    const on = a.all.find((i) => a.tower.phaseOf(i) === SWARM_PHASE.HOLDS)!
    const was = a.tower.placeOf(on, place())
    a.tower.take(29)
    a.tower.move(on, 29)
    expect(a.tower.phaseOf(on)).toBe(SWARM_PHASE.NONE)
    expect(a.tower.placeOf(29, place())).toEqual(was)
  })
})
