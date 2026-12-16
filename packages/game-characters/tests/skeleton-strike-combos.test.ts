import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import attackClips from '../src/skeleton/clips/attack-clips.json'
import strikeTiming from '../src/skeleton/clips/strike-timing.json'
import { COMBOS, SKILL_LEVELS, composeStrikes } from '../src/skeleton/animation-catalogue'
import type { BodyAnimation, SkillLevel, StrikePhase } from '../src/skeleton/animation-catalogue'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import type { SequenceKey } from '../src/skeleton/demo-sequences'
import { handTargetPosition } from '../src/skeleton/hand-targets'
import type { HandTargets } from '../src/skeleton/hand-targets'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { PosedSkeleton } from '../src/skeleton/skeleton'

/**
 * The classic combinations (ExpertBoxing's seven basic combinations, the punch numbers of the gyms: 1 jab, 2 cross, 3 lead hook, 5 lead uppercut, 6 rear uppercut), each a list
 * of strikes in `composeStrikes`, at the real speed of each level:
 * - order: the strikes land in the listed order, one impact each, the guard idle only before the first and after the last; between strikes the body never goes back to the guard.
 * - time: from one impact to the next lasts the interval measured by Piorkowski et al. 2011 (Sports Biomechanics 10(1):1-11; 1.06 s for three intervals with the hands
 *   alternating, 1.35 s with one hand), the untrained interval scaled by the levels' single punches; each throw lasts its measured length; the hold on the target is cut short,
 *   never under the declared least, and only that floor may make an interval longer.
 * - the free hand: through every throw and contact the hand that does not strike is at its guard place at the chin.
 * - the way back is never faster than the blow: the returning fist's peak speed, on the body held where its blow left it and then in the chest's frame while the next blow turns
 *   the body, is under the blow's peak.
 * - the hips: with the hands alternating, each blow turns the pelvis toward its own side from where the last one left it (the rear hand to the left, the lead hand to the right).
 * - the feet: planted (no listed combination steps), the balls on the floor and sliding under 3 cm.
 * - playing a combination allocates nothing per frame.
 */
const MAN = buildSkeleton(bodyMeasuresOf({ stature: 1.756, sex: 'male', age: 30 }))
type Vec = [number, number, number]
type Clip = { id: string; side?: 'L' | 'R' | 'both'; keys: SequenceKey[] }
const CLIPS = attackClips.clips as unknown as Clip[]
const sideOf = (id: string): 'L' | 'R' => CLIPS.find((clip) => clip.id === id)!.side as 'L' | 'R'
const TIMING = strikeTiming.strikes as unknown as Record<string, { phases: Record<SkillLevel, Partial<Record<StrikePhase, { ms: number }>>> }>
const COMBO = strikeTiming.combos
const GUARD = CLIPS.find((clip) => clip.id === 'fight_guard')!.keys[0]!
const CASES = COMBOS.flatMap((combo) => SKILL_LEVELS.map((skill) => [combo.numbers, skill] as const))
const comboOf = (numbers: string) => COMBOS.find((combo) => combo.numbers === numbers)!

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
/** A point in the chest's frame (from the thoracic joint, along its axes). */
const inChest = (posed: PosedSkeleton, p: Vec): Vec => {
  const i = MAN.index.get('thoracic')!
  const d: Vec = [p[0] - posed.position[i * 3]!, p[1] - posed.position[i * 3 + 1]!, p[2] - posed.position[i * 3 + 2]!]
  const [x, y, z, w] = [-posed.orientation[i * 4]!, -posed.orientation[i * 4 + 1]!, -posed.orientation[i * 4 + 2]!, posed.orientation[i * 4 + 3]!]
  const tx = 2 * (y * d[2] - z * d[1])
  const ty = 2 * (z * d[0] - x * d[2])
  const tz = 2 * (x * d[1] - y * d[0])
  return [d[0] + w * tx + y * tz - z * ty, d[1] + w * ty + z * tx - x * tz, d[2] + w * tz + x * ty - y * tx]
}
const impactsOf = (animation: BodyAnimation): number[] => animation.events.filter((event) => event.type === 'impact').map((event) => event.t)
/** The time of the last key labelled `label` before `t`. */
const lastBefore = (animation: BodyAnimation, label: string, t: number): number => animation.keys.filter((key) => key.label === label && key.t < t).at(-1)!.t
const firstAfter = (animation: BodyAnimation, label: string, t: number): number => animation.keys.find((key) => key.label === label && key.t > t)!.t
/** The fist's peak speed (m/s) over [from, to], in the world or in the chest's frame. */
const peakSpeed = (sample: ReturnType<typeof sampler>, side: 'L' | 'R', from: number, to: number, frame: 'world' | 'chest'): number => {
  // half a millisecond: the generator reads the same peaks at 64 steps a stretch (about 1 ms on the shortest), so both sample them about as finely
  const dt = 1 / 2000
  let peak = 0
  let previous: Vec | undefined
  for (let t = from; t <= to + 1e-9; t += dt) {
    const { posed } = sample(t)
    const world = at(posed, `wrist${side}`)
    const p = frame === 'world' ? world : inChest(posed, world)
    if (previous) peak = Math.max(peak, Math.hypot(p[0] - previous[0], p[1] - previous[1], p[2] - previous[2]) / dt)
    previous = p
  }
  return peak
}
const sameHand = (a: string, b: string): boolean => sideOf(a) === sideOf(b)
const untrainedOverTrained = (): number => {
  const whole = (id: string, skill: SkillLevel): number => (['throw', 'contact', 'retraction'] as const).reduce((sum, phase) => sum + TIMING[id]!.phases[skill][phase]!.ms, 0)
  const ratios = COMBO.interval.untrainedFrom.map((id) => whole(id, 'untrained') / whole(id, 'trained'))
  return ratios.reduce((a, b) => a + b, 0) / ratios.length
}

