import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'
import { WALL_LIMBS, depthInWall } from '../src/skeleton/wall-clearance'

const RATE = 60
const bodyOf = (stature: number, sex: 'male' | 'female', build = 1): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build }))
const BODIES = [['a man', bodyOf(1.76, 'male')], ['a small woman', bodyOf(1.5, 'female')], ['a tall man', bodyOf(1.95, 'male')], ['a stout man', bodyOf(1.76, 'male', 1.45)]] as const
const JOINTS = ['head', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'elbowL', 'elbowR', 'wristL', 'wristR'] as const
const placeOf = (body: pure.Skeleton, frame: pure.MixablePose, joint: string): readonly number[] => [0, 1, 2].map((c) => frame.position[body.index.get(joint)! * 3 + c]!)
/** The fastest any joint goes from one frame to the next, the last to the first too in a cycle, m/s. */
const fastestOf = (body: pure.Skeleton, frames: readonly pure.MixablePose[]): number =>
  Math.max(...frames.slice(1).flatMap((frame, k) => JOINTS.map((joint) => Math.hypot(...placeOf(body, frame, joint).map((v, c) => v - placeOf(body, frames[k]!, joint)[c]!)) * RATE)))
const FREE = { armL: false, armR: false, legL: false, legR: false }

describe.each(BODIES)('%s of the dead', (_, body) => {
  it.each(['crushed', 'reaches', 'scrambles'] as const)('on the pile at a wall, %s: it goes round without a jump, and nothing of it is in the floor', (climb) => {
    for (const isMirrored of [false, true]) {
      const { frames } = pure.undeadClimbOf(body, climb, RATE, isMirrored)
      expect(fastestOf(body, frames)).toBeLessThan(7)
      for (const joint of JOINTS) placeOf(body, frames[0]!, joint).forEach((v, c) => expect(Math.abs(v - placeOf(body, frames.at(-1)!, joint)[c]!), joint).toBeLessThan(0.03))
      const contact = pure.createFloorContact(body)
      for (const frame of frames) expect(contact(frame, FREE)).toBeLessThan(0.004)
    }
  })

  it('under the others it is no higher than what they step onto, and on top it gets its hands over its head', () => {
    const highest = (climb: pure.UndeadClimb, joint: string): number => Math.max(...pure.undeadClimbOf(body, climb, RATE).frames.map((frame) => placeOf(body, frame, joint)[1]!))
    expect(highest('crushed', 'thoracic')).toBeLessThan(0.7 * highest('reaches', 'thoracic'))
    expect(highest('reaches', 'wristL')).toBeGreaterThan(highest('reaches', 'head'))
    expect(highest('reaches', 'wristR')).toBeGreaterThan(highest('reaches', 'head'))
  })

  it('that hauls itself up a wall keeps its hands on the top of it, and its feet off the floor it left', () => {
    for (const isMirrored of [false, true]) {
      const { frames, duration } = pure.undeadClimbOf(body, 'hauls', RATE, isMirrored)
      expect(duration).toBeCloseTo((pure.UNDEAD_HAUL.from - pure.UNDEAD_HAUL.to) / pure.UNDEAD_HAUL.pace)
      frames.forEach((frame, k) => {
        const top = pure.UNDEAD_HAUL.from - pure.UNDEAD_HAUL.pace * Math.min(duration, k / RATE)
        for (const wrist of ['wristL', 'wristR']) expect(Math.abs(placeOf(body, frame, wrist)[1]! - top), `${wrist} ${k}`).toBeLessThan(0.05)
        // the hand lies on it, and nothing of a limb is in the wall
        for (const tip of ['middleDIPL', 'middleDIPR']) {
          expect(placeOf(body, frame, tip)[1]! - top, `${tip} ${k}`).toBeGreaterThan(0.01)
          expect(placeOf(body, frame, tip)[1]! - top, `${tip} ${k}`).toBeLessThan(0.035)
        }
        const wall = { along: -pure.UNDEAD_HAUL.before, half: 0.1, height: top }
        for (const side of ['L', 'R']) for (const [from, to, atFrom, atTo] of WALL_LIMBS.flat()) for (let n = 0; n <= 10; n++) {
          const [a, b, share] = [placeOf(body, frame, from + side), placeOf(body, frame, to + side), n / 10]
          const at = (c: number): number => a[c]! + (b[c]! - a[c]!) * share
          expect(depthInWall(at(1), at(2), atFrom + (atTo - atFrom) * share, wall), `${from}${side} ${k}`).toBeLessThan(0.015)
        }
      })
      expect(fastestOf(body, frames)).toBeLessThan(4)
    }
  })

  it('that brakes: no joint jumps, and the feet it digs in stay where they are', () => {
    for (const isMirrored of [false, true]) {
      const { frames } = pure.undeadBrakeOf(body, RATE, isMirrored)
      const along = (k: number): number => pure.undeadBrakeAt(k / RATE)
      const world = (k: number, joint: string): number => placeOf(body, frames[k]!, joint)[2]! + along(k)
      for (let k = Math.round(0.68 * RATE); k < frames.length; k++) for (const joint of ['ankleL', 'ankleR']) expect(Math.abs(world(k, joint) - world(k - 1, joint)), `${joint} ${k}`).toBeLessThan(0.03)
      expect(fastestOf(body, frames)).toBeLessThan(14)
      const isLeftAhead = placeOf(body, frames[0]!, 'ankleL')[2]! > placeOf(body, frames[0]!, 'ankleR')[2]!
      expect(isLeftAhead).toBe(isMirrored)
    }
  })

  it('on the pile and as it brakes, its feet are on the floor and no ankle hangs on its end', () => {
    const low = (frames: readonly pure.MixablePose[], joint: string): number => Math.min(...frames.map((frame) => placeOf(body, frame, joint)[1]!))
    const rest = placeOf(body, pure.undeadClimbOf(body, 'reaches', RATE).frames[0]!, 'toesL')[1]!
    for (const [name, { frames }] of [...(['crushed', 'reaches', 'scrambles'] as const).map((climb) => [climb, pure.undeadClimbOf(body, climb, RATE)] as const), ['brakes', pure.undeadBrakeOf(body, RATE)] as const]) {
      for (const side of ['L', 'R'] as const) {
        const ends = frames.filter((frame) => frame.angles[pure.poseSlot(body, `ankle${side}`, 'dorsiflexion')]! > 19.5)
        expect(ends.length, `${name} ${side}`).toBe(0)
        // the one laid on its back has the joint of its toes over them
        expect(low(frames, `toes${side}`) - rest, `${name} ${side}`).toBeLessThan(name === 'crushed' && side === 'R' ? 0.06 : 0.015)
      }
    }
  })

  it('that runs sets its toes down and keeps them on the floor as the foot carries it', () => {
    for (const run of pure.UNDEAD_RUNS) {
      const compiled = pure.compileSequence(body, pure.DEMO_SEQUENCES.find((s) => s.id === run.id)!)
      const [pose, posed] = [pure.createPose(body), pure.createPosedSkeleton(body)]
      const rest = body.measures.hipHeight * 0.03
      let [down, hangs] = [0, 0]
      for (let k = 0; k < RATE; k++) {
        pure.samplePose(compiled, (k / RATE) * compiled.sequence.duration, pose)
        pure.poseSkeleton(body, pose, posed, pure.standOf(compiled.sequence))
        const toes = ['toesL', 'toesR'].map((joint) => posed.position[body.index.get(joint)! * 3 + 1]!)
        if (Math.min(...toes) < rest) down++
        if (Math.max(...['L', 'R'].map((side) => pose[pure.poseSlot(body, `ankle${side}`, 'dorsiflexion')]!)) > 19.5) hangs++
      }
      expect(down / RATE, run.id).toBeGreaterThan(0.35)
      expect(hangs / RATE, run.id).toBeLessThan(0.15)
    }
  })
})
