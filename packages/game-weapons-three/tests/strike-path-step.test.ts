/**
 * The blow's table has no hole in its windup and recovery. Third person, every tool of every melee family, right- and left-handed, every blow of its family, aimed level, high and low:
 * the samples the blow was decided with (`solveHandPath`'s last table before the track appears, kept by a wrapper of it: the table is not exposed otherwise) are chest-local grips,
 * and within each section (windup, strike, follow, recover) the largest distance between neighbouring grips is at most `STEP_MOST` times the section's median.
 *
 * Owner, 2026-12-11 (forearm folding on the way up): `fillBetween`/`solveBetween`/`carryOut` solve each windup and recovery sample alone, so neighbours of the real table were 27-75 cm
 * apart where the others are 8-14 cm. The synthetic body of `game-weapons`' tests does not show it (its rope does not cross the head); only the room does.
 *
 * Not covered: first person; the grips the table asked, not the wrist the arm drew (the track's own speed is `strike-hand-speed`); the table of the blow's last solve, which is the one
 * decided with, not every distance the decision tried. The count of failing cases is held at `FAILING_CEILING`, written at the measured value, lowered as the table is fixed, never raised.
 */
import { describe, expect, it, vi } from 'vitest'
import type { HandPath, HandPathSection } from '@adatechnology/game-weapons'

import { LOOKS, MELEE_TOOLS, blowsOf } from './support/strike-blows'

const SECTIONS: readonly HandPathSection[] = ['windup', 'strike', 'follow', 'recover']
/** The most the largest step of a section may be of its median step (target: the table's strike is the evenest section, within 2x). */
const STEP_MOST = 2
/** The cases (tool, hand, aim, blow) that may break `STEP_MOST` in any section: the count measured when the guard was written, lowered as the table is fixed, never raised. */
const FAILING_CEILING = 122

/** The grips and sections of the last table solved, copied at each solve (the module reuses one table). */
const last: { sections: HandPathSection[]; grips: number[] } = { sections: [], grips: [] }

vi.mock('@adatechnology/game-weapons', async (importOriginal) => {
  const original = await importOriginal<typeof import('@adatechnology/game-weapons')>()
  return {
    ...original,
    solveHandPath: (input: Parameters<typeof original.solveHandPath>[0], path: HandPath): HandPath => {
      const solved = original.solveHandPath(input, path)
      last.sections = solved.samples.map((sample) => sample.section)
      last.grips = solved.samples.flatMap((sample) => [sample.grip[0], sample.grip[1], sample.grip[2]])
      return solved
    },
  }
})

/** The largest step between neighbouring grips of each section over that section's median step. */
const stepRatios = (): Record<HandPathSection, number> => {
  const out = { windup: 0, strike: 0, follow: 0, recover: 0 }
  for (const section of SECTIONS) {
    const steps: number[] = []
    for (let k = 1; k < last.sections.length; k++) {
      if (last.sections[k] !== section || last.sections[k - 1] !== section) continue
      steps.push(Math.hypot(last.grips[3 * k]! - last.grips[3 * k - 3]!, last.grips[3 * k + 1]! - last.grips[3 * k - 2]!, last.grips[3 * k + 2]! - last.grips[3 * k - 1]!))
    }
    const sorted = [...steps].sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0
    const most = sorted[sorted.length - 1] ?? 0
    out[section] = median < 1e-6 ? (most < 1e-6 ? 1 : Number.POSITIVE_INFINITY) : most / median
  }
  return out
}

const failing: string[] = []
/** The worst ratio of each section per tool (over hands, aims and blows), for the table of the measured values. */
const worst = new Map<string, Record<HandPathSection, number>>()
let cases = 0

describe('the table of every blow has no hole between neighbouring samples', () => {
  it('the families have tools', () => expect(MELEE_TOOLS.length).toBeGreaterThan(15))
  for (const hand of ['R', 'L'] as const) {
    it.each(MELEE_TOOLS)(`${hand} %s`, (id) => {
      for (const look of LOOKS) {
        for (const ratios of blowsOf(id, hand, look, (blow) => ({ blow: blow.blow, ratios: stepRatios() }))) {
          cases++
          const top = worst.get(id) ?? { windup: 0, strike: 0, follow: 0, recover: 0 }
          for (const section of SECTIONS) top[section] = Math.max(top[section], ratios.ratios[section])
          worst.set(id, top)
          const over = SECTIONS.filter((section) => ratios.ratios[section] > STEP_MOST)
          if (over.length > 0) failing.push(`${hand} ${id} ${look} ${ratios.blow}: ${over.map((section) => `${section} ${ratios.ratios[section].toFixed(1)}x`).join(', ')}`)
        }
      }
    }, 300000)
  }
})

describe('the count of cases whose table breaks the step', () => {
  it(`is at most ${FAILING_CEILING}`, () => {
    expect(cases, 'the cases were measured').toBeGreaterThan(100)
    if (process.env.STRIKE_GUARD_TABLE) console.info(JSON.stringify({ cases, failing: failing.length, worst: Object.fromEntries(worst), list: failing }))
    expect(failing.length, failing.join('\n')).toBeLessThanOrEqual(FAILING_CEILING)
  })
})
