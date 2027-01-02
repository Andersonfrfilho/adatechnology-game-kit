import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, WEAPONS, handgunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { HAMMERS } from '../src/fx/sidearm-hammer'
import { posedWith } from './support/thumb-on-gun'

/** The thumb of the support hand on the hammer, for every handgun with one to thumb and for both hands: it reaches the spur, the hammer goes with it, and the hand comes back. */
const FRAME = 1 / 60
/** How far the end of the thumb may be from where it lies on the spur, metres. */
const ON_SPUR = 0.006
/** And with the arm and the wrist in it. */
const ON_SPUR_POSED = 0.008
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const hammered = Object.keys(HANDGUNS).filter((id) => handgunOf(id)!.hammer === 'exposed')
const cases = hammered.flatMap((id) => (['R', 'L'] as const).map((side) => ({ id, side })))

const held = (id: string, side: 'R' | 'L', supportGrip: 'wrap' | 'under' = 'wrap', inView = false) => {
  const gun = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist', supportGrip })!
  const { rig, step, thumbOff } = posedWith(skeleton, gun, FRAME, inView)
  const hammer = gun.tool.parts.hammer!
  const down = hammer.rotation.z
  const play = (each?: () => void): void => {
    for (let i = 0; i < 180 && gun.tool.action; i++) {
      step()
      each?.()
    }
  }
  return { gun, rig, step, play, thumbOff, back: () => hammer.rotation.z - down }
}

describe('the thumb on the hammer', () => {
  it('has hammers to check', () => expect(hammered.length).toBeGreaterThan(15))

  it.each(cases)('$id in the $side hand: reaches the spur, down and drawn back', ({ id, side }) => {
    const { rig } = held(id, side)
    const thumbs = rig.misses.filter(({ hold }) => hold === 'cock' || hold === 'cocked')
    if (process.env.THUMB_REPORT) console.log(id, side, thumbs.map(({ hold, gap }) => `${hold} ${(gap * 1000).toFixed(1)}`).join(' '))
    expect(thumbs).toHaveLength(2)
    for (const { gap, hold } of thumbs) expect(gap, hold).toBeLessThan(ON_SPUR)
  })

  it.each(cases.flatMap((entry) => [false, true].map((inView) => ({ ...entry, inView }))))('$id in the $side hand (own eyes: $inView): cocks it and lets it down, the arm on the gun all the way', ({ id, side, inView }) => {
    const { gun, rig, step, play, back, thumbOff } = held(id, side, 'wrap', inView)
    const contract = handgunOf(id)!
    step()
    const other = side === 'R' ? 'L' : 'R'
    let farthest = 0
    let frames = 0
    /** While the thumb is on the hammer; on its way there and back the hand may trail. */
    const watch = (): void => {
      frames += 1
      const time = frames * FRAME, { on, let: gone } = HAMMERS[gun.tool.action === 'decock' ? 'decock' : 'cock']
      if (time > on && time < gone) farthest = Math.max(farthest, rig.reach[other].positionError)
    }
    if (contract.ready === 'cocked') expect(gun.tool.act('cock')).toBe(false)
    else {
      expect(gun.tool.act('decock')).toBe(false)
      expect(gun.tool.act('cock')).toBe(true)
      let least = 0
      let frame = 0
      play(() => {
        watch()
        frame += 1
        if (frame === 19) {
          if (process.env.THUMB_REPORT) console.log('posed', id, side, inView, (thumbOff('cock') * 1000).toFixed(1))
          expect(thumbOff('cock'), 'the thumb on the spur, the arm in it').toBeLessThan(ON_SPUR_POSED)
        }
        expect(back(), 'the hammer never comes back on its own').toBeGreaterThanOrEqual(least - 1e-6)
        least = back()
      })
    }
    expect(gun.tool.cocked).toBe(true)
    expect(back()).toBeGreaterThan(0.5)
    // one with a lever for it is lowered by the lever
    expect(gun.tool.act('decock')).toBe(true)
    expect(gun.tool.action).toBe(contract.decocker ? 'lower' : 'decock')
    let squeezed = 0
    frames = 0
    play(() => {
      watch()
      squeezed = Math.max(squeezed, gun.tool.press)
    })
    expect(gun.tool.cocked).toBe(false)
    expect(back()).toBeCloseTo(0, 5)
    if (!contract.decocker) expect(squeezed).toBeGreaterThan(0.9)
    expect(gun.tool.press).toBe(0)
    expect(farthest).toBeLessThan(0.008)
  })

  it.each(hammered.filter((id) => WEAPONS.find((def) => def.id === id)!.category === 'revolver'))('%s: the chamber comes round with the thumb, and not again with the shot', (id) => {
    const { gun, step, play } = held(id, 'R')
    const cylinder = gun.tool.parts.cylinder!
    // seen from behind, a turn about +x goes clockwise
    const way = handgunOf(id)!.cylinder!.turns === 'clockwise' ? 1 : -1
    const turn = (way * 2 * Math.PI) / gun.tool.parts.chambers!.length
    step()
    const start = cylinder.rotation.x
    gun.tool.act('cock')
    play()
    expect(cylinder.rotation.x - start).toBeCloseTo(turn, 5)
    step(1)
    for (let i = 0; i < 30; i++) step()
    expect(cylinder.rotation.x - start).toBeCloseTo(turn, 5)
    expect(gun.tool.cocked).toBe(false)
    step(1)
    for (let i = 0; i < 30; i++) step()
    expect(cylinder.rotation.x - start).toBeCloseTo(2 * turn, 5)
  })
})
