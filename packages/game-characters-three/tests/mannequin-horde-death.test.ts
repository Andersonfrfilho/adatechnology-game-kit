import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, BALANCE_DEFAULTS, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import type { Crowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'
import type { HordeFrame, MannequinHorde } from '../src'

/**
 * How a body of the horde dies (revisão 2 de naturalidade da batalha, 2026-12-22, bloqueios 2, 3 e 4), with the real crowd and its physics, read from the poses the drawing writes, with no GPU:
 * a body already down does not come up to fall again, a body killed by a blast is drawn all the way from the blast to the floor, and a corpse is the same after the camera turned away and back.
 */

const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const DT = 1 / 60
const FRAME: HordeFrame = { camera: { x: 0, z: 40 }, viewYaw: 0, target: null }
const AWAY: HordeFrame = { ...FRAME, viewYaw: Math.PI }
/** How thick one that lies is at the trunk, metres (`body-heap.ts`). */
const BODY_THICK = 0.21
/** What a body lying on the floor may still come up by (m): the give of the clips' own placing on it. */
const LYING_GIVE = 0.02
/** What the pelvis may come up by while a body rolls over on the floor (m): from its flat over its edge. */
const ROLL_GIVE = 0.05

const skeleton = playerSkeletonOf({ sex: LOOK.sex, stature: LOOK.stature, build: LOOK.build })
const PELVIS = skeleton.index.get('pelvis')! * 3 + 1

type Scene = { readonly crowd: Crowd; readonly horde: MannequinHorde; step(frame?: HordeFrame): void }

const sceneOf = async (columns: number, rows: number, gap: number): Promise<Scene> => {
  const crowd = createCrowd({ pack: undeadCrowdPack(), seed: 12, grid: createNavGrid({ size: 256 }), capacity: columns * rows + 4, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  for (let k = 0; k < columns * rows; k++) {
    const i = crowd.spawn(((k % columns) - (columns - 1) / 2) * gap, -Math.floor(k / columns) * gap, 0)
    crowd.store.state[i] = STATE.CHASE
  }
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK], drawDistance: 200, nearAll: 1, fullRate: 200 })
  await horde.warm()
  return {
    crowd,
    horde,
    step(frame = FRAME) {
      crowd.update(DT, { flowTarget: [0, -90], bandCentre: [0, 0] })
      crowd.updateCorpses(DT)
      horde.update(DT, frame)
    },
  }
}

const indexesOf = (crowd: Crowd): number[] => Array.from({ length: crowd.store.n }, (_, i) => i)

/** Knocks every agent down (each its own way), waits until `ready`, kills them all and gives back, per corpse, its pelvis as the agent and in every frame of the 1.5 s after. */
const killDown = async (ready: (crowd: Crowd) => boolean): Promise<{ readonly died: number; readonly after: readonly number[] }[]> => {
  const { crowd, horde, step } = await sceneOf(4, 3, 2)
  for (let f = 0; f < 30; f++) step()
  for (const i of indexesOf(crowd)) crowd.knockDown(i, { x: 4 * Math.cos(i), z: 4 * Math.sin(i) })
  for (let f = 0; f < 60 * 20 && !(ready(crowd)); f++) step()
  expect(ready(crowd)).toBe(true)
  const watched: { died: number; after: number[] }[] = []
  while (crowd.store.n > 0) {
    // the last row: no other body changes place
    const i = crowd.store.n - 1
    watched.push({ died: horde.poseOf(i)!.position[PELVIS]!, after: [] })
    crowd.kill(i)
  }
  const ids = crowd.corpses.entries.map((entry) => entry.id)
  expect(ids).toHaveLength(watched.length)
  for (let f = 0; f < 90; f++) {
    step()
    ids.forEach((id, k) => watched[k]!.after.push(horde.corpsePoseOf(id)!.position[PELVIS]!))
  }
  horde.dispose()
  crowd.dispose()
  return watched
}

describe('the horde: a body that dies already down stays down', () => {
  it('lying for a while: its pelvis never comes up', async () => {
    let lying = 0
    const deaths = await killDown((crowd) => indexesOf(crowd).every((i) => crowd.store.balance[i] === BALANCE.FALLEN) && ++lying > 70)
    for (const { died, after } of deaths) expect(Math.max(...after) - died, `pelvis at ${died.toFixed(2)} m`).toBeLessThan(LYING_GIVE)
  })

  it.each([0.1, 0.15, 0.25, 0.35, 0.5, 0.6, 0.7, 0.9])('getting up, %f of the way: it goes limp from there, does not come up first, and ends on the floor', async (share) => {
    const at = share * BALANCE_DEFAULTS.getUpSeconds
    // the first body that far into its rise: the others are lying or a little before it
    const deaths = await killDown((crowd) => indexesOf(crowd).some((i) => crowd.store.balance[i] === BALANCE.GETTING_UP && crowd.store.balanceTimer[i]! >= at))
    for (const { died, after } of deaths) {
      expect(Math.max(...after) - died, `pelvis at ${died.toFixed(2)} m`).toBeLessThan(ROLL_GIVE)
      expect(after[after.length - 1]!).toBeLessThan(0.25)
    }
  })
})

