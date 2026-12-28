import { describe, expect, it } from 'vitest'

import { createWoundCapabilities } from '../src/damage/wound-capabilities'
import type { WoundCapabilities, WoundRegion } from '../src/damage/wound-capabilities'
import { DEMO_SEQUENCES, compileSequence, samplePose, standOf } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, lowestSupport, poseSkeleton } from '../src/skeleton/skeleton'
import { createWoundGait } from '../src/skeleton/wound-gait'

const skeleton = buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))
const clipOf = (id: string) => compileSequence(skeleton, DEMO_SEQUENCES.find((sequence) => sequence.id === id)!)
const CLIPS = { walk: { clip: clipOf('walk'), stride: 1.0785, speed: 1.3 }, run: { clip: clipOf('run'), stride: 1.6608, speed: 3.6 } } as const
const DT = 1 / 60
const FLOOR = 0.004
/** Seconds of the wound: in the middle of a step. */
const STRUCK = 1.25

const joint = (id: string): number => skeleton.index.get(id)!
type Stance = { readonly side: 'L' | 'R'; readonly from: number; to: number; slide: number }
type Walked = { readonly poses: Float64Array[]; readonly stances: Stance[]; readonly jump: number; readonly lowest: number; readonly down: { readonly L: number; readonly R: number }; readonly gait: ReturnType<typeof createWoundGait> }

/** Walks for `seconds`, each foot followed over the ground. */
const walked = (id: keyof typeof CLIPS, seconds: number, act: (wounds: WoundCapabilities, t: number) => void): Walked => {
  const { clip, stride, speed } = CLIPS[id]
  const wounds = createWoundCapabilities()
  const gait = createWoundGait(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const poses: Float64Array[] = []
  const stances: Stance[] = []
  const on: Record<'L' | 'R', { stance: Stance; at: number } | null> = { L: null, R: null }
  const down = { L: 0, R: 0 }
  let phase = 0, x = 0, jump = 0, lowest = 0
  for (let f = 0; f < seconds / DT; f++) {
    const t = f * DT
    act(wounds, t)
    wounds.step(DT)
    gait.step(DT, wounds.capabilities)
    const advance = speed * gait.speed[id] * DT
    x += advance
    phase += advance / (stride * gait.strideOf(clip))
    const pose = createPose(skeleton)
    gait.walk(clip, stride, phase, pose)
    poseSkeleton(skeleton, pose, posed, standOf(clip.sequence))
    const before = poses.at(-1)
    if (before && t > STRUCK - DT) for (let k = 3; k < pose.length; k++) jump = Math.max(jump, Math.abs(pose[k]! - before[k]!))
    poses.push(pose)
    for (const side of ['L', 'R'] as const) {
      const sole = lowestSupport(skeleton, posed, side)
      lowest = Math.min(lowest, sole)
      const ankle = joint(`ankle${side}`), [qx, qy, qz, qw] = [0, 1, 2, 3].map((n) => posed.orientation[ankle * 4 + n]!) as [number, number, number, number]
      const pitch = Math.atan2(2 * (qy * qz - qw * qx), 1 - 2 * (qx * qx + qy * qy))
      // rolling over the heel is not sliding: the ball is where it will be flat
      const at = posed.position[joint(`toes${side}`) * 3 + 2]! + x + (pitch > 0 ? 0.185 * (1 - Math.cos(pitch)) + 0.02 * Math.sin(pitch) : 0)
      const now = on[side]
      if (sole >= FLOOR) on[side] = null
      else if (now) {
        now.stance.slide = Math.max(now.stance.slide, Math.abs(at - now.at))
        now.stance.to = t
      } else {
        on[side] = { stance: { side, from: t, to: t, slide: 0 }, at }
        stances.push(on[side]!.stance)
      }
      if (sole < FLOOR && t > 2.5) down[side] += DT
    }
  }
  return { poses, stances, jump, lowest, down, gait }
}
const struckAt = (region: WoundRegion, severity: number, when = STRUCK) => (wounds: WoundCapabilities, t: number): void => {
  if (Math.abs(t - when) < DT / 2) wounds.wound(region, severity)
}
const healthyJump = (id: keyof typeof CLIPS): number => {
  const { poses } = walked(id, 3, () => {})
  let most = 0
  for (let f = 1; f < poses.length; f++) for (let k = 3; k < poses[f]!.length; k++) most = Math.max(most, Math.abs(poses[f]![k]! - poses[f - 1]![k]!))
  return most
}

/** The pose seen in a mirror: left and right swapped, and the sideways bends turned over. */
const mirrored = (pose: Float64Array): Map<string, readonly number[]> => {
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, posed, true)
  return new Map(skeleton.defs.map(({ id }, j) => {
    const other = id.endsWith('L') ? `${id.slice(0, -1)}R` : id.endsWith('R') ? `${id.slice(0, -1)}L` : id
    return [other, [-posed.position[j * 3]!, posed.position[j * 3 + 1]!, posed.position[j * 3 + 2]!]]
  }))
}

