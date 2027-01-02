import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { CELL, CROWD_DEFAULTS, STATE, createCrowd, createDoors, createNavGrid, createRng } from '../src'
import type { CrowdPack, CrowdTarget, CrowdType } from '../src'

const pack = undeadCrowdPack() as unknown as CrowdPack
const limbPack: CrowdPack = undeadCrowdPack({ limbCombat: true })

const makeTarget = (x = 0, z = 0) => {
  const log: string[] = []
  const target: CrowdTarget = {
    state: { x, z, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 },
    grab(by) {
      target.state.grabbedBy = by
      log.push(`grab:${by}`)
    },
    hurt(amount) {
      log.push(`hurt:${amount}`)
    },
    knock(seconds) {
      log.push(`knock:${seconds}`)
    },
    release() {
      target.state.grabbedBy = -1
      log.push('release')
    },
  }
  return { target, log }
}

describe('grid and doors', () => {
  it('blocks walls, lets open doors through and sees over low walls', () => {
    const grid = createNavGrid({ size: 64, border: false })
    grid.fillRect(-1, -10, 1, 10, CELL.SOLID, 3)
    expect(grid.blocked(0, 0)).toBe(true)
    expect(grid.blocked(5, 0)).toBe(false)
    expect(grid.losClear(-5, 0, 5, 0)).toBe(false)
    grid.fillRect(-1, -10, 1, 10, CELL.LOW_WALL, 1)
    expect(grid.losClear(-5, 0, 5, 0)).toBe(true)
  })

  it('a door takes blows, sheds planks and breaks open with a noise', () => {
    const grid = createNavGrid({ size: 64, border: false })
    const doors = createDoors(grid, { random: createRng(3) })
    const events: string[] = []
    doors.on('noise', () => events.push('noise'))
    doors.on('broken', () => events.push('broken'))
    const d = doors.add(0, 0, 'x', 1.2)
    expect(grid.cellKind(0, 0)).toBe(CELL.CLOSED_DOOR)
    doors.plank(d)
    expect(doors.list[d]!.hp).toBe(450)
    for (let k = 0; k < 15; k++) doors.hit(d, 30)
    expect(doors.list[d]!.broken).toBe(true)
    expect(grid.cellKind(0, 0)).toBe(CELL.OPEN_DOOR)
    expect(events).toEqual(['noise', 'broken'])
  })
})

