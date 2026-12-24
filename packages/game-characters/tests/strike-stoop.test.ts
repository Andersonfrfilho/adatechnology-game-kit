import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A body that stoops to land a blow low (owner, 2026-12-22: "eu mirei em baixo e não abaixamos para acertar lá"): the fist reaches an adult's hip, thigh, knee, shin and a body lying on the floor, thrown by a
 * short and a tall adult, a child and an elder; the feet stay, the joints keep their ranges, nothing goes through the body or the floor, the motion has no jump, and a high blow is the clip's own bytes.
 */
const BODIES = {
  short: { stature: 1.55, sex: 'female', age: 30 },
  tall: { stature: 1.95, sex: 'male', age: 30 },
  child: { stature: 1.28, sex: 'male', age: 8 },
  elder: { stature: 1.66, sex: 'male', age: 75 },
} as const
/** The heights of an adult's parts (metres), the front of them that far of the clip's own reach. */
const TARGETS = { hip: [0.93, 0.85], thigh: [0.68, 0.85], knee: [0.48, 0.85], shin: [0.28, 0.85], lying: [0.18, 0.7] } as const
const BLOWS = [['punch_right', 'R'], ['jab', 'L']] as const
const HZ = 120
const CONTACT = 0.5
const RECOVER = 0.35
/** The fist lands within this of the target (metres); a body lying at the full reach of a tall adult's front hand is short by up to the second. */
const LANDS = 0.005
const LANDS_LYING = 0.055

type Name = keyof typeof BODIES
const made = new Map<Name, ReturnType<typeof make>>()
const make = (name: Name) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(BODIES[name]))
  const clips = new Map(BLOWS.map(([id]) => {
    const animation = pure.bodyAnimationsOf(skeleton).find((a) => a.id === id)!
    return [id as string, { compiled: pure.compileSequence(skeleton, animation), impact: animation.events.find((e) => e.type === 'impact')!.t, end: animation.duration }]
  }))
  return { skeleton, clips, volume: pure.ground.groundVolumeOf(skeleton), shell: pure.interaction.bodyShellOf(skeleton) }
}
const bodyOf = (name: Name) => {
  if (!made.has(name)) made.set(name, make(name))
  return made.get(name)!
}
const smooth = (x: number): number => x * x * (3 - 2 * x)
/** The share of the way to the aim the arm is taken, as the fights take it: whole at the contact. */
const weightAt = (t: number): number => (t < CONTACT ? smooth(t / CONTACT) : t < CONTACT + RECOVER ? 1 - smooth((t - CONTACT) / RECOVER) : 0)

const knuckleOf = (skeleton: pure.Skeleton, hand: 'L' | 'R') => {
  const j = skeleton.index.get(`middleMCP${hand}`)! * 3
  return { j, point: { joint: `middleMCP${hand}`, at: [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!] as const } }
}
/** A blow set up on a body: its pose at the contact, the target at `height` and `share` of the clip's reach ahead, the stoop begun. */
const setUp = (name: Name, id: string, hand: 'L' | 'R', height: number, share: number) => {
  const { skeleton, clips } = bodyOf(name)
  const clip = clips.get(id)!
  const contactPose = pure.createPose(skeleton)
  pure.samplePose(clip.compiled, clip.impact, contactPose)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, contactPose, posed)
  const { j, point } = knuckleOf(skeleton, hand)
  const target = [0, height, Math.hypot(posed.position[j]!, posed.position[j + 2]!) * share]
  const stoop = pure.createStrikeStoop(skeleton)
  const plan = stoop.begin({ point, contactPose, target, contactIn: CONTACT, recoverIn: RECOVER })
  return { skeleton, clip, contactPose, posed, target, stoop, plan, j }
}
const at = (posed: pure.PosedSkeleton, skeleton: pure.Skeleton, id: string): [number, number, number] => {
  const j = skeleton.index.get(id)! * 3
  return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
}
const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

