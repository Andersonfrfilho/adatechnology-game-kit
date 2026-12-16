/**
 * A table of the hands' path is a function of what it is asked (specs/golpe-na-mira-design.md §12.5): every sample of a solve is written by that solve, so a table that does not
 * fit draws the same whatever was solved before it, and the wrist's cock, once given up through the strike, does not come back. Before, a strike or follow-through that failed a
 * sample stopped there and left the rest as the last solve had them: a blow re-solved after its neighbours drew another distance's follow-through; and a sample the arm held only
 * with half its cock, between two that kept it all, flicked the tool back and forth across the strike's start.
 * The body here is synthetic (tests/support/hand-path-body.ts).
 */
import { describe, expect, it } from 'vitest'

import { createHandPath, handPathSectionStart, HAND_PATH_SAMPLES, solveHandPath } from '../src'
import type { HandPath, HandPathHold, HandPathInput } from '../src'
import { cases, fullReach, inputOf } from './support/hand-path-body'

const snapshot = (path: HandPath): number[] => path.samples.flatMap((sample) => [...sample.grip, ...sample.support, ...sample.tool, ...sample.edge, sample.held ? 1 : 0, sample.clear ? 1 : 0])

describe('a table of the hands is what it is asked, whatever was solved before', () => {
  it('a table that does not fit is the same solved alone and after another', () => {
    let unfit = 0
    // an arm that holds no tool at the middle of the strike: the strike drawn fails there
    const refusing: HandPathHold = { impactEdge: [0, 1, 0], restEdge: null, holds: (sample) => !(sample.section === 'strike' && sample.share === 0.5) }
    for (const each of cases) {
      const probe = createHandPath()
      const reach = fullReach(each, probe)
      const refused = { ...inputOf(each, reach * 0.9), hold: refusing }
      const near = inputOf(each, reach * 0.6)
      const alone = createHandPath()
      solveHandPath(refused, alone)
      if (!alone.fits) unfit++
      const kept = snapshot(alone)
      const after = createHandPath()
      solveHandPath(near, after)
      solveHandPath(refused, after)
      expect(snapshot(after), each.name).toEqual(kept)
    }
    expect(unfit, 'the tables the arm refuses do not fit').toBeGreaterThan(0)
  })

  it("the strike's cock never grows once the arm gave some of it up", () => {
    const strike = handPathSectionStart('strike')
    let refused = 0
    for (const each of cases) {
      if (each.attack.stroke.path === 'thrust') continue
      const path = createHandPath()
      const plain: HandPathInput = inputOf(each, fullReach(each, path) * 0.9)
      // an arm that holds the strike's first sample only with the wrist straight
      const hold: HandPathHold = {
        impactEdge: [0, 1, 0],
        restEdge: null,
        holds: (sample) => {
          if (sample.section !== 'strike' || sample.share !== 0 || sample.cock === 0) return true
          refused++
          return false
        },
      }
      solveHandPath({ ...plain, hold }, path)
      for (let k = 1; k <= HAND_PATH_SAMPLES.strike; k++) {
        const before = path.samples[strike + k - 1]!
        const sample = path.samples[strike + k]!
        expect(sample.cock, `${each.name}: strike ${k}`).toBeLessThanOrEqual(before.cock + 1e-12)
      }
    }
    expect(refused, 'the arm refused a cock').toBeGreaterThan(0)
  })
})
