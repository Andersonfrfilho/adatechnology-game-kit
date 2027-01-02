import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { createMannequinTarget } from '../src/test-area/mannequin-target'
import type { MannequinTarget } from '../src/test-area/mannequin-target'
import { MANNEQUIN_WHIP as WHIP, createWhipAim } from '../src/test-area/mannequin-whip-aim'

// Owner, 2026-12-25: the blow with the butt goes to the region under the aim, as the punches and the melee weapons do.
const EYE = [0, 1.62, 0.7], SHOULDER = [0.18, 1.42, 0.7] as const
let target: MannequinTarget | null = null
const make = (at: [number, number, number] = [0, 0, 0], yaw = 0): MannequinTarget => {
  target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at, yaw })
  target.avatar.root.updateMatrixWorld(true)
  return target
}
const line = (to: readonly [number, number], reach = 0.75, step = 0) => ({ eye: EYE, look: [to[0] - EYE[0]!, to[1] - EYE[1]!, 0.1 - EYE[2]!], shoulder: SHOULDER, yaw: Math.PI, reach, step })
const STRUCK = { direction: [0, 0, -1] as [number, number, number], energy: 45, onFace: true }

describe('the blow with the butt on a target', () => {
  afterEach(() => target?.dispose())

  it.each([
    ['head', [0, 1.65]], ['chest', [0, 1.35]], ['stomach', [0, 1.08]], ['ribsL', [0.14, 1.2]], ['ribsR', [-0.14, 1.2]],
    // under the belly the arm does not get: the nearest it does
    ['stomach', [0, 0.7]],
  ] as const)('the aim on the %s goes there', (region, to) => {
    const aim = createWhipAim(WHIP.regions), body = make()
    const lock = aim.lock([body], line(to))!
    expect(lock.region).toBe(region)
    const point = new THREE.Vector3()
    aim.follow(lock, SHOULDER, point)
    // on its front, whatever it did since
    expect(point.z).toBeGreaterThan(0.03)
    body.avatar.root.position.x += 0.2
    const before = point.x
    aim.follow(lock, SHOULDER, point)
    expect(point.x - before).toBeCloseTo(0.2, 1)
  })

  it('who is a step away is stepped to, and who is farther is not struck', () => {
    const aim = createWhipAim(WHIP.regions)
    const body = make([0, 0, -0.35])
    expect(aim.lock([body], line([0, 1.35], WHIP.reach))).toBeNull()
    expect(aim.lock([body], line([0, 1.35], WHIP.reach, WHIP.step))!.short).toBeGreaterThan(0.1)
    body.avatar.root.position.z = -1.5
    expect(aim.lock([body], line([0, 1.35], WHIP.reach, WHIP.step))).toBeNull()
  })

  it.each([
    ['head', 'face'], ['neck', 'chin'], ['chest', 'chest'], ['ribsL', 'ribsL'], ['ribsR', 'ribsR'], ['stomach', 'stomach'], ['upperArmR', 'chest'],
  ] as const)('a blow on the %s is answered there', (region, place) => {
    const body = make()
    body.struck({ ...STRUCK, region })
    body.avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    expect(body.avatar.hurt?.place).toBe(place)
    expect(body.health).toBeLessThan(1)
  })

  it('hurts most on the head: two there have it down, the trunk takes more', async () => {
    const harm = (region: 'head' | 'chest' | 'upperArmL'): number => {
      const body = make()
      body.struck({ ...STRUCK, region })
      body.dispose()
      return 1 - body.health
    }
    const [head, chest, arm] = [harm('head'), harm('chest'), harm('upperArmL')]
    expect(head).toBeGreaterThan(chest)
    expect(chest).toBeGreaterThan(arm)
    const body = make()
    await body.ready
    body.struck({ ...STRUCK, region: 'head' })
    expect(body.down).toBe(false)
    body.struck({ ...STRUCK, region: 'head' })
    expect(body.down).toBe(true)
  })

  it('takes whoever has a body to aim at, a crowd\'s too, and forgets who is gone', () => {
    const aim = createWhipAim(WHIP.regions), body = make()
    const struck: string[] = []
    let isGone = false
    const other = { down: false, aimBody: () => (isGone ? null : { ...body.aimBody(), id: 7 }), struck: ({ region }: { region: string }) => void struck.push(region) }
    const lock = aim.lock([other], line([0, 1.65]))!
    lock.target.struck({ ...STRUCK, region: lock.region })
    expect(struck).toEqual(['head'])
    const point = new THREE.Vector3()
    aim.follow(lock, SHOULDER, point)
    const held = point.clone()
    isGone = true
    aim.follow(lock, SHOULDER, point)
    expect(point).toEqual(held)
    expect(aim.lock([other], line([0, 1.65]))).toBeNull()
  })

  it('a region a little past the arm is stepped to, not changed for a nearer one', () => {
    const aim = createWhipAim(WHIP.regions), body = make()
    for (const [region, x] of [['ribsR', -0.14], ['ribsL', 0.14]] as const) {
      const at = new THREE.Vector3()
      aim.follow(aim.lock([body], line([x, 1.2]))!, SHOULDER, at)
      const distance = at.distanceTo(new THREE.Vector3(...SHOULDER))
      // the arm stops 4 cm short of it, but gets to the belly
      const lock = aim.lock([body], line([x, 1.2], distance - 0.04, WHIP.step))!
      expect(lock.region).toBe(region)
      expect(lock.short).toBeCloseTo(0.04, 2)
    }
  })

  it.each([['head', 1.62, 2], ['chest', 1.32, 1], ['stomach', 1.08, 1]] as const)('a blow on the %s marks the skin where it landed; only the skin over the skull splits and bleeds', (region, height, marks) => {
    const played: string[] = []
    let bled = 0
    target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, 0], effects: { play: ({ effect }: { effect: string }) => void played.push(effect) } as never, blood: { bleed: () => void bled++, wound: () => undefined } as never })
    target.struck({ ...STRUCK, region, at: [0, height, 0.1] })
    expect(target.avatar.mannequin.holes.count).toBe(marks)
    for (let i = 0; i < 60; i++) target.update(1 / 60)
    expect(played).toEqual(region === 'head' ? ['blood_shot_in'] : [])
    expect(bled > 0).toBe(region === 'head')
    target.clear()
    expect(target.avatar.mannequin.holes.count).toBe(0)
  })
})
