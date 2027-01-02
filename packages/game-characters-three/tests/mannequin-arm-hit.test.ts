import { skeleton as pure } from '@adatechnology/game-characters'
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createMannequinTarget } from '../src/test-area/mannequin-target'
import type { MannequinTarget } from '../src/test-area/mannequin-target'

// Owner, 2026-12-25: "quando atirei no ombro ele subiu": the round in a shoulder was answered as one in the ribs, and the hand of the same side went to them shrugging that shoulder up.
const STEP = 1 / 60
/** The hit shoulder rises this much over where it stood at the most, metres. */
const RISE = 0.01
/** The shoulder goes back and down at least this much (metres), within this long of the hit. */
const BACK = 0.015
const JERK_WITHIN = 0.2
/** No joint moves more than this from one frame to the next, metres (the holding hand crosses the body in some 0.3 s; the blow tests let a hand move 0.15 m). */
const JUMP = 0.15
/** The holding hand's palm from the shoulder joint it holds, metres. */
const HELD_WITHIN = 0.13
const FOOT_STILL = 0.01

let target: MannequinTarget | null = null

describe.each(['male', 'female'] as const)('a round in the shoulder of a %s', (sex) => {
  afterEach(() => target?.dispose())

  it.each(['L', 'R'] as const)('a round in the chest by the %s shoulder, over the armpit, is answered as the shoulder', (side) => {
    const body = (target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex }, at: [0, 0, 0], effects: { play: () => null, stop: () => undefined } }))
    body.update(STEP)
    body.avatar.root.updateMatrixWorld(true)
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex, stature: 1.76, age: 30 }))
    const joint = new THREE.Vector3().fromArray(body.avatar.drawn.position, skeleton.index.get(`shoulder${side}`)! * 3)
    const met = body.body.surfaceRay!({ origin: [joint.x * 0.65, joint.y - 0.05, 3], direction: [0, 0, -1], maxDistance: 10 })!
    body.body.hit({ type: 'ballistic', point: met.point, part: met.part ?? null, direction: [0, 0, -1], caliber: 9, energy: 500, mass: 7.5, ammo: 'fmj' })
    expect(body.avatar.hurt?.place).toBe(`arm${side}`)
  })

  it.each(['L', 'R'] as const)('the %s one: thrown back and down, never lifted, the other hand holds it', (side) => {
    const body = (target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex }, at: [0, 0, 0], effects: { play: () => null, stop: () => undefined } }))
    const { drawn } = body.avatar
    for (let i = 0; i < 90; i++) body.update(STEP)
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex, stature: 1.76, age: 30 }))
    const at = (name: string): THREE.Vector3 => new THREE.Vector3().fromArray(drawn.position, skeleton.index.get(name)! * 3)
    const other = side === 'L' ? 'R' : 'L'
    const rest = at(`shoulder${side}`)
    const feet = ['ankleL', 'ankleR'].map(at)
    body.avatar.root.updateMatrixWorld(true)
    const met = body.body.surfaceRay!({ origin: [rest.x, rest.y - 0.03, 3], direction: [0, 0, -1], maxDistance: 10 })!
    body.body.hit({ type: 'ballistic', point: met.point, part: met.part ?? null, direction: [0, 0, -1], caliber: 9, energy: 500, mass: 7.5, ammo: 'fmj' })
    expect(body.avatar.hurt?.place).toBe(`arm${side}`)
    let rise = -Infinity, back = 0, drop = 0, jump = 0, foot = 0
    let last = Float64Array.from(drawn.position)
    let held = Infinity
    for (let t = STEP; t < 3; t += STEP) {
      body.update(STEP)
      const now = at(`shoulder${side}`)
      rise = Math.max(rise, now.y - rest.y)
      if (t <= JERK_WITHIN) {
        back = Math.max(back, rest.z - now.z)
        drop = Math.max(drop, rest.y - now.y)
      }
      for (let k = 0; k < last.length; k += 3) jump = Math.max(jump, Math.hypot(drawn.position[k]! - last[k]!, drawn.position[k + 1]! - last[k + 1]!, drawn.position[k + 2]! - last[k + 2]!))
      last = Float64Array.from(drawn.position)
      foot = Math.max(foot, ...['ankleL', 'ankleR'].map((name, i) => at(name).distanceTo(feet[i]!)))
      if (Math.abs(t - 1.5) < STEP / 2) held = at(`middleMCP${other}`).distanceTo(now)
    }
    console.log(`arm hit | ${sex} ${side}: rise ${(rise * 100).toFixed(1)} cm, back ${(back * 100).toFixed(1)}, drop ${(drop * 100).toFixed(1)}, hand ${(held * 100).toFixed(1)} cm from the shoulder, jump ${(jump * 100).toFixed(1)}, foot ${(foot * 100).toFixed(1)}`)
    expect(rise).toBeLessThanOrEqual(RISE)
    expect(back).toBeGreaterThanOrEqual(BACK)
    expect(drop).toBeGreaterThan(0.005)
    expect(held).toBeLessThanOrEqual(HELD_WITHIN)
    expect(jump).toBeLessThanOrEqual(JUMP)
    expect(foot).toBeLessThanOrEqual(FOOT_STILL)
  })
})

/** The most a wrist moves from one frame to the next when a blow lands on a reaction under way, metres (before: 0.69 at 1 s, 0.20 at 0.2 s). */
const WRIST_JUMP = 0.085

describe.each(['male', 'female'] as const)('a blow on a %s still answering a round in the shoulder', (sex) => {
  afterEach(() => target?.dispose())

  it.each([0.2, 0.5, 1].flatMap((after) => (['same shoulder', 'other shoulder', 'face'] as const).map((next) => [next, after] as const)))('on the %s, %s s later: no hand jumps', (next, after) => {
    const body = (target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex }, at: [0, 0, 0], effects: { play: () => null, stop: () => undefined } }))
    for (let i = 0; i < 90; i++) body.update(STEP)
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex, stature: 1.76, age: 30 }))
    const wrists = ['wristL', 'wristR'].map((name) => skeleton.index.get(name)! * 3)
    const hit = (place: string): void => body.avatar.hitBy({ direction: [0, 0, -1], strength: 1, place })
    hit('armL')
    for (let t = 0; t < after - STEP / 2; t += STEP) body.update(STEP)
    let last = Float64Array.from(body.avatar.drawn.position)
    let jump = 0
    hit(next === 'face' ? 'face' : next === 'same shoulder' ? 'armL' : 'armR')
    for (let t = 0; t < 1; t += STEP) {
      body.update(STEP)
      const now = body.avatar.drawn.position
      for (const k of wrists) jump = Math.max(jump, Math.hypot(now[k]! - last[k]!, now[k + 1]! - last[k + 1]!, now[k + 2]! - last[k + 2]!))
      last = Float64Array.from(now)
    }
    console.log(`again | ${sex} ${next} ${after} s: wrist ${(jump * 100).toFixed(1)} cm`)
    expect(jump).toBeLessThanOrEqual(WRIST_JUMP)
  })
})
