import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { CIVILIAN_OPEN, createCivilians, createCrowd, createNavGrid } from '../src'
import type { Civilian, CrowdPack, CrowdTarget } from '../src'

const pack = undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack
const away: CrowdTarget = {
  state: { x: 0, z: 55, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 },
  grab() {}, hurt() {}, knock() {}, release() {},
}
const AREA = { minX: -9, minZ: -9, maxX: 9, maxZ: 9 }
const STEP = 1 / 30
const ground = (people = 1) => {
  const crowd = createCrowd({ pack, seed: 5, capacity: 12, grid: createNavGrid({ size: 128 }), flow: { clock: () => 0 }, target: away })
  const reached: [Civilian, number][] = []
  const sick: string[] = []
  const civilians = createCivilians(crowd, {
    people: Array.from({ length: people }, (_, k) => ({ id: `p${k}`, home: '' })),
    buildings: {},
    open: { ...AREA, onReach: (civilian, agent) => void reached.push([civilian, agent]), onSick: ({ id }) => void sick.push(id) },
  })
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      civilians.update(STEP)
      crowd.update(STEP)
      each?.()
    }
  }
  return { crowd, civilians, reached, sick, run }
}

describe('people in the open', () => {
  it('nobody is there till placed; with none of the dead about they stroll, stop and stay on their ground', () => {
    const { civilians, run } = ground(3)
    expect(civilians.list.map(({ state }) => state)).toEqual(['gone', 'gone', 'gone'])
    civilians.list.forEach(({ id }, k) => civilians.place(id, k * 2, 0))
    const from = civilians.list.map(({ x, z }) => [x, z] as const)
    let [fastest, closest, stood] = [0, Infinity, 0]
    run(40, () => {
      for (const n of civilians.list) {
        const speed = Math.hypot(n.vx, n.vz)
        fastest = Math.max(fastest, speed)
        if (speed < 0.05) stood++
        expect(n.x).toBeGreaterThanOrEqual(AREA.minX)
        expect(n.x).toBeLessThanOrEqual(AREA.maxX)
        expect(n.z).toBeGreaterThanOrEqual(AREA.minZ)
        expect(n.z).toBeLessThanOrEqual(AREA.maxZ)
        for (const other of civilians.list) if (other !== n) closest = Math.min(closest, Math.hypot(other.x - n.x, other.z - n.z))
      }
    })
    expect(fastest).toBeLessThan(CIVILIAN_OPEN.strolls * 1.3)
    expect(stood).toBeGreaterThan(0)
    expect(closest).toBeGreaterThan(0.4)
    expect(civilians.list.some(({ x, z }, k) => Math.hypot(x - from[k]![0], z - from[k]![1]) > 1)).toBe(true)
  })

  it('it runs from one of the dead that comes near, and gets farther from it', () => {
    const { crowd, civilians, run } = ground()
    civilians.place('p0', 0, 0)
    const n = civilians.get('p0')!
    crowd.spawn(0, 2.2, 0)
    let fastest = 0
    run(1.5, () => { fastest = Math.max(fastest, Math.hypot(n.vx, n.vz)) })
    expect(fastest).toBeGreaterThan(CIVILIAN_OPEN.strolls * 1.5)
    expect(Math.hypot(n.x - crowd.store.x[0]!, n.z - crowd.store.z[0]!)).toBeGreaterThan(3)
  })

  it('one that reaches it is told once; held it stands there, let go it cannot be caught again at once', () => {
    const { crowd, civilians, reached, run } = ground()
    civilians.place('p0', 0, 0)
    const n = civilians.get('p0')!
    crowd.spawn(0, 0.8, 0)
    run(0.5)
    expect(reached.map(([{ id }, agent]) => [id, agent])).toEqual([['p0', 0]])
    expect(n.state).toBe('held')
    const [x, z] = [n.x, n.z]
    run(1)
    expect([n.x, n.z]).toEqual([x, z])
    expect(n.hp).toBeGreaterThan(0)
    civilians.release('p0')
    expect(n.state).toBe('roaming')
    run(CIVILIAN_OPEN.freeFor * 0.5)
    expect(reached).toHaveLength(1)
  })

  it('bitten, it goes slower and the sickness is told when it is through; fallen, it is the body of that agent', () => {
    const { crowd, civilians, sick, run } = ground()
    civilians.place('p0', 0, 0)
    const n = civilians.get('p0')!
    n.biteTimer = 2
    run(1.5)
    expect(sick).toEqual([])
    run(1)
    expect(sick).toEqual(['p0'])
    const agent = crowd.spawn(n.x, n.z, 0)
    civilians.fell('p0', agent)
    expect([n.state, n.agent]).toEqual(['undead', agent])
    civilians.place('p0', 3, 3)
    expect([n.state, n.x, n.z, n.biteTimer]).toEqual(['roaming', 3, 3, 0])
  })
})
