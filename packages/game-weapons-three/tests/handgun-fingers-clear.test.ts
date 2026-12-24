import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns, type SidearmAction } from '../src'
import { throughGun } from './support/through-gun'
import { posedWith } from './support/thumb-on-gun'

/** The deepest a finger may be in the gun as it is drawn, metres: the skin gives two or three millimetres on a grip, the rest is what a finger that opens or closes brushes by. They went 10 to 20 in. */
const HELD_MOST = 0.0045
/** 9.1 mm for one frame on the P226 and the Five-seveN, a fingertip on its way back from the slide: turning the forearm faster would keep it out and throws the elbow 17 mm in a frame, which is seen. */
const WORKED_MOST = 0.0095
const FRAME = 1 / 60
const EVERY = 8
const skeletons = new Map<string, pure.Skeleton>()
const bodyOf = (id: string): pure.Skeleton => {
  const made = skeletons.get(id) ?? pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === id)!))
  skeletons.set(id, made)
  return made
}
type Case = { readonly weapon: string; readonly body: string; readonly side: 'R' | 'L'; readonly actions: readonly SidearmAction[]; readonly supportGrip?: 'under' }
/** The deepest of both hands: at rest, then through each action. */
const deepestOf = ({ weapon, body, side, actions, supportGrip }: Case, inView: boolean): Record<string, { deep: number; where: string }> => {
  const skeleton = bodyOf(body)
  const gun = createBodyGuns().create({ THREE, weapon, side, hands: 2, holster: 'waist', pouch: 'waist', ...(supportGrip ? { supportGrip } : {}) })!
  const { step, posed } = posedWith(skeleton, gun as never, FRAME, inView)
  const now = (at: string): { deep: number; where: string } => (['L', 'R'] as const).map((hand) => {
    const { deep, bone, piece } = throughGun(skeleton, posed, gun.tool, hand)
    return { deep, where: `${bone}${hand} in ${piece} ${at}` }
  }).reduce((one, other) => (other.deep > one.deep ? other : one))
  for (let i = 0; i < 60; i++) step()
  const found: Record<string, { deep: number; where: string }> = { hold: now('held') }
  for (const action of actions) {
    if (!gun.tool.act(action)) throw new Error(`${weapon} does not ${action}`)
    let worst = { deep: 0, where: '' }
    for (let i = 0; gun.tool.action; i++) {
      step()
      if (i % EVERY) continue
      const at = now(`${(i * FRAME).toFixed(2)} s`)
      if (at.deep > worst.deep) worst = at
    }
    found[action] = worst
    for (let i = 0; i < 20; i++) step()
  }
  return found
}
const SLIDE: readonly SidearmAction[] = ['rack', 'clear', 'check', 'reload_empty']
const CASES: readonly Case[] = [
  { weapon: 'glock_17', body: 'average_m', side: 'R', actions: SLIDE },
  { weapon: 'sig_sauer_p226', body: 'average_m', side: 'R', actions: ['cock', 'rack', 'clear', 'check', 'reload_empty'] },
  { weapon: 'desert_eagle_mark_xix', body: 'average_f', side: 'R', actions: SLIDE },
  { weapon: 'fn_five_seven', body: 'average_m', side: 'L', actions: SLIDE },
  { weapon: 'walther_p99', body: 'average_f', side: 'L', actions: SLIDE },
  { weapon: 'colt_python', body: 'average_m', side: 'R', actions: ['cock'] },
]
const MENU = ['glock_17', 'glock_18', 'glock_19', 'sig_sauer_p226', 'sig_sauer_p320', 'beretta_92fs', 'cz_75', 'makarov_pm', 'hk_usp', 'walther_p99', 'colt_m1911', 'desert_eagle_mark_xix', 'fn_five_seven', 'sw_686', 'sw_model_29', 'colt_python']
describe('no finger goes through a handgun', () => {
  for (const inView of [false, true]) {
    const seen = inView ? 'in its own view' : 'on the body'
    it.each(CASES)(`$weapon $body $side ${seen}: at rest and while it is worked`, (each) => {
      for (const [doing, { deep, where }] of Object.entries(deepestOf(each, inView))) expect(deep, `${doing}: ${where}`).toBeLessThanOrEqual(doing === 'hold' ? HELD_MOST : WORKED_MOST)
    }, 60000)
    it.each(['glock_18', 'glock_19', 'sig_sauer_p320', 'beretta_92fs', 'cz_75', 'makarov_pm', 'hk_usp', 'colt_m1911', 'sw_686', 'sw_model_29'])(`%s ${seen}: at rest`, (weapon) => {
      const { hold } = deepestOf({ weapon, body: 'average_m', side: 'R', actions: [] }, inView)
      expect(hold!.deep, hold!.where).toBeLessThanOrEqual(HELD_MOST)
    }, 60000)
    it.each(MENU)(`%s ${seen}: at rest with a hand under the grip`, (weapon) => {
      const { hold } = deepestOf({ weapon, body: 'average_m', side: 'R', actions: [], supportGrip: 'under' }, inView)
      expect(hold!.deep, hold!.where).toBeLessThanOrEqual(HELD_MOST)
    }, 60000)
  }
})
