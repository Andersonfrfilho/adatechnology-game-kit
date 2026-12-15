import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import attackClips from '../src/skeleton/clips/attack-clips.json'
import stances from '../src/skeleton/clips/stances.json'
import strikeTiming from '../src/skeleton/clips/strike-timing.json'
import { SKILL_LEVELS, STRIKE_IDS, bodyAnimationsOf, composeStrikes } from '../src/skeleton/animation-catalogue'
import type { BodyAnimation, SkillLevel, StrikePhase } from '../src/skeleton/animation-catalogue'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { PosedSkeleton } from '../src/skeleton/skeleton'

/**
 * Every strike in phases, played as a sequence (owner reports of 2026-12-15: "gancho e uppercut estão muito rápidos e incorretos o seguimento do movimento completo", "o empurrão
 * não teve uma animação inicial", "nem os golpes de base onde o personagem está respirando e posiciona e inicia o golpe"). The causes: the old clips moved every joint at the
 * same keys (no proximal-to-distal order), their wind-up was squeezed into the measured throw of Sensors 2021, 21(23):7882 (whose throw starts when the fist moves; the trunk
 * turns 0.1 to 0.2 s before), the shove's wind-up key was replaced by the ready pose (nothing moved before the push) and a strike was a lone clip after a frozen guard.
 * - sequence: the guard idle (breathing, bouncing) loops seamlessly, then set-up, drive, throw, contact, retraction, back to the idle's first pose; a combo goes from one
 *   strike's retraction into the next one's set-up, the idle only at the ends; the free hand stays in the guard; playing it allocates nothing.
 * - kinetic chain: in the drive and the throw the hips turn first and the shoulders with them or after (the time each reaches half its turn), and the hips are at their
 *   fastest before the fist is.
 * - hook: the elbow near 90 degrees and the forearm about horizontal at shoulder height at the impact, the fist sweeping across, palm down or in, the lead foot pivoting on its ball.
 * - uppercut: the knees bend in the set-up and extend by the impact, the fist rises in front of the body from the chest to the chin, palm toward the puncher, elbow near 90.
 * - shove: a set-up brings the hands from the guard to the chest, palms forward, before the arms extend.
 * - time: each phase lasts what the boxers of the level measured (mean +- SD), the drive 0.1 to 0.2 s.
 */
const MAN = buildSkeleton(bodyMeasuresOf({ stature: 1.756, sex: 'male', age: 30 }))
const DEG = 180 / Math.PI
type Vec = [number, number, number]
type Clip = { id: string; keys: { t: number; angles: Record<string, number>; label?: string }[] }
const CLIPS = attackClips.clips as unknown as Clip[]
const TIMING = strikeTiming.strikes as unknown as Record<string, { phases: Record<SkillLevel, Partial<Record<StrikePhase, { ms: number; sd: number | null }>>> }>
const PUNCHES = ['jab', 'punch_right', 'hook', 'uppercut', 'uppercut_lead'] as const
const PHASED = [...PUNCHES, 'shove_two_hands'] as const
const STRIKING: Record<string, 'L' | 'R'> = { jab: 'L', hook: 'L', punch_right: 'R', uppercut: 'R', uppercut_lead: 'L' }

const strikeOf = (id: string, skill: SkillLevel = 'untrained'): BodyAnimation => bodyAnimationsOf(MAN, skill).find((animation) => animation.id === id)!

