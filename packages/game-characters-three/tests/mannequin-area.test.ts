import { skeleton as pure } from '@adatechnology/game-characters'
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

/**
 * Gives the event loop back between the steps of a long walk through the area: each walk below is one room whose state carries from step to step, so it stays one test, and
 * held the worker past the 60 s vitest gives its own RPC on CI ("Timeout calling onTaskUpdate") when it never yielded.
 */
const yieldToLoop = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

/** The mannequin area (spec 027 T1.3c): the row of the extremes and the stage that plays every demo sequence. */
describe('mannequin area', () => {
  it('opens without reading the joint reach of the row, lays the row by the rest reach and lays it again by the animations\' once it comes back (CLAUDE.md §14)', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
    expect(room.loadModule(module as never).problems).toEqual([])
    // reading the reach of the 10 bodies is 20 s here: the area opens and draws without it
    const opening = performance.now()
    room.openArea(MANNEQUIN_AREA_ID)
    for (let i = 0; i < 3; i++) room.update(1 / 60)
    expect(performance.now() - opening).toBeLessThan(10_000)
    const provisional = [...module.rowReaches]
    const placed = module.row.map((mannequin) => mannequin.root.position.x)
    expect(provisional).toHaveLength(MANNEQUIN_ROW.length)
    expect(provisional.every((reach) => reach > 0)).toBe(true)
    expect(module.row.every((mannequin) => mannequin.root.visible && mannequin.root.parent !== null)).toBe(true)
    await module.ready()
    const final = [...module.rowReaches]
    // every animation takes a joint at least as far as the body at rest, and the row is laid again by it
    final.forEach((reach, i) => expect(reach).toBeGreaterThanOrEqual(provisional[i]!))
    expect(final.some((reach, i) => reach > provisional[i]!)).toBe(true)
    expect(module.row.map((mannequin) => mannequin.root.position.x)).not.toEqual(placed)
  }, 300_000)

  it('loads, lays the row and plays every sequence', async () => {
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
      await yieldToLoop()
      module.select(id)
      // a ground clip's keys are solved off the frame (one body per macrotask here, with no coordinator): the bodies play it once they are back
      await module.ready()
      expect(module.preparing).toBe('')
      for (const t of [0, 0.4, 1.1]) module.seek(t)
      expect(module.stage!.root.parent).not.toBeNull()
    }
    expect(room.metrics().module.caption).not.toBeUndefined()
    // the same solves the area always made (a belly crawl is 15 to 20 s a body in Node), now off the frame: awaited, so the time counts (a synchronous test was never timed out)
  }, 900_000)

  it('swaps the row for each group of bodies and back, keeping the stage and leaking nothing', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const scene = module.stage!.root.parent!
    const before = scene.children.length
    for (const group of [...MANNEQUIN_BODY_GROUPS, 'current' as const]) {
      await yieldToLoop()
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

  /**
   * The interactions between two bodies (category "interactions"): the pair is staged by game-characters and laid on the stage in place of the stage body, only in this area;
   * another category, another area or the module's clear takes it away, with nothing left in the scene.
   */
  it('plays an interaction between two bodies on the stage, only in its own area, and takes the pair away', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
    expect(room.loadModule(module as never).problems).toEqual([])
    // the social interactions, then each duel of the catalogue (an attack against each defence, "Luta" in the panel)
    expect(module.interactionIds).toEqual(['wave', 'handshake', 'embrace', 'conversation', ...pure.interaction.DUEL_INTERACTIONS.map((entry) => entry.id)])
    // chosen while another area is open: nothing is laid
    room.openArea('another_area')
    module.selectInteraction('handshake', 'average_m', 'child')
    expect(module.pair).toBeNull()
    room.openArea(MANNEQUIN_AREA_ID)
    const sceneChildren = (): number => room.scene.children.length
    // the staging is solved off the frame: the stage is empty and says so until it is back
    expect(module.pair).toBeNull()
    expect(module.preparing).not.toBe('')
    await module.ready()
    expect(module.pair).not.toBeNull()
    expect(module.pair!.bodies).toHaveLength(2)
    expect(module.pair!.group.parent).toBe(room.scene)
    expect(module.stage!.root.visible).toBe(false)
    const withPair = sceneChildren()
    for (const id of module.interactionIds) {
      await yieldToLoop()
      module.selectInteraction(id)
      await module.ready()
      for (let i = 0; i < 5; i++) room.update(1 / 60)
      expect(module.pair!.staged.interaction.id).toBe(id)
      // one pair at a time: a new interaction replaces the old pair
      expect(sceneChildren()).toBe(withPair)
    }
    // another area: the pair goes; back: it comes again, at once (the staging is kept)
    room.openArea('another_area')
    expect(module.pair).toBeNull()
    room.openArea(MANNEQUIN_AREA_ID)
    expect(module.pair).not.toBeNull()
    expect(sceneChildren()).toBe(withPair)
    // a sequence of another category: back to the stage body, the pair gone
    module.select(module.sequenceIds[0]!)
    expect(module.pair).toBeNull()
    expect(module.stage!.root.visible).toBe(true)
    expect(sceneChildren()).toBe(withPair - 1)
    // every interaction and duel staged once, awaited (the same solves the area always made)
  }, 600_000)
})
