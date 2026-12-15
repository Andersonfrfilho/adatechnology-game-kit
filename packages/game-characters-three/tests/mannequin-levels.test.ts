import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { BODY_LEVELS } from '../src/mannequin'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/**
 * The levels of the body (spec 027, niveis-musculos-orgaos.md): skin, translucent skin, muscles, organs, skeleton, and the bench's slider that walks them. What each level shows of the
 * anatomy is in anatomy-skeleton.test.ts and anatomy-muscles.test.ts.
 */
describe('body levels', () => {
  it('are skin, translucent skin, muscles, organs and skeleton, from opaque to bare', () => {
    expect(BODY_LEVELS.map((level) => level.id)).toEqual(['skin', 'skin_translucent', 'muscles', 'organs', 'skeleton'])
    const opacities = BODY_LEVELS.map((level) => level.skin)
    expect(opacities).toEqual([...opacities].sort((a, b) => b - a))
    expect(opacities[0]).toBe(1)
    expect(opacities.at(-1)).toBe(0)
    expect(BODY_LEVELS.map((level) => level.bones)).toEqual([false, true, true, true, true])
    expect(BODY_LEVELS.map((level) => level.muscles)).toEqual([false, false, true, false, false])
    expect(BODY_LEVELS.map((level) => level.organs)).toEqual([false, false, false, true, false])
  })

  it('the bench slider walks them in order, on the stage and on the row', () => {
    const module = createMannequinTestModule({ child: CHILD_PRESET })
    const control = module.controls!('pt-BR').find((c) => c.id === 'level')!
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const ids = BODY_LEVELS.map((level) => level.id)
    for (const [index, id] of ids.entries()) {
      room.bench()!.set('level', index)
      expect([module.stage!.level, ...module.row.map((m) => m.level)], id).toEqual(Array(1 + module.row.length).fill(id))
    }
    room.bench()!.set('level', 0)
    module.select('run')
    expect(module.stage!.level, 'a rebuilt stage keeps the level').toBe('skin')
    room.bench()!.set('level', ids.indexOf('skeleton'))
    module.setBody('thin_f')
    expect(module.stage!.level, 'a rebuilt stage keeps the level').toBe('skeleton')
    expect(control).toMatchObject({ kind: 'number', min: 0, max: BODY_LEVELS.length - 1, step: 1, default: 0 })
  })

  it('the organ level names itself "Órgãos (e ossos)" and its toggle lays the muscles over the organs, on that level only', () => {
    const module = createMannequinTestModule({ child: CHILD_PRESET })
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const toggle = module.controls!('pt-BR').find((c) => c.id === 'organ_muscles')
    expect(toggle).toMatchObject({ kind: 'boolean', default: false })
    room.bench()!.set('level', BODY_LEVELS.findIndex((level) => level.id === 'organs'))
    expect(room.metrics().module.level_name).toBe('Órgãos (e ossos)')
    const shown: { id: string; layers?: { readonly muscles?: boolean } }[] = []
    const setLevel = module.stage!.setLevel.bind(module.stage)
    module.stage!.setLevel = (id, layers) => {
      shown.push({ id, ...(layers ? { layers } : {}) })
      setLevel(id, layers)
    }
    room.bench()!.set('organ_muscles', true)
    room.bench()!.set('level', BODY_LEVELS.findIndex((level) => level.id === 'skeleton'))
    expect(shown).toEqual([{ id: 'organs', layers: { muscles: true } }, { id: 'skeleton' }])
  })
})