/** A sampler of an animation on the man: the posed skeleton at `t`. */
const sampler = (animation: BodyAnimation): ((t: number) => { posed: PosedSkeleton; pose: Float64Array }) => {
  const compiled = compileSequence(MAN, animation)
  const pose = createPose(MAN)
  const posed = createPosedSkeleton(MAN)
  return (t) => {
    samplePose(compiled, Math.min(t, animation.duration - 1e-9), pose)
    poseSkeleton(MAN, pose, posed)
    return { posed, pose }
  }
}
const at = (posed: PosedSkeleton, id: string): Vec => {
  const i = MAN.index.get(id)!
  return [posed.position[i * 3]!, posed.position[i * 3 + 1]!, posed.position[i * 3 + 2]!]
}
const rotate = (posed: PosedSkeleton, id: string, v: Vec): Vec => {
  const i = MAN.index.get(id)!
  const [x, y, z, w] = [posed.orientation[i * 4]!, posed.orientation[i * 4 + 1]!, posed.orientation[i * 4 + 2]!, posed.orientation[i * 4 + 3]!]
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const len = (a: Vec): number => Math.hypot(a[0], a[1], a[2])
/** World yaw of the line from the right joint to the left one, degrees. */
const yawOf = (posed: PosedSkeleton, l: string, r: string): number => {
  const d = sub(at(posed, l), at(posed, r))
  return Math.atan2(-d[2], d[0]) * DEG
}
/** The time of the first key with a label, in an animation. */
const timeOf = (animation: BodyAnimation, label: string, after = 0): number => animation.keys.find((key) => key.label === label && key.t >= after)!.t
const impactOf = (animation: BodyAnimation): number => animation.events.find((event) => event.type === 'impact')!.t

describe('a strike plays as a sequence: the guard idle, set-up, drive, throw, contact, retraction, the idle again', () => {
  it('the guard idle is one breath, at a resting rate, and loops without a jump (first pose = last pose)', () => {
    const idle = CLIPS.find((clip) => clip.id === 'fight_guard')!
    expect(idle.keys[0]!.angles).toEqual(idle.keys[idle.keys.length - 1]!.angles)
    const breathsPerMinute = 60 / stances.idle.breathSeconds
    expect(breathsPerMinute).toBeGreaterThanOrEqual(12)
    expect(breathsPerMinute).toBeLessThanOrEqual(20)
    // it breathes (the thoracic spine extends, the clavicles rise at the middle of the breath) and bounces (the knees, every half bounce)
    const middle = idle.keys[Math.floor(idle.keys.length / 2)]!
    expect(middle.angles['clavicleL.elevation'] ?? 0).toBeGreaterThan((idle.keys[0]!.angles['clavicleL.elevation'] ?? 0) + 1.5)
    expect(middle.angles['thoracic.flexion'] ?? 0).toBeLessThan((idle.keys[0]!.angles['thoracic.flexion'] ?? 0) - 1.5)
    expect(idle.keys[1]!.angles['kneeL.flexion']!).toBeGreaterThan(idle.keys[0]!.angles['kneeL.flexion']! + 2)
  })

  it.each(STRIKE_IDS.map((id) => [id]))('%s: idle, then the phases in order, ending on the idle\'s first pose', (id) => {
    const animation = strikeOf(id)
    expect(animation.loop).toBe(true)
    const first = animation.keys[0]!
    const last = animation.keys[animation.keys.length - 1]!
    expect(last.angles).toEqual(first.angles)
    expect(last.rootOfLeg ?? 0).toBe(first.rootOfLeg ?? 0)
    const labels = animation.keys.map((key) => key.label).filter((label): label is string => label !== undefined)
    expect(labels[0]).toBe('breath')
    expect(labels.at(-1)).toBe('guard')
    // the idle lasts a whole breath before the set-up
    expect(timeOf(animation, 'setup')).toBeCloseTo(stances.idle.breathSeconds, 6)
    if ((PHASED as readonly string[]).includes(id)) expect(labels).toEqual(['breath', 'setup', 'drive', 'throw', 'contact', 'retraction', 'guard'])
  })

  it.each(PHASED.flatMap((id) => SKILL_LEVELS.map((level) => [id, level] as const)))('%s (%s): every phase lasts the measured (or declared) length of the level, at 1x', (id, level) => {
    const animation = strikeOf(id, level)
    const phases = TIMING[id]!.phases[level]
    const start = timeOf(animation, 'setup')
    const order = ['setup', 'drive', 'throw', 'contact', 'retraction'] as const
    const bounds = [...order.map((phase) => timeOf(animation, phase, start)), animation.duration]
    order.forEach((phase, k) => {
      const { ms, sd } = phases[phase]!
      const spread = sd ?? ms * strikeTiming.intervalWhenNoSd
      const length = (bounds[k + 1]! - bounds[k]!) * 1000
      expect(length, `${phase}: ${length.toFixed(0)} ms against ${ms} +- ${spread.toFixed(0)}`).toBeGreaterThanOrEqual(Math.max(0, ms - spread))
      expect(length).toBeLessThanOrEqual(ms + spread)
    })
    // the drive is the rotation's lead over the fist: 0.1 to 0.2 s (Sensors 2021)
    expect(bounds[2]! - bounds[1]!).toBeGreaterThanOrEqual(0.1)
    expect(bounds[2]! - bounds[1]!).toBeLessThanOrEqual(0.2)
  })

  it('the trained retraction is faster than the untrained one on every punch, as measured', () => {
    for (const id of PUNCHES) expect(TIMING[id]!.phases.trained.retraction!.ms, id).toBeLessThan(TIMING[id]!.phases.untrained.retraction!.ms)
  })

  it.each(PUNCHES.map((id) => [id]))('%s: the hand that does not strike stays at the chin the whole sequence', (id) => {
    const animation = strikeOf(id)
    const free = STRIKING[id] === 'L' ? 'R' : 'L'
    const sample = sampler(animation)
    // the fist's distance from the head (the chin it covers), which the trunk carries round as it turns
    const cover = (posed: PosedSkeleton): number => len(sub(at(posed, `wrist${free}`), at(posed, 'head')))
    const guard = cover(sample(0).posed)
    for (let t = 0; t <= animation.duration; t += 0.01) expect(Math.abs(cover(sample(t).posed) - guard), `t ${t.toFixed(2)}`).toBeLessThan(0.05)
  })
})

describe('the fist comes back slower than it went out', () => {
  // the fist rides the hips and the trunk out through the drive, so the throw covers only part of the way the retraction covers whole: a measured retraction can come out faster
  // than the throw, and the catalogue then plays it at the throw's pace (`backOverThrow`)
  it.each(PHASED.flatMap((id) => SKILL_LEVELS.map((skill) => [id, skill] as const)))('%s (%s): the fist\'s peak speed on the way back is under its peak in the blow', (id, skill) => {
    const animation = strikeOf(id, skill)
    const sample = sampler(animation)
    const wrist = `wrist${STRIKING[id] ?? 'R'}`
    const peak = (from: number, to: number): number => {
      let best = 0
      let previous = at(sample(from).posed, wrist)
      for (let t = from + 0.001; t <= to; t += 0.001) {
        const now = at(sample(t).posed, wrist)
        best = Math.max(best, len(sub(now, previous)) / 0.001)
        previous = now
      }
      return best
    }
    const out = peak(timeOf(animation, 'setup'), impactOf(animation))
    const back = peak(timeOf(animation, 'retraction'), timeOf(animation, 'guard') - 1e-6)
    // where the measured retraction would be faster, the catalogue stretches it until the fist peaks as in the throw: equal then, to the meter's 1% (64 samples in the generator,
    // 1 ms steps here)
    expect(back, `back ${back.toFixed(2)} m/s, out ${out.toFixed(2)} m/s`).toBeLessThanOrEqual(out * 1.01)
  })
})

describe('the feet stay planted through every strike', () => {
  // the kick stands on the front foot only; every other strike keeps both feet down
  const planted = (id: string): readonly ('L' | 'R')[] => (id === 'front_kick' ? ['L'] : ['L', 'R'])
  it.each([...PHASED, 'front_kick'].map((id) => [id]))('%s: each planted foot stays within 1.5 cm of the floor and its ball slides under 3 cm', (id) => {
    const animation = strikeOf(id)
    const sample = sampler(animation)
    const toes = (posed: PosedSkeleton, side: 'L' | 'R'): number => {
      const i = MAN.index.get(`toes${side}`)!
      return Math.min(posed.position[i * 3 + 1]!, posed.end[i * 3 + 1]!)
    }
    const start = { L: at(sample(0).posed, 'toesL'), R: at(sample(0).posed, 'toesR') }
    for (let t = 0; t <= animation.duration; t += 0.005) {
      const { posed } = sample(t)
      for (const side of planted(id)) {
        expect(toes(posed, side), `${side} at ${t.toFixed(3)} s`).toBeLessThan(0.015)
        // on the floor the ball does not slide: the keys hold it to the millimetre, the joint-space blend between keys lets it drift (a foot lock at run time is pending)
        const ball = at(posed, `toes${side}`)
        expect(Math.hypot(ball[0] - start[side][0], ball[2] - start[side][2]), `${side} slide at ${t.toFixed(3)} s`).toBeLessThan(0.03)
      }
    }
  })
})

describe('a combo is a list of strikes', () => {
  const combo = composeStrikes(['jab', 'punch_right', 'hook'])
  it('goes from one strike\'s way back into the next one\'s drive (the hands alternating: one blow\'s turn loads the next), the idle only at the ends, and loops on the idle', () => {
    const labels = combo.keys.map((key) => key.label).filter((label): label is string => label !== undefined)
    expect(labels).toEqual(['breath', 'setup', 'drive', 'throw', 'contact', 'retraction', 'drive', 'throw', 'contact', 'retraction', 'drive', 'throw', 'contact', 'retraction', 'guard'])
    expect(combo.events.filter((event) => event.type === 'impact')).toHaveLength(3)
    expect(combo.keys[combo.keys.length - 1]!.angles).toEqual(combo.keys[0]!.angles)
    // shorter than three strikes played one by one (no idle and no guard between them)
    const single = ['jab', 'punch_right', 'hook'].map((id) => strikeOf(id).duration - stances.idle.breathSeconds).reduce((a, b) => a + b, 0)
    expect(combo.duration - stances.idle.breathSeconds).toBeLessThan(single)
  })

  it('rejects an empty list and a clip that is not a strike', () => {
    expect(() => composeStrikes([])).toThrow()
    expect(() => composeStrikes(['knife_slash'])).toThrow()
  })
})

describe('the kinetic chain: hips, then shoulders, then the fist', () => {
  /** The time (from the set-up's end) each of pelvis yaw, shoulder-line yaw and fist travel reaches half of its change from the loaded pose to the impact, and the peak speeds. */
  const chainOf = (id: string, skill: SkillLevel) => {
    const animation = strikeOf(id, skill)
    const side = STRIKING[id]!
    const sample = sampler(animation)
    const t0 = timeOf(animation, 'drive')
    const t1 = impactOf(animation)
    const read = (t: number) => {
      const { posed } = sample(t)
      return { pelvis: yawOf(posed, 'hipL', 'hipR'), shoulders: yawOf(posed, 'shoulderL', 'shoulderR'), fist: at(posed, `wrist${side}`) }
    }
    const start = read(t0)
    const end = read(t1)
    const half = { pelvis: NaN, shoulders: NaN }
    let previous = start
    const peak = { pelvis: { v: 0, t: 0 }, fist: { v: 0, t: 0 } }
    const dt = 0.001
    for (let t = t0 + dt; t <= t1 + 1e-9; t += dt) {
      const now = read(t)
      for (const part of ['pelvis', 'shoulders'] as const) if (Number.isNaN(half[part]) && Math.abs(now[part] - start[part]) >= Math.abs(end[part] - start[part]) / 2) half[part] = t - t0
      const pelvisSpeed = Math.abs(now.pelvis - previous.pelvis) / dt
      const fistSpeed = len(sub(now.fist, previous.fist)) / dt
      if (pelvisSpeed > peak.pelvis.v) peak.pelvis = { v: pelvisSpeed, t: t - t0 }
      if (fistSpeed > peak.fist.v) peak.fist = { v: fistSpeed, t: t - t0 }
      previous = now
    }
    return { half, peak, turn: { pelvis: end.pelvis - start.pelvis, shoulders: end.shoulders - start.shoulders } }
  }
  it.each((['hook', 'uppercut', 'uppercut_lead'] as const).flatMap((id) => SKILL_LEVELS.map((level) => [id, level] as const)))('%s (%s): the hips lead the shoulders and the fist', (id, level) => {
    const { half, peak, turn } = chainOf(id, level)
    expect(Math.abs(turn.pelvis), 'the hips turn').toBeGreaterThan(15)
    // the shoulders turn with the hips or after them, never ahead; the hips are at their fastest before the fist is
    expect(half.pelvis, `hips half way at ${(half.pelvis * 1000).toFixed(0)} ms, shoulders ${(half.shoulders * 1000).toFixed(0)}`).toBeLessThanOrEqual(half.shoulders)
    expect(peak.pelvis.t, `hips peak at ${(peak.pelvis.t * 1000).toFixed(0)} ms, fist at ${(peak.fist.t * 1000).toFixed(0)}`).toBeLessThan(peak.fist.t)
    // and the fist is at its fastest in the throw (after the drive), where the measured throw puts it
    expect(peak.fist.t, 'fist peak after the drive').toBeGreaterThan(half.pelvis)
  })
})

describe('hook: a horizontal arc at shoulder height on the pivoting lead foot', () => {
  const hook = strikeOf('hook')
  const sample = sampler(hook)
  const guard = sample(0)
  const footYaw = (posed: PosedSkeleton): number => {
    const v = rotate(posed, 'ankleL', [0, 0, 1])
    return Math.atan2(v[0], v[2]) * DEG
  }
  const guardFoot = footYaw(guard.posed)
  const guardHeel = at(guard.posed, 'ankleL')[1]
  const shoulderHeight = at(guard.posed, 'shoulderL')[1]
  it('at the impact the elbow is near 90 degrees, the forearm about horizontal, the fist at shoulder height, palm down or in', () => {
    const { posed, pose } = sample(impactOf(hook))
    const elbow = pose[poseSlot(MAN, 'elbowL', 'flexion')]!
    expect(elbow).toBeGreaterThanOrEqual(75)
    expect(elbow).toBeLessThanOrEqual(105)
    const forearm = sub(at(posed, 'wristL'), at(posed, 'elbowL'))
    expect(Math.abs(Math.asin(forearm[1] / len(forearm)) * DEG), 'forearm tilt from horizontal').toBeLessThan(20)
    expect(Math.abs(at(posed, 'wristL')[1] - shoulderHeight)).toBeLessThan(0.08)
    const palm = rotate(posed, 'wristL', [-1, 0, 0])
    expect(palm[2], 'the palm does not face the target').toBeLessThan(0.5)
  })
  it('the fist sweeps across the body (toward the midline) from the loaded pose to the impact, not straight ahead', () => {
    const from = at(sample(timeOf(hook, 'drive')).posed, 'wristL')
    const to = at(sample(impactOf(hook)).posed, 'wristL')
    expect(from[0] - to[0], 'sideways travel to the right').toBeGreaterThan(0.1)
    expect(Math.abs(to[1] - from[1]), 'it stays level').toBeLessThan(0.1)
  })
  it('the lead foot pivots on its ball: it turns in with the hips and its heel rises', () => {
    const { posed } = sample(impactOf(hook))
    expect(guardFoot - footYaw(posed), 'turn of the lead foot, degrees').toBeGreaterThan(15)
    expect(at(posed, 'ankleL')[1] - guardHeel, 'heel up').toBeGreaterThan(0.03)
  })
})

describe.each([['uppercut', 'R'], ['uppercut_lead', 'L']] as const)('%s: the legs drop and drive, the fist rises in front of the body', (id, side) => {
  const uppercut = strikeOf(id)
  const sample = sampler(uppercut)
  const guard = sample(0).pose.slice()
  const knee = (pose: Float64Array, side: 'L' | 'R'): number => pose[poseSlot(MAN, `knee${side}`, 'flexion')]!
  it('the set-up bends the knees (the level drops) and the legs extend again by the impact (the body rises)', () => {
    const pelvisAt = (t: number): number => at(sample(t).posed, 'pelvis')[1]
    const level = { guard: pelvisAt(0), loaded: pelvisAt(timeOf(uppercut, 'drive')), impact: pelvisAt(impactOf(uppercut)) }
    const loaded = sample(timeOf(uppercut, 'drive')).pose.slice()
    const impact = sample(impactOf(uppercut)).pose.slice()
    expect(level.loaded, 'the level drops').toBeLessThan(level.guard - 0.02)
    expect(level.impact, 'and rises').toBeGreaterThan(level.loaded + 0.04)
    expect(knee(loaded, 'L'), 'front knee in the set-up').toBeGreaterThan(knee(guard, 'L') + 8)
    expect(knee(loaded, 'R'), 'rear knee in the set-up').toBeGreaterThanOrEqual(knee(guard, 'R') - 1)
    expect(knee(impact, 'L') + knee(impact, 'R'), 'the knees extend').toBeLessThan(knee(loaded, 'L') + knee(loaded, 'R') - 20)
  })
  it('the fist rises mostly upward from the chest to the chin, close in front of the body, palm toward the puncher, elbow near 90', () => {
    const loaded = sample(timeOf(uppercut, 'drive')).posed
    const from = at(loaded, `wrist${side}`)
    const chest = at(loaded, 'thoracic')
    const shoulder = at(loaded, `shoulder${side}`)
    const { posed, pose } = sample(impactOf(uppercut))
    const to = at(posed, `wrist${side}`)
    const rise = to[1] - from[1]
    expect(rise).toBeGreaterThan(0.25)
    expect(rise, 'more up than forward').toBeGreaterThan(Math.abs(to[2] - from[2]))
    expect(from[1], 'starts low, at the chest').toBeLessThan(shoulder[1] - 0.15)
    expect(from[2] - chest[2], 'close in front of the body').toBeLessThan(0.35)
    expect(Math.abs(to[1] - at(posed, 'head')[1]), 'at the chin').toBeLessThan(0.12)
    const palm = rotate(posed, `wrist${side}`, [side === 'L' ? -1 : 1, 0, 0])
    expect(palm[2], 'the palm faces the puncher').toBeLessThan(-0.5)
    const elbow = pose[poseSlot(MAN, `elbow${side}`, 'flexion')]!
    expect(elbow).toBeGreaterThanOrEqual(80)
    expect(elbow).toBeLessThanOrEqual(110)
  })
})

describe('shove: a set-up brings the hands to the chest before the push', () => {
  const shove = strikeOf('shove_two_hands')
  const sample = sampler(shove)
  it('the set-up lasts at least 0.2 s and ends with the hands at the chest, elbows bent, palms forward, before any extension', () => {
    const t0 = timeOf(shove, 'setup')
    const t1 = timeOf(shove, 'drive')
    expect(t1 - t0).toBeGreaterThanOrEqual(0.2)
    const start = sample(t0).posed
    const startHand = at(start, 'wristR')
    const { posed, pose } = sample(t1)
    const hand = at(posed, 'wristR')
    expect(len(sub(hand, startHand)), 'the hands move during the set-up').toBeGreaterThan(0.1)
    // in the chest's frame: in front of the sternum (the chest is about 0.1 m deep in front of the shoulder joints) and no wider than the shoulders (elbows in, not flared)
    const forward = rotate(posed, 'thoracic', [0, 0, 1])
    const across = rotate(posed, 'thoracic', [1, 0, 0])
    const shoulderL = at(posed, 'shoulderL')
    const shoulderR = at(posed, 'shoulderR')
    const middle: Vec = [(shoulderL[0] + shoulderR[0]) / 2, (shoulderL[1] + shoulderR[1]) / 2, (shoulderL[2] + shoulderR[2]) / 2]
    const halfWidth = len(sub(shoulderL, shoulderR)) / 2
    const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    for (const side of ['L', 'R'] as const) {
      const offset = sub(at(posed, `wrist${side}`), middle)
      expect(dot(offset, forward), `wrist ${side} in front of the chest, 0.1 to 0.25 m ahead of the shoulder line (the sternum is about 0.1 m ahead of it)`).toBeGreaterThan(0.1)
      expect(dot(offset, forward)).toBeLessThan(0.25)
      expect(Math.abs(dot(offset, across)), `wrist ${side} inside the shoulders`).toBeLessThan(halfWidth)
    }
    for (const side of ['L', 'R'] as const) {
      expect(pose[poseSlot(MAN, `elbow${side}`, 'flexion')]!, `elbow ${side}`).toBeGreaterThan(80)
      const wrist = at(posed, `wrist${side}`)
      expect(wrist[1], 'at the chest').toBeGreaterThan(at(posed, 'thoracic')[1] - 0.1)
      expect(wrist[1]).toBeLessThan(at(posed, `shoulder${side}`)[1])
      const palm = rotate(posed, `wrist${side}`, [side === 'L' ? -1 : 1, 0, 0])
      expect(palm[2], `palm ${side} forward`).toBeGreaterThan(0.5)
    }
  })
  it('the knees bend in the set-up (the legs load) and the arms extend only after it', () => {
    const guard = sample(0).pose.slice()
    const pose = sample(timeOf(shove, 'drive')).pose.slice()
    expect(pose[poseSlot(MAN, 'kneeL', 'flexion')]!).toBeGreaterThan(guard[poseSlot(MAN, 'kneeL', 'flexion')]!)
    const impact = sample(impactOf(shove)).pose
    expect(impact[poseSlot(MAN, 'elbowR', 'flexion')]!).toBeLessThan(pose[poseSlot(MAN, 'elbowR', 'flexion')]! - 60)
  })
})

describe('playing a sequence allocates nothing per frame', () => {
  it('samples a strike and a combo frame after frame with no allocation', async () => {
    const compiled = [compileSequence(MAN, strikeOf('uppercut')), compileSequence(MAN, composeStrikes(['jab', 'punch_right', 'hook', 'uppercut']))]
    const pose = createPose(MAN)
    const posed = createPosedSkeleton(MAN)
    let t = 0
    let frames = 0
    const frame = (): void => {
      t += 1 / 60
      samplePose(compiled[Math.floor(frames++ / 30) % compiled.length]!, t, pose)
      poseSkeleton(MAN, pose, posed)
    }
    let run = { medianBytes: Infinity, frames: 0 }
    for (let batch = 0; batch < 30 && !(run.frames > 10 && run.medianBytes <= 512); batch++) {
      for (let i = 0; i < 200; i++) frame()
      await new Promise((done) => setTimeout(done, 10))
      run = await measureFrames(frame, 40)
    }
    expect(run.frames).toBeGreaterThan(10)
    expect(run.medianBytes).toBeLessThanOrEqual(512)
  })
})