describe('the classic combinations are lists of strikes', () => {
  it('holds the six combinations of the numbering, each punch number its strike', () => {
    expect(COMBOS.map((combo) => combo.numbers)).toEqual(['1-2', '1-1-2', '1-2-3', '1-2-3-2', '1-6-3-2', '1-2-5-2'])
    expect(comboOf('1-6-3-2').strikes).toEqual(['jab', 'uppercut', 'hook', 'punch_right'])
    expect(comboOf('1-2-5-2').strikes).toEqual(['jab', 'punch_right', 'uppercut_lead', 'punch_right'])
    // odd numbers the lead (left) hand, even the rear (orthodox)
    for (const combo of COMBOS) combo.numbers.split('-').forEach((n, k) => expect(sideOf(combo.strikes[k]!), `${combo.numbers} punch ${n}`).toBe(Number(n) % 2 === 1 ? 'L' : 'R'))
  })

  it.each(CASES)('%s (%s): the strikes land in order, the guard only at the ends, each strike in its phases', (numbers, skill) => {
    const combo = comboOf(numbers)
    const animation = composeStrikes(combo.strikes, skill)
    expect(impactsOf(animation)).toHaveLength(combo.strikes.length)
    const labels = animation.keys.map((key) => key.label).filter((label): label is string => label !== undefined)
    const expected = ['breath', 'setup', 'drive', 'throw', 'contact']
    combo.strikes.slice(1).forEach((id, n) => expected.push('retraction', ...(sameHand(combo.strikes[n]!, id) ? ['setup'] : []), 'drive', 'throw', 'contact'))
    expected.push('retraction', 'guard')
    expect(labels).toEqual(expected)
    // between the first strike's set-up and the last one's way back no key is the guard
    const from = firstAfter(animation, 'setup', 0)
    const to = lastBefore(animation, 'retraction', animation.duration)
    const middle = animation.keys.filter((key) => key.t > from && key.t <= to)
    for (const key of middle) expect(Object.keys(GUARD.angles).every((name) => key.angles[name] === GUARD.angles[name]), `key at ${key.t.toFixed(3)} s is the guard`).toBe(false)
    // each throw lasts its measured length at the level
    impactsOf(animation).forEach((impact, n) => {
      const throwMs = TIMING[combo.strikes[n]!]!.phases[skill].throw!.ms
      expect((impact - lastBefore(animation, 'throw', impact)) * 1000, `${combo.strikes[n]} throw`).toBeCloseTo(throwMs, 3)
    })
    // the loop ends on the idle's first pose
    expect(animation.keys[animation.keys.length - 1]!.angles).toEqual(animation.keys[0]!.angles)
  })

  it.each(CASES)('%s (%s): from one impact to the next lasts the measured interval (only the least hold on the target may make it longer)', (numbers, skill) => {
    const combo = comboOf(numbers)
    const animation = composeStrikes(combo.strikes, skill)
    const impacts = impactsOf(animation)
    for (let n = 1; n < impacts.length; n++) {
      const same = sameHand(combo.strikes[n - 1]!, combo.strikes[n]!)
      const trained = (same ? COMBO.interval.sameHand : COMBO.interval.alternating).trained.ms
      const interval = skill === 'trained' ? trained : trained * untrainedOverTrained()
      const gap = (impacts[n]! - impacts[n - 1]!) * 1000
      const hold = (firstAfter(animation, 'retraction', impacts[n - 1]!) - impacts[n - 1]!) * 1000
      if (Math.abs(gap - interval) > 0.5) {
        expect(hold, `${combo.strikes[n - 1]} to ${combo.strikes[n]}: the interval grew only for the least hold`).toBeCloseTo(COMBO.minContact.ms, 3)
        expect(gap).toBeGreaterThan(interval)
      }
      expect(hold, 'the fist stays on the target at least the declared least').toBeGreaterThanOrEqual(COMBO.minContact.ms - 1e-6)
    }
  })

  it.each(CASES)('%s (%s): through every throw and contact the free hand is at its guard place at the chin, to 3 cm', (numbers, skill) => {
    const combo = comboOf(numbers)
    const animation = composeStrikes(combo.strikes, skill)
    const sample = sampler(animation)
    const target = new Float64Array(3)
    const guardHands = GUARD.hands as HandTargets
    impactsOf(animation).forEach((impact, n) => {
      const free = sideOf(combo.strikes[n]!) === 'L' ? 'R' : 'L'
      const from = lastBefore(animation, 'throw', impact)
      const to = firstAfter(animation, 'retraction', impact)
      for (let t = from; t <= to; t += 0.01) {
        const { posed } = sample(t)
        handTargetPosition(MAN, posed, free, guardHands[free]!, target)
        const wrist = at(posed, `wrist${free}`)
        expect(Math.hypot(wrist[0] - target[0]!, wrist[1] - target[1]!, wrist[2] - target[2]!), `${combo.strikes[n]}: free hand ${free} at ${t.toFixed(3)} s`).toBeLessThan(0.03)
      }
    })
  })

  it.each(CASES)('%s (%s): every returning fist peaks no faster than its blow', (numbers, skill) => {
    const combo = comboOf(numbers)
    const animation = composeStrikes(combo.strikes, skill)
    const sample = sampler(animation)
    const impacts = impactsOf(animation)
    impacts.forEach((impact, n) => {
      const side = sideOf(combo.strikes[n]!)
      const out = peakSpeed(sample, side, lastBefore(animation, 'throw', impact), impact, 'world')
      const hold = firstAfter(animation, 'retraction', impact)
      const label = `${combo.strikes[n]} (${n + 1})`
      if (n === impacts.length - 1) {
        expect(peakSpeed(sample, side, hold, animation.duration, 'world'), `${label}: back to the guard`).toBeLessThanOrEqual(out * 1.01)
        return
      }
      const loaded = firstAfter(animation, 'drive', hold)
      const turning = firstAfter(animation, 'throw', loaded - 1e-9)
      if (sameHand(combo.strikes[n]!, combo.strikes[n + 1]!)) {
        expect(peakSpeed(sample, side, hold, loaded, 'world'), `${label}: back to load again`).toBeLessThanOrEqual(out * 1.01)
        return
      }
      // the arm alone on the held body, then the hand in the chest while the next blow turns it (1 percent: the sampling of the peaks)
      expect(peakSpeed(sample, side, hold, loaded, 'world'), `${label}: way back on the held body`).toBeLessThanOrEqual(out * 1.01)
      expect(peakSpeed(sample, side, loaded, turning, 'chest'), `${label}: to the guard as the next blow turns`).toBeLessThanOrEqual(out * 1.01)
    })
  })

  it.each(CASES)('%s (%s): with the hands alternating each blow turns the hips toward its own side from where the last one left them', (numbers, skill) => {
    const combo = comboOf(numbers)
    const animation = composeStrikes(combo.strikes, skill)
    const sample = sampler(animation)
    const twist = poseSlot(MAN, 'pelvis', 'twist')
    const turns = impactsOf(animation).map((impact) => sample(impact).pose[twist]!)
    for (let n = 1; n < turns.length; n++) {
      if (sameHand(combo.strikes[n - 1]!, combo.strikes[n]!)) continue
      const turn = turns[n]! - turns[n - 1]!
      // the rear (right) hand turns the pelvis to the left (+), the lead hand to the right (-)
      expect(Math.sign(turn), `${combo.strikes[n - 1]} to ${combo.strikes[n]}: ${turn.toFixed(1)} degrees`).toBe(sideOf(combo.strikes[n]!) === 'R' ? 1 : -1)
      expect(Math.abs(turn)).toBeGreaterThan(2)
    }
  })

  it.each(CASES)('%s (%s): the feet stay planted, within 1.5 cm of the floor, the balls sliding under 3 cm', (numbers, skill) => {
    const animation = composeStrikes(comboOf(numbers).strikes, skill)
    const sample = sampler(animation)
    const start = { L: at(sample(0).posed, 'toesL'), R: at(sample(0).posed, 'toesR') }
    for (let t = 0; t < animation.duration; t += 0.01) {
      const { posed } = sample(t)
      for (const side of ['L', 'R'] as const) {
        const ball = at(posed, `toes${side}`)
        expect(ball[1] - start[side][1], `${side} at ${t.toFixed(3)} s`).toBeLessThan(0.015)
        expect(Math.hypot(ball[0] - start[side][0], ball[2] - start[side][2]), `${side} slide at ${t.toFixed(3)} s`).toBeLessThan(0.03)
      }
    }
  })

  it('a combination of strikes not in phases (a kick) is refused', () => {
    expect(() => composeStrikes(['jab', 'front_kick'])).toThrow()
  })
})

describe('playing a combination allocates nothing per frame', () => {
  it('samples every combination frame after frame with no allocation', async () => {
    const compiled = COMBOS.map((combo) => compileSequence(MAN, composeStrikes(combo.strikes)))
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
