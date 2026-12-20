import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const { interaction } = pure
const skeletonOf = (stature: number, sex: 'male' | 'female', age: number) => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build: 1, muscularity: 'medium' }))
const man = skeletonOf(1.75, 'male', 30)
const woman = skeletonOf(1.63, 'female', 30)
const LEADS: readonly pure.interaction.DuelLeads[] = [{}, { attacker: 'R' }, { defender: 'R' }, { attacker: 'R', defender: 'R' }]

/**
 * The duel of a left-handed fighter (owner, 2026-12-20): the southpaw attacker throws the jab with its right hand and the cross with its left, the defender's guard, block and dodge are on the side
 * the fist comes from, whoever leads with what. A southpaw duel is not checked worse than the orthodox one (the declared tolerances: the grid's own failures are counted, not hidden).
 */
describe('the duel with the leads', () => {
  it('the hand that throws follows the attacker lead: the jab is the lead hand, the cross the rear one', () => {
    const hand = (attack: string, lead: 'L' | 'R'): string | undefined => interaction.duelInteraction(attack, 'receive', 'trained', 'guard', { attacker: lead }).contacts.find((c) => c.kind === 'strike')?.hand
    expect(hand('jab', 'L')).toBe('left')
    expect(hand('jab', 'R')).toBe('right')
    expect(hand('punch_right', 'L')).toBe('right')
    expect(hand('punch_right', 'R')).toBe('left')
  })

  it('the orthodox duel keeps its id; the others say who leads', () => {
    expect(interaction.duelInteraction('jab', 'dodge').id).toBe('duel.jab.dodge')
    expect(interaction.duelInteraction('jab', 'dodge', 'trained', 'guard', { attacker: 'R' }).id).toBe('duel.jab.dodge.RL')
  })

  it('every pairing of leads stages the jab, the cross and the hook, no worse than the orthodox duel by more than a few tolerances', () => {
    const totals = LEADS.map((leads) => {
      let total = 0
      for (const attack of ['jab', 'punch_right', 'hook']) {
        for (const defence of ['receive', 'block', 'dodge'] as const) {
          const staged = interaction.stageInteraction(interaction.duelInteraction(attack, defence, 'trained', 'guard', leads), [man, woman])
          const failures: pure.interaction.InteractionFailure[] = []
          interaction.checkStaged(staged, ['a', 'b'], failures)
          total += failures.length
        }
      }
      return total
    })
    for (const total of totals) expect(total).toBeLessThanOrEqual(totals[0]! + 12)
  }, 120_000)

  it('the southpaw attacker fist is the one that is out at the contact: the right arm stretched in the staged jab, the left kept in', () => {
    const staged = interaction.stageInteraction(interaction.duelInteraction('jab', 'receive', 'trained', 'guard', { attacker: 'R' }), [man, woman])
    const phases = pure.interaction.strikePhasesOf('jab', 'trained')
    const posed = pure.createPosedSkeleton(man)
    const pose = pure.createPose(man)
    pure.samplePose(staged.compiled[0]!, phases.contact, pose)
    pure.poseSkeleton(man, pose, posed, true)
    const arm = (side: 'L' | 'R'): number => {
      const k = man.index.get(`middleMCP${side}`)! * 3
      const s = man.index.get(`shoulder${side}`)! * 3
      return Math.hypot(posed.position[k]! - posed.position[s]!, posed.position[k + 1]! - posed.position[s + 1]!, posed.position[k + 2]! - posed.position[s + 2]!)
    }
    expect(arm('R')).toBeGreaterThan(arm('L') + 0.15)
  })
})
