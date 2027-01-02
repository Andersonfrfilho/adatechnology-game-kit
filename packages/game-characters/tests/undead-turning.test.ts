import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const lastOf = (id: string): pure.MixablePose => {
  const clip = pure.ground.groundAnimationsOf(body).find((one) => one.id === id)!
  const posed = pure.createPosedSkeleton(body)
  const pose = pure.createPose(body)
  pure.samplePose(pure.compileSequence(body, clip), clip.duration - 1e-6, pose)
  pure.poseSkeleton(body, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(body).volume, clip, clip.duration - 1e-6, posed)
  return pure.mixablePoseOf(body, posed)
}
/** The lowest of its skin, metres over the floor. */
const skinOf = (frame: pure.MixablePose): number => pure.ground.lowestOf(pure.ground.groundOf(body).volume, Object.assign(pure.createPosedSkeleton(body), { position: frame.position, orientation: frame.orientation }))
const heightOf = (frame: pure.MixablePose, name: string): number => frame.position[body.index.get(name)! * 3 + 1]!

describe('a person that died of a bite turns where it lies', () => {
  const back = pure.limpFaceUp(body, lastOf('knockout_back'))
  const { frames, duration } = pure.undeadTurningOf(body, back)

  it('starts and ends as it lay, on the floor all along', () => {
    expect(duration).toBe(8)
    for (const frame of [frames[0]!, frames.at(-1)!]) {
      for (let k = 0; k < frame.position.length; k++) expect(Math.abs(frame.position[k]! - back.position[k]!)).toBeLessThan(0.03)
    }
    for (const frame of frames) {
      expect(skinOf(frame)).toBeGreaterThan(-0.01)
      expect(skinOf(frame)).toBeLessThan(0.02)
    }
  })
  it('throws itself to one side and the other', () => {
    // the shoulders one over the other: to its left, the right one is up
    const over = frames.map((frame) => heightOf(frame, 'shoulderR') - heightOf(frame, 'shoulderL'))
    const sides: number[] = []
    for (const height of over) if (Math.abs(height) > 0.12 && Math.sign(height) !== sides.at(-1)) sides.push(Math.sign(height))
    expect(sides.length).toBeGreaterThanOrEqual(4)
    // rolled as far as it goes it is still on its trunk, not propped on an arm
    for (const frame of frames.slice(93, 160)) expect(Math.min(...['pelvis', 'thoracic', 'shoulderL', 'shoulderR', 'hipL', 'hipR'].map((name) => heightOf(frame, name)))).toBeLessThan(0.16)
    const step = Math.max(...frames.slice(1).map((frame, k) => Math.max(...['pelvis', 'thoracic', 'head'].map((name) => {
      const j = body.index.get(name)! * 3
      return Math.hypot(...[0, 1, 2].map((n) => frame.position[j + n]! - frames[k]!.position[j + n]!))
    }))))
    // a hard throw, not a jump: under 4 m/s
    expect(step).toBeLessThan(4 / 30)
  })
  it('lies still first, then bends off the floor on its head and its heels, and drops', () => {
    const chest = (seconds: number): number => heightOf(frames[Math.round(seconds * 30)]!, 'lumbar')
    expect(Math.abs(chest(1.4) - chest(1))).toBeLessThan(0.01)
    expect(chest(6.3)).toBeGreaterThan(chest(1.3) + 0.12)
    expect(chest(7.2)).toBeLessThan(chest(1.3) + 0.05)
  })
})

describe('one bitten in a limb sickens on its feet', () => {
  for (const site of ['shoulder', 'forearm', 'leg'] as const) {
    it(`holds its ${site}, and lets go of it at the end`, () => {
      for (const side of ['L', 'R'] as const) {
        const other = side === 'L' ? 'R' : 'L'
        const [a, b, share] = site === 'forearm' ? [`elbow${side}`, `wrist${side}`, 0.5] : site === 'leg' ? [`hip${side}`, `knee${side}`, 0.78] : ['neck', `shoulder${side}`, 0.7]
        const away = pure.sickPosesOf(body, site, side).map((angles) => {
          const posed = pure.createPosedSkeleton(body)
          pure.poseSkeleton(body, angles, posed, true)
          const at = (name: string, n: number): number => posed.position[body.index.get(name)! * 3 + n]!
          return Math.hypot(...[0, 1, 2].map((n) => at(`middleMCP${other}`, n) - at(a as string, n) - (at(b as string, n) - at(a as string, n)) * (share as number)))
        })
        expect(away[0]).toBeLessThan(0.14)
        expect(away[1]).toBeLessThan(0.14)
        expect(away[2]).toBeGreaterThan(0.2)
      }
    })
  }
})
