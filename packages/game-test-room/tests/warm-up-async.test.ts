// Copyright (c) 2026 Ada Technology. PolyForm Noncommercial 1.0.0.
import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'

import { makeRoom, stubRenderer } from './helpers'

/** The stub renderer plus what the program warm-up calls, with the parallel compile three r158+ has. */
function warmableRenderer() {
  const order: string[] = []
  const renderer = Object.assign(stubRenderer(), {
    toneMapping: THREE.NoToneMapping,
    outputColorSpace: THREE.SRGBColorSpace,
    debug: { checkShaderErrors: true },
    compile: vi.fn(() => {
      order.push('compile')
      return new Set()
    }),
    compileAsync: vi.fn(async () => undefined),
    render: vi.fn(() => void order.push('render')),
    setRenderTarget: vi.fn(),
    initTexture: vi.fn(),
    getContext: () => ({ MAX_FRAGMENT_UNIFORM_VECTORS: 1, getParameter: () => 1024, linkProgram: () => undefined }),
    info: { programs: [], memory: { geometries: 0, textures: 0 }, render: { calls: 0, triangles: 0, points: 0, lines: 0, frame: 0 }, reset: () => undefined, autoReset: true },
  })
  return { renderer: renderer as unknown as THREE.WebGLRenderer, order }
}

describe('room.warmUpAsync', () => {
  it('compiles each fog state before drawing it and resolves, so a loading screen can await it', async () => {
    const { renderer, order } = warmableRenderer()
    const room = makeRoom({ renderer })
    try {
      // the room may draw a frame of its own when it is made: only what the warm-up does counts
      order.length = 0
      await room.warmUpAsync()
      // every fog state is compiled (and its programs waited for) before it is drawn
      expect(order[0]).toBe('compile')
      expect(order.indexOf('render')).toBeGreaterThan(order.indexOf('compile'))
      expect((renderer as unknown as { debug: { checkShaderErrors: boolean } }).debug.checkShaderErrors).toBe(false)
    } finally {
      room.dispose()
    }
  })
})
