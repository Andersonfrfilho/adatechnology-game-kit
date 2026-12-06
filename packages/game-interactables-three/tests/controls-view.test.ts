import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { ObjectControlsState, ObjectSpec } from '@adatechnology/game-interactables'

import { createControlsView } from '../src'
import { fakeDocument } from './helpers'

const SPEC: ObjectSpec = {
  type: 'set',
  devices: [{ id: 'tv', kind: 'screen', watts: 90, socket: 'auto', display: { center: [0, 0.4, 0.03], w: 0.9, h: 0.5 } }],
  bowls: [{ id: 'water', holds: 'water', capacity: 0.8, center: [0.3, 0.045, 0.5], radius: 0.07, depth: 0.012 }],
  basins: [{ id: 'bowl', from: [-0.12, 0.26, 0], to: [0.12, 0.36, 0.24], shape: 'round', soils: true }],
}
const IDLE: ObjectControlsState = { screens: [], emitters: [], bowls: { water: 0 }, soil: { bowl: 'clean' }, drains: {}, program: null, routine: null, body: null }

describe('the drawing of what the controls show', () => {
  it('lights the screen on its channel, fills the bowl to its level and shows what the basin holds, then lets go of all of it', () => {
    const root = new THREE.Group()
    const view = createControlsView(THREE, { spec: SPEC, root, document: fakeDocument() })
    const named = (name: string) => root.getObjectByName(name) as THREE.Object3D
    view.update(IDLE, 0.1)
    expect([named('screen_tv').visible, named('bowl_water').visible, named('soil_bowl').visible]).toEqual([false, false, false])
    view.update({ ...IDLE, screens: [{ device: 'tv', channel: 2 }], bowls: { water: 0.4 }, soil: { bowl: 'urine' } }, 0.1)
    expect(named('screen_tv').visible).toBe(true)
    const fill = named('bowl_water')
    expect(fill.visible).toBe(true)
    expect(fill.scale.y).toBeCloseTo(0.006, 6)
    // the fill stands over the bowl's floor, never on it (CLAUDE.md §13)
    expect(fill.position.y - fill.scale.y / 2).toBeGreaterThan(0.045)
    expect(named('soil_bowl').visible).toBe(true)
    view.dispose()
    expect(root.getObjectByName('controls-view')).toBeUndefined()
  })
})

// grupo F (docs/checklist-ajustes.md §0, §5 "TV ligada: a imagem é uma camada à frente da tela, que não quebra com tiro"): a figura de uma tela ligada, a água de
// uma tigela e o que fica numa bacia são desenhados por cima da peça em que estão; quando a destruição tira essa peça (esconde as malhas dela), o desenho vai junto.
// No código antigo a figura seguia acesa no ar, na frente da tela quebrada.
describe('what the controls draw goes with the part it lies on', () => {
  it('the picture of a screen that is on goes out when its glass is gone, the water of a bowl when the bowl is', () => {
    const root = new THREE.Group()
    const box = (name: string, size: [number, number, number], at: [number, number, number]): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial())
      mesh.name = name
      mesh.position.set(...at)
      root.add(mesh)
      return mesh
    }
    box('cabinet', [1, 0.8, 0.06], [0, 0.4, 0])
    const glass = box('glass', [0.9, 0.5, 0.004], [0, 0.4, 0.028])
    const bowl = box('bowl', [0.16, 0.04, 0.16], [0.3, 0.03, 0.5])
    const view = createControlsView(THREE, { spec: SPEC, root, document: fakeDocument() })
    const named = (name: string) => root.getObjectByName(name) as THREE.Object3D
    const lit: ObjectControlsState = { ...IDLE, screens: [{ device: 'tv', channel: 1 }], bowls: { water: 0.4 } }
    view.update(lit, 0.1)
    expect([named('screen_tv').visible, named('bowl_water').visible]).toEqual([true, true])
    glass.visible = false
    bowl.visible = false
    view.update(lit, 0.1)
    expect([named('screen_tv').visible, named('bowl_water').visible]).toEqual([false, false])
    view.dispose()
  })
})
