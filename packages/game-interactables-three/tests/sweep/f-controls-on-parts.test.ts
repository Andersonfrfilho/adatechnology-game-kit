/**
 * Varredura do grupo F (docs/checklist-ajustes.md §0: peça que quebra e volta; §5 imagem da TV). Todo tipo da casa que desenha algo por cima de uma peça (a figura
 * de uma tela, a água de uma tigela, o que fica numa bacia): ligado e cheio, o desenho aparece; com as malhas da casa escondidas, como a destruição faz com uma peça
 * quebrada, nenhum desenho fica no ar. No código antigo a figura da TV, a água das tigelas e a sujeira das bacias seguiam à mostra.
 */
import { createHousehold } from '@adatechnology/game-interactables-household'
import type { ObjectControlsState } from '@adatechnology/game-interactables'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createControlsView, createMeshApi } from '../../src'
import { fakeDocument } from '../helpers'

const household = createHousehold({ region: 'br', locale: 'en' })

describe('grupo F: o que os controles desenham some com a peça em que está', () => {
  it('todo tipo com tela, tigela ou bacia', () => {
    const wrong: string[] = []
    let checked = 0
    for (const type of household.types) {
      const mesh = createMeshApi(THREE, { quality: 'game' })
      const spec = household.build(type.id, { seed: 3 }, mesh.api)
      const screens = (spec.devices ?? []).filter((device) => device.kind === 'screen' && device.display)
      const bowls = spec.bowls ?? []
      const soiled = (spec.basins ?? []).filter((basin) => basin.soils && !basin.drain)
      if (screens.length + bowls.length + soiled.length === 0) continue
      checked++
      const root = mesh.finish(spec).group
      const own: THREE.Object3D[] = []
      root.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) own.push(node)
      })
      const view = createControlsView(THREE, { spec, root, document: fakeDocument() })
      const state: ObjectControlsState = {
        screens: screens.map((device) => ({ device: device.id, channel: 1 })),
        emitters: [],
        bowls: Object.fromEntries(bowls.map((bowl) => [bowl.id, bowl.capacity])),
        soil: Object.fromEntries(soiled.map((basin) => [basin.id, 'feces' as const])),
        drains: {},
        program: null,
        routine: null,
        body: null,
      }
      view.update(state, 0.1)
      const names = [...screens.map((d) => `screen_${d.id}`), ...bowls.map((b) => `bowl_${b.id}`), ...soiled.map((b) => `soil_${b.id}`)]
      const shown = (): string[] => names.filter((name) => root.getObjectByName(name)?.visible === true)
      const before = shown()
      for (const node of own) node.visible = false
      view.update(state, 0.1)
      const after = shown()
      if (before.length !== names.length) wrong.push(`${type.id}: não aparece ligado (${names.filter((n) => !before.includes(n)).join(', ')})`)
      if (after.length > 0) wrong.push(`${type.id}: fica no ar sem a peça (${after.join(', ')})`)
      view.dispose()
    }
    expect(checked).toBeGreaterThan(0)
    expect(wrong, `${wrong.length} tipos:\n${wrong.join('\n')}`).toEqual([])
  })
})
