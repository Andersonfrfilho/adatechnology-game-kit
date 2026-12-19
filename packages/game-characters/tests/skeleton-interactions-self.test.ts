import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const { interaction } = pure
const bodyOf = (id: string, stature: number, sex: 'male' | 'female', age: number, build: number, muscularity: 'weak' | 'medium' | 'strong' = 'medium') => ({
  id,
  skeleton: pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build, muscularity })),
})

/**
 * An arm never goes through its own trunk (owner, 2026-12-15: in a handshake the upper arm of a 1.63 m woman, BMI 31.9, came out of her chest; a child's too). The arm solve of
 * a contact keeps the arm's points out of the PARTNER's body only; the own trunk, wider with the build and the BMI, was not in it. Every interaction, every body of the range
 * (stature, sex, build thin to obese, muscle, a child) as the one that reaches, at every frame: no arm skin deeper into its own trunk than the arm rests in the reference pose.
 */
const BODIES = [
  bodyOf('woman 1.63 full', 1.63, 'female', 30, 1.45),
  bodyOf('woman 1.63 normal', 1.63, 'female', 30, 1),
  bodyOf('man 1.76 obese', 1.76, 'male', 30, 1.5, 'strong'),
  bodyOf('man 1.76 thin', 1.76, 'male', 30, 0.8, 'weak'),
  bodyOf('child 6', 1.17, 'male', 6, 1),
  bodyOf('child 6 heavy', 1.17, 'female', 6, 1.4),
]

describe('an arm stays out of its own trunk in every interaction', () => {
  // one test per interaction and body (every body in one test held the worker near the 60 s vitest gives its own RPC on CI)
  describe.each(interaction.BODY_INTERACTIONS.map((entry) => [entry.id, entry] as const))('"%s": no arm skin inside the own trunk, any body, any frame', (_id, entry) => {
    it.each(BODIES.map((body) => [body.id, body] as const))('%s', (_body, body) => {
      // each body against the middle one (the partner's width is not the question), in the role of the first and the second
      const failures = []
      for (const [a, b] of [[body, BODIES[1]!], [BODIES[1]!, body]] as const) {
        const staged = interaction.stageInteraction(entry, [a.skeleton, b.skeleton])
        const found: pure.interaction.InteractionFailure[] = []
        interaction.checkStaged(staged, [a.id, b.id], found)
        failures.push(...found.filter((f) => f.check === 'self'))
      }
      expect(failures.length, failures.slice(0, 10).map(interaction.failureLine).join('\n')).toBe(0)
    }, 300_000)
  })
})
