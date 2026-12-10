/**
 * A blow is drawn on the fixed clock's steps, and the body fires a clip's impact on the first step that reaches it: the blow is decided for that step (`impactOnStep`), or a stab
 * whose clip marks it between two steps is drawn 3.3 ms past it, 0.7 to 1 mm farther along its aim than decided. The phases the tool motion sends stay the clip's own
 * (blow-phases.test.ts): only the blow reads its impact on the step.
 */
import { describe, expect, it } from 'vitest'
import { ATTACK_CLIPS, clipPhases } from '@adatechnology/game-characters-people'

import { impactOnStep } from '../src/fx/strike-blow'

const STEP = 1 / 60

describe('a blow is decided for the step its impact fires on', () => {
  const blows = ATTACK_CLIPS.map((clip) => clipPhases(clip.id)).filter((phases) => phases !== null)

  it('the clips mark impacts between two steps', () => {
    expect(blows.some((phases) => Math.abs(phases.impact * 60 - Math.round(phases.impact * 60)) > 1e-6)).toBe(true)
  })

  for (const clip of ATTACK_CLIPS) {
    const own = clipPhases(clip.id)
    if (!own) continue
    it(`${clip.id}: the first step at or past the clip's impact; the strike and recover as the clip marks them`, () => {
      const out = { strike: 0, impact: 0, recover: 0 }
      const phases = impactOnStep(own, out)
      expect(phases).toBe(out)
      expect(Math.abs(phases.impact * 60 - Math.round(phases.impact * 60))).toBeLessThan(1e-9)
      expect(phases.impact).toBeGreaterThanOrEqual(own.impact - 1e-9)
      expect(phases.impact - own.impact).toBeLessThan(STEP)
      expect(phases.strike).toBe(own.strike)
      expect(phases.recover).toBe(own.recover)
      // a time on the grid stays exact
      if (Math.abs(own.impact * 60 - Math.round(own.impact * 60)) < 1e-9) expect(phases.impact).toBe(own.impact)
    })
  }
})
