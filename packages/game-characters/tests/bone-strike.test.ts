import { describe, expect, it } from 'vitest'

import { bulletWoundOf } from '../src/damage/bullet-wound'
import { boneStrikeOf, BONE_RADIUS } from '../src/damage/bone-strike'

const ROUNDS = {
  '9x19': { calibre: 0.009, energy: 480, grams: 7.45 },
  '45acp': { calibre: 0.0115, energy: 480, grams: 14.9 },
  '44mag': { calibre: 0.0109, energy: 1300, grams: 15.6 },
  '50ae': { calibre: 0.0127, energy: 2000, grams: 19.4 },
  '7_62x51': { calibre: 0.0078, energy: 3300, grams: 9.5 },
} as const
const grade = (id: keyof typeof ROUNDS, miss = 0) => boneStrikeOf({ bone: 'femur', miss, before: 0.06, round: ROUNDS[id] })?.grade ?? null

describe('a bullet that meets a long bone', () => {
  it('breaks it inside the limb with a service pistol, and drives it out with a magnum or a rifle', () => {
    expect([grade('9x19'), grade('45acp')]).toEqual(['broken', 'broken'])
    expect([grade('44mag'), grade('50ae'), grade('7_62x51')]).toEqual(['open', 'open', 'open'])
  })
  it('goes by the bone past its edge, and through its edge does less', () => {
    expect(grade('50ae', 0.03)).toBeNull()
    expect(grade('44mag', BONE_RADIUS.femur * 1.25)).toBe('broken')
  })
  it('has less left at the bone the more flesh it crossed', () => {
    const at = (before: number) => boneStrikeOf({ bone: 'femur', miss: 0, before, round: ROUNDS['9x19'] })!.energy
    expect(at(0)).toBeCloseTo(480, 6)
    expect(at(0.1)).toBeLessThan(at(0.05))
    // the same count of what is left as the wound's
    expect(480 - bulletWoundOf(ROUNDS['9x19'], 0.1).given).toBeCloseTo(at(0.1), 6)
  })
})
