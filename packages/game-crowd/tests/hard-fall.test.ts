import { skeleton } from '@adatechnology/game-characters'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, FALL_SIDE, HURLED, corpsePlaceAt, corpseYawAt, createCrowd, createNavGrid, hitStrengthOf } from '../src'
import { DOWN_BODY_SIZE, LIE_PELVIS, ON_HIPS, corpseLiesAt, downBodyOf, liesOf } from '../src/down-body'
import { STEP, makeTarget } from './physics/scenes'

/** A blow well past what fells a dead body rolls it on the way it went; a lesser one leaves it where it falls. */
const [HARD, SOFT] = [4.5, 3] as const

const sceneOf = (options: { readonly wallAt?: number; readonly limbCombat?: boolean } = {}) => {
  const { target } = makeTarget(0, 25)
  const grid = createNavGrid({ size: 64 })
  if (options.wallAt !== undefined) grid.fillRect(-4, options.wallAt - 0.2, 4, options.wallAt + 0.2, CELL.SOLID, 3)
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: options.limbCombat ?? true }), seed: 9, capacity: 8, grid, target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const i = crowd.spawn(0, 0, 0)
  const { store } = crowd
  store.yaw[i] = store.renderYaw[i] = 0
  const run = (seconds: number, each?: () => void): void => {
    for (let k = 0; k < seconds / STEP; k++) {
      crowd.update(STEP, { bandCentre: [0, 0] })
      each?.()
    }
  }
  return { crowd, store, i, run }
}

