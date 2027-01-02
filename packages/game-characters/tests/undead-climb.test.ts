import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'
import { limitsOf } from '../src/skeleton/pose-mix'
import { WALL_LIMBS, depthInWall } from '../src/skeleton/wall-clearance'

const RATE = 60
const bodyOf = (stature: number, sex: 'male' | 'female', build = 1): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build }))
const BODIES = [['a man', bodyOf(1.76, 'male')], ['a small woman', bodyOf(1.5, 'female')], ['a tall man', bodyOf(1.95, 'male')], ['a stout man', bodyOf(1.76, 'male', 1.45)]] as const
const JOINTS = ['head', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'elbowL', 'elbowR', 'wristL', 'wristR'] as const
const placeOf = (body: pure.Skeleton, frame: pure.MixablePose, joint: string): readonly number[] => [0, 1, 2].map((c) => frame.position[body.index.get(joint)! * 3 + c]!)
/** The fastest any joint goes from one frame to the next, the last to the first too in a cycle, m/s. */
const fastestOf = (body: pure.Skeleton, frames: readonly pure.MixablePose[]): number =>
  Math.max(...frames.slice(1).flatMap((frame, k) => JOINTS.map((joint) => Math.hypot(...placeOf(body, frame, joint).map((v, c) => v - placeOf(body, frames[k]!, joint)[c]!)) * RATE)))
const { from: HIGH, to: CHEST_OVER, pace: PACE, grips: GRIPS, before: HANGS } = pure.UNDEAD_HAUL
type Wall = { readonly along: number; readonly half: number; readonly height: number }
/** How deep in the wall the deepest of its limbs is (m). */
const depthOf = (body: pure.Skeleton, frame: pure.MixablePose, wall: Wall): number => {
  let deepest = 0
  for (const side of ['L', 'R']) for (const [from, to, atFrom, atTo] of WALL_LIMBS.flat()) {
    const [a, b] = [placeOf(body, frame, from + side), placeOf(body, frame, to + side)]
    for (let share = 0; share <= 1; share += 0.1) deepest = Math.max(deepest, depthInWall(a[1]! + (b[1]! - a[1]!) * share, a[2]! + (b[2]! - a[2]!) * share, atFrom + (atTo - atFrom) * share, wall))
  }
  return deepest
}
/** How much farther than it hangs a body in `pose` is from a wall it does not touch (m). */
const offWall = (body: pure.Skeleton, pose: pure.MixablePose): number => {
  let off = 0
  while (depthOf(body, pose, { along: -HANGS - off, half: pure.WALL_HALF, height: 9 }) > 0.004) off += 0.01
  return off
}
const APPROACHES = 2.6
type Changed = { readonly seconds: number; readonly frame: pure.MixablePose; readonly wall: Wall; /** Its place in the world. */ readonly y: number; readonly z: number }
/** The frames of a body that goes over from `was` to what `at` gives, at a wall. */
const changeOf = (body: pure.Skeleton, was: pure.MixablePose, hands: 'take' | 'leave' | 'over', at: (seconds: number) => { readonly next: pure.MixablePose; readonly along: number; readonly height: number; readonly y: number }): readonly Changed[] => {
  const mixed = pure.createMixablePose(body)
  return Array.from({ length: Math.floor(pure.UNDEAD_FOLLOW_SECONDS * RATE) }, (_, k) => {
    const seconds = (k + 1) / RATE
    const { next, along, height, y } = at(seconds)
    const wall = { along, height, half: pure.WALL_HALF }
    pure.undeadFollow(body, was, next, seconds, mixed, { ...wall, hands, since: k > 0 ? 1 / RATE : undefined })
    return { seconds, frame: { position: mixed.position.slice(), orientation: mixed.orientation.slice(), angles: mixed.angles.slice(), low: mixed.low }, wall, y, z: along }
  })
}
/** It takes hold of the top from a frame of the pile, as the crowd has it: to the wall, its hands first, then up. */
const takesHold = (body: pure.Skeleton, was: pure.MixablePose): readonly Changed[] => {
  const { frames, duration } = pure.undeadClimbOf(body, 'hauls', RATE)
  const off = offWall(body, was)
  return changeOf(body, was, 'take', (seconds) => {
    const pulls = Math.min(duration, Math.max(0, seconds - GRIPS))
    return { next: frames[Math.min(frames.length - 1, Math.round(pulls * RATE))]!, along: -HANGS - Math.max(0, off - APPROACHES * seconds), height: HIGH - PACE * pulls, y: PACE * pulls }
  })
}
const stoodOn = (body: pure.Skeleton): pure.MixablePose => pure.undeadStancesOf(body)[0]!
/** It goes over the wall from `was`, one way or the other, from as far into it as the crowd starts it. */
const goesOver = (body: pure.Skeleton, was: pure.MixablePose, hands: 'leave' | 'over', n: number): readonly Changed[] => {
  const way = pure.OVER_WALL_WAYS[n]!
  const { frames } = pure.overWallFramesOf(body, stoodOn(body), stoodOn(body), 101, n)
  const [starts, off] = [[0.5, 0.3][n]!, hands === 'leave' ? 0 : offWall(body, was)]
  return changeOf(body, was, hands, (since) => {
    const seconds = starts + since * 1.2
    const lift = pure.overWallLiftAt(seconds, CHEST_OVER, n)
    return { next: frames[Math.min(100, Math.round((seconds / way.seconds) * 100))]!, along: way.alongAt(seconds) - (HANGS + way.alongAt(starts)) * Math.exp(-7 * since) - Math.max(0, off - APPROACHES * since), height: CHEST_OVER - lift, y: lift }
  })
}
/** Whether that hand holds on to the top: the wrist over the edge, at the height it keeps. */
const isHeld = (body: pure.Skeleton, { frame, wall }: Changed, wrist: string): boolean => {
  const [, y, z] = placeOf(body, frame, wrist)
  return Math.abs(y! - wall.height - 0.045) < 0.01 && Math.abs(z! + wall.along + wall.half + 0.02) < 0.02
}
const MIRRORED = [false, true] as const
const FREE = { armL: false, armR: false, legL: false, legR: false }