describe.each(Object.keys(BODIES) as Name[])('the stoop of the %s body', (name) => {
  describe.each(BLOWS)('%s', (id, hand) => {
    it.each(Object.entries(TARGETS))('reaches the %s with the feet in place, inside its joints, over the floor and with no jump', (where, [height, share]) => {
      const { skeleton, clip, posed, target, stoop, plan } = setUp(name, id, hand, height, share)
      const { volume, shell } = bodyOf(name)
      const arm = pure.createStrikeArm(skeleton, hand)
      const before = pure.createPosedSkeleton(skeleton)
      const pose = pure.createPose(skeleton)
      const samples = pure.interaction.armTrunkSamples(shell)
      const [rest, own, now] = [new Float64Array(samples), new Float64Array(samples), new Float64Array(samples)]
      pure.poseSkeleton(skeleton, pose, before)
      pure.interaction.armTrunkDepths(shell, before, rest)
      const low = new Float64Array(3)
      const every = pure.ground.GROUND_PARTS.map((_, k) => k)
      let miss = Infinity
      let last: number[] | null = null
      let lastWay: number[] | null = null
      for (let f = 0; f <= HZ * 1.6; f++) {
        const t = f / HZ
        pure.samplePose(clip.compiled, Math.min(clip.end, clip.impact - CONTACT + t), pose)
        pure.poseSkeleton(skeleton, pose, before)
        pure.interaction.armTrunkDepths(shell, before, own)
        if (f > 0) stoop.step(1 / HZ)
        stoop.apply(pose, true)
        if (weightAt(t) > 0) arm.aim(pose, true, target, weightAt(t), stoop.contact)
        pure.poseSkeleton(skeleton, pose, posed)
        expect(pure.clampedNames(skeleton, posed), `t ${t}`).toEqual([])
        for (const toes of ['toesL', 'toesR']) expect(apart(at(before, skeleton, toes), at(posed, skeleton, toes)), `${toes} t ${t}`).toBeLessThan(0.01)
        expect(pure.ground.lowestOfParts(volume, posed, every, low), `floor t ${t}`).toBeGreaterThan(-0.002)
        // the arms press no deeper into the trunk than the clip or the resting arm does
        pure.interaction.armTrunkDepths(shell, posed, now)
        for (let k = 0; k < samples; k++) expect(now[k]! - Math.max(rest[k]!, own[k]!), `trunk ${k} t ${t}`).toBeLessThan(0.012)
        // the pelvis: no step in its speed (m/s between two frames)
        const pelvis = at(posed, skeleton, 'pelvis')
        const way = last ? pelvis.map((v, k) => (v - last![k]!) * HZ) : null
        if (way) expect(Math.hypot(...way), `speed t ${t}`).toBeLessThan(1.8)
        if (way && lastWay) expect(apart(way, lastWay), `speed step t ${t}`).toBeLessThan(0.2)
        last = pelvis
        lastWay = way
        if (f === HZ * CONTACT) miss = apart(at(posed, skeleton, `middleMCP${hand}`), target)
      }
      expect(miss, `miss at the contact, depth ${plan.depth.toFixed(2)}`).toBeLessThan(where === 'lying' ? LANDS_LYING : LANDS)
      expect(miss - plan.shortBy).toBeLessThan(0.01)
      expect(stoop.depth).toBe(0)
    })
  })
})

