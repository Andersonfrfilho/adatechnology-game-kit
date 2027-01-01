import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'

const RATE = 60
const at = (id: number, seconds: number): Float64Array => {
  const out = new Float64Array(6)
  pure.undeadBalanceAt(id, seconds, out)
  return out
}
/** The eighth of a turn each fall of the trunk of `id` goes to, in `seconds`. */
const fallsOf = (id: number, seconds: number): number[] => {
  const ways: number[] = []
  let [far, way] = [0, 0]
  for (let k = 0; k < seconds * RATE; k++) {
    const [aside, ahead] = at(id, k / RATE) as unknown as [number, number]
    const now = Math.hypot(aside, ahead)
    if (now > far) [far, way] = [now, (Math.round(Math.atan2(aside / 28, ahead / (ahead > 0 ? 18 : 28)) / (Math.PI / 4)) + 8) % 8]
    if (now < 1) {
      if (far > 8) ways.push(way)
      far = 0
    }
  }
  return ways
}

describe('the balance of a dead body that runs', () => {
  it('is lost to all eight sides, never twice running to the same, each body at its own moments', () => {
    const ways = fallsOf(5, 120)
    expect(new Set(ways).size).toBe(8)
    expect(ways.length).toBeGreaterThan(70)
    ways.slice(1).forEach((way, n) => expect(way).not.toBe(ways[n]))
    expect(fallsOf(6, 12)).not.toEqual(fallsOf(5, 12))
  })

  it('is held a moment between two falls, and goes without a jump', () => {
    let [steady, leap] = [0, 0]
    for (let k = 1; k < 60 * RATE; k++) {
      const [now, was] = [at(9, k / RATE), at(9, (k - 1) / RATE)]
      if (Math.hypot(now[0]!, now[1]!) < 3) steady++
      leap = Math.max(leap, Math.hypot(now[0]! - was[0]!, now[1]! - was[1]!))
    }
    expect(steady / (60 * RATE)).toBeGreaterThan(0.15)
    expect(steady / (60 * RATE)).toBeLessThan(0.6)
    expect(leap).toBeLessThan(4)
  })

  it.each([[1.76, 'male'], [1.5, 'female'], [1.95, 'male']] as const)('takes the chest one way and the hips the other, no bone longer and the feet where they were: %s m', (stature, sex) => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1 }))
    const run = pure.compileSequence(body, pure.DEMO_SEQUENCES.find(({ id }) => id === 'undead_run')!)
    const [angles, posed] = [pure.createPose(body), pure.createPosedSkeleton(body)]
    for (let k = 0; k < 12; k++) {
      pure.samplePose(run, (k / 12) * run.sequence.duration, angles)
      pure.poseSkeleton(body, angles, posed, pure.standOf(run.sequence))
      for (let way = 0; way < 8; way++) {
        const frame = pure.mixablePoseOf(body, posed)
        const before = Float64Array.from(frame.position)
        const [aside, ahead] = [28 * Math.sin((way * Math.PI) / 4), 18 * Math.cos((way * Math.PI) / 4)]
        pure.tipBalance(body, frame, [aside, ahead, aside, ahead, aside, ahead])
        const gone = (joint: string, c: number): number => frame.position[body.index.get(joint)! * 3 + c]! - before[body.index.get(joint)! * 3 + c]!
        for (const [c, asked] of [[0, aside], [2, ahead]] as const) if (Math.abs(asked) > 1) {
          expect(Math.sign(gone('neck', c) - gone('pelvis', c))).toBe(Math.sign(asked))
          expect(Math.sign(gone('pelvis', c))).toBe(-Math.sign(asked))
        }
        for (const foot of ['ankleL', 'ankleR', 'toesL', 'toesR']) for (let c = 0; c < 3; c++) expect(gone(foot, c), foot).toBeCloseTo(0, 5)
        for (let joint = 1; joint < body.count; joint++) {
          const parent = body.parent[joint]!
          const long = (p: ArrayLike<number>): number => Math.hypot(...[0, 1, 2].map((c) => p[joint * 3 + c]! - p[parent * 3 + c]!))
          // (a leg at its longest lets its foot go by less than a centimetre)
          expect(Math.abs(long(frame.position) - long(before)), `${joint}`).toBeLessThan(0.03)
        }
      }
    }
  })
})
