import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { ASSISTED_ACTIONS, ASSISTED_BLEND_IN, ASSISTED_BLEND_OUT, ASSISTED_PREFIX, ASSISTED_SWAP, assistedPhaseOf } from '../src/test-area/assisted'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

describe('the assisted mode timeline', () => {
  it('settles into the action, plays it, settles back, then waits', () => {
    expect(assistedPhaseOf(0, 2)).toEqual({ phase: 'in', weight: 0, local: 0 })
    expect(assistedPhaseOf(ASSISTED_BLEND_IN / 2, 2).weight).toBeCloseTo(0.5, 6)
    expect(assistedPhaseOf(ASSISTED_BLEND_IN, 2)).toEqual({ phase: 'play', weight: 1, local: 0 })
    expect(assistedPhaseOf(ASSISTED_BLEND_IN + 1, 2).local).toBeCloseTo(1, 9)
    const out = assistedPhaseOf(ASSISTED_BLEND_IN + 2 + ASSISTED_BLEND_OUT / 2, 2)
    expect(out.phase).toBe('out')
    expect(out.weight).toBeCloseTo(0.5, 6)
    expect(out.local).toBe(2)
    expect(assistedPhaseOf(ASSISTED_BLEND_IN + 2 + ASSISTED_BLEND_OUT, 2)).toEqual({ phase: 'idle', weight: 0, local: 2 })
    expect(assistedPhaseOf(100, 2).phase).toBe('idle')
  })
  it('never lets the weight jump: it is continuous through every boundary', () => {
    let before = assistedPhaseOf(0, 2).weight
    for (let t = 0.005; t < 4; t += 0.005) {
      const now = assistedPhaseOf(t, 2).weight
      expect(Math.abs(now - before), `at ${t}`).toBeLessThan(0.06)
      before = now
    }
  })
  it('offers every strike of the duel and the interactions that fit the distance the bodies keep, once each', () => {
    const ids = ASSISTED_ACTIONS.map((action) => action.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(expect.arrayContaining(['jab', 'punch_right', 'hook', 'uppercut', 'shove_two_hands', 'wave', 'handshake', 'conversation']))
    expect(ids).not.toContain('embrace')
  })
})

describe('the assisted mode on the mannequin area', () => {
  const open = () => {
    const module = createMannequinTestModule({ child: CHILD_PRESET })
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    return { module, room }
  }
  const positions = (module: ReturnType<typeof open>['module']): [number, number, number, number][] =>
    module.pair!.bodies.map((body) => [body.root.position.x, body.root.position.z, body.root.rotation.y, 0])

  it('has a bench button for every action and for the swap', () => {
    const { module } = open()
    const controls = module.controls!('pt-BR')
    for (const action of ASSISTED_ACTIONS) expect(controls.some((control) => control.kind === 'action' && control.id === ASSISTED_PREFIX + action.id), action.id).toBe(true)
    expect(controls.some((control) => control.kind === 'action' && control.id === ASSISTED_SWAP)).toBe(true)
  })

  it.each(['punch_right', 'wave', 'conversation'])('"%s": settles in, plays, is back to the wait, and the bodies never move', async (actionId) => {
    const { module, room } = open()
    expect(module.assisted).toBeNull()
    module.act(actionId)
    // the staging is solved off the frame; the pair comes on the stage when it is back
    await module.ready()
    expect(module.pair).not.toBeNull()
    expect(module.assisted).toMatchObject({ action: actionId, actor: 'a', phase: 'in' })
    const duration = module.pair!.staged.interaction.duration
    const seen = new Set<string>()
    let before = positions(module)
    let worstStep = 0
    for (let frame = 0; frame < Math.ceil((ASSISTED_BLEND_IN + duration + ASSISTED_BLEND_OUT + 1) * 60); frame++) {
      room.update(1 / 60)
      seen.add(module.assisted!.phase)
      const now = positions(module)
      for (let i = 0; i < now.length; i++) worstStep = Math.max(worstStep, Math.hypot(now[i]![0] - before[i]![0], now[i]![1] - before[i]![1]))
      before = now
    }
    expect([...seen].sort()).toEqual(['idle', 'in', 'out', 'play'])
    expect(module.assisted!.phase).toBe('idle')
    // the bodies stay where they are: no press walks them in or away
    expect(worstStep, 'metres moved in any frame').toBeLessThan(1e-9)
  })

  it('a second press plays another action without rebuilding the bodies, and swapping gives the other body the first role', async () => {
    const { module, room } = open()
    module.act('jab')
    await module.ready()
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    const bodies = [...module.pair!.bodies]
    module.act('handshake')
    // while it is solved the bodies wait at rest where they stand
    expect(module.pair!.bodies).toEqual(bodies)
    expect(module.assisted).toMatchObject({ action: 'handshake', actor: 'a', phase: 'idle' })
    room.update(1 / 60)
    await module.ready()
    expect(module.pair!.bodies).toEqual(bodies)
    expect(module.assisted).toMatchObject({ action: 'handshake', actor: 'a', phase: 'in' })
    module.swapActor()
    await module.ready()
    expect(module.assisted).toMatchObject({ action: 'handshake', actor: 'b', phase: 'in' })
    module.swapActor()
    expect(module.assisted).toMatchObject({ action: 'handshake', actor: 'a', phase: 'in' })
  })

  it('a press of an action already staged for these bodies plays at once, from the cache', async () => {
    const { module } = open()
    module.act('wave')
    await module.ready()
    module.act('handshake')
    await module.ready()
    const staged = module.pair!.staged
    module.act('wave')
    expect(module.preparing).toBe('')
    expect(module.assisted).toMatchObject({ action: 'wave', phase: 'in' })
    expect(module.pair!.staged).not.toBe(staged)
    expect(module.pair!.staged.interaction.id).toBe('wave')
  })

  it('picking another animation category leaves the assisted mode', () => {
    const { module, room } = open()
    module.act('hook')
    room.bench()!.set('category', 'demo')
    expect(module.assisted).toBeNull()
    expect(module.pair).toBeNull()
  })
})
