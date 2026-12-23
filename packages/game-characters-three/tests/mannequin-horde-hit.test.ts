import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, CROWD_BODY, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid, shootCrowd } from '@adatechnology/game-crowd'
import type { Corpse, Crowd, CrowdTarget, Region } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'
import type { HordeFrame, MannequinHorde } from '../src'

/**
 * A body of the horde hit by a round (owner, 2026-12-23), with the real crowd and `shootCrowd`, read from the bones the drawing writes, against the same body that nobody shot: the part hit goes
 * the way of the round and comes back to the clip, with no bone faster than the kit's own clips move one.
 */

const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const DT = 1 / 60
const FRAME: HordeFrame = { camera: { x: 0, z: -8 }, viewYaw: Math.PI, target: null }
const PISTOL = { energy: 500, mass: 7.5, caliberId: '9x19' }
const RIFLE = { energy: 1748, mass: 4, caliberId: '556x45' }
const skeleton = playerSkeletonOf({ sex: LOOK.sex, stature: LOOK.stature, build: LOOK.build })
const boneOf = (id: string): number => skeleton.index.get(id)!

const TARGET: CrowdTarget = { state: { x: 0, z: 90, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }, grab() {}, hurt() {}, knock() {}, release() {} }

type Scene = { readonly crowd: Crowd; readonly horde: MannequinHorde; step(): void }
/** Walkers that face +z and run at `speed`, 3 m apart; the same seed gives the same bodies. */
const sceneOf = async (speed: number, count = 1, hp = 1e6): Promise<Scene> => {
  const crowd = createCrowd({ pack: undeadCrowdPack(), seed: 5, grid: createNavGrid({ size: 256 }), capacity: count + 2, ...(speed > 0 ? { target: TARGET, hunt: { always: true } } : {}), flow: { cellsPerStep: 20000, clock: () => 0 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off', personality: false } })
  const { store } = crowd
  for (let k = 0; k < count; k++) {
    const i = crowd.spawn(k * 3, 0, 0)
    store.state[i] = STATE.CHASE
    store.yaw[i] = store.renderYaw[i] = 0
    store.height[i] = 1
    store.mass[i] = 75
    store.helmet[i] = 0
    store.chaseSpeed[i] = speed
    store.hp[i] = store.headHp[i] = store.armHp[i * 2] = store.armHp[i * 2 + 1] = store.legHp[i * 2] = store.legHp[i * 2 + 1] = hp
  }
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK], drawDistance: 200, nearAll: 200, fullRate: 200 })
  await horde.warm()
  return {
    crowd,
    horde,
    step() {
      crowd.update(DT, speed > 0 ? { target: TARGET, bandCentre: [0, 0] } : { bandCentre: [0, 0] })
      crowd.updateCorpses(DT)
      horde.update(DT, FRAME)
    },
  }
}
const HEIGHT: Readonly<Record<Region, number>> = { 0: 0.93, 1: 0.7, 2: 0.7, 3: 0.7, 4: 0.3, 5: 0.3 }
const ACROSS: Readonly<Record<Region, number>> = { 0: 0, 1: 0, 2: 0.22, 3: -0.22, 4: 0.1, 5: -0.1 }
/** From the front of the body, along -z. */
const fire = (crowd: Crowd, i: number, region: Region, round: typeof PISTOL): void => {
  const { store } = crowd
  const hit = shootCrowd(crowd, { origin: [store.x[i]! + ACROSS[region], CROWD_BODY.standing * HEIGHT[region], store.z[i]! + 5], direction: [0, 0, -1], ...round })
  expect(hit?.region).toBe(region)
}
const worldOf = (scene: Scene, i: number): Float64Array => Float64Array.from(scene.horde.poseOf(i)!.position)
/** The largest move of any bone from one frame to the next (m, the body's own frame). */
const moveOf = (a: Float64Array, b: Float64Array): number => {
  let worst = 0
  for (let k = 0; k < a.length; k += 3) worst = Math.max(worst, Math.hypot(a[k]! - b[k]!, a[k + 1]! - b[k + 1]!, a[k + 2]! - b[k + 2]!))
  return worst
}

