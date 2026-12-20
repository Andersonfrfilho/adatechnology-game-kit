import { describe, expect, it } from 'vitest'

import { DEFENCE_READING, SLIP_HOLD, SLIP_RETURN, defenceReadingOf, guardAnswerOf, guardRaisedOf, kickAnswerOf, kickDefenceOf, kickDefencesOf, readingOutcomeOf, slipWeightOf } from '../src/skeleton/index'
import { duelReactionOf } from '../src/skeleton/interaction/index'

/**
 * The defence picked by reading the blow, not drawn (owner, 2026-12-20): a punch to the head is met with the guard up, one to the body with the elbows down, a kick with the shin raised or a step back,
 * a sweep with the foot lifted; the reaction time and the share of misread blows are the skill's numbers (`DEFENCE_READING`), configurable. The same blow gets the same answer for every roll the
 * body does not fail.
 */
describe('the defence read from the blow', () => {
  it('answers a punch by its height: the head with the guard up, the body with the elbows down', () => {
    expect(guardAnswerOf('head')).toBe('high')
    expect(guardAnswerOf('body')).toBe('low')
    expect(guardRaisedOf('head', false)).toBe('high')
    expect(guardRaisedOf('body', false)).toBe('low')
    // misread: the other guard
    expect(guardRaisedOf('head', true)).toBe('low')
    expect(guardRaisedOf('body', true)).toBe('high')
  })

  it('answers a kick by what it is: check a front kick or a kick to the thigh, step back from one that comes round, lift the foot from a sweep', () => {
    expect(kickAnswerOf({ kind: 'front', target: 'trunk' })).toBe('check')
    expect(kickAnswerOf({ kind: 'round', target: 'thigh' })).toBe('check')
    expect(kickAnswerOf({ kind: 'round', target: 'ribs' })).toBe('back')
    expect(kickAnswerOf({ kind: 'side', target: 'trunk' })).toBe('back')
    expect(kickAnswerOf({ kind: 'sweep', target: 'foot' })).toBe('lift')
  })

  it('the same kick gets the same defence at every roll the body does not fail: no draw among the defences', () => {
    for (const skill of ['trained', 'untrained'] as const) {
      const reading = DEFENCE_READING[skill]
      for (const kind of ['front', 'side', 'round'] as const) {
        const seen = new Set<string>()
        for (let k = 0; k < 100; k++) {
          const roll = reading.error + (1 - reading.error) * (k / 100)
          seen.add(kickDefenceOf(kind, 'trunk', roll, reading))
        }
        expect([...seen], `${skill} ${kind}`).toHaveLength(1)
      }
    }
  })

  it('fails only by the skill: a roll under the error is taken, a blow within the reaction time is taken, the error rate measured on 10000 rolls matches the number', () => {
    for (const skill of ['trained', 'untrained'] as const) {
      const reading = DEFENCE_READING[skill]
      expect(kickDefenceOf('front', 'trunk', reading.error - 1e-9, reading)).toBe('take')
      expect(kickDefenceOf('front', 'trunk', reading.error, reading)).toBe('check')
      expect(kickDefenceOf('front', 'trunk', 0.99, reading, reading.reaction)).toBe('take')
      expect(readingOutcomeOf(reading, reading.reaction + 0.01, 0.99)).toBe('meets')
      let taken = 0
      for (let k = 0; k < 10000; k++) if (kickDefenceOf('round', 'ribs', (k + 0.5) / 10000, reading) === 'take') taken++
      expect(taken / 10000).toBeCloseTo(reading.error, 2)
    }
    // a trained body reacts sooner and misreads less than an untrained one
    expect(DEFENCE_READING.trained.reaction).toBeLessThan(DEFENCE_READING.untrained.reaction)
    expect(DEFENCE_READING.trained.error).toBeLessThan(DEFENCE_READING.untrained.error)
  })

  it('takes the reading as a parameter: a body that never fails and reacts in no time meets every kick, one that always fails meets none', () => {
    expect(kickDefenceOf('front', 'trunk', 0, { reaction: 0, error: 0 }, 0.05)).toBe('check')
    expect(kickDefenceOf('front', 'trunk', 0.99, { reaction: 0, error: 1 }, 0.5)).toBe('take')
  })
})

describe('the slip begins with the blow\'s set-up', () => {
  const trained = defenceReadingOf('trained')
  const toContact = 0.55
  it('is nothing while it reads the blow (its reaction), then goes off the line, all the way off at the contact', () => {
    expect(slipWeightOf(trained, toContact, 0)).toBe(0)
    expect(slipWeightOf(trained, toContact, trained.reaction)).toBe(0)
    const early = slipWeightOf(trained, toContact, trained.reaction + 0.1)
    expect(early).toBeGreaterThan(0.05)
    expect(early).toBeLessThan(1)
    // half the way between its reaction and the contact: already past a third of the slip, not waiting for the impact
    expect(slipWeightOf(trained, toContact, (trained.reaction + toContact) / 2)).toBeCloseTo(0.5, 6)
    expect(slipWeightOf(trained, toContact, toContact)).toBeCloseTo(1, 6)
  })
  it('is held at the contact and comes back after, never past 1', () => {
    expect(slipWeightOf(trained, toContact, toContact + SLIP_HOLD)).toBe(1)
    expect(slipWeightOf(trained, toContact, toContact + SLIP_HOLD + SLIP_RETURN / 2)).toBeCloseTo(0.5, 6)
    expect(slipWeightOf(trained, toContact, toContact + SLIP_HOLD + SLIP_RETURN)).toBe(0)
  })
  it('a blow read too late (the contact within the reaction) is not slipped', () => {
    for (const seen of [0, 0.05, 0.1, 0.2]) expect(slipWeightOf(trained, trained.reaction, seen)).toBe(0)
  })
})

describe('one source for the reading', () => {
  it('the duel\'s reaction time is the reading\'s, for every skill (review 2026-12-20: three copies of the numbers)', () => {
    for (const skill of ['trained', 'untrained'] as const) expect(duelReactionOf(skill)).toBe(DEFENCE_READING[skill].reaction)
    expect(DEFENCE_READING.trained.reaction).toBeCloseTo(0.15, 9)
    expect(DEFENCE_READING.untrained.reaction).toBeCloseTo(0.22, 9)
  })
  it('what a kick is read as is one of the defences listed for it, never the forearm (the caller\'s fall back) and never a slip', () => {
    for (const kind of ['front', 'side', 'round', 'sweep'] as const)
      for (const target of ['trunk', 'ribs', 'thigh', 'foot'] as const) {
        const answer = kickAnswerOf({ kind, target })
        expect(answer).not.toBe('forearm')
        expect(answer as string).not.toBe('slip')
        expect(kickDefencesOf(kind, target)).toContain(answer)
        expect(kickDefencesOf(kind, target) as readonly string[]).not.toContain('slip')
        expect(kickDefencesOf(kind, target).find((defence) => defence !== 'forearm')).toBe(answer)
      }
  })
})
