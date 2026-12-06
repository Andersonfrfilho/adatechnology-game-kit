/**
 * Varredura do grupo D (docs/checklist-ajustes.md §0 e §8.3, "ar-condicionado de parede flutuando no céu"; regra §12). Todo tipo da casa que é fixo onde é posto
 * (`fixed`) é segurado por alguma coisa: o que fica no chão pelo pé (um poste, uma pia), o que fica na parede pelas peças rentes ao fundo (um ar-condicionado,
 * um armário aéreo). Sem peça presa, o mundo não segura nada (`fixedInPlace` é falso), o objeto fica parado só porque nada o tirou do lugar e o que sobra de
 * uma quebra fica no ar. No código antigo a montagem só prendia o que ficava no chão: `wall_ac` e `kitchen_cabinet_wall` saíam fixos e sem nenhuma peça presa.
 */
import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies } from '../../src'
import { pack } from '../helpers'

/** How far (m) from the foot or the back an anchored piece may be. */
const TOUCH = 0.02

describe('grupo D: todo tipo fixo da casa é segurado pelo chão ou pela parede', () => {
  const assemblies = createHouseholdAssemblies()
  it('cada tipo fixo tem peça presa, no pé quando está no chão e no fundo quando está na parede', () => {
    const wrong: string[] = []
    let checked = 0
    for (const def of pack().types) {
      if (def.fixed !== true) continue
      checked++
      const { destructible } = assemblies.assemble('en', def.id)
      const anchored = destructible.parts.filter((part) => part.anchored === true)
      if (destructible.fixed !== true) wrong.push(`${def.id}: fixo no catálogo, mas a peça não sai fixa`)
      if (anchored.length === 0) {
        wrong.push(`${def.id}: nenhuma peça presa (y ${def.y})`)
        continue
      }
      const low = (part: (typeof anchored)[number]): number => part.position[1] - part.shape.size[1] / 2
      const backOf = (part: (typeof anchored)[number]): number => part.position[2] - part.shape.size[2] / 2
      const back = Math.min(...destructible.parts.map(backOf))
      const away = def.y > 0 ? anchored.filter((part) => backOf(part) > back + TOUCH) : anchored.filter((part) => low(part) > TOUCH)
      if (away.length > 0) wrong.push(`${def.id}: presa longe do ${def.y > 0 ? 'fundo' : 'chão'}: ${away.map((part) => part.id).join(', ')}`)
    }
    expect(checked).toBeGreaterThan(0)
    expect(wrong, `${wrong.length} tipos fixos mal segurados:\n${wrong.join('\n')}`).toEqual([])
  })
})
