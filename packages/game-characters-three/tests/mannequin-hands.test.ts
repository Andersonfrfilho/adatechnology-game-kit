import { createWoundCapabilities } from '@adatechnology/game-characters'
import type { WoundRegion } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { blowByArms, createAimShake, handsUseOf } from '../src/test-area/mannequin-hands'

const HANDS: Readonly<Record<string, 'L' | 'R'>> = { jab: 'L', punch_right: 'R', hook: 'L', uppercut: 'R', shove_two_hands: 'R' }
/** The hand of each blow for a body that leads with its left; a kick is of none. */
const handOf = (id: string): 'L' | 'R' | undefined => HANDS[id]
const hurt = (...wounds: readonly (readonly [WoundRegion, number])[]) => {
  const body = createWoundCapabilities()
  for (const [region, severity] of wounds) body.wound(region, severity)
  return { body, hands: handsUseOf(body.capabilities) }
}
const thrown = (hands: ReturnType<typeof handsUseOf>): (string | null)[] => ['jab', 'punch_right', 'hook', 'uppercut', 'shove_two_hands', 'kick_front_R'].map((id) => blowByArms(hands, id, handOf))

describe('what the hands of a hurt body may do', () => {
  it('a healthy one does all, and throws what is asked', () => {
    const { hands } = hurt()
    expect([hands.both, hands.keeps('L'), hands.keeps('R'), hands.shake('R'), hands.strength('R', 2)]).toEqual([true, true, true, 0, 1])
    expect(thrown(hands)).toEqual(['jab', 'punch_right', 'hook', 'uppercut', 'shove_two_hands', 'kick_front_R'])
  })
  it.each(['forearmR', 'upperArmR'] as const)('a grave wound in %s: the other arm throws its straight, nothing takes two hands, and it comes back healed', (region) => {
    const { body, hands } = hurt([region, 0.9])
    expect(hands.both).toBe(false)
    expect([hands.works('L'), hands.works('R')]).toEqual([true, false])
    // a gun leaves the hand that does not hold; an arm that does not raise still has it
    expect([hands.keeps('L'), hands.keeps('R')]).toEqual([true, region === 'upperArmR'])
    expect(thrown(hands)).toEqual(['jab', 'jab', 'hook', 'jab', null, 'kick_front_R'])
    for (let t = 0; t < 4000 && !hands.both; t++) body.step(1)
    expect(hands.both).toBe(true)
    expect(hands.keeps('R')).toBe(true)
    expect(thrown(hands)).toEqual(['jab', 'punch_right', 'hook', 'uppercut', 'shove_two_hands', 'kick_front_R'])
  })
  it('both arms down: no gun stays, no blow of the hands is left, a kick is', () => {
    const { hands } = hurt(['upperArmL', 0.9], ['upperArmR', 0.9])
    expect([hands.keeps('L'), hands.keeps('R'), hands.both]).toEqual([false, false, false])
    expect(thrown(hands)).toEqual([null, null, null, null, null, 'kick_front_R'])
  })
  it('a light wound only weakens the grip or shakes the aim', () => {
    const forearm = hurt(['forearmR', 0.4]).hands, arm = hurt(['upperArmR', 0.4]).hands
    for (const hands of [forearm, arm]) expect([hands.both, hands.keeps('R'), hands.works('R')]).toEqual([true, true, true])
    expect(forearm.strength('R', 1)).toBeLessThan(1)
    expect(forearm.strength('R', 2)).toBeGreaterThan(forearm.strength('R', 1))
    expect(forearm.strength('L', 1)).toBe(1)
    expect(arm.shake('R')).toBeGreaterThan(0)
    expect(arm.shake('L')).toBe(0)
  })
})

describe('the shake of a hurt arm', () => {
  const turned = (asked: number, frames: number) => {
    const shake = createAimShake(THREE), last = new THREE.Quaternion(), rest = new THREE.Quaternion()
    let most = 0, fastest = 0
    const step = (to: number): void => {
      shake.step(1 / 60, to)
      const now = shake.now?.turn ?? rest
      most = Math.max(most, now.angleTo(rest))
      fastest = Math.max(fastest, now.angleTo(last))
      last.copy(now)
    }
    for (let i = 0; i < frames; i++) step(asked)
    const shaking = most
    for (let i = 0; i < 240; i++) step(0)
    return { shaking, fastest, isSteady: shake.now === null }
  }
  it('grows with the wound, comes and goes with no jump, and leaves the gun alone when there is none', () => {
    expect(turned(0, 120)).toEqual({ shaking: 0, fastest: 0, isSteady: true })
    const light = turned(0.6, 240), most = turned(1, 240)
    expect(light.shaking).toBeGreaterThan(0.01)
    expect(most.shaking).toBeGreaterThan(light.shaking)
    expect(most.shaking).toBeLessThan(0.08)
    expect(most.fastest).toBeLessThan(0.03)
    expect(most.isSteady).toBe(true)
  })
})
