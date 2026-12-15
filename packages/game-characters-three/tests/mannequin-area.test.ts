import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET, MANNEQUIN_ROW } from './helpers/mannequin-row'
import { MANNEQUIN_BODY_GROUPS, mannequinRowOf } from '../src/testing'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** The mannequin area (spec 027 T1.3c): the row of the extremes and the stage that plays every demo sequence. */
describe('mannequin area', () => {
  it('loads, lays the row and plays every sequence', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
    const report = room.loadModule(module as never)
    expect(report.problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    for (let i = 0; i < 10; i++) room.update(1 / 60)
    expect(module.row).toHaveLength(MANNEQUIN_ROW.length)
    expect(module.stage).not.toBeNull()
    for (const id of module.sequenceIds) {
      module.select(id)
      for (const t of [0, 0.4, 1.1]) module.seek(t)
      expect(module.stage!.root.parent).not.toBeNull()
    }
    expect(room.metrics().module.caption).not.toBeUndefined()
  })

  it('swaps the row for each group of bodies and back, keeping the stage and leaking nothing', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const scene = module.stage!.root.parent!
    const before = scene.children.length
    for (const group of [...MANNEQUIN_BODY_GROUPS, 'current' as const]) {
      module.setGroup(group)
      for (let i = 0; i < 5; i++) room.update(1 / 60)
      expect(module.bodyGroup).toBe(group)
      expect(module.row.map((_, i) => module.rowLabels[i])).toHaveLength(mannequinRowOf(CHILD_PRESET, group).length)
      expect(module.row).toHaveLength(mannequinRowOf(CHILD_PRESET, group).length)
      expect(module.stage!.root.parent).toBe(scene)
    }
    expect(module.row).toHaveLength(MANNEQUIN_ROW.length)
    expect(scene.children.length).toBe(before)
  })

  /**
   * The host attaches every module it loads, whichever area is open (the characters page loads the people and the mannequin together): the mannequin's bodies are in the
   * scene only while its own area is open, never beside another area's (the owner, 2026-12-15: the old characters and the new mannequins showed together in the room).
   */
  it('lays its bodies only in its own area, and takes them away when another area opens', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
    expect(room.loadModule(module as never).problems).toEqual([])
    const roots = (): number => {
      let count = 0
      room.scene.traverse((object) => {
        if (module.row.some((body) => body.root === object) || module.stage?.root === object) count++
      })
      return count
    }
    // loaded, another area open: nothing of the mannequin in the scene
    room.openArea('another_area')
    for (let i = 0; i < 5; i++) room.update(1 / 60)
    expect(module.row).toHaveLength(0)
    expect(module.stage).toBeNull()
    module.setGroup('heights')
    module.setBody('average_f')
    expect(module.row).toHaveLength(0)
    expect(module.stage).toBeNull()
    // its area opens: the row and the stage are laid
    room.openArea(MANNEQUIN_AREA_ID)
    expect(module.row).toHaveLength(mannequinRowOf(CHILD_PRESET, 'heights').length)
    expect(roots()).toBe(module.row.length + 1)
    const sceneChildren = room.scene.children.length
    // another area again: all of it is taken away, and back the same
    room.openArea('another_area')
    expect(module.row).toHaveLength(0)
    expect(module.stage).toBeNull()
    expect(roots()).toBe(0)
    room.openArea(MANNEQUIN_AREA_ID)
    expect(room.scene.children.length).toBe(sceneChildren)
  })
})
