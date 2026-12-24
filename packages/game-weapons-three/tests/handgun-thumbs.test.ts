import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { posedWith } from './support/thumb-on-gun'

/**
 * Both thumbs lie along the frame on the support side, the support one under the working one: asked for at one height, it went over it (in the air beside the slide) on half of the pistols, and
 * on one with a long tang the working thumb ended on the wrong side of the gun (2026-12-23).
 */
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const FRAME = 1 / 60
/** How far a thumb's tip may end from where it is to lie, metres. */
const OFF = { working: 0.045, support: 0.025 } as const
/** How high the knuckle at the base of the thumb may be from the bore, metres. */
const UNDER_THE_TANG = -0.022
const cases = [...Object.keys(HANDGUNS).map((id) => ({ id, side: 'R' as const })), { id: 'glock_17', side: 'L' as const }, { id: 'fn_five_seven', side: 'L' as const }]

describe('both thumbs on a handgun held in two hands', () => {
  it.each(cases)('$id in the $side hand', ({ id, side }) => {
    const { tool } = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!
    const { rig, step, posed } = posedWith(skeleton, { tool } as never, FRAME)
    for (let i = 0; i < 30; i++) step()
    const turn = tool.placed!.quaternion.clone().invert()
    const tipOf = (of: 'R' | 'L'): THREE.Vector3 => {
      const joint = skeleton.index.get(`thumbIP${of}`)! * 3
      return new THREE.Vector3(posed.end[joint]!, posed.end[joint + 1]!, posed.end[joint + 2]!).sub(tool.placed!.offset).applyQuaternion(turn)
    }
    const other = side === 'R' ? 'L' : 'R'
    // its base goes round the back of the grip under the tang: over a corner there it arched up beside the hammer (P226, 2026-12-24)
    const base = skeleton.index.get(`thumbCMC${side}`)! * 3
    expect(new THREE.Vector3(posed.end[base]!, posed.end[base + 1]!, posed.end[base + 2]!).sub(tool.placed!.offset).applyQuaternion(turn).y, 'the base of the working thumb').toBeLessThan(UNDER_THE_TANG)
    const working = tipOf(side), support = tipOf(other), away = side === 'R' ? -1 : 1
    const offOf = (of: 'R' | 'L'): number => rig.misses.find((miss) => miss.side === of && miss.digit === 'thumb' && !miss.hold)!.gap
    expect(working.z * away, 'the working thumb on the support side').toBeGreaterThan(0.015)
    expect(support.z * away, 'the support thumb on its own side').toBeGreaterThan(0.015)
    expect(support.y, 'the support thumb under the working one').toBeLessThan(working.y)
    expect(offOf(side), 'the working thumb').toBeLessThan(OFF.working)
    expect(offOf(other), 'the support thumb').toBeLessThan(OFF.support)
  })
})

/** How far the pad of the support thumb may be from the side of the gun it lies along, metres (half the thumb's thickness taken off). */
const OFF_THE_GRIP = 0.008
describe('the support thumb with the hand under the grip', () => {
  it.each(Object.keys(HANDGUNS))('%s: along the side of the grip, on it', (id) => {
    const { tool } = createBodyGuns().create({ THREE, weapon: id, side: 'R', hands: 2, holster: 'waist', pouch: 'waist', supportGrip: 'under' })!
    const { step, posed } = posedWith(skeleton, { tool } as never, FRAME)
    for (let i = 0; i < 30; i++) step()
    const turn = tool.placed!.quaternion.clone().invert()
    const inGun = (joint: string, of: Float64Array): THREE.Vector3 => new THREE.Vector3().fromArray(of, skeleton.index.get(joint)! * 3).sub(tool.placed!.offset).applyQuaternion(turn)
    const gun = tool.model.clone(true)
    gun.position.set(0, 0, 0)
    gun.quaternion.identity()
    gun.scale.setScalar(1)
    gun.updateMatrixWorld(true)
    const from = inGun('thumbIPL', posed.position as Float64Array), to = inGun('thumbIPL', posed.end as Float64Array)
    const middle = from.clone().lerp(to, 0.6)
    const hit = new THREE.Raycaster(middle, new THREE.Vector3(0, 0, 1)).intersectObject(gun, true)[0]
    const gap = hit ? hit.distance - (skeleton.measures.sections.hand.thumbBreadth * 0.94) / 2 : Infinity
    expect(gap).toBeLessThan(OFF_THE_GRIP)
  })
})
