import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, handgunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, createBodyGuns } from '../src'
import { posedWith } from './support/thumb-on-gun'

/** The levers of every handgun against its contract: drawn if it has them, on the side it has them, reached and turned by the hand that holds the gun. */
const FRAME = 1 / 60
/** How far the end of the digit may be from its place on a lever, metres. */
const ON_LEVER = 0.009
/** The one that stays short: a lever by the trigger, on the left only. A left index folds back to it; no digit of the right hand gets there. The gun is disabled in the room. It may only shrink. */
const SHORT: Readonly<Record<string, number>> = { 'taurus_ts9 L': 0.022, 'taurus_ts9 R': 0.066 }
/** The frame in which the hand is on the lever and has not begun to turn it. */
const ON_IT = 17
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const all = Object.keys(HANDGUNS)
/** Seen from outside and from the body's own eyes: the gun is not held in the same place. */
const VIEWS = [false, true]
const levered = all.filter((id) => handgunOf(id)!.safety || handgunOf(id)!.decocker || handgunOf(id)!.selector)

describe('the levers of a handgun', () => {
  it.each(all)('%s: has the levers of its contract and no other, on their sides', (id) => {
    const contract = handgunOf(id)!
    const { root, parts } = buildWeaponModelById(THREE, id)!
    expect(Boolean(parts.safety), 'safety').toBe(contract.safety !== null)
    expect(contract.safe === null, 'the way to safe').toBe(contract.safety === null)
    expect(Boolean(parts.decocker), 'decocker').toBe(contract.decocker === 'lever' || contract.decocker === 'button')
    expect(Boolean(parts.selector), 'selector').toBe(contract.selector !== null)
    root.updateMatrixWorld(true)
    for (const [part, both] of [[parts.safety, contract.ambidextrous], [parts.decocker, false], [parts.selector, false]] as const) if (part) {
      const box = new THREE.Box3().setFromObject(part)
      expect(box.min.z, 'on the left').toBeLessThan(-0.01)
      expect(box.max.z > 0.01, 'on the right too').toBe(both)
    }
  })

  it.each(levered.flatMap((id) => (['R', 'L'] as const).flatMap((side) => VIEWS.map((inView) => ({ id, side, inView })))))('$id in the $side hand (own eyes: $inView): its digit reaches each lever and turns it', ({ id, side, inView }) => {
    const contract = handgunOf(id)!
    const gun = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!
    const { rig, step, thumbOff } = posedWith(skeleton, gun, FRAME, inView)
    for (let i = 0; i < 30; i++) step()
    // a safety on the frame is the shooting thumb's, the other hand on the gun or not
    const byThumb = contract.safety === 'frame' && (contract.ambidextrous || side === 'R') ? [{ digit: 'thumb', hold: 'safety', gap: rig.regrip('safety')!.gap }] : []
    const reached = [...rig.misses.filter(({ hold }) => hold && /^(safety|lower|selector)/.test(hold)), ...byThumb]
    if (process.env.LEVER_REPORT) console.log(id, side, reached.map(({ digit, hold, gap }) => `${digit} ${hold} ${(gap * 1000).toFixed(1)}`).join(' | '))
    expect(reached.length).toBeGreaterThan(0)
    for (const { hold, gap } of reached) expect(gap, hold).toBeLessThan(SHORT[`${id} ${side}`] ?? ON_LEVER)
    const { tool } = gun
    /** The action to its end; `hold`: the hand is on that lever as it starts to turn. */
    const play = (hold?: string): void => {
      for (let i = 1; i < 90 && tool.action; i++) {
        step()
        if (hold && tool.holds![hold as 'cock'] && i === ON_IT) {
          if (process.env.LEVER_REPORT) console.log('posed', id, side, inView, hold, (thumbOff(hold) * 1000).toFixed(1))
          expect(thumbOff(hold), `${hold}, the arm in it`).toBeLessThan(SHORT[`${id} ${side}`] ?? ON_LEVER)
        }
      }
    }
    const { safety, decocker, selector } = tool.parts
    if (safety && contract.safety) {
      const ready = safety.rotation.z
      expect(tool.act('safety_off')).toBe(false)
      if (contract.safesOnlyCocked && !tool.cocked) {
        expect(tool.act('safety_on'), 'over a hammer that is down').toBe(false)
        tool.act('cock')
        play()
      }
      expect(tool.act('safety_on')).toBe(true)
      play('safety')
      expect(tool.safe).toBe(true)
      expect(Math.sign(safety.rotation.z - ready)).toBe(contract.safe === 'up' ? 1 : -1)
      expect(tool.act('safety_off')).toBe(true)
      play()
      expect(safety.rotation.z).toBeCloseTo(ready, 6)
    }
    if (selector) {
      expect(tool.act('burst')).toBe(true)
      play('selector')
      expect(tool.burst).toBe(true)
      expect(tool.act('single_shots')).toBe(true)
      play()
      expect(tool.burst).toBe(false)
    }
    if (contract.decocker && contract.hammer === 'exposed') {
      const lever = decocker ?? safety!
      const ready = lever.rotation.z
      tool.act('cock')
      for (let i = 0; i < 90 && tool.action; i++) tool.update(FRAME, { fired: 0, reloading: false })
      expect(tool.cocked).toBe(true)
      expect(tool.act('decock')).toBe(true)
      expect(tool.action).toBe('lower')
      play('lower')
      expect(tool.cocked, 'the hammer is down').toBe(false)
      expect(lever.rotation.z, 'the lever is back').toBeCloseTo(ready, 6)
    }
  })
})