describe('createCrowd', () => {
  it('starts from the game numbers, every one overridable', () => {
    expect(CROWD_DEFAULTS.numbers.attackSlots).toBe(6)
    expect(CROWD_DEFAULTS.bands.map((b) => b.max)).toEqual([35, 120, 400, Infinity])
    const crowd = createCrowd({ pack, seed: 1, capacity: 10, numbers: { attackSlots: 2 } })
    expect(crowd.numbers.attackSlots).toBe(2)
    expect(crowd.numbers.loseAfter).toBe(15)
  })

  it('is deterministic for a seed', () => {
    const run = () => {
      const { target } = makeTarget()
      const crowd = createCrowd({ pack, seed: 9, capacity: 40, grid: createNavGrid({ size: 128 }), flow: { clock: () => 0 }, target })
      for (let k = 0; k < 20; k++) crowd.spawn(Math.cos(k) * 12, Math.sin(k) * 12)
      for (let f = 0; f < 120; f++) crowd.update(1 / 30)
      return Array.from(crowd.store.x.slice(0, 20))
    }
    expect(run()).toEqual(run())
  })

  it('builds the same flow field under two different clocks when the budget is in cells', () => {
    const run = (clock: () => number) => {
      const { target } = makeTarget()
      const crowd = createCrowd({ pack, seed: 9, capacity: 40, grid: createNavGrid({ size: 128 }), flow: { clock, cellsPerStep: 2000 }, target })
      for (let k = 0; k < 20; k++) crowd.spawn(Math.cos(k) * 12, Math.sin(k) * 12)
      for (let f = 0; f < 120; f++) crowd.update(1 / 60)
      return Array.from(crowd.store.x.slice(0, 20))
    }
    let slowTicks = 0
    const slowClock = () => (slowTicks += 7)
    expect(run(() => 0)).toEqual(run(slowClock))
  })

  it('walks in the normal world: with no target nobody chases, agents wander and pause', () => {
    const crowd = createCrowd({ pack, seed: 4, capacity: 20, grid: createNavGrid({ size: 128 }), flow: { clock: () => 0 } })
    for (let k = 0; k < 10; k++) crowd.spawn(k * 3 - 15, 0, 0)
    const x0 = Array.from(crowd.store.x.slice(0, 10))
    for (let f = 0; f < 300; f++) crowd.update(1 / 30)
    expect(Array.from(crowd.store.state.slice(0, 10)).every((s) => s === STATE.WANDER)).toBe(true)
    expect(Array.from(crowd.store.x.slice(0, 10)).some((x, i) => Math.abs(x - x0[i]!) > 0.5)).toBe(true)
  })

  it('a hunting crowd perceives the target, chases, takes the attack slots and grabs', () => {
    const { target, log } = makeTarget()
    const crowd = createCrowd({ pack, seed: 2, capacity: 20, grid: createNavGrid({ size: 128 }), flow: { clock: () => 0 }, target })
    for (let k = 0; k < 8; k++) crowd.spawn(Math.cos(k) * 6, Math.sin(k) * 6, 0)
    for (let f = 0; f < 400; f++) crowd.update(1 / 30)
    expect(Array.from(crowd.store.state.slice(0, 8)).some((s) => s === STATE.CHASE || s === STATE.GRAB)).toBe(true)
    expect(log.some((line) => line.startsWith('hurt') || line.startsWith('grab'))).toBe(true)
    expect(crowd.stats.slots).toBeLessThanOrEqual(6)
  })

  it('a headshot kills, leaves a corpse and frees the grabbed target', () => {
    const { target, log } = makeTarget()
    const crowd = createCrowd({ pack, seed: 5, capacity: 4, target })
    const i = crowd.spawn(0, 0.5, 0)
    target.grab(i)
    const result = crowd.damage(i, { region: 0, amount: 35, distance: 3, caliber: { id: '9x19', class: 'pistol', skull: 1 } })
    expect(result).toEqual({ died: true, headshot: true })
    expect(crowd.store.n).toBe(0)
    expect(crowd.corpses.count).toBe(1)
    expect(log).toContain('release')
  })

  it('opted-in walkers use independent limb reserves and fall only when a leg reaches zero', () => {
    const crowd = createCrowd({ pack: limbPack, seed: 5, capacity: 4 })
    const i = crowd.spawn(0, 0, 0)
    crowd.store.age[i] = 1 // limb factor 1
    crowd.store.outfit[i] = 0 // no limb protection
    const effective = (amount: number) => amount / 0.8 // walker arm/leg multiplier
    crowd.damage(i, { region: 4, amount: effective(39), distance: 1 })
    expect(crowd.store.legHp[i * 2]).toBeCloseTo(41)
    expect(crowd.store.limp[i]).toBe(0)
    crowd.damage(i, { region: 4, amount: effective(1), distance: 1 })
    expect(crowd.store.legHp[i * 2]).toBeCloseTo(40)
    expect(crowd.store.limp[i]).toBe(1)
    crowd.damage(i, { region: 4, amount: effective(40), distance: 1, cut: 0.49 })
    expect(crowd.store.legHp[i * 2]).toBeCloseTo(0)
    expect(crowd.store.crawl[i]).toBe(1)
    expect(crowd.store.missing[i]! & 128).toBeTruthy()
    expect(crowd.store.legHp[i * 2 + 1]).toBe(80)
    expect(crowd.store.hp[i]).toBeCloseTo(60)
  })

  it('opted-in walkers disable one arm at 30 and break it at zero without affecting the other', () => {
    const crowd = createCrowd({ pack: limbPack, seed: 5, capacity: 4 })
    const i = crowd.spawn(0, 0, 0)
    crowd.store.age[i] = 1
    crowd.store.outfit[i] = 0
    const effective = (amount: number) => amount / 0.8
    crowd.damage(i, { region: 2, amount: effective(29), distance: 1 })
    expect(crowd.store.armHp[i * 2]).toBeCloseTo(31)
    crowd.damage(i, { region: 2, amount: effective(1), distance: 1 })
    expect(crowd.store.armHp[i * 2]).toBeCloseTo(30)
    expect(crowd.store.armHp[i * 2 + 1]).toBe(60)
    crowd.damage(i, { region: 2, amount: effective(30), distance: 1, cut: 0.49 })
    expect(crowd.store.armHp[i * 2]).toBeCloseTo(0)
    expect(crowd.store.missing[i]! & 32).toBeTruthy()
    expect(crowd.store.armHp[i * 2 + 1]).toBe(60)
  })

  it('a cut cancels the committed reach and the next attempt uses the surviving arm', () => {
    const { target, log } = makeTarget()
    const crowd = createCrowd({ pack: limbPack, random: () => 0.99, capacity: 4, grid: createNavGrid({ size: 64 }), flow: { clock: () => 0 }, hunt: { always: true }, target })
    const i = crowd.spawn(0, 0, 0)
    crowd.store.age[i] = 1
    crowd.store.outfit[i] = 0
    crowd.store.state[i] = STATE.SWING
    crowd.store.stateTimer[i] = 0.25
    crowd.store.strikeArm[i] = 1
    crowd.store.armHp[i * 2 + 1] = 1
    crowd.damage(i, { region: 3, amount: 1.5 / 0.8, distance: 1, cut: 0.5 })
    expect(crowd.store.state[i]).toBe(STATE.CHASE)
    expect(log).toEqual([])

    crowd.store.attackTimer[i] = 0
    crowd.store.next[i] = 0
    crowd.store.band[i] = 0
    crowd.update(1 / 60)
    expect(crowd.store.state[i]).toBe(STATE.SWING)
    expect(crowd.store.strikeArm[i]).toBe(0)
    for (let step = 0; step < 32; step++) crowd.update(1 / 60)
    expect(log.some((line) => line.startsWith('hurt:'))).toBe(true)
  })

  it('fatalHit kills only an opted-in walker after the helmet check', () => {
    const crowd = createCrowd({ pack: limbPack, seed: 5, capacity: 4 })
    const i = crowd.spawn(0, 0, 0)
    crowd.store.helmet[i] = 1
    const hit = { region: 0 as const, amount: 1, distance: 20, caliber: { id: '9x19', class: 'pistol' as const, skull: 0 } }
    expect(crowd.damage(i, { ...hit, fatalHit: true }).died).toBe(false)
    expect(crowd.store.helmet[i]).toBe(0)
    const result = crowd.damage(i, { ...hit, fatalHit: true })
    expect(result).toEqual({ died: true, headshot: true })
    expect(crowd.store.n).toBe(0)

    const jaw = createCrowd({ pack: limbPack, seed: 5, capacity: 4 })
    const jawTarget = jaw.spawn(0, 0, 0)
    expect(jaw.damage(jawTarget, { ...hit, fatalHit: false }).died).toBe(false)

    const human = { ...pack.types[0]!, id: 'human', traits: undefined }
    const people = createCrowd({ pack: { ...pack, types: [human] }, seed: 5, capacity: 4 })
    const person = people.spawn(0, 0, 0)
    people.store.helmet[person] = 0
    expect(people.damage(person, { region: 0, amount: 1, distance: 20, caliber: { id: '9x19', class: 'pistol', skull: 0 }, fatalHit: true }).died).toBe(false)
  })

  it('a battle chase speed floor does not speed up opted-in Lentos and still applies to other types', () => {
    const crowd = createCrowd({ pack: limbPack, seed: 7, capacity: 4, hunt: { always: true, minChaseSpeed: 4.6 } })
    const lento = crowd.spawn(0, 0, 0)
    const runner = crowd.spawn(4, 0, 1)
    expect(crowd.store.chaseSpeed[lento]).toBeLessThan(4.6)
    expect(crowd.store.chaseSpeed[runner]).toBeGreaterThanOrEqual(4.6)
  })

  it('the dead over the cap sink out of the player\'s view and are never taken in view (updateCorpses)', () => {
    const crowd = createCrowd({ pack, seed: 5, capacity: 4, numbers: { corpsesMax: 3, corpseSinkSeconds: 2 } })
    for (let k = 0; k < 6; k++) crowd.corpses.add({ x: k, z: 0, yaw: 0, height: 1, build: 1, missing: 0, color: 0, variant: 0, skin: 0, seed: k * 0.1, named: 0 })
    const all = (): boolean => true
    for (let step = 0; step < 100; step++) crowd.updateCorpses(0.1, all)
    expect(crowd.corpses.count).toBe(6)
    const lookingLeft = (x: number): boolean => x < 3
    for (let step = 0; step < 100; step++) crowd.updateCorpses(0.1, lookingLeft)
    expect(crowd.corpses.entries.map((entry) => entry.data.x)).toEqual([0, 1, 2])
    expect(crowd.corpses.entries.every((entry) => entry.sink === 0)).toBe(true)
  })

  it('a type without traits never uses a special move, and a plugin adds one', () => {
    const calm: CrowdType = { id: 'calm', weight: 1, health: 50, speed: { wander: 1, chase: 2 }, damage: 1, bite: 0, multipliers: { head: 1, torso: 1, arms: 1, legs: 1 }, perception: { sight: 0, hearing: 0, smell: 0 }, traits: {} }
    const calls: number[] = []
    const crowd = createCrowd({
      pack: { ...pack, types: [calm] },
      seed: 3,
      capacity: 4,
      grid: createNavGrid({ size: 64 }),
      flow: { clock: () => 0 },
      plugins: [{ id: 'freeze', ability: (_crowd, i) => (calls.push(i), true) }],
    })
    crowd.spawn(0, 0)
    for (let f = 0; f < 30; f++) crowd.update(1 / 30)
    expect(calls.length).toBeGreaterThan(0)
  })

  it('gives game-player the crowd interface', () => {
    const crowd = createCrowd({ pack, seed: 1, capacity: 4 })
    const i = crowd.spawn(1, 1, crowd.typeIndex('runner'))
    const view = crowd.asPlayerCrowd()
    expect(view.count()).toBe(1)
    expect(view.panicWeight(i)).toBe(2.5)
    view.stun(i, 0.5, 1, 0)
    expect(crowd.store.state[i]).toBe(STATE.STUNNED)
    view.chase(i, 1)
    expect(view.chasing(i)).toBe(true)
  })

  it('refills toward the population target away from the view and sends a migration', () => {
    const messages: string[] = []
    const crowd = createCrowd({ pack, seed: 8, capacity: 200, numbers: { migrationFirst: 1 } })
    crowd.on('message', (e) => messages.push(e.id))
    const view = { x: 0, z: 0, yaw: 0, far: 150 }
    crowd.updatePopulation(0.5, view, { target: 30, migration: { every: 90, count: 20, x: 50, z: 50, width: 4, depth: 4, goal: [0, 0] } })
    expect(crowd.store.n).toBe(20)
    crowd.updatePopulation(0.6, view, { target: 30, migration: { every: 90, count: 20, x: 50, z: 50, width: 4, depth: 4, goal: [0, 0] } })
    expect(crowd.store.n).toBe(50)
    expect(messages).toEqual(['migration'])
  })
})