describe('a hard fall', () => {
  // told in the frame of a body that faces +z: +x its left
  const WAYS = [['back', 0, -1, FALL_SIDE.front], ['front', 0, 1, FALL_SIDE.back], ['left', 1, 0, FALL_SIDE.back], ['right', -1, 0, FALL_SIDE.back], ['back', 0.5, -0.87, FALL_SIDE.front]] as const
  it.each(WAYS)('to its %s rolls on the way it was sent (%f, %f), with no jump, and gets up', (side, ux, uz, lies) => {
    const { crowd, store, i, run } = sceneOf()
    crowd.knockDown(i, { x: ux * HARD, z: uz * HARD })
    let rolled = 0
    let farthest = 0
    let was = [store.x[i]!, store.z[i]!, store.renderYaw[i]!] as const
    run(2.4, () => {
      if (store.rolling[i]) {
        rolled += STEP
        expect(store.balance[i]).toBe(BALANCE.FALLEN)
        const spun = store.renderYaw[i]! - was[2]
        expect(Math.abs(Math.atan2(Math.sin(spun), Math.cos(spun)))).toBeLessThan(0.2)
      }
      // the first step goes at the speed of the blow
      if (rolled > 1.5 * STEP) farthest = Math.max(farthest, Math.hypot(store.x[i]! - was[0], store.z[i]! - was[1]))
      was = [store.x[i]!, store.z[i]!, store.renderYaw[i]!]
    })
    const roll = skeleton.UNDEAD_ROLLS[side]
    expect(rolled).toBeGreaterThan(roll.seconds - 0.1)
    expect(farthest).toBeLessThan(0.05)
    expect(store.x[i]! * ux + store.z[i]! * uz).toBeGreaterThan(roll.alongAt(roll.seconds) - 0.15)
    expect(Math.abs(store.x[i]! * uz - store.z[i]! * ux)).toBeLessThan(0.15)
    expect(store.fallSide[i]).toBe(lies)
    run(14)
    expect(store.balance[i]).toBe(BALANCE.STANDING)
    crowd.dispose()
  })

  it.each(WAYS)('to its %s leaves its hips over its place, and there they stay when it dies on the floor (%f, %f)', (_side, ux, uz) => {
    const { crowd, store, i, run } = sceneOf()
    crowd.knockDown(i, { x: ux * HARD, z: uz * HARD })
    run(2.4)
    expect([store.balance[i], store.rolling[i], store.landed[i]]).toEqual([BALANCE.FALLEN, 0, ON_HIPS])
    const points = new Float64Array(DOWN_BODY_SIZE)
    const pelvis = skeleton.KNOCKOUT_BODY_POINTS.indexOf('pelvis') * 3
    downBodyOf(store, i, crowd.downBodies, points)
    expect(Math.hypot(points[pelvis]!, points[pelvis + 2]!)).toBeLessThan(1e-6)
    const [x, z] = [store.x[i]!, store.z[i]!]
    crowd.kill(i)
    const out = { x: 0, z: 0 }
    corpseLiesAt(crowd.corpses.entries[0]!.data, crowd.downBodies, liesOf(crowd.downBodies), LIE_PELVIS, out)
    expect(Math.hypot(out.x - x, out.z - z)).toBeLessThan(1e-5)
    crowd.dispose()
  })

  it('is not that of a two-handed shove, nor of one with a wall in the way, nor of one with no legs, nor of a pack that does not ask for it', () => {
    const rolls = (options: Parameters<typeof sceneOf>[0], speed: number, isCrawling = false): boolean => {
      const { crowd, store, i, run } = sceneOf(options)
      if (isCrawling) store.crawl[i] = 1
      crowd.knockDown(i, { x: 0, z: -speed })
      let any = false
      run(1, () => void (any ||= store.rolling[i] === 1))
      crowd.dispose()
      return any
    }
    expect(rolls({}, HARD)).toBe(true)
    expect(rolls({}, SOFT)).toBe(false)
    expect(rolls({ wallAt: -1.6 }, HARD)).toBe(false)
    expect(rolls({}, HARD, true)).toBe(false)
    expect(rolls({ limbCombat: false }, HARD)).toBe(false)
  })

  it('from the front, and far harder, takes it off its feet onto its back, metres away; with no room for that it rolls', () => {
    const hurl = (wallAt?: number, uz = -1): { readonly ways: ReadonlySet<number>; readonly gone: number; readonly side: number } => {
      const { crowd, store, i, run } = sceneOf(wallAt === undefined ? {} : { wallAt })
      crowd.knockDown(i, { x: 0, z: uz * 6.5 })
      const ways = new Set<number>()
      run(2.4, () => void ways.add(store.rolling[i]!))
      const [gone, side] = [store.z[i]! * uz, store.fallSide[i]!]
      run(14)
      expect(store.balance[i]).toBe(BALANCE.STANDING)
      crowd.dispose()
      return { ways, gone, side }
    }
    const free = hurl()
    expect(free.ways.has(HURLED)).toBe(true)
    expect(free.gone).toBeGreaterThan(2.7)
    expect(free.side).toBe(FALL_SIDE.back)
    const tight = hurl(-3)
    expect([tight.ways.has(HURLED), tight.ways.has(1)]).toEqual([false, true])
    // from behind it goes head over heels
    expect(hurl(undefined, 1).ways.has(HURLED)).toBe(false)
  })

  it('comes of a whole load of 00 buck in the chest at once, not of half of it', () => {
    const loadOf = (pellets: number): boolean => {
      const { crowd, store, i, run } = sceneOf()
      for (let k = 0; k < pellets; k++) crowd.damage(i, { region: 1, amount: 5, distance: 2, impact: { point: [0, 1.3, 0.12], direction: [0, 0, -1], strength: hitStrengthOf(270, 3.5) } })
      let any = false
      run(1, () => void (any ||= store.rolling[i] === HURLED))
      crowd.dispose()
      return any
    }
    expect(loadOf(9)).toBe(true)
    expect(loadOf(4)).toBe(false)
  })

  it('comes of a .50 BMG to the chest and not of a 9 mm', () => {
    const hitBy = (joules: number, grams: number): readonly [fell: boolean, rolled: boolean, z: number] => {
      const { crowd, store, i, run } = sceneOf()
      crowd.damage(i, { region: 1, amount: 10, distance: 5, impact: { point: [0, 1.3, 0.12], direction: [0, 0, -1], strength: hitStrengthOf(joules, grams) } })
      let [fell, rolled] = [false, false]
      run(2.4, () => {
        fell ||= store.balance[i] === BALANCE.FALLEN
        rolled ||= store.rolling[i]! > 0
      })
      const z = store.z[i]!
      crowd.dispose()
      return [fell, rolled, z]
    }
    expect(hitBy(500, 7.5).slice(0, 2)).toEqual([false, false])
    const [fell, rolled, z] = hitBy(17000, 42)
    expect([fell, rolled]).toEqual([true, true])
    expect(z).toBeLessThan(-1)
  })

  it('comes of a blast: the one that flew goes on from where it lands', () => {
    const { crowd, store, i, run } = sceneOf()
    crowd.blast({ point: [0, 0.3, 2.2], energy: 1.2e6, radius: 9 })
    let [flew, rolled] = [false, false]
    let from = Infinity
    run(4, () => {
      flew ||= store.balance[i] === BALANCE.THROWN
      if (store.rolling[i]) {
        if (!rolled) from = store.balanceTimer[i]!
        rolled = true
      }
    })
    expect(flew && rolled).toBe(true)
    // it is down already: the roll starts there
    expect(from).toBeGreaterThan(0.5)
    crowd.dispose()
  })

  it('carries one that dies on the way to where it was going', () => {
    const { crowd, store, i, run } = sceneOf()
    crowd.knockDown(i, { x: 0, z: -HARD })
    run(1)
    const at = { x: store.x[i]!, z: store.z[i]! }
    crowd.damage(i, { region: 0, amount: 1000, distance: 1 })
    const { data } = crowd.corpses.entries[0]!
    expect(data.side).toBe(FALL_SIDE.front)
    const place = corpsePlaceAt(data, 0, { x: 0, z: 0 })
    expect(Math.hypot(place.x - at.x, place.z - at.z)).toBeLessThan(1e-3)
    const { alongAt, seconds } = skeleton.UNDEAD_ROLLS.back
    expect(data.z).toBeLessThan(-alongAt(seconds) + 0.1)
    expect(corpsePlaceAt(data, 5, place)).toEqual({ x: data.x, z: data.z })
    crowd.dispose()
  })

  it.each([['the whole load at once', 9, true], ['one pellet', 1, false]] as const)('takes with it one that dies on its feet of it: %s', (_, volley, isHurled) => {
    const { crowd, i, run } = sceneOf()
    run(0.1)
    crowd.damage(i, { region: 0, amount: 60, distance: 2, fatalHit: true, caliber: { id: 'x', class: 'pistol', skull: 1 }, impact: { point: [0, 1.65, 0.1], direction: [0, 0, -1], strength: hitStrengthOf(270, 3.5), volley } })
    const { data } = crowd.corpses.entries[0]!
    expect(data.roll?.rolling === HURLED).toBe(isHurled)
    if (isHurled) {
      expect(data.z).toBeLessThan(-2.7)
      expect(data.side).toBe(FALL_SIDE.back)
      expect(corpseYawAt(data, 5)).toBeCloseTo(data.yaw, 5)
    }
    crowd.dispose()
  })
})
