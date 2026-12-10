/**
 * Varredura do grupo G (docs/checklist-ajustes.md §0, §8.4: destruição que não acontece ou sai errada). O corpo de um móvel interativo chega à destruição
 * com um material só (o do tipo): o vidro da geladeira, a tela da TV e o espelho viram aço ou madeira e não quebram como vidro. Todo tipo do catálogo de
 * móveis interativos: o objeto declara o destrutível (`ObjectSpec.destruction`) e cada malha desenhada leva o material real do que desenha (vidro é
 * vidro; tela e luz são vidro). A falha lista cada tipo e as malhas com o material trocado.
 */
import { createHousehold } from '@adatechnology/game-interactables-household'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMeshApi } from '../../src'

const household = createHousehold({ region: 'br', locale: 'en' })
/** O material de destruição que cada material desenhado exige: vidro, tela e luz quebram como vidro. */
const REQUIRED: Readonly<Record<string, RegExp>> = { glass: /glass/, emissive: /glass/, mirror: /glass/ }

describe('grupo G: todo móvel interativo quebra pelo material do que desenha', () => {
  it('todo tipo declara o destrutível e cada malha leva o material real', () => {
    const wrong: string[] = []
    for (const type of household.types) {
      const mesh = createMeshApi(THREE, { quality: 'game' })
      const spec = household.build(type.id, { seed: 3 }, mesh.api)
      const group = mesh.finish(spec).group
      const problems: string[] = []
      if (!(spec as { destruction?: unknown }).destruction) problems.push('sem destrutível declarado')
      group.traverse((node) => {
        if (!(node as THREE.Mesh).isMesh) return
        const drawn = String(node.userData.material ?? '')
        const real = String(node.userData.destructionMaterial ?? '')
        const required = REQUIRED[drawn]
        if (!real) problems.push(`${node.name}: sem material`)
        else if (required && !required.test(real)) problems.push(`${node.name}: desenhado ${drawn}, quebra como ${real}`)
      })
      if (problems.length > 0) wrong.push(`${type.id}: ${problems.join('; ')}`)
    }
    expect(wrong, `${wrong.length} de ${household.types.length} tipos com destrutível ausente ou material trocado:\n${wrong.join('\n')}`).toEqual([])
  })
})
