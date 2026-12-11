/**
 * The wrist of the blow's joint track moves at a person's speed. Third person, every tool of every melee family, right- and left-handed, every blow of its family, aimed level, high
 * and low: between neighbouring samples of `HandStrike.track` (`times`, and the wrist, the first three numbers of each `ARM_STATE_SIZE` state, chest-local metres) the wrist's linear
 * speed, by the phase of the blow the interval's middle is in (the clip's `strike`, `impact` and `recover`), is at most the phase's ceiling.
 *
 * Owner, 2026-12-11 (forearm folding on the way up): the wrist of the track moved at 27-84 m/s, the windup's hole (`strike-path-step`).
 *
 * The ceilings are PROVISIONAL until sourced: the anatomy reference has an open source only for the baseball swing; the rest are an estimate of a person's hand, to be confirmed against
 * primary sources and never raised to make the guard pass. Not covered: first person; the wrist the body draws (the track's, not the drawn one: the arm follows the track at its own
 * rate); the chest's own motion (the speed is chest-local). The count of failing cases is held at `FAILING_CEILING`, written at the measured value, lowered as the table is fixed.
 */
import { describe, expect, it } from 'vitest'
import { ARM_STATE_SIZE } from '@adatechnology/game-characters'

import { LOOKS, MELEE_TOOLS, blowsOf } from './support/strike-blows'

type Phase = 'windup' | 'strike' | 'follow' | 'recover'
const PHASES: readonly Phase[] = ['windup', 'strike', 'follow', 'recover']
/** The most the wrist moves (m/s) in each phase. PROVISIONAL: unsourced estimates (windup and recovery 8, strike and follow-through 15), to be confirmed against primary sources. */
const SPEED_MOST: Record<Phase, number> = { windup: 8, strike: 15, follow: 15, recover: 8 }
/** The cases (tool, hand, aim, blow) that may break a phase's ceiling: the count measured when the guard was written, lowered as the table is fixed, never raised. */
const FAILING_CEILING = 138

/** The wrist's fastest speed (m/s) in each phase of a blow's track. */
const speedsOf = (blow: { phases: { strike: number; impact: number; recover: number }; count: number; times: Float64Array; states: Float64Array }): Record<Phase, number> => {
  const out = { windup: 0, strike: 0, follow: 0, recover: 0 }
  for (let k = 1; k < blow.count; k++) {
    const dt = blow.times[k]! - blow.times[k - 1]!
    if (dt <= 0) continue
    const a = (k - 1) * ARM_STATE_SIZE
    const b = k * ARM_STATE_SIZE
    const speed = Math.hypot(blow.states[b]! - blow.states[a]!, blow.states[b + 1]! - blow.states[a + 1]!, blow.states[b + 2]! - blow.states[a + 2]!) / dt
    const middle = (blow.times[k]! + blow.times[k - 1]!) / 2
    const phase: Phase = middle < blow.phases.strike ? 'windup' : middle < blow.phases.impact ? 'strike' : middle < blow.phases.recover ? 'follow' : 'recover'
    out[phase] = Math.max(out[phase], speed)
  }
  return out
}

const failing: string[] = []
/** The worst speed of each phase per tool (over hands, aims and blows), for the table of the measured values. */
const worst = new Map<string, Record<Phase, number>>()
let cases = 0

describe("the wrist of every blow's track moves at a person's speed", () => {
  it('the families have tools', () => expect(MELEE_TOOLS.length).toBeGreaterThan(15))
  for (const hand of ['R', 'L'] as const) {
    it.each(MELEE_TOOLS)(`${hand} %s`, (id) => {
      for (const look of LOOKS) {
        for (const measured of blowsOf(id, hand, look, (blow) => ({ blow: blow.blow, speeds: speedsOf(blow) }))) {
          cases++
          const top = worst.get(id) ?? { windup: 0, strike: 0, follow: 0, recover: 0 }
          for (const phase of PHASES) top[phase] = Math.max(top[phase], measured.speeds[phase])
          worst.set(id, top)
          const over = PHASES.filter((phase) => measured.speeds[phase] > SPEED_MOST[phase])
          if (over.length > 0) failing.push(`${hand} ${id} ${look} ${measured.blow}: ${over.map((phase) => `${phase} ${measured.speeds[phase].toFixed(1)} m/s`).join(', ')}`)
        }
      }
    }, 300000)
  }
})

describe('the count of cases whose wrist is too fast', () => {
  it(`is at most ${FAILING_CEILING}`, () => {
    expect(cases, 'the cases were measured').toBeGreaterThan(100)
    if (process.env.STRIKE_GUARD_TABLE) console.info(JSON.stringify({ cases, failing: failing.length, worst: Object.fromEntries(worst), list: failing }))
    expect(failing.length, failing.join('\n')).toBeLessThanOrEqual(FAILING_CEILING)
  })
})
