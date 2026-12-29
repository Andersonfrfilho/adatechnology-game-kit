import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { skeleton } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, MISSING, createCrowd, createNavGrid } from '../src'
import { STEP, makeTarget } from './physics/scenes'

/** The slow dead on the ground: one that lost a leg never stands again, and a low wall in its way is fallen over, not walked round. */
const WALL_HEIGHT = 0.9
const [LEG_L, LEG_R] = [4, 5] as const

const sceneOf = (options: { readonly wall?: number; readonly at?: readonly [number, number] } = {}) => {
  const { target } = makeTarget(0, 5)
  const grid = createNavGrid({ size: 64 })
  if (options.wall) grid.fillRect(-1.5, -0.075, 1.5, 0.075, CELL.LOW_WALL, options.wall)
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 9, capacity: 4, grid, target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const i = crowd.spawn(...(options.at ?? [0, -3]), 0)
  crowd.asPlayerCrowd().chase(i, 0)
  const run = (seconds: number, each?: () => void): void => {
    for (let k = 0; k < seconds / STEP; k++) {
      crowd.update(STEP, { bandCentre: [0, 0] })
      each?.()
    }
  }
  return { crowd, i, run }
}

describe('a body that lost its legs', () => {
  it('falls once, turns on its belly once and never gets up', () => {
    const { crowd, i, run } = sceneOf({ at: [0, -20] })
    const { store } = crowd
    run(0.5)
    crowd.damage(i, { region: LEG_R, amount: 200, distance: 1, cut: 1 })
    let falls = 0
    let turns = 0
    let was: number = store.balance[i]!
    let yaw = store.renderYaw[i]!
    let rolling = 0
    run(8, () => {
      // it has no rise: only the time to roll onto its belly
      if (store.balance[i] === BALANCE.GETTING_UP) rolling += STEP
      if (store.balance[i] === BALANCE.FALLEN && was !== BALANCE.FALLEN) falls++
      if (Math.abs(Math.atan2(Math.sin(store.renderYaw[i]! - yaw), Math.cos(store.renderYaw[i]! - yaw))) > 0.3) {
        turns++
        // only once it has rolled over
        expect(was).toBe(BALANCE.GETTING_UP)
      }
      was = store.balance[i]!
      yaw = store.renderYaw[i]!
    })
    expect(falls).toBe(1)
    expect(rolling).toBeLessThan(skeleton.UNDEAD_RISES.back.bellySeconds + 0.1)
    expect(rolling).toBeGreaterThan(0.5)
    expect(turns).toBeLessThanOrEqual(1)
    expect(store.balance[i]).toBe(BALANCE.STANDING)
    // the other leg: it lies already
    crowd.damage(i, { region: LEG_L, amount: 200, distance: 1, cut: 1 })
    run(1, () => expect(store.balance[i]).toBe(BALANCE.STANDING))
    expect(store.missing[i]! & (MISSING.LEG_L | MISSING.LEG_R)).toBe(MISSING.LEG_L | MISSING.LEG_R)
    crowd.dispose()
  })
})

