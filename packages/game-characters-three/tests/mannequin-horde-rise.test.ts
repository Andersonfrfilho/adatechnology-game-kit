import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, CROWD_PHYSICS_DEFAULTS, FALL_SIDE, STATE, createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import type { CrowdTarget } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, hordeKindOf, playerSkeletonOf } from '../src'
import type { HordeFrame, HordeLook } from '../src'

/**
 * What comes after getting up (revisão 3 de naturalidade da batalha, 2026-12-22): the rises end turned (half a turn off the back, a quarter off a side) and up to half a metre from where the body
 * fell. With the real crowd, in the world: the body goes on from where the rise left it, for each side, several agents and the bodies whose clips end the farthest from the crowd's numbers.
 */

const DT = 1 / 60
const FRAME: HordeFrame = { camera: { x: 0, z: 40 }, viewYaw: 0, target: null }
const RUN = 4.6
const PER_SIDE = 4
const SIDES = Object.values(FALL_SIDE)
/** Frames after the rise that are watched: the fade and the turn to the target. */
const AFTER = 40
/** The largest step of a bone after the rise, over the run's own (the review's bound). */
const OVER_RUN = 1.25

/** The largest move of a bone between two poses in the world (m). */
const stepOf = (a: Float64Array, b: Float64Array): number => {
  let worst = 0
  for (let k = 0; k < a.length; k += 3) worst = Math.max(worst, Math.hypot(a[k]! - b[k]!, a[k + 1]! - b[k + 1]!, a[k + 2]! - b[k + 2]!))
  return worst
}

/** Whom they run at, out of reach. */
const TARGET: CrowdTarget = {
  state: { x: 0, z: -90, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 },
  grab: () => undefined,
  hurt: () => undefined,
  knock: () => undefined,
  release: () => undefined,
}

/** How far from its agent a body that has just risen may stand (m), and how far off its heading its pelvis (degrees): the proportions of the bodies, and the sway of a run. */
const OFF_PLACE = 0.12
const OFF_HEADING = 15

/** `away`, `off`: the farthest the pelvis is from its agent on the floor, and off the agent's heading, from the end of the rise on. */
type Seen = { readonly side: number; pelvis: number; bone: number; run: number; runPelvis: number; away: number; off: number }

/** Knocks agents down on each side, lets them get up and run at the target; per agent, the largest steps in the world of its pelvis and of any bone from the end of the rise on, and in its run. `atOnce`: it runs from the first frame on its feet (else it
 * gathers speed as the crowd has it). */
