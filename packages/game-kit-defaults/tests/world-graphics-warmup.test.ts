// @vitest-environment happy-dom
import { createLightBudget } from '@adatechnology/game-render-three'
import { createScheduler } from '@adatechnology/game-runtime'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createKitWorldGraphics } from '../src/world/graphics'
import { createRender } from '../src/world/render'
import type { RenderDeps } from '../src/world/render'

const FRAME_MS = 1000 / 60
/** A draw between the tuner's two thresholds at 60 fps: it has no reason of its own to step up or down. */
const DRAW_MS = 14
const WARM_UP_MS = 1700

const fakeRenderer = (onDraw: () => void): THREE.WebGLRenderer => {
  let ratio = 1
  return {
    render: onDraw,
    getPixelRatio: () => ratio,
    setPixelRatio: (value: number) => void (ratio = value),
    getContext: () => ({ getExtension: () => null, getParameter: () => 'test gpu', RENDERER: 1 }),
    shadowMap: { enabled: true, type: THREE.PCFSoftShadowMap },
    toneMapping: THREE.NoToneMapping,
    outputColorSpace: THREE.SRGBColorSpace,
  } as unknown as THREE.WebGLRenderer
}

const loading = { active: false, begin: () => ({ step: () => undefined, end: () => undefined }) } as never

const graphicsOn = (gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight) =>
  createKitWorldGraphics({ gl, camera, sun, container: {} as HTMLElement, loading, locale: 'en', label: 'x', ui: false, options: { storage: null, calibrationSeconds: 0, calibrate: 'manual' } })

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the automatic graphics mode and the shader warm-up', () => {
  it('keeps the light state the host sealed at every shadow level (no lights_changed warm-up in play)', () => {
    const gl = fakeRenderer(() => undefined)
    const camera = new THREE.PerspectiveCamera()
    const scene = new THREE.Scene()
    const sun = new THREE.DirectionalLight()
    sun.castShadow = true
    scene.add(sun)
    const lights = createLightBudget(THREE, scene, { point: 1, spot: 0, hemisphere: 0 })
    const graphics = graphicsOn(gl, camera, sun)
    graphics.beforeRender(camera)
    lights.seal(gl, scene)
    for (const shadows of ['off', 'near', 'all', 'off'] as const) {
      graphics.controller.set({ ...graphics.controller.settings, shadows })
      graphics.beforeRender(camera)
      expect(lights.check(gl, scene)).toMatchObject({ ok: true })
    }
    graphics.dispose()
    lights.dispose()
  })

  it('does not take the wait of a warm-up as the cost of a frame', async () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    let next: ((at: number) => void) | undefined
    vi.stubGlobal('requestAnimationFrame', (callback: (at: number) => void) => ((next = callback), 1))
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const gl = fakeRenderer(() => void (now += DRAW_MS))
    const camera = new THREE.PerspectiveCamera()
    const scene = new THREE.Scene()
    const sun = new THREE.DirectionalLight()
    const graphics = graphicsOn(gl, camera, sun)
    const scheduler = createScheduler()
    let stale = false
    let finish = (): void => undefined
    const budget = {
      isWarmedUp: () => true,
      isStale: () => stale,
      isHeld: () => false,
      lights: { check: () => ({ ok: true, actual: 'a', expected: 'a', strays: [] }) },
      warmUpAsync: () => {
        stale = false
        return new Promise<void>((resolve) => (finish = resolve))
      },
    }
    const render = createRender({
      view: { gl, scene, camera, ownsRenderer: true },
      frame: { scheduler, add: scheduler.add },
      budget,
      graphics,
      targetMs: undefined,
      framesInFlight: undefined,
    } as unknown as RenderDeps)
    const stop = render.start({ minFrameMs: () => 0 })
    const frames = (count: number): void => {
      for (let i = 0; i < count; i++) {
        const at = Math.max(now, 1000) + (FRAME_MS - DRAW_MS)
        now = at
        next!(at)
      }
    }
    frames(120)
    const before = graphics.controller.tuner.level
    stale = true
    frames(1)
    now += WARM_UP_MS
    frames(1)
    finish()
    await Promise.resolve()
    frames(30)
    expect(graphics.controller.tuner.level).toBe(before)
    stop()
    graphics.dispose()
  })
})
