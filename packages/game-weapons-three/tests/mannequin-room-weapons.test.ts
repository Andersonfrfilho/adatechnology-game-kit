import { createTestRoom } from '@adatechnology/game-test-room'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '@adatechnology/game-characters-three/testing'
import { createArsenal } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinTools } from '../src/mannequin-tools'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** The owner's bug (2026-12-15): in the mannequin room the blows played with an empty hand and no weapon to pick. */
describe('the mannequin room holds the weapons of the arsenal', () => {
  const open = (withTools: boolean) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', ...(withTools ? { tools: createMannequinTools({ arsenal: createArsenal({ locale: 'en' }) }) } : {}) })
    const report = room.loadModule(module as never)
    expect(report.problems.map((p) => JSON.stringify(p))).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    return { room, module }
  }
  const handsOf = (module: ReturnType<typeof open>['module']): number => {
    let count = 0
    module.stage!.nodes.get('wristR')!.children.forEach((child) => {
      if ((child as THREE.Group).isGroup) count++
    })
    return count
  }

  it('lists the weapon, the blow, the hands and the handedness for a blow, and puts the weapon in the hand of the stage and of every body of the row', () => {
    const { room, module } = open(true)
    expect(module.controls!('en').map((control) => control.id)).toEqual(expect.arrayContaining(['weapon', 'blow', 'hands', 'handed']))
    module.select('walk')
    room.update(1 / 60)
    expect(handsOf(module), 'a walk holds nothing').toBe(0)
    module.select('knife_slash')
    for (let i = 0; i < 10; i++) room.update(1 / 60)
    expect(handsOf(module), 'the knife is in the stage body\'s hand').toBe(1)
    for (const body of module.row) expect(body.nodes.get('wristR')!.children.some((child) => (child as THREE.Group).isGroup), 'and in every body of the row').toBe(true)
    module.select('walk')
    room.update(1 / 60)
    expect(handsOf(module), 'a walk puts it away').toBe(0)
  })

  it('without the tools the bodies play the blows as before, empty-handed', () => {
    const { room, module } = open(false)
    module.select('knife_slash')
    for (let i = 0; i < 5; i++) room.update(1 / 60)
    expect(handsOf(module)).toBe(0)
    expect(module.controls!('en').map((control) => control.id)).not.toContain('weapon')
  })
})
