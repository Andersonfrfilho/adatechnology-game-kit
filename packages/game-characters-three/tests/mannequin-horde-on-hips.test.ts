import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, CROWD_PHYSICS_DEFAULTS, FALL_SIDE, STATE, createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import type { Crowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'
import type { HordeFrame, MannequinHorde } from '../src/runtime/mannequin-horde'
import type { StandingBox } from '../src/runtime/body-surroundings'

const DT = 1 / 60
const FRAME: HordeFrame = { camera: { x: 0, z: -8 }, viewYaw: Math.PI, target: null }
const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const skeleton = playerSkeletonOf({ sex: LOOK.sex, stature: LOOK.stature, build: LOOK.build })
const PELVIS = skeleton.index.get('pelvis')! * 3
/** `store.landed` of a body a roll, or the way over a wall, left lying with its hips over its place. */
const ON_HIPS = 2
const HALF_WALL = 0.1
const YAWS = Array.from({ length: 8 }, (_, n) => (n / 8) * Math.PI * 2)
const SIDES = Object.entries(FALL_SIDE)

/** Bodies that lie on their hips, one per place, already at rest on the drawing. */
const lyingAt = async (places: readonly { readonly x: number; readonly z: number; readonly yaw: number; readonly side: number }[], walls: readonly StandingBox[] = []): Promise<{ readonly crowd: Crowd; readonly horde: MannequinHorde }> => {
  const crowd = createCrowd({ pack: undeadCrowdPack(), seed: 5, grid: createNavGrid({ size: 256 }), capacity: places.length + 1, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const { store } = crowd
  for (const { x, z, yaw, side } of places) {
    const i = crowd.spawn(x, z, 0)
    store.state[i] = STATE.STUNNED
    store.stateTimer[i] = 1000
    store.yaw[i] = store.renderYaw[i] = yaw
    store.balance[i] = BALANCE.FALLEN
    store.fallSide[i] = side
    store.landed[i] = ON_HIPS
  }
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK], drawDistance: 200, nearAll: 200, fullRate: 200, walls: () => walls })
  await horde.warm()
  for (let frame = 0; frame < 90; frame++) horde.update(DT, FRAME)
  return { crowd, horde }
}

/** How far over `x` every joint of agent `i` is, as it is drawn: the least of them. */
const leastXOf = (horde: MannequinHorde, i: number): number => {
  const { frame, posed } = horde.aimBodyOf(i)!
  const [s, c] = [Math.sin(frame.yaw), Math.cos(frame.yaw)]
  return Math.min(...Array.from({ length: skeleton.count }, (_, n) => frame.x + c * posed.position[n * 3]! + s * posed.position[n * 3 + 2]!))
}

describe('a body that lies with its hips over its place, by a wall', () => {
  // a wall along z, in stretches as the stage says it, and the bodies far apart beside it
  const cases = SIDES.flatMap(([name, side], row) => YAWS.map((yaw, n) => ({ name, side, yaw, x: 0.35, z: (row * YAWS.length + n) * 3 - 48 })))
  const walls = Array.from({ length: 220 }, (_, n): StandingBox => ({ rect: [-HALF_WALL, n * 0.5 - 55, HALF_WALL, n * 0.5 - 54.5], height: 2.6 }))

  it('alive and dead, no part of it is drawn in the wall nor beyond it', async () => {
    const { crowd, horde } = await lyingAt(cases, walls)
    const inWall = cases.flatMap(({ name, yaw }, i) => (leastXOf(horde, i) > HALF_WALL ? [] : [`${name} ${yaw.toFixed(2)}: ${leastXOf(horde, i).toFixed(2)}`]))
    expect(inWall).toEqual([])

    while (crowd.store.n > 0) crowd.kill(crowd.store.n - 1)
    expect(crowd.corpses.count).toBe(cases.length)
    for (let frame = 0; frame < 150; frame++) {
      crowd.updateCorpses(DT)
      horde.update(DT, FRAME)
    }
    // straight down on the wall and past it: no skin there
    const met = cases.flatMap(({ name, yaw, z }) => {
      for (let x = -1.4; x < HALF_WALL; x += 0.06) for (let along = -1.3; along <= 1.3; along += 0.06) if (horde.corpseHit([x, 2, z + along], [0, -1, 0], 3)) return [`${name} ${yaw.toFixed(2)}: ${x.toFixed(2)}`]
      return []
    })
    expect(met).toEqual([])
    horde.dispose()
    crowd.dispose()
  }, 120_000)
})

describe('a body that lies with its hips over its place, thrown by a blast', () => {
  /** The most a pelvis goes in the frame it is thrown over what its flight takes it, m. */
  const JUMP = 0.12

  it.each([['alive', undefined], ['killed by it', 6]] as const)('%s, leaves the ground from where it was drawn', async (_, lethalRadius) => {
    const places = SIDES.flatMap(([, side], row) => YAWS.map((yaw, n) => ({ side, yaw, x: (n - 3.5) * 1.1, z: (row - 1.5) * 1.1 })))
    const { crowd, horde } = await lyingAt(places)
    const { store, thrown } = crowd
    const drawn = new Map<number, readonly [number, number]>()
    for (let i = 0; i < store.n; i++) {
      const { frame, posed } = horde.aimBodyOf(i)!
      const [s, c] = [Math.sin(frame.yaw), Math.cos(frame.yaw)]
      drawn.set(store.identity[i]!, [frame.x + c * posed.position[PELVIS]! + s * posed.position[PELVIS + 2]!, frame.z - s * posed.position[PELVIS]! + c * posed.position[PELVIS + 2]!])
    }
    crowd.blast({ point: [0, 0.3, 0], energy: 90000, radius: 15, ...(lethalRadius ? { lethalRadius } : {}) })
    crowd.update(DT, { flowTarget: [0, -90], bandCentre: [0, 0] })
    horde.update(DT, FRAME)
    const jumps: number[] = []
    for (let slot = 0; slot < thrown.size; slot++) {
      const agent = thrown.agent[slot]!
      const pose = thrown.corpse[slot] ? horde.flightPoseOf(slot) : agent >= 0 ? horde.poseOf(agent) : null
      if (!pose || !!thrown.corpse[slot] !== !!lethalRadius) continue
      const yaw = thrown.corpse[slot]?.yaw ?? store.renderYaw[agent]!
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
      const [x, z] = drawn.get(thrown.identity[slot]!)!
      const [px, pz] = [pose.position[PELVIS]!, pose.position[PELVIS + 2]!]
      const flown = Math.hypot(thrown.vx[slot]!, thrown.vz[slot]!) * DT
      jumps.push(Math.hypot(thrown.x[slot]! + c * px + s * pz - x, thrown.z[slot]! - s * px + c * pz - z) - flown)
    }
    expect(jumps.length).toBeGreaterThan(3)
    expect(Math.max(...jumps), jumps.map((jump) => jump.toFixed(2)).join(' ')).toBeLessThan(JUMP)
    horde.dispose()
    crowd.dispose()
  }, 60_000)
})
