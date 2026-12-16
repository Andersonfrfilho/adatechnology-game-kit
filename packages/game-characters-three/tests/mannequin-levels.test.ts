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
 * The levels of the body (spec 027, niveis-musculos-orgaos.md): skeleton, muscles, organs and skin, and the bench's slider that walks them. What each level shows of the
 * anatomy is in anatomy-skeleton.test.ts and anatomy-muscles.test.ts.
 */
describe('body levels', () => {
  it('start at the skeleton and finish at the complete mannequin', () => {
    expect(BODY_LEVELS.map((level) => level.id)).toEqual(['skeleton', 'muscles', 'organs', 'combined', 'skin'])
    const opacities = BODY_LEVELS.map((level) => level.skin)
    expect(opacities).toEqual([...opacities].sort((a, b) => a - b))
    expect(opacities[0]).toBe(0)
    expect(opacities.at(-1)).toBe(1)
    expect(BODY_LEVELS.map((level) => level.bones)).toEqual([true, true, true, true, false])
    expect(BODY_LEVELS.map((level) => level.muscles)).toEqual([false, true, false, true, false])
    expect(BODY_LEVELS.map((level) => level.organs)).toEqual([false, false, true, true, false])
  })

  it('the bench slider switches levels and shows the eyes with organs and skin', async () => {
    const module = createMannequinTestModule({ child: CHILD_PRESET })
    const control = module.controls!('pt-BR').find((c) => c.id === 'level')!
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const ids = BODY_LEVELS.map((level) => level.id)
    const organLevel = ids.indexOf('organs') + 1
    room.bench()!.set('level', organLevel)
    await module.stage!.levelReady()
    const skull = module.stage!.root.getObjectByName('bone:head') as THREE.Mesh
    const skullMaterial = skull.material as THREE.Material
    expect(skull.visible).toBe(true)
    expect(skullMaterial).toMatchObject({ transparent: true, depthWrite: false })
    expect(skullMaterial.opacity).toBeLessThan(1)
    room.bench()!.set('level', 1)
    await module.stage!.levelReady()
    expect(skullMaterial).toMatchObject({ transparent: false, depthWrite: true, opacity: 1 })
    for (const [index, id] of ids.entries()) {
      room.bench()!.set('level', index + 1)
      expect([module.stage!.level, ...module.row.map((m) => m.level)], id).toEqual(Array(1 + module.row.length).fill(id))
      await module.stage!.levelReady()
      for (const side of ['L', 'R']) {
        const eye = module.stage!.root.getObjectByName(`eyeball:eye${side}`) as THREE.Mesh
        expect((eye.material as THREE.Material).visible, `${id} eye ${side}`).toBe(id === 'organs' || id === 'combined' || id === 'skin')
      }
      if (id === 'combined') {
        const stage = module.stage!.root
        const muscle = stage.getObjectByName('muscle:body') as THREE.Mesh
        expect(muscle.visible).toBe(true)
        expect(muscle.material).toMatchObject({ transparent: true, depthWrite: false })
        expect(stage.getObjectByName('bone:head')!.visible).toBe(true)
        expect(stage.getObjectByName('organ:thoracic')!.visible).toBe(true)
      }
      if (id === 'organs') {
        const pieces: string[] = []
        module.stage!.root.traverse((object) => {
          const anatomy = object.userData.anatomy
          if (object.visible && anatomy?.layer === 'organ') pieces.push(...anatomy.pieces.map((piece: { id: string }) => piece.id.split(':')[0]!))
        })
        expect(pieces).not.toContain('vagina')
        expect(pieces).toEqual(expect.arrayContaining(['brain', 'heart', 'lung', 'liver', 'kidney', 'stomach', 'large intestine', 'diaphragm', 'spinal cord', 'aorta', 'vena cava', 'pulmonary artery', 'pulmonary vein', 'prostate', 'testis', 'seminal vesicle', 'penis']))
      }
    }
    room.bench()!.set('level', organLevel)
    await module.stage!.levelReady()
    const thorax = module.stage!.root.getObjectByName('organ:thoracic') as THREE.Mesh
    const positions = thorax.geometry.getAttribute('position')
    const indices = thorax.geometry.getIndex()!
    const organY = (id: string): number[] => thorax.userData.anatomy.pieces
      .filter((piece: { id: string }) => piece.id.startsWith(id + ':'))
      .flatMap((piece: { start: number; count: number }) =>
        Array.from({ length: piece.count }, (_, k) => positions.getY(indices.getX(piece.start + k))))
    module.seek(0)
    const diaphragm = organY('diaphragm')
    const lungs = organY('lung')
    const heart = organY('heart')
    expect(diaphragm.length).toBeGreaterThan(0)
    module.seek(1.5)
    expect(organY('diaphragm').some((y, k) => y < diaphragm[k]! - 0.001)).toBe(true)
    expect(organY('lung').some((y, k) => y < lungs[k]! - 0.001)).toBe(true)
    expect(organY('heart')).toEqual(heart)
    module.seek(3)
    expect(organY('diaphragm')).toEqual(diaphragm)
    const pelvicFamilies = async (id: 'average_f' | 'child') => {
      module.setBody(id)
      await module.stage!.levelReady()
      const pelvis = module.stage!.root.getObjectByName('organ:pelvis')!
      return pelvis.userData.anatomy.pieces.map((piece: { id: string }) => piece.id.split(':')[0])
    }
    const female = await pelvicFamilies('average_f')
    expect(female).toEqual(expect.arrayContaining(['uterus', 'ovary', 'uterine tube', 'vagina']))
    expect(female).not.toContain('penis')
    expect(await pelvicFamilies('child')).toEqual(['bladder'])
    room.bench()!.set('level', ids.indexOf('skin') + 1)
    module.select('run')
    expect(module.stage!.level, 'a rebuilt stage keeps the level').toBe('skin')
    room.bench()!.set('level', ids.indexOf('skeleton') + 1)
    module.setBody('thin_f')
    expect(module.stage!.level, 'a rebuilt stage keeps the level').toBe('skeleton')
    expect(control).toMatchObject({ kind: 'number', min: 1, max: BODY_LEVELS.length, step: 1, default: BODY_LEVELS.length })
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
