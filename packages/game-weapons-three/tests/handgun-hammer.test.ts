import { skeleton as pure } from '@adatechnology/game-characters'
import { createCarrySockets, createHeldRig, createMannequin } from '@adatechnology/game-characters-three'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, handgunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'

/** The thumb of the support hand on the hammer, for every handgun with one to thumb and for both hands: it reaches the spur, the hammer goes with it, and the hand comes back. */
const FRAME = 1 / 60
/** How far the end of the thumb may be from where it lies on the spur, metres. */
const ON_SPUR = 0.006
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const hammered = Object.keys(HANDGUNS).filter((id) => handgunOf(id)!.hammer === 'exposed')
const cases = hammered.flatMap((id) => (['R', 'L'] as const).map((side) => ({ id, side })))

const held = (id: string, side: 'R' | 'L', supportGrip: 'wrap' | 'under' = 'wrap') => {
  const mannequin = createMannequin(skeleton, { THREE })
  const gun = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist', supportGrip })!
  const rig = createHeldRig(skeleton, mannequin, gun.tool, { sockets: createCarrySockets(THREE, mannequin) })
  const step = (fired = 0): void => {
    gun.tool.update(FRAME, { fired, reloading: false })
    const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, true)
    rig.apply(pose, posed, null, 0)
  }
  const hammer = gun.tool.parts.hammer!
  const down = hammer.rotation.z
  const play = (each?: () => void): void => {
    for (let i = 0; i < 180 && gun.tool.action; i++) {
      step()
      each?.()
    }
  }
  return { gun, rig, step, play, back: () => hammer.rotation.z - down }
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

  it.each(cases)('$id in the $side hand: cocks it and lets it down, the arm on the gun all the way', ({ id, side }) => {
    const { gun, rig, step, play, back } = held(id, side)
    const contract = handgunOf(id)!
    step()
    const other = side === 'R' ? 'L' : 'R'
    let farthest = 0
    const watch = (): void => { farthest = Math.max(farthest, rig.reach[other].positionError) }
    if (contract.ready === 'cocked') expect(gun.tool.act('cock')).toBe(false)
    else {
      expect(gun.tool.act('decock')).toBe(false)
      expect(gun.tool.act('cock')).toBe(true)
      let least = 0
      play(() => {
        watch()
        expect(back(), 'the hammer never comes back on its own').toBeGreaterThanOrEqual(least - 1e-6)
        least = back()
      })
    }
    expect(gun.tool.cocked).toBe(true)
    expect(back()).toBeGreaterThan(0.5)
    // one with a lever for it is lowered by the lever
    expect(gun.tool.act('decock')).toBe(!contract.decocker)
    let squeezed = 0
    play(() => {
      watch()
      squeezed = Math.max(squeezed, gun.tool.press)
    })
    if (!contract.decocker) {
      expect(gun.tool.cocked).toBe(false)
      expect(back()).toBeCloseTo(0, 5)
      expect(squeezed).toBeGreaterThan(0.9)
      expect(gun.tool.press).toBe(0)
    }
    expect(farthest).toBeLessThan(0.02)
  })

  it.each(hammered.filter((id) => id.includes('revolver') || id.startsWith('sw_') || id === 'colt_python' || id === 'taurus_82'))('%s: the chamber comes round with the thumb, and not again with the shot', (id) => {
    const { gun, step, play } = held(id, 'R')
    const cylinder = gun.tool.parts.cylinder!
    const turn = (2 * Math.PI) / gun.tool.parts.chambers!.length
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
