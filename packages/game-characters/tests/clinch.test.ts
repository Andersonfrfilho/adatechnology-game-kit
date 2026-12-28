import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** The rule and the clock of the standing clinch (`skeleton/clinch.ts`): how long a hold lasts, how it ends, and that it always does. */
const FRESH = { tiredness: 0, strength: 1 }
const run = (clinch: pure.Clinch, dt = 1 / 60, at: (seconds: number) => void = () => undefined): { seconds: number; events: string[] } => {
  const events: string[] = []
  let seconds = 0
  while (clinch.phase !== 'over' && seconds < 20) {
    at(seconds)
    events.push(...clinch.step(dt))
    seconds += dt
  }
  return { seconds, events }
}

describe('how a clinch ends', () => {
  it('lasts from one to two and a half seconds, and every way out comes up', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 100; i++) {
      const plan = pure.clinchPlanOf({ holder: FRESH, held: FRESH, rolls: [(i % 10) / 10, i / 100] })
      seen.add(plan.ending)
      expect(plan.seconds).toBeGreaterThanOrEqual(1)
      expect(plan.seconds).toBeLessThanOrEqual(2.5)
    }
    expect([...seen].sort()).toEqual(['broken', 'knee', 'shove'])
  })
  it('a strong and fresh body breaks out sooner than a weak or a tired one', () => {
    const breaks = (held: pure.ClinchFighter): number => {
      for (let roll = 0; roll <= 1; roll += 0.01) {
        const plan = pure.clinchPlanOf({ holder: FRESH, held, rolls: [roll, 0] })
        if (plan.ending === 'broken') return plan.seconds
      }
      return Infinity
    }
    expect(breaks({ tiredness: 0, strength: 1.3 })).toBeLessThan(breaks(FRESH))
    expect(breaks(FRESH)).toBeLessThan(breaks({ tiredness: 0.3, strength: 1 }))
    expect(breaks({ tiredness: 0.8, strength: 1 })).toBe(Infinity)
    const of = (stature: number, sex: 'male' | 'female', age: number): number => pure.clinchStrengthOf({ stature, sex, age })
    expect(of(1.76, 'male', 30)).toBeCloseTo(1, 6)
    expect(of(1.76, 'male', 75)).toBeLessThan(0.7)
    expect(of(1.9, 'male', 30)).toBeGreaterThan(of(1.6, 'female', 30))
  })
  it('a spent body has no knee in it: it shoves', () => {
    for (const roll of [0, 0.3, 0.6, 0.99]) expect(pure.clinchPlanOf({ holder: { tiredness: 0.9, strength: 1 }, held: { tiredness: 1, strength: 0.5 }, rolls: [0, roll] }).ending).toBe('shove')
  })
  it('passes through every moment once, whatever the frames, one of half a second too', () => {
    for (const ending of ['shove', 'knee', 'release', 'broken'] as const) for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.5]) {
      const clinch = pure.createClinch({ seconds: 1.3, ending })
      const { seconds, events } = run(clinch, dt)
      expect(events).toEqual(ending === 'knee' ? ['held', 'knee', 'parted', 'over'] : ['held', 'parted', 'over'])
      expect(seconds).toBeLessThan(1.3 + pure.CLINCH.reach + pure.CLINCH.knee + pure.CLINCH.kneeStays + pure.CLINCH.leave + dt * 3)
      expect(clinch.grip).toBe(0)
      expect(clinch.by).toBe(ending === 'broken' ? 1 : 0)
    }
  })
  it('the grip comes and goes with no jump', () => {
    const clinch = pure.createClinch({ seconds: 1, ending: 'knee' })
    let grip = 0, knee = 0, most = 0
    run(clinch, 1 / 60, () => {
      most = Math.max(most, Math.abs(clinch.grip - grip), Math.abs(clinch.knee - knee))
      grip = clinch.grip
      knee = clinch.knee
    })
    expect(most).toBeLessThan(0.1)
  })
})

describe('the one held gets out of it', () => {
  it('by three pulls at most, fresh, and a few more spent', () => {
    for (const [tiredness, pulls] of [[0, 3], [1, 4]] as const) {
      const clinch = pure.createClinch({ seconds: 2.2, ending: 'shove' })
      let pulled = 0
      const { seconds } = run(clinch, 1 / 60, (t) => {
        if (pulled < pulls && t >= 0.5 + pulled * 0.1) {
          clinch.pull(tiredness)
          pulled++
        }
      })
      expect(clinch.ending).toBe('broken')
      expect(clinch.by).toBe(1)
      expect(seconds).toBeLessThan(1.7)
    }
  })
  it('by a knee or a shove of its own at once, pressed while the arms still come too', () => {
    for (const how of ['knee', 'shove'] as const) {
      const clinch = pure.createClinch({ seconds: 2.2, ending: 'release' })
      clinch.step(0.1)
      clinch.breakBy(how)
      const { seconds, events } = run(clinch)
      expect(clinch.by).toBe(1)
      expect(events.includes('knee')).toBe(how === 'knee')
      expect(seconds).toBeLessThan(1.8)
    }
  })
  it('let go at any moment, it only parts', () => {
    for (const at of [0.1, 0.6, 1.6, 1.9, 2.2]) {
      const clinch = pure.createClinch({ seconds: 1, ending: 'knee' })
      for (let t = 0; t < at; t += 1 / 60) clinch.step(1 / 60)
      clinch.letGo()
      const { seconds } = run(clinch)
      expect(seconds).toBeLessThan(pure.CLINCH.leave + 0.05)
      expect(clinch.grip).toBe(0)
    }
  })
})