describe('the gait of a wounded body', () => {
  it('a body with no wound walks and runs with its clip, bit by bit', () => {
    for (const id of ['walk', 'run'] as const) {
      const { clip, stride, speed } = CLIPS[id]
      const { poses, gait } = walked(id, 3, () => {})
      const pose = createPose(skeleton)
      let phase = 0
      for (const got of poses) {
        phase += (speed * DT) / stride
        samplePose(clip, (phase - Math.floor(phase)) * clip.sequence.duration, pose)
        expect(got).toEqual(pose)
      }
      expect(gait.isActive).toBe(false)
      expect(gait.speed).toEqual({ walk: 1, run: 1 })
      const before = Float64Array.from(pose)
      gait.stand(pose)
      gait.layTrunk(pose, 1)
      expect(pose).toEqual(before)
    }
  })

  it.each([['thighL', 0.3], ['thighL', 0.55], ['thighR', 0.55], ['stomach', 0.9]] as const)('walking hurt in %s (%f): the foot on the floor stays there, none goes under it, and no pose jumps', (region, severity) => {
    const { stances, jump, lowest } = walked('walk', 5, struckAt(region, severity))
    const after = stances.filter(({ from, to }) => from > STRUCK && to - from > 0.05)
    expect(after.length).toBeGreaterThan(4)
    for (const { slide } of after.slice(1)) expect(slide).toBeLessThan(0.03)
    expect(lowest).toBeGreaterThan(-0.001)
    expect(jump).toBeLessThan(healthyJump('walk') * 1.35)
  })

  it('running with a light wound: the same', () => {
    const { stances, jump, lowest, gait } = walked('run', 5, struckAt('thighL', 0.4))
    const after = stances.filter(({ from, to }) => from > STRUCK && to - from > 0.05)
    expect(after.length).toBeGreaterThan(8)
    for (const { slide } of after) expect(slide).toBeLessThan(0.045)
    expect(lowest).toBeGreaterThan(-0.001)
    expect(jump).toBeLessThan(healthyJump('run') * 1.35)
    expect(gait.canRun).toBe(true)
    expect(gait.speed.run).toBeLessThan(0.8)
  })

  it('limps: less time on the hurt leg than on the good one, and the trunk over the hurt one', () => {
    for (const side of ['L', 'R'] as const) {
      const good = side === 'L' ? 'R' : 'L'
      const healthy = walked('walk', 14, () => {}), hurt = walked('walk', 14, struckAt(`thigh${side}`, 0.55))
      expect(hurt.down[side] / hurt.down[good]).toBeLessThan(0.85)
      expect(hurt.down[side] / hurt.down[good]).toBeLessThan((healthy.down[side] / healthy.down[good]) * 0.9)
      const lean = (poses: Float64Array[]): number => {
        const posed = createPosedSkeleton(skeleton)
        const xs = poses.slice(-120).map((pose) => (poseSkeleton(skeleton, pose, posed, true), posed.position[joint('head') * 3]! - posed.position[joint('pelvis') * 3]!))
        return (side === 'L' ? 1 : -1) * (Math.max(...xs.map((x) => x * (side === 'L' ? 1 : -1))))
      }
      expect(lean(hurt.poses) * (side === 'L' ? 1 : -1)).toBeGreaterThan(lean(healthy.poses) * (side === 'L' ? 1 : -1) + 0.02)
    }
  })

  it('the two sides mirror each other', () => {
    // the same wound on the other side, half a cycle later in the clip
    const { clip, stride } = CLIPS.walk
    const poseAt = (region: WoundRegion, severity: number, phase: number): Float64Array => {
      const wounds = createWoundCapabilities(), gait = createWoundGait(skeleton), pose = createPose(skeleton)
      wounds.wound(region, severity)
      for (let f = 0; f < 180; f++) gait.step(DT, wounds.capabilities)
      for (let f = 0; f <= 200; f++) gait.walk(clip, stride, phase - 2 + f / 100, pose)
      return pose
    }
    const own = createPosedSkeleton(skeleton)
    for (const severity of [0.5, 0.9]) for (const phase of [3, 3.2, 3.45, 3.7]) {
      const other = mirrored(poseAt('thighR', severity, phase + 0.5))
      poseSkeleton(skeleton, poseAt('thighL', severity, phase), own, true)
      for (const id of ['ankleL', 'ankleR', 'toesL', 'toesR', 'kneeL', 'kneeR', 'pelvis', 'head']) {
        other.get(id)!.forEach((value, n) => expect(Math.abs(value - own.position[joint(id) * 3 + n]!), `${id} at ${phase}`).toBeLessThan(0.02))
      }
    }
  })

  it('a grave wound: no run, the foot dragged along the floor behind the good one', () => {
    const { gait, stances, down, lowest, poses } = walked('walk', 5, struckAt('shinL', 0.9))
    expect(gait.canRun).toBe(false)
    expect(gait.speed.run).toBeLessThan(0.01)
    expect(gait.speed.walk).toBeLessThan(0.4)
    expect(down.L / 2.5).toBeGreaterThan(0.9)
    expect(lowest).toBeGreaterThan(-0.001)
    for (const { slide } of stances.filter(({ side, from }) => side === 'R' && from > 2)) expect(slide).toBeLessThan(0.03)
    const posed = createPosedSkeleton(skeleton)
    const ahead = poses.slice(-90).map((pose) => (poseSkeleton(skeleton, pose, posed, true), posed.position[joint('toesL') * 3 + 2]! - posed.position[joint('toesR') * 3 + 2]!))
    expect(Math.max(...ahead)).toBeLessThan(0.2)
    expect(ahead.reduce((sum, z) => sum + z, 0) / ahead.length).toBeLessThan(-0.05)
  })

  it('healing, it goes back to the clip with no jump', () => {
    const { clip, stride } = CLIPS.walk
    const heals = (wounds: WoundCapabilities, t: number): void => {
      struckAt('thighL', 0.5)(wounds, t)
      if (Math.abs(t - 3.1) < DT / 2) wounds.reset()
    }
    const { poses, jump, gait } = walked('walk', 7, heals)
    expect(jump).toBeLessThan(healthyJump('walk') * 1.35)
    expect(gait.isActive).toBe(false)
    expect(gait.strideOf(clip)).toBe(1)
    const pose = createPose(skeleton)
    const last = poses.at(-1)!
    let nearest = Infinity
    for (let k = 0; k < 4000; k++) {
      samplePose(clip, (k / 4000) * clip.sequence.duration, pose)
      nearest = Math.min(nearest, Math.max(...pose.map((value, n) => Math.abs(value - last[n]!))))
    }
    expect(nearest).toBeLessThan(0.5)
    expect(stride).toBeGreaterThan(0)
  })

  it('standing: the weight off the hurt leg, both soles on the floor', () => {
    const wounds = createWoundCapabilities(), gait = createWoundGait(skeleton)
    wounds.wound('thighL', 0.6)
    for (let f = 0; f < 120; f++) gait.step(DT, wounds.capabilities)
    const pose = createPose(skeleton), posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, pose, posed, true)
    const pelvis = posed.position[joint('pelvis') * 3]!
    gait.stand(pose)
    poseSkeleton(skeleton, pose, posed, true)
    expect(posed.position[joint('pelvis') * 3]! - pelvis).toBeLessThan(-0.005)
    for (const side of ['L', 'R'] as const) expect(Math.abs(lowestSupport(skeleton, posed, side))).toBeLessThan(0.003)
  })

  it('a wound in the belly folds the trunk, a hand on it; one in the head makes it sway for a time', () => {
    const wounds = createWoundCapabilities(), gait = createWoundGait(skeleton)
    const head = (): readonly number[] => {
      const pose = createPose(skeleton), posed = createPosedSkeleton(skeleton)
      gait.layTrunk(pose, 1)
      poseSkeleton(skeleton, pose, posed, true)
      return [posed.position[joint('head') * 3]!, posed.position[joint('head') * 3 + 2]!]
    }
    const [, straight] = head()
    wounds.wound('stomach', 0.9)
    for (let f = 0; f < 120; f++) gait.step(DT, wounds.capabilities)
    expect(head()[1]! - straight!).toBeGreaterThan(0.1)
    expect(gait.hand.weight).toBeGreaterThan(0.9)
    wounds.reset()
    wounds.wound('head', 0.6)
    const sides: number[] = []
    for (let f = 0; f < 600; f++) {
      wounds.step(DT)
      gait.step(DT, wounds.capabilities)
      sides.push(head()[0]!)
    }
    expect(Math.max(...sides) - Math.min(...sides)).toBeGreaterThan(0.04)
    for (let f = 0; f < 3600; f++) {
      wounds.step(DT)
      gait.step(DT, wounds.capabilities)
    }
    expect(Math.abs(head()[1]! - straight!)).toBeLessThan(0.002)
  })
})

