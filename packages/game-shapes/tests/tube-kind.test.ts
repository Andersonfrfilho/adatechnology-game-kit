import { describe, expect, it } from 'vitest'

import { checkTaskKind } from '@adatechnology/game-workers'
import { nodeSpawn } from '@adatechnology/game-workers/node'

import { shapesTubeKind, tubeArrays } from '../src'
import type { TubeJob } from '../src'

/** A stretch of the street's spun pole (19 to 17.6 cm, 5 cm of wall, 16 sides). */
const POLE = { radiusTop: 0.176, radiusBottom: 0.188, height: 1.16, segments: 16, wall: 0.05 }

/** The kinds of what breaks a pole's wall: a plain tube, a burst's entries and exits, blocks a charge blew out, and a stump cut off its middle. */
const SAMPLES: TubeJob[] = [
  { shape: POLE },
  {
    shape: POLE,
    gaps: {
      craters: [
        { angle: 0.1, y: 0.2, radius: 0.017, depth: 0.021, face: 1, seed: 0.11, caliber: 0.0076, penetration: 0.04 },
        { angle: 0.12, y: 0.21, radius: 0.031, depth: 0.03, face: -1, seed: 0.52, exit: true },
        { angle: 3.2, y: 0.18, radius: 0.017, depth: 0.021, face: -1, seed: 0.77, caliber: 0.0076, penetration: 0.02 },
      ],
    },
  },
  {
    shape: { ...POLE, offset: -0.2 },
    gaps: {
      holes: [{ angle: 0, width: 0.052, y0: 0.42, y1: 0.47 }, { angle: -2.82, width: 0.065, y0: 0.37, y1: 0.42 }],
      craters: [{ angle: 0, y: 0.44, radius: 0.08, depth: 0.0175, face: 1, seed: 0.4, exit: true }],
    },
  },
]

describe('shapes.tube through the worker coordinator (CLAUDE.md §14)', () => {
  it('gives the same arrays on the main thread, in the in-thread worker and in worker_threads', async () => {
    const report = await checkTaskKind(shapesTubeKind, SAMPLES, [nodeSpawn(new URL('./fixtures/coordinator-worker.mjs', import.meta.url))])
    expect(report.problems).toEqual([])
  }, 60_000)

  it('picks the index three.js picks for a list of numbers: 16 bits while every index is under 65535, else 32', () => {
    const plain = tubeArrays(POLE)
    expect(plain.index).toBeInstanceOf(Uint16Array)
    expect(plain.positions.length / 3).toBe(4 * (POLE.segments + 1) * 2)
    for (const job of SAMPLES) {
      const { index } = tubeArrays(job.shape, job.gaps)
      expect(index).toBeInstanceOf(index.some((i) => i >= 65535) ? Uint32Array : Uint16Array)
    }
  })
})