describe.each(BODIES)('%s of the dead', (_, body) => {
  it.each(['crushed', 'reaches', 'scrambles', 'clings', 'clutches', 'clambers'] as const)('on the pile at a wall, %s: it goes round without a jump, and nothing of it is in the floor', (climb) => {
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

  it('pressed among the others of a tower it leans on those before it, its fists shut, no two of its limbs alike', () => {
    for (const climb of ['clings', 'clutches', 'clambers'] as const) {
      for (const frame of pure.undeadClimbOf(body, climb, RATE).frames) {
        expect(placeOf(body, frame, 'head')[2]! - placeOf(body, frame, 'pelvis')[2]!, climb).toBeGreaterThan(0.2)
        for (const side of ['L', 'R']) expect(frame.angles[pure.poseSlot(body, `indexPIP${side}`, 'flexion')]!, climb).toBeGreaterThan(40)
      }
    }
    const held = (['clings', 'clutches'] as const).flatMap((climb) => pure.undeadClimbOf(body, climb, RATE).frames)
    for (const frame of held) expect(Math.abs(placeOf(body, frame, 'wristL')[1]! - placeOf(body, frame, 'wristR')[1]!)).toBeGreaterThan(0.05)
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
        const wall = { along: -pure.UNDEAD_HAUL.before, half: pure.WALL_HALF, height: top }
        expect(depthOf(body, frame, wall), `${k}`).toBeLessThan(0.015)
      })
      expect(fastestOf(body, frames)).toBeLessThan(4)
    }
  })

  it.each(['reaches', 'scrambles'] as const)('goes from %s to the top of the wall by the face of it: no limb cuts the corner, and one hand is there before the other', (climb) => {
    for (const isMirrored of MIRRORED) {
      const { frames } = pure.undeadClimbOf(body, climb, RATE, isMirrored)
      for (let quarter = 0; quarter < 4; quarter++) {
        const changed = takesHold(body, frames[Math.floor((quarter * frames.length) / 4)]!)
        for (const one of changed) expect(depthOf(body, one.frame, one.wall), `${quarter} at ${one.seconds.toFixed(2)} s`).toBeLessThan(0.015)
        const [left, right] = ['wristL', 'wristR'].map((wrist) => changed.find((one) => isHeld(body, one, wrist))!.seconds)
        expect(Math.max(left!, right!)).toBeLessThan(GRIPS)
        expect(Math.abs(left! - right!), `${quarter}: seconds apart`).toBeGreaterThan(0.065)
        expect(Math.abs(left! - right!), `${quarter}: seconds apart`).toBeLessThan(0.125)
      }
    }
  })

  it.each([0, 1])('goes over the wall with no limb in it, whatever it comes from: way %i', (n) => {
    for (const isMirrored of MIRRORED) {
      const froms = { leave: [pure.undeadClimbOf(body, 'hauls', RATE, isMirrored).frames.at(-1)!], over: [pure.undeadClimbOf(body, 'scrambles', RATE, isMirrored).frames[10]!, stoodOn(body)] } as const
      for (const hands of ['leave', 'over'] as const) froms[hands].forEach((was, k) => {
        for (const one of goesOver(body, was, hands, n)) expect(depthOf(body, one.frame, one.wall), `${hands} ${k} at ${one.seconds.toFixed(2)} s`).toBeLessThan(0.0151)
      })
    }
  })

  it('holds on to the top until its chest is over it', () => {
    for (const isMirrored of MIRRORED) for (const n of [0, 1]) {
      const was = pure.undeadClimbOf(body, 'hauls', RATE, isMirrored).frames.at(-1)!
      const changed = goesOver(body, was, 'leave', n)
      for (let k = 1; k < changed.length; k++) for (const joint of JOINTS) {
        const [from, to] = [changed[k - 1]!, changed[k]!]
        const [a, b] = [placeOf(body, from.frame, joint), placeOf(body, to.frame, joint)]
        expect(Math.hypot(b[0]! - a[0]!, b[1]! + to.y - a[1]! - from.y, b[2]! + to.z - a[2]! - from.z) * RATE, `${joint} m/s at ${to.seconds.toFixed(2)} s`).toBeLessThan(11)
      }
      for (const one of changed) for (const side of ['L', 'R']) {
        // (the hand goes ahead only as its shoulder gets to the wall)
        if (placeOf(body, one.frame, `shoulder${side}`)[2]! + one.wall.along > -0.28 || one.seconds > 0.5) continue
        const [x, , z] = placeOf(body, one.frame, `wrist${side}`)
        const [fromX] = placeOf(body, was, `wrist${side}`)
        expect(Math.hypot(x! - fromX!, z! + one.wall.along + one.wall.half + 0.02), `${side} at ${one.seconds.toFixed(2)} s`).toBeLessThan(0.02)
      }
    }
  })

  it('with its weight on its hands neither of them slides on the top', () => {
    for (const isMirrored of MIRRORED) {
      const { frames } = pure.undeadClimbOf(body, 'hauls', RATE, isMirrored)
      for (const wrist of ['wristL', 'wristR']) {
        const [x, , z] = placeOf(body, frames[0]!, wrist)
        frames.forEach((frame, k) => expect(Math.hypot(placeOf(body, frame, wrist)[0]! - x!, placeOf(body, frame, wrist)[2]! - z!), `${wrist} ${k}`).toBeLessThan(0.02))
      }
    }
  })

  it('goes up the wall with a foot on the face of it, that stays where it is, and one elbow pulls before the other', () => {
    for (const isMirrored of MIRRORED) {
      const { frames } = pure.undeadClimbOf(body, 'hauls', RATE, isMirrored)
      // the sole of the toes to the face, and the height up the wall
      const gap = (k: number, side: string): number => HANGS - pure.WALL_HALF - 0.034 - placeOf(body, frames[k]!, `toes${side}`)[2]!
      const up = (k: number, side: string): number => placeOf(body, frames[k]!, `toes${side}`)[1]! + (PACE * k) / RATE
      // (in the first tenth of a second the foot is still on its way to the face)
      for (let k = RATE / 10 + 1; k < frames.length - 1; k++) {
        const stays = ['L', 'R'].filter((side) => gap(k, side) < 0.01 && Math.abs(up(k, side) - up(k - 1, side)) < 0.004)
        expect(stays.length, `frame ${k}`).toBeGreaterThan(0)
      }
      const most = ['L', 'R'].map((side) => {
        const bends = frames.map((frame) => frame.angles[pure.poseSlot(body, `elbow${side}`, 'flexion')]!)
        return bends.indexOf(Math.max(...bends))
      })
      expect(most[0], 'the frames in which the elbows are bent the most').not.toBe(most[1])
    }
  })

  it('at a wall its bones keep their length and its joints their range', () => {
    const { min, max } = limitsOf(body)
    const was = pure.undeadClimbOf(body, 'scrambles', RATE).frames[0]!
    const hauls = pure.undeadClimbOf(body, 'hauls', RATE).frames
    const bones = [['shoulder', 'elbow'], ['elbow', 'wrist'], ['hip', 'knee'], ['knee', 'ankle']].flatMap(([from, to]) => ['L', 'R'].map((side) => [from + side, to + side] as const))
    const stood = stoodOn(body)
    const longOf = (frame: pure.MixablePose, from: string, to: string): number => Math.hypot(...placeOf(body, frame, from).map((v, c) => v - placeOf(body, frame, to)[c]!))
    for (const frame of [...hauls, ...takesHold(body, was).map((one) => one.frame), ...[0, 1].flatMap((n) => goesOver(body, hauls.at(-1)!, 'leave', n).map((one) => one.frame))]) {
      for (const [from, to] of bones) expect(Math.abs(longOf(frame, from, to) - longOf(stood, from, to)), from).toBeLessThan(1e-4)
      for (const joint of ['shoulder', 'elbow', 'forearm', 'wrist', 'hip', 'knee', 'ankle']) for (const side of ['L', 'R']) {
        const from = body.slot[body.index.get(joint + side)!]!
        for (let slot = from; slot < from + body.slotCount[body.index.get(joint + side)!]!; slot++) {
          expect(frame.angles[slot]!, `${joint}${side}`).toBeGreaterThan(min[slot]! - 0.01)
          expect(frame.angles[slot]!, `${joint}${side}`).toBeLessThan(max[slot]! + 0.01)
        }
      }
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
