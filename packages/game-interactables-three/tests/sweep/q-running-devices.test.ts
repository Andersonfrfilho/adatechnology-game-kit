/**
 * Varredura dos aparelhos que funcionam (docs/checklist-ajustes.md §5: "máquina de lavar: não faz barulho nem animação de lavar"). Todo aparelho da casa que roda
 * sozinho quando ligado (motor, bomba, compressor: `appliance` e `pump`, e todo aparelho que gira uma parte) toca o seu som de funcionamento na peça enquanto
 * roda; toda parte que gira (`spin`) é girada por um aparelho e gira quando ele roda. Ficam de fora a lâmpada (a luz é o que ela faz), a tela (a figura) e o
 * aquecedor que só esquenta água (o chuveiro: o som é o da água). No código antigo nenhum aparelho tinha som de funcionamento e nada girava.
 */
import { createHousehold } from '@adatechnology/game-interactables-household'
import type { ObjectControlsState } from '@adatechnology/game-interactables'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createControlsView, createMeshApi } from '../../src'
import { fakeAudio, fakeDocument } from '../helpers'

const household = createHousehold({ region: 'br', locale: 'en' })
const IDLE: ObjectControlsState = { screens: [], emitters: [], bowls: {}, soil: {}, drains: {}, program: null, routine: null, body: null }

describe('todo aparelho que roda faz barulho e gira o que gira', () => {
  it('cada aparelho com motor, bomba ou parte que gira toca o seu som enquanto roda, e cada parte que gira gira', () => {
    const wrong: string[] = []
    let devices = 0
    let spins = 0
    for (const type of household.types) {
      const mesh = createMeshApi(THREE, { quality: 'game' })
      const spec = household.build(type.id, { seed: 3 }, mesh.api)
      const runs = (spec.devices ?? []).filter((device) => device.kind === 'appliance' || device.kind === 'pump' || device.turns)
      const spinning = (spec.parts ?? []).filter((part) => part.motion.kind === 'spin')
      for (const part of spinning) if (!(spec.devices ?? []).some((device) => device.turns?.part === part.id)) wrong.push(`${type.id}/${part.id}: parte que gira sem aparelho que a gire`)
      if (runs.length === 0) continue
      const root = mesh.finish(spec).group
      for (const device of runs) {
        devices++
        const audio = fakeAudio()
        const view = createControlsView(THREE, { spec, root, document: fakeDocument(), audio: () => audio })
        const turned = device.turns ? root.getObjectByName(`part:${device.turns.part}`) : undefined
        // the turn read frame by frame (a whole turn and a bit is close to none)
        let turn = 0
        for (let i = 0; i < 60; i++) {
          const before = turned?.quaternion.clone()
          view.update({ ...IDLE, running: [device.id] }, 1 / 30)
          if (turned && before) turn += before.angleTo(turned.quaternion)
        }
        const hum = audio.loops.find((loop) => loop.sound === device.hum)
        if (!device.hum || !hum || hum.volume < 0.5) wrong.push(`${type.id}/${device.id}: roda sem som (${device.hum ?? 'sem hum'})`)
        if (device.turns) {
          spins++
          if (!turned || turn < Math.PI) wrong.push(`${type.id}/${device.id}: ${device.turns.part} não gira`)
        }
        for (let i = 0; i < 300; i++) view.update(IDLE, 1 / 30)
        if (hum && !hum.stopped) wrong.push(`${type.id}/${device.id}: o som não para quando ele para`)
        view.dispose()
      }
    }
    expect(devices, 'aparelhos que rodam').toBeGreaterThanOrEqual(7)
    expect(spins, 'aparelhos que giram uma parte').toBeGreaterThanOrEqual(2)
    expect(wrong, wrong.join('\n')).toEqual([])
  })
})