const riseAndRun = async (look: HordeLook, atOnce: boolean): Promise<Seen[]> => {
  const count = SIDES.length * PER_SIDE
  const crowd = createCrowd({ pack: undeadCrowdPack(), seed: 5, grid: createNavGrid({ size: 256 }), capacity: count, target: TARGET, hunt: { always: true }, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const { store } = crowd
  for (let k = 0; k < count; k++) {
    const i = crowd.spawn((k - (count - 1) / 2) * 4, 40, 0)
    store.state[i] = STATE.CHASE
    store.chaseSpeed[i] = RUN
  }
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [look], drawDistance: 500, nearAll: 500, fullRate: 500 })
  await horde.warm()
  expect(hordeKindOf(store.height[0]!, 1)).toBe(0)
  const pelvis = playerSkeletonOf({ sex: look.sex, ...(look.stature === undefined ? {} : { stature: look.stature }), ...(look.build === undefined ? {} : { build: look.build }) }).index.get('pelvis')! * 3
  const world = (i: number): Float64Array => {
    const pose = horde.poseOf(i)!.position
    const c = Math.cos(store.renderYaw[i]!)
    const s = Math.sin(store.renderYaw[i]!)
    const out = new Float64Array(pose.length)
    for (let k = 0; k < pose.length; k += 3) {
      out[k] = store.x[i]! + c * pose[k]! + s * pose[k + 2]!
      out[k + 1] = store.y[i]! + pose[k + 1]!
      out[k + 2] = store.z[i]! - s * pose[k]! + c * pose[k + 2]!
    }
    return out
  }
  const step = (): void => {
    const rose = atOnce ? Array.from({ length: count }, (_, i) => store.balance[i] === BALANCE.GETTING_UP) : []
    crowd.update(DT, { target: TARGET, bandCentre: [0, 20] })
    rose.forEach((was, i) => {
      if (was && store.balance[i] === BALANCE.STANDING) store.renderSpeed[i] = RUN
    })
    horde.update(DT, FRAME)
  }
  for (let f = 0; f < 60; f++) step()
  for (let i = 0; i < count; i++) crowd.knockDown(i, { x: 0, z: 4 })
  for (let f = 0; f < 60 && !store.balance.subarray(0, count).every((balance) => balance === BALANCE.FALLEN); f++) crowd.update(DT, { target: TARGET, bandCentre: [0, 20] })
  for (let i = 0; i < count; i++) store.fallSide[i] = SIDES[i % SIDES.length]!
  const seen: Seen[] = Array.from({ length: count }, (_, i) => ({ side: store.fallSide[i]!, pelvis: 0, bone: 0, run: 0, runPelvis: 0, away: 0, off: 0 }))
  const since = new Array<number>(count).fill(-1)
  const last: (Float64Array | null)[] = new Array<Float64Array | null>(count).fill(null)
  for (let f = 0; f < 60 * 12; f++) {
    step()
    for (let i = 0; i < count; i++) {
      const now = world(i)
      const before = last[i]
      last[i] = now
      const clip = horde.clipOf(i)
      if (clip === 'fall' || !before) continue
      if (clip === 'rise') since[i] = 0
      else since[i]!++
      const bone = stepOf(before, now)
      const root = Math.hypot(now[pelvis]! - before[pelvis]!, now[pelvis + 1]! - before[pelvis + 1]!, now[pelvis + 2]! - before[pelvis + 2]!)
      const one = seen[i]!
      if (clip === 'run' && since[i]! > 120) {
        one.run = Math.max(one.run, bone)
        one.runPelvis = Math.max(one.runPelvis, root)
      } else if (since[i]! > 0 && since[i]! <= AFTER) {
        one.pelvis = Math.max(one.pelvis, root)
        one.bone = Math.max(one.bone, bone)
        const { position, orientation } = horde.poseOf(i)!
        const q = orientation.subarray((pelvis / 3) * 4, (pelvis / 3) * 4 + 4)
        one.away = Math.max(one.away, Math.hypot(position[pelvis]!, position[pelvis + 2]!))
        one.off = Math.max(one.off, Math.abs((Math.atan2(2 * (q[0]! * q[2]! + q[3]! * q[1]!), 1 - 2 * (q[0]! ** 2 + q[1]! ** 2)) * 180) / Math.PI))
      }
    }
  }
  horde.dispose()
  crowd.dispose()
  return seen
}

describe('the horde: from the get-up to the run', () => {
  // the first look, and the ones whose rises end the farthest from the crowd's exits (the tall broad man, the short broad woman)
  it.each([0, 2, 3].flatMap((n) => [[n, false], [n, true]] as const))('look %i, at once %s: off the back or a side, the body goes on from where the rise left it and no bone jumps', async (n, atOnce) => {
    for (const one of await riseAndRun(UNDEAD_MANNEQUIN_LOOKS[n]!, atOnce)) {
      const what = JSON.stringify(one)
      expect(one.run, 'it ran').toBeGreaterThan(0)
      expect(one.away, what).toBeLessThan(OFF_PLACE)
      expect(one.off, what).toBeLessThan(OFF_HEADING)
      expect(one.pelvis, what).toBeLessThan(one.runPelvis * OVER_RUN)
      expect(one.bone, what).toBeLessThan(one.run * OVER_RUN)
    }
  }, 300_000)
})