describe('the horde: the dead of a blast', () => {
  it('are drawn in every frame from the blast to the floor, and after the landing never come up', async () => {
    const { crowd, horde, step } = await sceneOf(8, 12, 0.7)
    for (let f = 0; f < 60; f++) step()
    crowd.blast({ point: [0, 0.3, crowd.store.z[40]!], energy: 200000, radius: 15, lethalRadius: 5 })
    const { thrown } = crowd
    const inAir = new Map<number, number>()
    const landed = new Map<number, { readonly air: number; readonly heights: number[] }>()
    let highest = 0
    let undrawn = 0
    for (let f = 0; f < 60 * 5; f++) {
      step()
      let carried = 0
      for (let slot = 0; slot < thrown.size; slot++) {
        if (!thrown.corpse[slot]) continue
        carried++
        const pose = horde.flightPoseOf(slot)
        if (!pose) continue
        highest = Math.max(highest, pose.position[PELVIS]!)
        inAir.set(thrown.identity[slot]!, pose.position[PELVIS]!)
      }
      undrawn += crowd.store.n + crowd.corpses.count + carried - horde.drawn
      for (const { id, data } of crowd.corpses.entries) {
        const air = data.identity === undefined ? undefined : inAir.get(data.identity)
        if (air === undefined) continue
        const held = landed.get(id) ?? { air, heights: [] }
        landed.set(id, held)
        held.heights.push(horde.corpsePoseOf(id)!.position[PELVIS]!)
      }
    }
    expect(undrawn).toBe(0)
    expect(landed.size).toBeGreaterThan(5)
    expect(landed.size).toBe(inAir.size)
    expect(highest).toBeGreaterThan(2)
    for (const { air, heights } of landed.values()) {
      let lowest = air
      for (const height of heights) {
        expect(height - lowest).toBeLessThan(LYING_GIVE)
        lowest = Math.min(lowest, height)
      }
      expect(heights[heights.length - 1]!).toBeLessThan(0.25)
    }
    horde.dispose()
    crowd.dispose()
  })

  it('a living body thrown flies where the crowd has it and lies where it lands: it does not stand to fall', async () => {
    const { crowd, horde, step } = await sceneOf(8, 12, 0.7)
    for (let f = 0; f < 60; f++) step()
    // no lethal core: the shove throws them, most live
    crowd.blast({ point: [0, 0.3, crowd.store.z[40]!], energy: 60000, radius: 15 })
    const heights = new Map<number, { flying: number; after: number[] }>()
    for (let f = 0; f < 60 * 3; f++) {
      step()
      for (const i of indexesOf(crowd)) {
        const id = crowd.store.identity[i]!
        const slot = crowd.store.thrown[i]!
        const pelvis = horde.poseOf(i)!.position[PELVIS]!
        if (crowd.store.balance[i] === BALANCE.THROWN) {
          expect(pelvis).toBeGreaterThan(crowd.thrown.y[slot]! - 1e-6)
          heights.set(id, { flying: pelvis, after: [] })
        } else if (heights.has(id) && crowd.store.balance[i] === BALANCE.FALLEN) heights.get(id)!.after.push(pelvis)
      }
    }
    const lived = [...heights.values()].filter(({ after }) => after.length > 0)
    expect(lived.length).toBeGreaterThan(3)
    // it slides on over whoever lies there, as high as a body is thick; one that stood to fall would be up by its legs
    for (const { flying, after } of lived) expect(Math.max(...after) - flying).toBeLessThan(LYING_GIVE + BODY_THICK)
    horde.dispose()
    crowd.dispose()
  })
})

describe('the horde: a corpse is the same after the camera turned away and back', () => {
  it('runners killed in their run lie on the same side, bone for bone', async () => {
    const { crowd, horde, step } = await sceneOf(4, 3, 2)
    for (let f = 0; f < 60; f++) step()
    while (crowd.store.n > 0) crowd.kill(crowd.store.n - 1)
    for (let f = 0; f < 240; f++) step()
    const before = crowd.corpses.entries.map(({ id }) => Float64Array.from(horde.corpsePoseOf(id)!.position))
    expect(before).toHaveLength(12)
    step(AWAY)
    for (const { id } of crowd.corpses.entries) expect(horde.corpsePoseOf(id)).toBeNull()
    step()
    crowd.corpses.entries.forEach(({ id }, k) => {
      const after = horde.corpsePoseOf(id)!.position
      let moved = 0
      for (let b = 0; b < after.length; b++) moved = Math.max(moved, Math.abs(after[b]! - before[k]![b]!))
      expect(moved, `corpse ${id}`).toBe(0)
    })
    horde.dispose()
    crowd.dispose()
  })
})
