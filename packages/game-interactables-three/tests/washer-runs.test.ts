/**
 * Máquina de lavar (docs/checklist-ajustes.md §5: "não faz barulho nem animação de lavar"). Com o programa de lavar rodando, o tambor gira em volta do eixo e o
 * barulho da lavagem toca na máquina; quando o programa acaba, o tambor para e o barulho some. No código antigo o tambor era desenhado no corpo (nada a girar) e
 * nenhum aparelho tinha som de funcionamento.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createObjectControls } from '@adatechnology/game-interactables'
import { createHousehold } from '@adatechnology/game-interactables-household'

import { createControlsView, createMeshApi } from '../src'
import { fakeAudio, fakeDocument, shutHost } from './helpers'

const household = createHousehold({ region: 'br', locale: 'en' })
const DT = 1 / 30

/** The turn of a node from where it was, in radians round its axis. */
const turnOf = (node: THREE.Object3D, rest: THREE.Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(rest.dot(node.quaternion))))

describe('a washing machine washing: the drum turns and the wash is heard', () => {
  it('the wash program turns the drum round its axis and plays the wash loop at the machine; both stop when it ends', () => {
    const mesh = createMeshApi(THREE, { quality: 'game' })
    const spec = household.build('washing_machine', { seed: 3 }, mesh.api)
    const root = mesh.finish(spec).group
    const audio = fakeAudio()
    const view = createControlsView(THREE, { spec, root, document: fakeDocument(), audio: () => audio })
    const controls = createObjectControls({ spec, locale: 'en' })
    const host = shutHost()
    const drum = root.getObjectByName('part:drum')
    expect(drum, 'the drum is a part of its own').toBeDefined()
    const rest = (drum as THREE.Object3D).quaternion.clone()
    const started = controls.run('use.wash', host)
    expect(started.ok, JSON.stringify([started, controls.list(host)])).toBe(true)
    // three seconds of the wash: the drum comes up to speed and turns, read frame by frame
    let turned = 0
    let last = 0
    for (let t = 0; t < 3; t += DT) {
      controls.update(DT, host)
      view.update(controls.state(), DT)
      const now = turnOf(drum as THREE.Object3D, rest)
      turned += Math.abs(now - last) > Math.PI ? 2 * Math.PI - Math.abs(now - last) : Math.abs(now - last)
      last = now
    }
    expect(turned, 'radians the drum turned in 3 s of the wash').toBeGreaterThan(2 * Math.PI)
    const wash = audio.loops.find((loop) => loop.sound === 'washer_wash')
    expect(wash, 'the wash loop').toBeDefined()
    expect(wash!.volume).toBeGreaterThan(0.8)
    // the program runs out (90 s): the drum runs down and stops, the loop fades and is let go
    for (let t = 0; t < 100; t += DT) {
      controls.update(DT, host)
      view.update(controls.state(), DT)
    }
    const still = (drum as THREE.Object3D).quaternion.clone()
    for (let t = 0; t < 1; t += DT) view.update(controls.state(), DT)
    expect(turnOf(drum as THREE.Object3D, still)).toBeLessThan(1e-6)
    expect(wash!.stopped).toBe(true)
    view.dispose()
  })
})
