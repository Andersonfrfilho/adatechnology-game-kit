import { skeleton } from '@adatechnology/game-characters'
import { drawUndeadLooks, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, CELL, CROWD_PHYSICS_DEFAULTS, FALL_SIDE, LIE_PELVIS, STATE, agentLiesAt, createCrowd, createNavGrid, liesOf } from '@adatechnology/game-crowd'
import type { CrowdPack, CrowdTarget } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde } from '../src'

const STEP = 1 / 60
const look = drawUndeadLooks(84)[0]!

describe('a pack that goes over a wall, as it is drawn', () => {
  it.each([[2.1, true], [2.7, true], [2.7, false], [0.95, true]])('goes up by its hands, over and down without a leap: a wall of %s m, the ground its own: %s', async (high, hasGround) => {
    const grid = createNavGrid({ size: 60 })
    grid.fillRect(-4, 3.9, 4, 4.1, high > 1.2 ? CELL.SOLID : CELL.LOW_WALL, high)
    for (const side of [-4.2, 4]) grid.fillRect(side, 4, side + 0.2, 30, CELL.SOLID, 4)
    const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
    const target = { state, grab() {}, hurt() {}, knock() {}, release() {} } as unknown as CrowdTarget
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 3, capacity: 32, hunt: { always: true }, target, grid, numbers: { attackRange: 0.8, targetBody: 0.22 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [look], walls: () => [{ rect: [-4, 3.9, 4, 4.1], height: high }], ...(hasGround ? { groundAt: () => 0 } : {}), drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    const { store } = crowd
    for (let n = 0; n < 25; n++) store.state[crowd.spawn(((n % 5) - 2) * 1.1, 8 + Math.floor(n / 5) * 1.2, crowd.typeIndex('runner'), { age: 'recent' })] = STATE.CHASE
    const was = new Map<number, number>()
    const held = new Map<number, { seconds: number; x: number; z: number }>()
    const arms = new Map<number, number[][]>()
    let [throws, floats, drops] = [0, 0, 0]
    let [leap, hauls, offTop, slides, offHands, offFace] = [0, 0, 0, 0, 0, 0]
    for (let k = 0; k < 14 / STEP; k++) {
      crowd.update(STEP)
      horde.update(STEP, { camera: { x: 0, z: 4 }, viewYaw: 0, target: state })
      for (let i = 0; i < store.n; i++) {
        const id = store.identity[i]!
        const volumes = [...(horde.bodyVolumes(i) ?? [])]
        const middle = volumes.length ? volumes.reduce((sum, { start, end }) => sum + start[1]! + end[1]!, 0) / (2 * volumes.length) : undefined
        const before = was.get(id)
        // (a body that is thrown or knocked down goes as fast as it was hit)
        const isOnWall = store.over[i]! > 0 || crowd.hauling[i]! > 0
        if (middle !== undefined && before !== undefined && isOnWall && store.balance[i] === BALANCE.STANDING) leap = Math.max(leap, Math.abs(middle - before))
        // one that falls from the top falls as it is drawn too
        if (middle !== undefined && before !== undefined && store.over[i]! > 0 && store.vy[i]! < -4) {
          drops++
          if ((before - middle) / STEP < -store.vy[i]! * 0.6) floats++
          if (process.env.SHOW) console.log('D', id % 999, store.y[i]!.toFixed(2), 'vy', store.vy[i]!.toFixed(1), 'drawn', ((middle - before) / STEP).toFixed(1))
        }
        // the elbows and wrists from the middle of the body: no arm is somewhere else in the next frame
        const ends = middle === undefined ? [] : volumes.filter(({ region }) => region === 2 || region === 3).map(({ end }) => [end[0]! - store.x[i]!, end[1]! - middle, end[2]! - store.z[i]!])
        const lastEnds = arms.get(id)
        if (crowd.hauling[i]! > 0 && lastEnds?.length === ends.length) ends.forEach((end, n) => {
          const far = Math.hypot(...end.map((v, c) => v - lastEnds[n]![c]!))
          if (process.env.SHOW && far > 0.12) console.log('A', id, crowd.hauling[i]!.toFixed(3), n, far.toFixed(2))
          throws = Math.max(throws, far)
        })
        arms.set(id, ends)
        if (crowd.hauling[i]! > 0) {
          hauls++
          if (horde.clipOf(i) !== 'climb') offTop++
          const before = held.get(id)
          const seconds = (before?.seconds ?? 0) + STEP
          if (before) slides = Math.max(slides, Math.hypot(store.x[i]! - before.x, store.z[i]! - before.z))
          held.set(id, { seconds, x: store.x[i]!, z: store.z[i]! })
          // its hands are on the top before it goes up by them
          const wrists = volumes.filter(({ region, segment }) => (region === 2 || region === 3) && segment === 1).map(({ end }) => end)
          if (seconds > skeleton.UNDEAD_HAUL.grips) for (const wrist of wrists) {
            offHands = Math.max(offHands, Math.abs(wrist[1]! - high))
            offFace = Math.max(offFace, Math.abs(wrist[2]! - 4.1))
          }
          if (process.env.SHOW) console.log('H', id % 999, seconds.toFixed(2), 'y', store.y[i]!.toFixed(2), 'top', crowd.hauling[i]!.toFixed(2), 'wrists', wrists.map((w) => `${(w[1]! - high).toFixed(2)}/${(w[2]! - 4.1).toFixed(2)}`).join(' '))
        } else held.delete(id)
        if (middle === undefined) was.delete(id)
        else was.set(id, middle)
      }
    }
    horde.dispose()
    if (high > 1.2) expect(hauls).toBeGreaterThan(0)
    expect(offTop).toBe(0)
    if (process.env.SHOW) console.log('T', high, 'throws', throws.toFixed(3), 'floats', floats, drops)
    expect(offHands).toBeLessThan(0.15)
    expect(offFace).toBeLessThan(0.08)
    // those beside it do not shove it along the wall at once
    expect(slides).toBeLessThan(0.05)
    // as fast as a fall from there and the turn of the body over as it falls, and no faster
    expect(leap / STEP).toBeLessThan(Math.sqrt(2 * 9.81 * (high + 1)) + 2)
    expect(floats).toBe(0)
    expect(throws).toBeLessThan(0.2)
  }, 90_000)
})

describe('two that lie across one another, as they are drawn', () => {
  it.each(['one of them', 'a dead one'])('has one that fell on the trunk of %s over it, wherever each of them stood', async (below) => {
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 17, capacity: 4 })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [look], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    const { store } = crowd
    const lies = liesOf(crowd.downBodies)
    const [under, over] = [crowd.spawn(0, 0, crowd.typeIndex('walker')), crowd.spawn(0, 0, crowd.typeIndex('walker'))]
    const fallen = (i: number, side: number): { x: number; z: number } => {
      const hips = { x: 0, z: 0 }
      store.renderYaw[i] = 0
      store.balance[i] = BALANCE.FALLEN
      store.fallSide[i] = side
      agentLiesAt(store, i, lies, LIE_PELVIS, hips)
      return hips
    }
    const [hips, own] = [fallen(under, FALL_SIDE.left), fallen(over, FALL_SIDE.back)]
    store.x[over] = hips.x - own.x
    store.z[over] = hips.z - own.z
    // they stood well apart: it is where they lie that they meet
    expect(Math.hypot(store.x[over]!, store.z[over]!)).toBeGreaterThan(0.7)
    if (below === 'a dead one') {
      crowd.corpses.add({ x: 0, z: 0, yaw: 0, height: store.height[under]!, build: 1, missing: 0, color: 0, variant: 0, skin: 0, seed: 1, named: 0, side: FALL_SIDE.left, balance: BALANCE.THROWN })
      store.balance[under] = BALANCE.STANDING
      store.x[under] = 20
      // it was there first
      store.balance[over] = BALANCE.STANDING
      horde.update(STEP, { camera: { x: 0, z: -8 }, viewYaw: Math.PI })
      store.balance[over] = BALANCE.FALLEN
    }
    // the end of the last part of the trunk: its pelvis (the head hangs to the floor)
    const pelvisOf = (i: number): number => [...horde.bodyVolumes(i)!].filter(({ region }) => region === 1).at(-1)!.end[1]!
    for (let k = 0; k < 2 / STEP; k++) {
      for (const i of [under, over]) store.balanceTimer[i] = k * STEP
      horde.update(STEP, { camera: { x: 0, z: -8 }, viewYaw: Math.PI })
    }
    const high = pelvisOf(over)
    store.x[over] = -8
    for (let k = 0; k < 1 / STEP; k++) horde.update(STEP, { camera: { x: 0, z: -8 }, viewYaw: Math.PI })
    expect(high - pelvisOf(over)).toBeGreaterThan(0.15)
    horde.dispose()
    crowd.dispose()
  }, 60_000)

  it('lifts the hands and feet of the one on top by degrees as it moves over the other, never in one frame', async () => {
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack, seed: 17, capacity: 4 })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [look], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    const { store } = crowd
    const [under, over] = [crowd.spawn(0, 0, crowd.typeIndex('walker')), crowd.spawn(-2, 0, crowd.typeIndex('walker'))]
    store.renderYaw[under] = 0
    store.renderYaw[over] = Math.PI / 2
    const frame = (): void => horde.update(STEP, { camera: { x: 0, z: -8 }, viewYaw: Math.PI })
    for (const i of [under, over]) {
      store.balance[i] = BALANCE.FALLEN
      store.fallSide[i] = 0
      for (let k = 0; k < 2 / STEP; k++) {
        store.balanceTimer[i] = k * STEP
        frame()
      }
    }
    // how high the wrists (arms) and the ankles (legs) of the one on top are drawn
    const ends = (): number[] => [...horde.bodyVolumes(over)!].filter(({ region, segment }) => region >= 2 && segment === 1).map(({ end }) => end[1]!)
    const apart = ends()
    let [was, jump, lift] = [apart, 0, 0]
    // dragged over the other and off it again, at a slow walk
    for (let k = 0; k < 8 / STEP; k++) {
      store.x[over] = -2 + 0.5 * k * STEP
      frame()
      const now = ends()
      now.forEach((y, n) => {
        jump = Math.max(jump, Math.abs(y - was[n]!))
        lift = Math.max(lift, y - apart[n]!)
      })
      was = now
    }
    horde.dispose()
    expect(apart.length).toBe(4)
    expect(lift).toBeGreaterThan(0.15)
    // no faster than a trunk goes onto another and off it
    expect(jump).toBeLessThan(2.6 * STEP + 0.005)
  }, 60_000)
})