/** The same body, hit and not hit, frame by frame after the round. */
const pairOf = async (speed: number, region: Region, round: typeof PISTOL, frames = 75) => {
  const hit = await sceneOf(speed)
  const free = await sceneOf(speed)
  for (let f = 0; f < 90; f++) {
    hit.step()
    free.step()
  }
  const before = worldOf(hit, 0)
  const clip = hit.horde.clipOf(0)
  fire(hit.crowd, 0, region, round)
  const out: { readonly hit: Float64Array; readonly free: Float64Array }[] = [{ hit: before, free: before }]
  for (let f = 0; f < frames; f++) {
    hit.step()
    free.step()
    out.push({ hit: worldOf(hit, 0), free: worldOf(free, 0) })
  }
  hit.horde.dispose()
  free.horde.dispose()
  return { frames: out, clip }
}
/** Metres bone `id` is off where the clip has it, frame by frame, along `axis` (0 the body's left, 1 up, 2 its front). */
const offOf = (frames: readonly { readonly hit: Float64Array; readonly free: Float64Array }[], id: string, axis: number): number[] => frames.map(({ hit, free }) => hit[boneOf(id) * 3 + axis]! - free[boneOf(id) * 3 + axis]!)

describe('the horde: a round jerks the part it hits', () => {
  const PARTS: readonly (readonly [string, Region, string, number, -1 | 1, number])[] = [
    // the joint of the eye rides on the head
    ['the head back', 0, 'eyeL', 2, -1, 0.02],
    ['the trunk back', 1, 'neck', 2, -1, 0.03],
    ['the left arm and its shoulder back', 2, 'wristL', 2, -1, 0.06],
    ['the right arm and its shoulder back', 3, 'wristR', 2, -1, 0.06],
    ['the left leg gives, its knee forward', 4, 'kneeL', 2, 1, 0.04],
    ['the right leg gives, its knee forward', 5, 'kneeR', 2, 1, 0.04],
  ]
  it.each(PARTS)('%s, at once, and it comes back to the clip', async (_name, region, bone, axis, way, least) => {
    // a head hit that does not kill: a spent round
    const { frames } = await pairOf(0, region, region === 0 ? { ...PISTOL, energy: 90 } : PISTOL)
    const off = offOf(frames, bone, axis).map((value) => value * way)
    const peak = Math.max(...off)
    const at = off.indexOf(peak)
    expect(peak).toBeGreaterThan(least)
    expect(peak).toBeLessThan(0.45)
    expect(at * DT).toBeGreaterThan(0.03)
    expect(at * DT).toBeLessThan(0.2)
    expect(Math.abs(off[0]!)).toBe(0)
    // no bone starts faster than a runner's own do (the largest step of a frame of the run below: 0.30 m)
    const fastest = Math.max(...frames.slice(1).map(({ hit, free }, f) => Math.abs(moveOf(hit, frames[f]!.hit) - moveOf(free, frames[f]!.free))))
    expect(fastest).toBeLessThan(0.15)
    // over in a second: the very pose of the body nobody shot
    expect(moveOf(frames[frames.length - 1]!.hit, frames[frames.length - 1]!.free)).toBe(0)
  }, 120_000)

  it.each([0, 1, 2, 3, 4, 5] as const)('running, region %i: the run goes on under it, no bone faster than the run moves its own', async (region) => {
    const { frames, clip } = await pairOf(4.6, region, region === 0 ? { ...PISTOL, energy: 90 } : PISTOL)
    expect(clip).toBe('run')
    let run = 0
    let hit = 0
    for (let f = 1; f < frames.length; f++) {
      run = Math.max(run, moveOf(frames[f]!.free, frames[f - 1]!.free))
      hit = Math.max(hit, moveOf(frames[f]!.hit, frames[f - 1]!.hit))
    }
    // the guard of the changes of clip (`mannequin-horde-motion.test.ts`)
    expect(hit).toBeLessThan(run * 1.25)
  }, 120_000)
})

