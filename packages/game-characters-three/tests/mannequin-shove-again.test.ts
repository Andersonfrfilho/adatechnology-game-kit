import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The same shove over and over: the body falls and lies another way each time, and `mannequin-shove-close.test.ts` sees one of them. On one lying the other palm was left up to 16 cm in the air as the
 * chest curled up under it (4 of these 7, before it followed the skin to the arm's end).
 */
const mm = (m: number): string => `${(m * 1000).toFixed(0)} mm`
/** How many times: the second one already failed. */
const LYING = 7
/** The farthest the other hand may be from the skin drawn in the frames after the contact, metres: as from near. */
const OTHER_AFTER = 0.12
/** The frames after the contact both palms are looked at. */
const PRESSED = 3

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

/** Runs to the contact of the shove thrown; false with none. */
const toContact = (landed: number): boolean => {
  bench.frames(110, () => bench.play.shoves.landed > landed)
  return bench.play.shoves.landed > landed
}
/** How far the other hand (L) is off the skin of a body in the room, the nearer of its middle knuckle and the last joint of that finger. */
const otherOff = (): number => Math.min(...['middleMCPL', 'middleDIPL'].map((joint) => bench.drawnGap(bench.avatar().mannequin.nodes.get(joint)!.getWorldPosition(new THREE.Vector3()).toArray())))

describe('the same shove again and again', () => {
  it('on a body lying, from its side: the other palm goes with the skin that gives way', async () => {
    const { play, frames } = bench
    const { node, phase, fell, beside, reset } = fellerOf(bench, 'average_f')
    const wrong: string[] = []
    for (let n = 0; n < LYING; n++) {
      reset()
      frames(900, () => phase() === null)
      await fell('shove')
      frames(300, () => phase() === 'lie')
      const axis = node('head').sub(node('pelvis')).setY(0).normalize()
      beside(0.7, node('head'), new THREE.Vector3(axis.z, 0, -axis.x))
      frames(3)
      const { landed } = play.shoves
      expect(play.shove()).toBe(true)
      const isOn = toContact(landed)
      let after = 0
      for (let i = 0; i < PRESSED; i++) {
        frames(1)
        after = Math.max(after, otherOff())
      }
      if (!isOn || after > OTHER_AFTER) wrong.push(`${n}: ${isOn ? `the other hand ${mm(after)} off` : 'MISSED'}`)
      frames(30)
    }
    expect(wrong).toEqual([])
  }, 600000)
})