describe('the stoop', () => {
  it('leaves a blow at the head and the chest its own bytes', () => {
    for (const height of [1.6, 1.3]) {
      const { stoop, plan, contactPose } = setUp('tall', 'punch_right', 'R', height, 0.85)
      const copy = contactPose.slice()
      stoop.step(CONTACT)
      expect(plan.depth).toBe(0)
      expect(stoop.apply(copy, true)).toBe(false)
      expect(copy).toEqual(contactPose)
    }
  })

  it('goes deeper, without a step, as the target goes down', () => {
    let last = 0
    for (let y = 1.4; y >= 0; y -= 0.005) {
      const depth = pure.stoopDepthOf(y, 1.35)
      expect(depth - last).toBeGreaterThanOrEqual(0)
      expect(depth - last).toBeLessThan(0.01)
      last = depth
    }
    expect(last).toBe(1)
  })

  it('bends knees and hips, not the waist: the pelvis goes down and back, the shoulder of the blow forward', () => {
    const { skeleton, contactPose, posed, stoop } = setUp('tall', 'punch_right', 'R', 0.48, 0.85)
    const standing = at(posed, skeleton, 'pelvis')
    const pose = contactPose.slice()
    stoop.step(CONTACT)
    stoop.apply(pose, true)
    pure.poseSkeleton(skeleton, pose, posed)
    const down = at(posed, skeleton, 'pelvis')
    expect(standing[1] - down[1]).toBeGreaterThan(0.2)
    expect(down[2]).toBeLessThan(standing[2] - 0.05)
    const lumbar = pure.poseSlot(skeleton, 'lumbar', 'flexion')
    expect(pose[lumbar]! - contactPose[lumbar]!).toBeLessThan(25)
    for (const knee of ['kneeL', 'kneeR']) expect(posed.angles[pure.poseSlot(skeleton, knee, 'flexion')]!).toBeGreaterThan(80)
  })

  it('interrupted on the way down comes up without a jump, and a second blow starts from where the body is', () => {
    const { skeleton, stoop, contactPose, target, plan } = setUp('tall', 'punch_right', 'R', 0.48, 0.85)
    let last = 0
    let lastWay = 0
    const follow = (seconds: number): void => {
      for (let f = 0; f < seconds * HZ; f++) {
        stoop.step(1 / HZ)
        const way = (stoop.depth - last) * HZ
        expect(Math.abs(way - lastWay)).toBeLessThan(0.5)
        last = stoop.depth
        lastWay = way
      }
    }
    follow(0.25)
    stoop.release()
    follow(0.15)
    expect(stoop.depth).toBeGreaterThan(0.05)
    stoop.begin({ point: knuckleOf(skeleton, 'R').point, contactPose, target, contactIn: CONTACT, recoverIn: RECOVER })
    follow(CONTACT)
    expect(stoop.depth).toBeCloseTo(plan.depth, 2)
    follow(1.5)
    expect(stoop.depth).toBe(0)
  })

  it('follows a target that moves until just before the contact', () => {
    const { skeleton, stoop, contactPose, target, posed, j } = setUp('tall', 'punch_right', 'R', 0.7, 0.85)
    for (let f = 1; f <= HZ * CONTACT; f++) {
      if (f < HZ * 0.4) stoop.retarget([target[0]!, target[1]! - (0.2 * f) / (HZ * 0.4), target[2]!])
      stoop.step(1 / HZ)
    }
    const pose = contactPose.slice()
    stoop.apply(pose, true)
    pure.poseSkeleton(skeleton, pose, posed)
    expect(apart([...posed.position.slice(j, j + 3)], [...stoop.contact])).toBeLessThan(0.005)
    expect(stoop.depth).toBeGreaterThan(setUp('tall', 'punch_right', 'R', 0.7, 0.85).plan.depth + 0.1)
  })

  it('the plan hardly moves when the target hardly does', () => {
    const { skeleton } = bodyOf('tall')
    const shoulder = skeleton.index.get('shoulderR')! * 3
    let last: number[] | null = null
    let jumps = 0
    for (let x = -0.5; x <= 0.5; x += 0.005) {
      const { stoop, contactPose, posed } = setUp('tall', 'punch_right', 'R', 0.4, 0.85)
      stoop.release()
      stoop.step(5)
      stoop.begin({ point: knuckleOf(skeleton, 'R').point, contactPose, target: [x, 0.4, 0.55], contactIn: CONTACT, recoverIn: RECOVER })
      stoop.step(CONTACT)
      const pose = contactPose.slice()
      stoop.apply(pose, true)
      pure.poseSkeleton(skeleton, pose, posed)
      const now = [...posed.position.slice(shoulder, shoulder + 3)]
      if (last && apart(now, last) > 0.02) jumps++
      last = now
    }
    expect(jumps).toBe(0)
  })

  it('a target that runs to the side is followed without a lunge, and one that is not a place is not followed', () => {
    const { skeleton, stoop, contactPose, posed } = setUp('tall', 'punch_right', 'R', 0.48, 0.85)
    stoop.release()
    stoop.step(5)
    stoop.begin({ point: knuckleOf(skeleton, 'R').point, contactPose, target: [-0.3, 0.48, 0.6], contactIn: 0.4, recoverIn: RECOVER })
    let last: number[] | null = null
    let lastWay: number[] | null = null
    for (let f = 1; f <= 0.4 * 60; f++) {
      stoop.retarget(f % 5 ? [-0.3 + 3 * (f / 60), 0.48, 0.6] : [Number.NaN, 0.48, 0.6])
      stoop.step(1 / 60)
      const pose = contactPose.slice()
      stoop.apply(pose, true)
      expect(pose.every(Number.isFinite)).toBe(true)
      pure.poseSkeleton(skeleton, pose, posed)
      const head = at(posed, skeleton, 'head')
      const way = last ? head.map((v, k) => (v - last![k]!) * 60) : null
      if (way) expect(Math.hypot(...way)).toBeLessThan(4)
      if (way && lastWay) expect(apart(way, lastWay), `frame ${f}`).toBeLessThan(1.2)
      last = head
      lastWay = way
    }
    expect(() => stoop.begin({ point: knuckleOf(skeleton, 'R').point, contactPose, target: [0, Number.NaN, 0.5], contactIn: 0.3, recoverIn: RECOVER })).toThrow(/not a place/)
  })

  it('a high blow right after one at the floor asks for the time to come up, and the head does not fly', () => {
    const { skeleton, stoop, contactPose, posed } = setUp('tall', 'punch_right', 'R', 0.18, 0.7)
    stoop.step(CONTACT)
    const deep = stoop.depth
    const plan = stoop.begin({ point: knuckleOf(skeleton, 'R').point, contactPose, target: [0, 1.5, 0.6], contactIn: 0.2, recoverIn: RECOVER })
    expect(plan.depth).toBe(0)
    expect(plan.down).toBeCloseTo(pure.stoopSecondsOf(skeleton, deep).up, 6)
    let last: number[] | null = null
    for (let f = 0; f < 60; f++) {
      const pose = contactPose.slice()
      stoop.apply(pose, true)
      pure.poseSkeleton(skeleton, pose, posed)
      if (f === 12) expect(apart([...posed.position.slice(skeleton.index.get('middleMCPR')! * 3).slice(0, 3)], [...stoop.contact])).toBeLessThan(0.001)
      const head = at(posed, skeleton, 'head')
      if (last) expect(apart(head, last) * 60).toBeLessThan(4)
      last = head
      stoop.step(1 / 60)
    }
    expect(stoop.depth).toBeLessThan(0.05)
  })

  it('a big belly ends the stoop before the thighs go through it', () => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.72, sex: 'male', age: 40, build: 1.5 }))
    const shell = pure.interaction.bodyShellOf(skeleton)
    const animation = pure.bodyAnimationsOf(skeleton).find((a) => a.id === 'punch_right')!
    const contactPose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, animation), animation.events.find((e) => e.type === 'impact')!.t, contactPose)
    const stoop = pure.createStrikeStoop(skeleton)
    const plan = stoop.begin({ point: knuckleOf(skeleton, 'R').point, contactPose, target: [0, 0.15, 0.5], contactIn: CONTACT, recoverIn: RECOVER })
    expect(plan.fits).toBe(false)
    expect(plan.shortBy).toBeGreaterThan(0)
    stoop.step(CONTACT)
    const pose = contactPose.slice()
    stoop.apply(pose, true)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed)
    const { proximal, distal } = skeleton.measures.sections.thigh
    for (const side of ['L', 'R']) {
      const [h, k] = [at(posed, skeleton, `hip${side}`), at(posed, skeleton, `knee${side}`)]
      for (let u = 0.5; u <= 1; u += 0.05) {
        const radius = (Math.min(proximal.breadth, proximal.depth) * (1 - u) + Math.min(distal.breadth, distal.depth) * u) / 2
        expect(pure.interaction.depthIn(shell, posed, h[0] + u * (k[0] - h[0]), h[1] + u * (k[1] - h[1]), h[2] + u * (k[2] - h[2]), { torso: true }, radius)).toBeLessThan(0.07)
      }
    }
  })

  it('a leg only stoops for what it does not reach, and nothing happens in the air', () => {
    const { skeleton } = bodyOf('tall')
    const contactPose = pure.createPose(skeleton)
    const j = skeleton.index.get('ankleR')! * 3
    const point = { joint: 'ankleR', at: [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!] } as const
    const stoop = pure.createStrikeStoop(skeleton)
    const near = stoop.begin({ point, contactPose, target: [-0.1, 0.2, 0.2], contactIn: 0.4, recoverIn: 0.4 })
    expect(near.depth).toBe(0)
    const far = stoop.begin({ point, contactPose, target: [-0.1, 0.12, 0.55], contactIn: 0.4, recoverIn: 0.4 })
    expect(far.depth).toBeGreaterThan(0)
    expect(far.shortBy).toBeLessThan(0.02)
    stoop.step(0.4)
    expect(stoop.apply(contactPose.slice(), 'airborne')).toBe(false)
  })
})