describe('a wound that comes and heals in the middle of a walk', () => {
  const PHASES = 12
  /** The most any joint turns in one frame, over walks begun at `PHASES` places of the cycle: while the wound comes, while it lasts and while it heals. */
  const mostTurned = (hz: number, region: WoundRegion | null, severity: number) => {
    const clip = compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === 'walk')!)
    const most = { comes: 0, lasts: 0, heals: 0 }
    for (let n = 0; n < PHASES; n++) {
      const wounds = createWoundCapabilities(), gait = createWoundGait(skeleton)
      let phase = n / PHASES
      let before: Float64Array | null = null
      for (let frame = 0; frame < 6 * hz; frame++) {
        const t = frame / hz
        if (frame === hz / 2 && region) wounds.wound(region, severity)
        if (frame === 4 * hz) wounds.reset()
        wounds.step(1 / hz)
        gait.step(1 / hz, wounds.capabilities)
        phase += (1.3 * gait.speed.walk) / hz / (1.0785 * gait.strideOf(clip))
        const pose = createPose(skeleton)
        gait.walk(clip, 1.0785, phase, pose)
        const part = t < 2 ? 'comes' : t < 4 ? 'lasts' : 'heals'
        // the first three are the root's place
        if (before) for (let k = 3; k < pose.length; k++) most[part] = Math.max(most[part], Math.abs(pose[k]! - before[k]!))
        before = pose
      }
    }
    return most
  }

  it.each([30, 60, 144])('turns no joint much faster than the healthy walk does, at %i frames a second', (hz) => {
    const healthy = mostTurned(hz, null, 0).lasts
    for (const [region, severity] of [['thighL', 0.4], ['shinL', 0.9], ['shinR', 0.9], ['stomach', 0.8], ['head', 0.9]] as const) {
      const turned = mostTurned(hz, region, severity)
      expect(turned.lasts, `${region} lasts`).toBeLessThan(healthy + 3)
      expect(turned.heals, `${region} heals`).toBeLessThan(healthy + 5)
      // at 144 a foot left far behind as the blow lands meets the hip's range within a frame
      expect(turned.comes, `${region} comes`).toBeLessThan(healthy + (hz === 144 ? 13 : 5))
    }
  })
})
