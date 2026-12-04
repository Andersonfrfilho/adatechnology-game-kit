// Copyright (c) 2026 Ada Technology. PolyForm Noncommercial 1.0.0.
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TestableModule } from '@adatechnology/game-contracts'

import { createTestRoom, type ScenarioContext, type TestRoom } from '../src'
import { demoItems } from './fixtures/demo-items'
import { stubRenderer } from './helpers'
import { roomPhysics } from './support/room-physics'

// The room owns the loop here (a THREE whose renderer is a fake), so the host's draw runs: what a module brings into the scene must be linked before the
// first picture that shows it, or the driver links it inside that frame (0.7 to 1.9 s, the freezes of the owner's log). No module is named: any module counts.
const area = (id: string): TestableModule<ScenarioContext> => ({
  id,
  name: id,
  group: id,
  items: () => [],
  scenarios: () => [],
  area: () => ({ placements: [] }),
})

function ownLoopRoom(): { room: TestRoom; order: string[]; frame(): void } {
  const order: string[] = []
  let callbacks: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (callbacks.push(cb), callbacks.length))
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
  const FakeRenderer = function () {
    return Object.assign(stubRenderer(), {
      toneMapping: 0,
      outputColorSpace: '',
      debug: { checkShaderErrors: true },
      compile: vi.fn(() => (order.push('compile'), new Set())),
      render: vi.fn(() => void order.push('render')),
      setRenderTarget: vi.fn(),
      initTexture: vi.fn(),
      getContext: () => ({ MAX_FRAGMENT_UNIFORM_VECTORS: 1, getParameter: () => 1024, linkProgram: () => undefined }),
      info: { programs: [], memory: { geometries: 0, textures: 0 }, render: { calls: 0, triangles: 0, points: 0, lines: 0, frame: 0 }, reset: () => undefined, autoReset: true },
    })
  } as unknown as typeof THREE.WebGLRenderer
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE: { ...THREE, WebGLRenderer: FakeRenderer }, container, locale: 'en', catalog: demoItems('en'), ui: false })
  let now = performance.now()
  return { room, order, frame: () => {
      const due = callbacks
      callbacks = []
      now += 50
      due.forEach((callback) => callback(now))
    },
  }
}

describe('a module brings content: it is warmed before the first draw that shows it', () => {
  const cleanups: Array<() => void> = []
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup())
    vi.unstubAllGlobals()
  })

  it.each([
    ['loadModule', (room: TestRoom) => void room.loadModule(area('second'))],
    ['openArea', (room: TestRoom) => void room.openArea('first')],
    ['loadModuleAsync', (room: TestRoom) => void room.loadModuleAsync(area('second'), () => Promise.resolve())],
    ['openAreaAsync', (room: TestRoom) => void room.openAreaAsync('first', () => Promise.resolve())],
  ])('%s: the programs are linked before the next draw', async (_name, bring) => {
    const { room, order, frame } = ownLoopRoom()
    cleanups.push(() => room.dispose())
    const warmUpsEnded = (): number => room.log.entries({ type: 'shader_warmup_end' }).length
    const untilWarmUpsEnded = (count: number): Promise<void> => vi.waitFor(() => (frame(), expect(warmUpsEnded()).toBe(count)), { timeout: 5000 })
    // the first warm-up is the room as made; the host's draw is back when it ends
    await untilWarmUpsEnded(1)
    room.loadModule(area('first'))
    await untilWarmUpsEnded(2)
    frame()
    order.length = 0
    bring(room)
    await untilWarmUpsEnded(3)
    // the programs are linked (compile) before anything is drawn: a host draw first would link them inside its frame
    expect(order[0]).toBe('compile')
  })
})
