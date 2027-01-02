import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'

const RATE = 60
const at = (id: number, seconds: number): Float64Array => {
  const out = new Float64Array(pure.UNDEAD_BALANCE_SIZE)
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
        pure.tipBalance(body, frame, [...[aside, ahead, aside, ahead, aside, ahead], ...Array.from({ length: 4 }, () => [aside, ahead]).flat()])
        const gone = (joint: string, c: number): number => frame.position[body.index.get(joint)! * 3 + c]! - before[body.index.get(joint)! * 3 + c]!
        for (const [c, asked] of [[0, aside], [2, ahead]] as const) if (Math.abs(asked) > 1) {
          expect(Math.sign(gone('neck', c) - gone('pelvis', c))).toBe(Math.sign(asked))
          expect(Math.sign(gone('pelvis', c))).toBe(-Math.sign(asked))
        }
        for (const side of ['L', 'R']) for (let c = 0; c < 3; c++) {
          expect(gone(`toes${side}`, c), `toes${side}`).toBeCloseTo(0, 5)
          // (an ankle at its end has the heel come up)
          if (c === 1) expect(gone(`ankle${side}`, c), `ankle${side}`).toBeGreaterThan(-1e-3)
          else expect(Math.abs(gone(`ankle${side}`, c)), `ankle${side}`).toBeLessThan(0.02)
        }
        for (let joint = 1; joint < body.count; joint++) {
          const parent = body.parent[joint]!
          const long = (p: ArrayLike<number>): number => Math.hypot(...[0, 1, 2].map((c) => p[joint * 3 + c]! - p[parent * 3 + c]!))
          expect(Math.abs(long(frame.position) - long(before)), `${[...body.index.keys()][joint]}`).toBeLessThan(0.001)
        }
      }
    }
  })

  it('leaves the arms loose, each its own: they come after the trunk and never stop or start at a blow, whoever runs and however', () => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
    const [angles, posed] = [pure.createPose(body), pure.createPosedSkeleton(body)]
    const slotsOf = (side: string): number[] => [pure.poseSlot(body, `shoulder${side}`, 'flexion'), pure.poseSlot(body, `shoulder${side}`, 'abduction'), pure.poseSlot(body, `elbow${side}`, 'flexion')]
    const slots = [...slotsOf('L'), ...slotsOf('R')]
    let hardest: [number, string] = [0, '']
    for (const { id: way } of pure.UNDEAD_RUNS) {
      const run = pure.compileSequence(body, pure.DEMO_SEQUENCES.find((clip) => clip.id === way)!)
      for (const id of [7, 42, 101, 333, 512]) {
        const most = slots.map(() => 0)
        let [was, speed, apart]: [number[], number[], number] = [[], [], 0]
        for (let k = 0; k < 8 * RATE; k++) {
          pure.samplePose(run, (k / RATE) % run.sequence.duration, angles)
          pure.poseSkeleton(body, angles, posed, pure.standOf(run.sequence))
          const frame = pure.mixablePoseOf(body, posed)
          pure.tipBalance(body, frame, at(id, k / RATE))
          const off = slots.map((slot) => frame.angles[slot]! - angles[slot]!)
          off.forEach((v, n) => (most[n] = Math.max(most[n]!, Math.abs(v))))
          apart = Math.max(apart, Math.abs(off[0]! - off[3]!))
          const now = was.length ? off.map((v, n) => (v - was[n]!) * RATE) : []
          // what the balance adds to the speed of each joint changes little from a frame to the next: degrees a second
          if (speed.length) now.forEach((v, n) => {
            if (Math.abs(v - speed[n]!) > hardest[0]!) hardest = [Math.abs(v - speed[n]!), `${way} ${id} joint ${n} at ${(k / RATE).toFixed(2)}`]
          })
          speed = now
          was = off
        }
        for (const n of [0, 1, 3, 4]) expect(most[n], `${way} ${id} joint ${n}`).toBeGreaterThan(8)
        expect(apart, `${way} ${id}`).toBeGreaterThan(3)
      }
    }
    expect(hardest[0], hardest[1]).toBeLessThan(260)
  })

  /** The angles of joint `i` read off the bones as they are drawn: its swing about its two axes and its twist, degrees; of a hinge, its bend and what is off it. */
  const anglesOf = (body: pure.Skeleton, { orientation }: pure.MixablePose, i: number): number[] => {
    const of = (k: number): number[] => [...orientation.slice(k * 4, k * 4 + 4)]
    const times = (a: readonly number[], b: readonly number[]): number[] => [a[3]! * b[0]! + a[0]! * b[3]! + a[1]! * b[2]! - a[2]! * b[1]!, a[3]! * b[1]! - a[0]! * b[2]! + a[1]! * b[3]! + a[2]! * b[0]!, a[3]! * b[2]! + a[0]! * b[1]! - a[1]! * b[0]! + a[2]! * b[3]!, a[3]! * b[3]! - a[0]! * b[0]! - a[1]! * b[1]! - a[2]! * b[2]!]
    const back = ([x, y, z, w]: readonly number[]): number[] => [-x!, -y!, -z!, w!]
    const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
    const turnOf = (q: readonly number[]): number[] => {
      const sin = Math.hypot(q[0]!, q[1]!, q[2]!)
      const degrees = sin < 1e-9 ? 0 : ((2 * Math.atan2(sin, Math.abs(q[3]!)) * 180) / Math.PI / sin) * (q[3]! < 0 ? -1 : 1)
      return [q[0]! * degrees, q[1]! * degrees, q[2]! * degrees]
    }
    const q = times(back(of(body.parent[i]!)), of(i))
    const axis = (k: number): number[] => [...body.axis.slice(i * 9 + k * 3, i * 9 + k * 3 + 3)]
    const [a, b] = [axis(0), axis(1)]
    if (body.slotCount[i] === 1) {
      const turn = turnOf(q)
      const bend = dot(turn, a)
      return [bend, Math.hypot(...turn.map((v, c) => v - a[c]! * bend))]
    }
    const bone = body.slotCount[i] === 3 ? axis(2) : [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
    const along = dot(q, bone)
    const length = Math.hypot(along, q[3]!) || 1
    const twist = [...bone.map((v) => (v * along) / length), q[3]! / length]
    const swing = turnOf(times(q, back(twist)))
    return [dot(swing, a), dot(swing, b), dot(turnOf(twist), bone)]
  }

  it.each([[1.76, 'male', 1], [1.5, 'female', 1], [1.95, 'male', 1], [1.76, 'male', 1.45]] as const)('never bends a joint past its end, in any run: %s m, %s, build %s', (stature, sex, build) => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build }))
    const [angles, posed] = [pure.createPose(body), pure.createPosedSkeleton(body)]
    for (const { id } of pure.UNDEAD_RUNS) {
      const run = pure.compileSequence(body, pure.DEMO_SEQUENCES.find((clip) => clip.id === id)!)
      for (let k = 0; k < 10; k++) {
        pure.samplePose(run, (k / 10) * run.sequence.duration, angles)
        pure.poseSkeleton(body, angles, posed, pure.standOf(run.sequence))
        for (let n = 0; n < 10; n++) {
          const frame = pure.mixablePoseOf(body, posed)
          // eight ways, the trunk, the hips and the head each at the most it goes, and two moments of one that runs
          const way = (n * Math.PI) / 4
          const most = [28 * Math.sin(way), (Math.cos(way) > 0 ? 18 : 28) * Math.cos(way)] as const
          pure.tipBalance(body, frame, n < 8 ? [...most, ...most, ...most, ...Array.from({ length: 4 }, () => most).flat()] : at(n * 31 + k, 3.1 + k * 0.37))
          for (const joint of ['lumbar', 'thoracic', 'neck', 'hipL', 'hipR', 'ankleL', 'ankleR', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR']) {
            const i = body.index.get(joint)!
            anglesOf(body, frame, i).slice(0, body.slotCount[i]).forEach((value, axis) => {
              const where = `${joint} ${axis} in ${id} ${k} going ${n}`
              expect(value, where).toBeLessThan(body.max[i * 3 + axis]! + 1)
              expect(value, where).toBeGreaterThan(body.min[i * 3 + axis]! - 1)
            })
          }
          for (const joint of ['kneeL', 'kneeR']) {
            const [bend, off] = anglesOf(body, frame, body.index.get(joint)!) as [number, number]
            expect(bend, joint).toBeLessThan(135)
            expect(bend, joint).toBeGreaterThan(-0.5)
            // it is a hinge
            expect(off, joint).toBeLessThan(1)
          }
        }
      }
    }
  })
})
