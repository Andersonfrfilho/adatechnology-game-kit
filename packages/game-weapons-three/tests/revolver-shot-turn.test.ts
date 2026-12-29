import { DOUBLE_ACTION_SECONDS, WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { hasWeaponModel } from '../src/models'

/**
 * A shot of a revolver held by a body: its chambers are all alike, so a turn of one is only seen while it happens. The rule's double-action pull takes the cylinder round and the
 * hammer back before the shot, over long enough to be seen on a slow frame too; a hammer thumbed back only falls.
 */
const revolvers = WEAPONS.filter(({ category, id }) => category === 'revolver' && hasWeaponModel(id)).map(({ id }) => id)
/** A slow frame of the range, seconds. */
const SLOW_FRAME = 1 / 30
const SEEN_FRAMES = 3

const gunOf = (weapon: string) => {
  const gun = createBodyGuns().create({ THREE, weapon, side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })!.tool
  const { cylinder, hammer, chambers } = gun.parts
  const rest = hammer!.rotation.z
  const step = (dt: number, fired = 0, pulling?: number): { turn: number; hammer: number } => {
    gun.update(dt, { fired, reloading: false, ...(pulling === undefined ? {} : { pulling }) })
    return { turn: Math.abs(cylinder!.rotation.x), hammer: hammer!.rotation.z - rest }
  }
  return { gun, step, chamber: (2 * Math.PI) / chambers!.length }
}

describe('a shot of a revolver on a body', () => {
  it('has revolvers to check', () => expect(revolvers.length).toBeGreaterThanOrEqual(6))

  it.each(revolvers)('%s: the next chamber comes round and the hammer goes back over several slow frames of the pull, both done before the shot', (weapon) => {
    const { step, chamber } = gunOf(weapon)
    for (let shot = 1; shot <= 2; shot++) {
      const from = (shot - 1) * chamber
      const pull = Array.from({ length: Math.floor(DOUBLE_ACTION_SECONDS / SLOW_FRAME) }, (_, i) => step(SLOW_FRAME, 0, ((i + 1) * SLOW_FRAME) / DOUBLE_ACTION_SECONDS))
      expect(pull.filter(({ turn }) => turn > from + 0.01 && turn < from + chamber - 0.01).length).toBeGreaterThanOrEqual(SEEN_FRAMES)
      expect(pull.filter(({ hammer }) => hammer > 0.05).length).toBeGreaterThanOrEqual(SEEN_FRAMES)
      const late = step(0.001, 0, (DOUBLE_ACTION_SECONDS - 0.015) / DOUBLE_ACTION_SECONDS)
      expect(late.turn).toBeCloseTo(shot * chamber, 3)
      const fired = step(SLOW_FRAME, 1)
      expect(fired.turn).toBeCloseTo(shot * chamber, 3)
      expect(fired.hammer).toBeCloseTo(0, 3)
      for (let i = 0; i < 6; i++) expect(step(SLOW_FRAME).hammer).toBeCloseTo(0, 3)
    }
  })

  it.each(revolvers)('%s: the shot does not turn it after the fact', (weapon) => {
    const { step, chamber } = gunOf(weapon)
    const fired = step(SLOW_FRAME, 1)
    expect(fired.turn).toBeCloseTo(chamber, 3)
    expect(fired.hammer).toBeCloseTo(0, 3)
  })

  it.each(revolvers)('%s: cocked by the thumb, the chamber is already round and the hammer falls at once', (weapon) => {
    const { gun, step, chamber } = gunOf(weapon)
    expect(gun.act('cock')).toBe(true)
    const cocking = Array.from({ length: 90 }, () => step(1 / 60))
    expect(cocking.filter(({ turn }) => turn > 0.01 && turn < chamber - 0.01).length).toBeGreaterThanOrEqual(SEEN_FRAMES)
    expect(gun.cocked).toBe(true)
    step(1 / 60, 1)
    const after = step(1 / 60)
    expect(after.turn).toBeCloseTo(chamber, 3)
    expect(after.hammer).toBeCloseTo(0, 3)
  })
})
