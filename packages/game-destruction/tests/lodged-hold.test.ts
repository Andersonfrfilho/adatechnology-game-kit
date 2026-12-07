import { describe, expect, it } from 'vitest'

import { LODGED_RELEASE_SPEED, lodgedRelease } from '../src'
import type { DestructionEvent, LodgedHold, Quat, Vec3 } from '../src'

// An arrow in a brick wall: its point 5 cm into the brick whose middle is at (0, 1.5, 0.05), the wall's face at z = 0, the wall turned a quarter about y.
const HOLD: LodgedHold = { object: 'wall', part: 'wall_0', point: [0.02, 1.5, 0.05] }
const QUARTER: Quat = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
const BRICK: Vec3 = [0.23, 0.075, 0.11]
const base = { object: 'wall', time: 1 }

const chip = (center: Vec3, extra: Partial<Extract<DestructionEvent, { type: 'chip' }>> = {}): DestructionEvent => ({ ...base, type: 'chip', part: 'wall_0', center, size: BRICK, rotation: [0, 0, 0, 1], fragments: [], ...extra })

describe('a thing lodged in a part falls when the stuff that held it goes, and only then', () => {
  it('the brick it is in knocked out: it leaves away from where the brick went, at the release speed', () => {
    const velocity = lodgedRelease(HOLD, chip([0, 1.5, 0.05]))
    expect(velocity).not.toBeNull()
    expect(Math.hypot(...velocity!)).toBeCloseTo(LODGED_RELEASE_SPEED, 6)
    expect(velocity![0]).toBeGreaterThan(0)
  })

  it('a brick knocked out beside it leaves it in the wall', () => {
    expect(lodgedRelease(HOLD, chip([0.25, 1.5, 0.05]))).toBeNull()
  })

  it('the box of the unit is turned with the wall: a brick laid along z holds a point 10 cm off its middle along z, not along x', () => {
    const turned = { rotation: QUARTER }
    expect(lodgedRelease({ ...HOLD, point: [0, 1.5, 0.15] }, chip([0, 1.5, 0.05], turned))).not.toBeNull()
    expect(lodgedRelease({ ...HOLD, point: [0.1, 1.5, 0.05] }, chip([0, 1.5, 0.05], turned))).toBeNull()
  })

  it('a blast that knocks out many units lets it go when one of them is its brick', () => {
    const units = [{ center: [0.5, 1.5, 0.05] as Vec3, size: BRICK }, { center: [0, 1.5, 0.05] as Vec3, size: BRICK }]
    expect(lodgedRelease(HOLD, chip([0.25, 1.5, 0.05], { size: [0.73, 0.075, 0.11], units }))).not.toBeNull()
    expect(lodgedRelease(HOLD, chip([0.5, 1.5, 0.05], { units: [units[0]!] }))).toBeNull()
  })

  it('the wall cut through: what is past the cut goes, with it in it', () => {
    expect(lodgedRelease(HOLD, chip([0, 1.2, 0.05], { severed: { point: [0, 1.2, 0], normal: [0, 1, 0] } }))).not.toBeNull()
    expect(lodgedRelease(HOLD, chip([0, 1.8, 0.05], { severed: { point: [0, 1.8, 0], normal: [0, 1, 0] } }))).toBeNull()
  })

  it('a breach over it, the part broken, burnt away, fallen or come off: each lets it go', () => {
    const events: DestructionEvent[] = [
      { ...base, type: 'stage', part: 'wall_0', stage: 2, opening: { center: [0, 1.4, 0], radius: 0.4 } },
      { ...base, type: 'fracture', part: 'wall_0', style: 'shatter', fragments: [], point: [0, 1.5, 0] },
      { ...base, type: 'burnout', part: 'wall_0', point: [0, 1.5, 0] },
      { ...base, type: 'collapse', parts: ['wall_0', 'wall_1'], mass: 900 },
      { ...base, type: 'detach', joint: 'j0', parts: ['wall_0', 'slab'], by: 'break', groups: [['wall_0'], ['slab']] },
    ]
    for (const event of events) expect(lodgedRelease(HOLD, event), event.type).not.toBeNull()
  })

  it('what happens to another part or another object leaves it held', () => {
    expect(lodgedRelease(HOLD, { ...base, type: 'fracture', part: 'wall_1', style: 'shatter', fragments: [], point: [0, 1.5, 0] })).toBeNull()
    expect(lodgedRelease(HOLD, { ...chip([0, 1.5, 0.05]), object: 'other' })).toBeNull()
    expect(lodgedRelease(HOLD, { ...base, type: 'stage', part: 'wall_0', stage: 2, opening: { center: [2, 1.5, 0], radius: 0.4 } })).toBeNull()
  })
})
