import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { throughGun } from './support/through-gun'
import { posedWith } from './support/thumb-on-gun'

// Owner, 2026-12-26: "a guarda para baixo esta incorreta e atravessando os dedos com na pistola". The low guard asked the working wrist for 25 to 36 degrees more than it turns: the hand was where it should be, which is all
// that was measured, and stood askew on the grip, its fingers 15 to 22 mm in the gun.
/** The deepest a finger may be in the gun, metres, as at the aim (`handgun-fingers-clear`). */
const DEEP_MOST = 0.0045
/** The most a hand may be turned from how it lies on the grip, radians (2 degrees). */
const ASKEW_MOST = 0.035
/** On the way between two holds, metres: what is left of it on the broadest bodies for a few frames, a debt that only goes down (10 mm and 28 mm on an average one): the arm takes up another posture as it comes to the aim. */
const WAY_DEEP_MOST = 0.0155
const ELBOW_JUMP_MOST = 0.042
const WAY_FRAMES = 30
const ELBOWS = ['elbowR', 'elbowL'] as const
const FRAME = 1 / 60
const FRAMES = 60
const MENU = Object.keys(HANDGUNS).filter((id) => !WEAPONS.find((def) => def.id === id)?.offMenu)
const BODIES = mannequinRowOf().map(({ id }) => id)

type Case = { readonly weapon: string; readonly body: string; readonly side: 'R' | 'L'; readonly supportGrip?: 'under' }
/** What is wrong with the hands in each guard, seen from outside and from the body's own eyes, in both hands and in one. */
const wrongIn = ({ weapon, body, side, supportGrip }: Case): string[] => {
  const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === body)!))
  const wrong: string[] = []
  for (const inView of [false, true]) for (const alone of [false, true]) {
    const gun = createBodyGuns().create({ THREE, weapon, side, hands: 2, holster: 'waist', pouch: 'waist', ...(supportGrip ? { supportGrip } : {}) })!
    let guard: 'high' | 'low' = 'high'
    const { update } = gun.tool
    gun.tool.update = (dt, motion) => update.call(gun.tool, dt, { ...motion, guard })
    gun.tool.alone = alone
    const { step, posed, rig } = posedWith(skeleton, gun as never, FRAME, inView)
    for (guard of ['high', 'low'] as const) {
      for (let i = 0; i < FRAMES; i++) step()
      for (const hand of alone ? [side] : (['R', 'L'] as const)) {
        const at = `${guard} ${inView ? 'in view' : 'on the body'} ${alone ? 'one hand' : 'two hands'} ${hand}`
        const { deep, bone, piece } = throughGun(skeleton, posed, gun.tool, hand)
        if (deep > DEEP_MOST) wrong.push(`${at}: ${bone} ${(deep * 1000).toFixed(1)} mm in ${piece}`)
        const askew = rig.reach[hand].angleError
        if (askew > ASKEW_MOST) wrong.push(`${at}: turned ${((askew * 180) / Math.PI).toFixed(1)}°`)
      }
    }
  }
  return wrong
}

describe('the hands on a handgun carried in a guard', () => {
  it.each(MENU)('%s: no finger goes through it and no wrist is past its range', (weapon) => {
    expect(wrongIn({ weapon, body: 'average_m', side: 'R' })).toEqual([])
  }, 60000)
  it.each(BODIES.flatMap((body) => (['R', 'L'] as const).map((side) => ({ body, side }))))('$body, $side', ({ body, side }) => {
    expect(wrongIn({ weapon: 'glock_17', body, side })).toEqual([])
  }, 60000)
  it.each(BODIES)('%s with the support hand under the grip', (body) => {
    expect(wrongIn({ weapon: 'glock_17', body, side: 'R', supportGrip: 'under' })).toEqual([])
  }, 60000)
  // Straight across from the aim to the guard, the hands came in to the chest and the elbow folded and opened: the arm changed its posture in one frame and the fingers went 23 mm into the gun on the way.
  it.each(BODIES)('%s: on the way in and out of the low guard no elbow jumps and no finger goes deep', (body) => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === body)!))
    const wrong: string[] = []
    for (const inView of [false, true]) {
      const gun = createBodyGuns().create({ THREE, weapon: 'glock_17', side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })!
      let guard: 'high' | 'low' | null = null
      const { update } = gun.tool
      gun.tool.update = (dt, motion) => update.call(gun.tool, dt, { ...motion, ...(guard ? { guard } : {}) })
      const { step, posed } = posedWith(skeleton, gun as never, FRAME, inView)
      for (let i = 0; i < 30; i++) step()
      let from = 'aim'
      for (guard of ['low', null, 'low', 'high', 'low'] as const) {
        const way = `${from} to ${guard ?? 'aim'} ${inView ? 'in view' : 'on the body'}`
        let deepest = 0, jump = 0
        for (let i = 0; i < WAY_FRAMES; i++) {
          const before = ELBOWS.map((name) => new THREE.Vector3().fromArray(posed.position, skeleton.index.get(name)! * 3))
          step()
          ELBOWS.forEach((name, k) => { jump = Math.max(jump, before[k]!.distanceTo(new THREE.Vector3().fromArray(posed.position, skeleton.index.get(name)! * 3))) })
          if (i % 3 === 0) for (const hand of ['R', 'L'] as const) deepest = Math.max(deepest, throughGun(skeleton, posed, gun.tool, hand).deep)
        }
        if (deepest > WAY_DEEP_MOST) wrong.push(`${way}: ${(deepest * 1000).toFixed(1)} mm in the gun`)
        if (jump > ELBOW_JUMP_MOST) wrong.push(`${way}: the elbow jumps ${(jump * 1000).toFixed(0)} mm`)
        from = guard ?? 'aim'
      }
    }
    expect(wrong).toEqual([])
  }, 60000)
})
