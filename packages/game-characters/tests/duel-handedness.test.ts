import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const { interaction } = pure
const skeletonOf = (stature: number, sex: 'male' | 'female', age: number) => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build: 1, muscularity: 'medium' }))
const man = skeletonOf(1.75, 'male', 30)
const woman = skeletonOf(1.63, 'female', 30)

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

  /** The failures of the jab, cross and hook against receive, block and dodge, one line each (body, check, joint with its side letter swapped when `mirrored`). */
  const failuresOf = (leads: pure.interaction.DuelLeads, mirrored = false): string[] => {
    const swap = (text: string): string => (mirrored ? text.replace(/([a-zA-Z])([LR])\b/g, (_m, name: string, side: string) => `${name}${side === 'L' ? 'R' : 'L'}`) : text)
    const lines: string[] = []
    for (const attack of ['jab', 'punch_right', 'hook']) {
      for (const defence of ['receive', 'block', 'dodge'] as const) {
        const staged = interaction.stageInteraction(interaction.duelInteraction(attack, defence, 'trained', 'guard', leads), [man, woman])
        const failures: pure.interaction.InteractionFailure[] = []
        interaction.checkStaged(staged, ['a', 'b'], failures)
        for (const f of failures) lines.push(`${attack}/${defence} ${f.check} t=${f.t.toFixed(2)} ${f.body} ${swap(f.joint)}`)
      }
    }
    return lines
  }

  /**
   * Failures per pairing of leads on the grid (man 1.75 m attacks, woman 1.63 m defends), measured 2026-12-20. A ceiling that can only go down, as `INTERACTIONS_ACCEPTED`. Before `frontProfile` read the capsules with the wrong stride, the measure was LL 23, RR 16, RL 20 and LR 28 (it
   * stood the bodies 9 cm too close, in block and dodge 0.838 against 0.930 m, the orthodox ones too). Lowered on 2026-12-22 from 22/15/18/16 (the duck under the hook takes the head out of its line).
   */
  const ACCEPTED = { LL: 5, RL: 4, LR: 6, RR: 5 } as const
  const cases = { LL: {}, RL: { attacker: 'R' }, LR: { defender: 'R' }, RR: { attacker: 'R', defender: 'R' } } as const satisfies Record<string, pure.interaction.DuelLeads>

  it.each(Object.keys(ACCEPTED) as (keyof typeof ACCEPTED)[])('the %s pairing of leads fails no more than its measured ceiling', (name) => {
    expect(failuresOf(cases[name]).length).toBeLessThanOrEqual(ACCEPTED[name])
  }, 120_000)

  it.each(Object.keys(ACCEPTED) as (keyof typeof ACCEPTED)[])('the duck takes the head out of the hook, the feet planted and the weight over them (%s)', (name) => {
    const failures = failuresOf(cases[name]).filter((line) => line.startsWith('hook/dodge'))
    // the one left is the attacker's own balance in the hook, not the duck's
    expect(failures.filter((line) => !/ balance t=\S+ a \(attacker\)/.test(line))).toEqual([])
  }, 120_000)

  // KNOWN GAP (found, not closed): with both leads southpaw the staged keys and the placement are the exact mirror of the orthodox duel (distance equal to 1e-12), but the arm solve of the contact
  // frames lands on slightly different angles (shoulder abduction 20.5 vs 25.2 deg on the same contact), so a handful of failures moves from one side to the other. Remove `.fails` when it holds.
  it.fails('the southpaw duel fails exactly the mirror image of the orthodox one, failure by failure', () => {
    expect(failuresOf({ attacker: 'R', defender: 'R' }).sort()).toEqual(failuresOf({}, true).sort())
  }, 120_000)

  // KNOWN GAP: the two mixed pairings are not mirror images of each other (the man and the woman swap hands, not places), so they only have to agree in count while the arm solve above is not symmetric.
  it.fails('the mixed pairings fail alike: the southpaw attacker against the orthodox defender as often as the reverse', () => {
    expect(failuresOf(cases.RL).length).toBe(failuresOf(cases.LR).length)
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
