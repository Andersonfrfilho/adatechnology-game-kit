import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const { interaction } = pure
const skeletonOf = (stature: number, sex: 'male' | 'female', age: number, build = 1) => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build, muscularity: 'medium' }))
const PAIRS: readonly (readonly [string, pure.Skeleton, pure.Skeleton])[] = [
  ['man and woman', skeletonOf(1.75, 'male', 30), skeletonOf(1.63, 'female', 30)],
  ['tall man and short woman', skeletonOf(1.87, 'male', 30), skeletonOf(1.52, 'female', 30)],
]
const ARM_SLOTS = /^(clavicle|shoulder|elbow|forearm|wrist)[LR]\./

/**
 * The duel's defender stands in a guard (the hands up) from the first instant, as a fighter does; the assisted panel of the mannequin area has the two bodies standing about, so a
 * relaxed defender taking the hit starts at rest, hands down, and has the strike's reaction alone. A block and a dodge keep the guard (a dodge's trunk turn put the wrist
 * 4 cm into the trunk from hands down); their own checks are the grid's (`interactions-grid.test.ts`), not this file's.
 */
describe('the duel with a relaxed defender', () => {
  it('keeps the guard unless asked, and a relaxed defender taking the hit starts with its arms at rest (a dodge and a block keep the guard)', () => {
    const [, man, woman] = PAIRS[0]!
    for (const defence of ['receive'] as const) {
      const guarded = interaction.stageInteraction(interaction.duelInteraction('jab', defence, 'untrained'), [man, woman])
      const relaxed = interaction.stageInteraction(interaction.duelInteraction('jab', defence, 'untrained', 'relaxed'), [man, woman])
      const names = interaction.slotNamesOf(woman)
      const armOf = (staged: pure.interaction.StagedInteraction): number => {
        const pose = pure.createPose(woman)
        pure.sampleSequence(staged.compiled[1]!, 0, pose)
        return Math.max(...names.map((name, slot) => (ARM_SLOTS.test(name) ? Math.abs(pose[slot]!) : 0)))
      }
      expect(armOf(guarded), `${defence}: the duel's own guard has the hands up`).toBeGreaterThan(20)
      expect(armOf(relaxed), `${defence}: relaxed starts with the arms down`).toBeLessThan(1)
    }
  })

  it("the relaxed defender taking each attack has no failure of its own (feet, balance, self-contact), and the attacker's total over the attacks is no worse than against the guard", () => {
    const failuresOf = (staged: pure.interaction.StagedInteraction): string[] => {
      const failures: pure.interaction.InteractionFailure[] = []
      interaction.checkStaged(staged, ['a', 'b'], failures)
      return failures.map((failure) => interaction.failureLine(failure))
    }
    const totals = { guard: 0, relaxed: 0 }
    for (const [name, a, b] of PAIRS) {
      const fixed = interaction.interactionDistance(interaction.duelInteraction('jab', 'receive', 'untrained', 'relaxed'), [a, b])
      for (const attack of interaction.DUEL_ATTACKS) {
        const guard = interaction.duelInteraction(attack, 'receive', 'untrained')
        const relaxed = interaction.duelInteraction(attack, 'receive', 'untrained', 'relaxed')
        for (const distance of [undefined, fixed]) {
          const after = failuresOf(interaction.stageInteraction(relaxed, [a, b], distance))
          totals.guard += failuresOf(interaction.stageInteraction(guard, [a, b], distance)).length
          totals.relaxed += after.length
          const own = after.filter((line) => line.includes('(defender)'))
          expect(own, `${name}: ${attack}, ${distance === undefined ? 'own distance' : 'fixed distance'}`).toEqual([])
        }
      }
    }
    expect(totals.relaxed).toBeLessThanOrEqual(totals.guard)
  }, 120_000)

  it('the distance given is the distance kept: the bodies are placed on it for every action', () => {
    const [, a, b] = PAIRS[0]!
    const staged = interaction.stageInteraction(interaction.BODY_INTERACTIONS.find((entry) => entry.id === 'wave')!, [a, b], 0.82)
    expect(staged.distance).toBeCloseTo(0.82, 9)
    const [first, second] = staged.participants.map((participant) => participant.placement)
    expect(Math.hypot(first!.x - second!.x, first!.z - second!.z)).toBeCloseTo(0.82, 9)
  })
})