describe('the horde: automatic fire', () => {
  it('holds the body back without shaking it, inside its joints, and lets it go', async () => {
    const scene = await sceneOf(0)
    for (let f = 0; f < 30; f++) scene.step()
    const neck = boneOf('neck') * 3 + 2
    const rest = worldOf(scene, 0)[neck]!
    const off: number[] = []
    for (let f = 0; f < 120; f++) {
      // 600 rounds a minute
      if (f % 6 === 0) fire(scene.crowd, 0, 1, PISTOL)
      scene.step()
      off.push(worldOf(scene, 0)[neck]! - rest)
    }
    const held = off.slice(40)
    // at least half of one round's own peak (9 cm), all along
    expect(Math.max(...held)).toBeLessThan(-0.045)
    expect(Math.max(...held) - Math.min(...held)).toBeLessThan(0.06)
    for (let f = 0; f < 90; f++) scene.step()
    expect(worldOf(scene, 0)[neck]!).toBe(rest)
    scene.horde.dispose()
  }, 120_000)
})

describe('the horde: a body killed by a round', () => {
  it('falls from the pose it was in, jerked by the round, to the side the crowd says', async () => {
    for (const region of [0, 1, 2] as const) {
      const fall = async (jerk: boolean) => {
        const scene = await sceneOf(4.6, 1, 1)
        for (let f = 0; f < 89; f++) scene.step()
        const before = worldOf(scene, 0)
        scene.step()
        let last = worldOf(scene, 0)
        const stride = moveOf(before, last)
        fire(scene.crowd, 0, region, RIFLE)
        expect(scene.crowd.store.n).toBe(0)
        const entry = scene.crowd.corpses.entries[0]!
        expect(entry.data.flinch).toBeDefined()
        if (!jerk) (entry as { data: Corpse }).data = { ...entry.data, flinch: undefined }
        const steps: number[] = []
        for (let f = 0; f < 150; f++) {
          scene.step()
          const now = Float64Array.from(scene.horde.corpsePoseOf(entry.id)!.position)
          steps.push(moveOf(last, now))
          last = now
        }
        scene.horde.dispose()
        return { steps, last, stride }
      }
      const shot = await fall(true)
      const limp = await fall(false)
      // out of the stride with no jump, no faster than the fall itself, onto the very pose the fall ends in
      expect(shot.steps[0]!).toBeLessThan(Math.max(shot.stride, limp.steps[0]!) * 1.25)
      expect(Math.max(...shot.steps)).toBeLessThan(Math.max(...limp.steps) * 1.25)
      expect(moveOf(shot.last, limp.last)).toBe(0)
      expect(shot.last[boneOf('pelvis') * 3 + 1]!).toBeLessThan(0.25)
    }
  }, 180_000)
})

describe('the horde: what a reaction costs', () => {
  it('only a body that reacts is posed again, always in the same memory, in as many draw calls; the others are as nobody shot', async () => {
    const scene = await sceneOf(0, 6)
    const free = await sceneOf(0, 6)
    const both = (): void => {
      scene.step()
      free.step()
    }
    for (let f = 0; f < 60; f++) both()
    fire(scene.crowd, 2, 1, PISTOL)
    both()
    const own = scene.horde.poseOf(2)
    for (let f = 0; f < 30; f++) {
      both()
      expect(scene.horde.poseOf(2)).toBe(own)
      for (const i of [0, 1, 3, 4, 5]) expect(moveOf(worldOf(scene, i), worldOf(free, i))).toBe(0)
    }
    expect(scene.horde.drawCalls).toBe(free.horde.drawCalls)
    for (let f = 0; f < 45; f++) both()
    expect(scene.crowd.store.balance[2]).toBe(BALANCE.STANDING)
    expect(scene.horde.poseOf(2)).not.toBe(own)
    expect(moveOf(worldOf(scene, 2), worldOf(free, 2))).toBe(0)
    scene.horde.dispose()
    free.horde.dispose()
  }, 120_000)
})