describe('a low wall between the dead and its prey', () => {
  it('is fallen over: it ends on the other side and gets up there', () => {
    const { crowd, i, run } = sceneOf({ wall: WALL_HEIGHT })
    const { store } = crowd
    let isOver = false
    run(14, () => {
      if (store.over[i]! > 0) isOver = true
    })
    expect(isOver).toBe(true)
    expect(store.z[i]).toBeGreaterThan(0.4)
    expect(store.y[i]).toBeLessThan(0.05)
    crowd.dispose()
  })

  it('is slumped over by the one that is alone, and rolled over by the one with others at its back', () => {
    const { crowd, i, run } = sceneOf({ wall: WALL_HEIGHT, at: [0, -1.2] })
    const { store } = crowd
    const behind = crowd.spawn(0.05, -1.75, 0)
    crowd.asPlayerCrowd().chase(behind, 0)
    const ways = new Map<number, number>()
    run(24, () => {
      // never down on the one that lies there
      if (store.over[behind]! > 1.2 && store.balance[i] !== BALANCE.STANDING) expect(Math.hypot(store.x[behind]! - store.x[i]!, store.z[behind]! - store.z[i]!)).toBeGreaterThan(0.45)
      for (const k of [i, behind]) if (store.over[k]! > 0 && !ways.has(k)) ways.set(k, store.overWay[k]!)
    })
    expect(ways.get(i)).toBe(1)
    expect(ways.get(behind)).toBe(0)
    for (const k of [i, behind]) {
      expect(store.z[k]).toBeGreaterThan(0.4)
      expect(store.y[k]).toBeLessThan(0.05)
    }
    crowd.dispose()
  })

  it('is never climbed: of a crowd against it, each one that is past it fell over it', () => {
    const { target } = makeTarget(0, 5)
    const grid = createNavGrid({ size: 64 })
    grid.fillRect(-4, -0.075, 4, 0.075, CELL.LOW_WALL, WALL_HEIGHT)
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 9, capacity: 16, grid, target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
    const { store } = crowd
    for (let n = 0; n < 14; n++) crowd.asPlayerCrowd().chase(crowd.spawn(((n % 7) - 3) * 0.8, -1 - Math.floor(n / 7) * 0.8, 0), 0)
    const fell = new Set<number>()
    for (let k = 0; k < 20 / STEP; k++) {
      // some go down at the foot of it: the others tread on them
      if (k === Math.round(2 / STEP)) for (const i of [8, 9, 10, 11]) crowd.knockDown(i, { x: 0, z: 2.5 })
      crowd.update(STEP, { bandCentre: [0, 0] })
      for (let i = 0; i < store.n; i++) {
        if (store.over[i]! > 0) fell.add(store.identity[i]!)
        // they tread on the ones that lie; nobody stands on the wall
        else expect(store.y[i]).toBeLessThan(WALL_HEIGHT - 0.2)
      }
    }
    const past = [...Array(store.n).keys()].filter((i) => store.z[i]! > 0.2)
    expect(past.length).toBeGreaterThan(6)
    for (const i of past) expect(fell.has(store.identity[i]!)).toBe(true)
    crowd.dispose()
  })

  it('too high for it is not', () => {
    const { crowd, i, run } = sceneOf({ wall: 1.6 })
    run(12, () => expect(crowd.store.over[i]).toBe(0))
    crowd.dispose()
  })
})

describe('a body that lies alone', () => {
  it.each([0, 0.4, 0.785, 1.2, 2.3, 3.93, 5.5])('lies and rises on the floor, whichever way it lies (yaw %f)', (yaw) => {
    const { crowd, i, run } = sceneOf({ at: [0.1, -20.1] })
    const { store } = crowd
    store.yaw[i] = store.renderYaw[i] = yaw
    crowd.knockDown(i, { x: Math.sin(yaw) * 1.5, z: Math.cos(yaw) * 1.5 })
    let highest = 0
    let wasDown = false
    run(9, () => {
      wasDown ||= store.balance[i] === BALANCE.GETTING_UP
      highest = Math.max(highest, store.y[i]!)
    })
    expect(wasDown).toBe(true)
    expect(highest).toBeLessThan(0.02)
    crowd.dispose()
  })
})

describe('the voice of the dead', () => {
  it('each moans by itself, chasing or not, at its own pace and not all at once', () => {
    // its steps and its bites are not its voice
    const VOICES = new Set(['groan', 'groan_deep'])
    const { crowd, i, run } = sceneOf({ at: [0, -20] })
    const j = crowd.spawn(3, -20, 0)
    let clock = 0
    const heard: { readonly seconds: number; readonly agent: number | undefined }[] = []
    crowd.on('sound', (event) => {
      const agent = [i, j].find((one) => crowd.store.x[one] === event.position[0] && crowd.store.z[one] === event.position[2])
      // what it cries as it throws itself at its prey is not its moan
      if (VOICES.has(event.sound) && !(agent !== undefined && crowd.store.lunge[agent]! > 0)) heard.push({ seconds: clock, agent })
    })
    crowd.asPlayerCrowd().chase(j, 0)
    run(60, () => void (clock += STEP))
    const [mine, others] = [i, j].map((one) => heard.filter(({ agent }) => agent === one)) as [typeof heard, typeof heard]
    for (const own of [mine, others]) {
      expect(own.length).toBeGreaterThanOrEqual(4)
      // the groan of one that sees its prey is besides: it comes when it comes
      expect(own.slice(1).filter(({ seconds }, n) => seconds - own[n]!.seconds < 4).length).toBeLessThanOrEqual(1)
    }
    crowd.dispose()
  })
})
