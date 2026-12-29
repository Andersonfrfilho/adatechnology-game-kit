import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const WHOLE = { armL: false, armR: false, legL: false, legR: false }
const standing = pure.undeadStancesOf(body)[0]!
const moved = (pose: pure.MixablePose, up: number): pure.MixablePose => {
  const out = pure.mixablePoseOf(body, { position: pose.position, orientation: pose.orientation, angles: pose.angles } as unknown as pure.PosedSkeleton)
  for (let k = 1; k < out.position.length; k += 3) out.position[k] = out.position[k]! + up
  return out
}

describe('a drawn body on the floor', () => {
  const liftOf = pure.createFloorContact(body)
  it('comes down when it hangs in the air and up when it is in the floor', () => {
    expect(liftOf(moved(standing, 0.08), WHOLE)).toBeCloseTo(-0.08, 2)
    expect(liftOf(moved(standing, -0.05), WHOLE)).toBeCloseTo(0.05, 2)
    expect(liftOf(standing, WHOLE)).toBeCloseTo(0, 2)
  })
  it('a leg that is off holds nothing up', () => {
    const lift = liftOf(standing, { ...WHOLE, legL: true, legR: true })
    // on the stumps of its thighs
    expect(lift).toBeLessThan(-0.3)
  })
})
