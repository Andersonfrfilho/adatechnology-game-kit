/**
 * Varredura do grupo A (docs/checklist-ajustes.md §0 e §9, requisito do dono: destro ou canhoto conforme a escolha do jogador). O plano das mãos
 * de um canhoto é o espelho do plano de um destro em toda combinação de mãos ocupadas. A falha lista cada combinação que não espelha.
 */
import { describe, expect, it } from 'vitest'

import { planHands } from '../../src'
import type { BodyHand, HandsPlan, HandWeapon, PlanHandsParams } from '../../src'

const other = (hand: BodyHand): BodyHand => (hand === 'R' ? 'L' : 'R')
const mirrorPlan = (plan: HandsPlan): HandsPlan => ({
  hand: plan.hand === 'both' ? 'both' : other(plan.hand),
  moves: plan.moves.map((move) => ({ ...move, hand: other(move.hand) })),
})

const WEAPONS: readonly (HandWeapon | null)[] = [
  null,
  { id: 'pistol', hands: 1, slot: 'holster' },
  { id: 'rifle', hands: 2, slot: 'sling' },
]

describe('grupo A: o plano das mãos segue a mão dominante do jogador', () => {
  it('canhoto é o espelho do destro em toda combinação', () => {
    const wrong: string[] = []
    let total = 0
    for (const hands of [1, 2] as const) {
      for (const r of WEAPONS) {
        for (const l of WEAPONS) {
          total++
          const base: PlanHandsParams = { hands, weapons: { R: r, L: l }, slots: ['holster', 'sling', 'belt'] }
          const right = planHands(base)
          const left = planHands({ ...base, weapons: { R: l, L: r }, dominant: 'L' } as PlanHandsParams)
          const name = `${hands} mão(s), direita=${r?.id ?? 'vazia'}, esquerda=${l?.id ?? 'vazia'}`
          if (JSON.stringify(left) !== JSON.stringify(mirrorPlan(right))) wrong.push(`${name}: canhoto ${JSON.stringify(left)} ≠ espelho ${JSON.stringify(mirrorPlan(right))}`)
        }
      }
    }
    expect(wrong, `${wrong.length} de ${total} combinações sem espelho para canhoto:\n${wrong.join('\n')}`).toEqual([])
  })
})
