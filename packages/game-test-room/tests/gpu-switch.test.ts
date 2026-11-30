// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

import { NVIDIA_CHROME_COMMAND, explainBootError, explainingBootErrors } from '../src/gpu-info'
import type { GpuInfo, MachineGpu } from '../src/gpu-info'
import { createGpuSwitch, gpuChoiceOf, gpuSwitchStateOf } from '../src/gpu-switch'

const intel: GpuInfo = {
  vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Mesa Intel(R) Graphics (ARL), OpenGL ES 3.2)', name: 'Mesa Intel(R) Graphics (ARL)', tier: 'integrated',
  webgl: 'WebGL 2.0', shadingLanguage: 'WebGL GLSL ES 3.00', maxTextureSize: 16384, maxRenderbufferSize: 16384, maxTextureImageUnits: 16, maxVertexUniformVectors: 4096, maxFragmentUniformVectors: 1024,
}
const nvidia: GpuInfo = { ...intel, vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL 4.5.0)', name: 'NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2', tier: 'discrete' }
const card: MachineGpu = { vendor: 'nvidia', name: 'NVIDIA GeForce RTX 5070 Laptop GPU' }
const laptop: MachineGpu[] = [card, { vendor: 'intel', name: 'Intel' }]
const t = (key: string, vars?: Record<string, string | number>): string => `${key}${vars ? ` ${JSON.stringify(vars)}` : ''}`

describe('the bench\'s GPU switch (gpu-switch)', () => {
  it('asks for the card by default; the address wins over the choice kept, and a bad value is ignored', () => {
    const storage = (value: string | null) => ({ getItem: () => value })
    expect(gpuChoiceOf({})).toBe('high-performance')
    expect(gpuChoiceOf({ storage: storage('low-power') })).toBe('low-power')
    expect(gpuChoiceOf({ search: '?gpu=high-performance', storage: storage('low-power') })).toBe('high-performance')
    expect(gpuChoiceOf({ search: '?gpu=turbo', storage: storage('nonsense') })).toBe('high-performance')
    expect(gpuChoiceOf({ storage: { getItem: () => { throw new Error('blocked') } } })).toBe('high-performance')
  })

  it('says the browser ignored the request only when the card was asked for and the integrated GPU answered with a card idle', () => {
    expect(gpuSwitchStateOf('high-performance', intel, laptop)).toEqual({ kind: 'ignored', gpu: intel, card })
    expect(gpuSwitchStateOf('high-performance', nvidia, laptop)).toEqual({ kind: 'honoured', gpu: nvidia })
    expect(gpuSwitchStateOf('low-power', intel, laptop)).toEqual({ kind: 'honoured', gpu: intel })
    expect(gpuSwitchStateOf('high-performance', intel, [])).toEqual({ kind: 'honoured', gpu: intel })
    expect(gpuSwitchStateOf('high-performance', undefined, laptop)).toEqual({ kind: 'unknown' })
  })

  it('shows the two choices with the current one pressed, and a click on the other asks for it', () => {
    const choose = vi.fn()
    const gpuSwitch = createGpuSwitch({ t, choice: 'high-performance', choose })
    const buttons = [...gpuSwitch.element.querySelectorAll('button')]
    expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['gpu.choice.low-power', 'false'], ['gpu.choice.high-performance', 'true']])
    buttons[1]?.click()
    expect(choose).not.toHaveBeenCalled()
    buttons[0]?.click()
    expect(choose).toHaveBeenCalledWith('low-power')
  })

  it('shows the GPU in use, and when the browser ignored the request the commands that open Chrome on the card, each with a copy button', () => {
    const gpuSwitch = createGpuSwitch({ t, choice: 'high-performance', choose: () => undefined })
    gpuSwitch.show({ kind: 'honoured', gpu: nvidia })
    expect(gpuSwitch.element.textContent).toContain('gpu.in_use')
    expect(gpuSwitch.element.querySelectorAll('code')).toHaveLength(0)
    gpuSwitch.show({ kind: 'ignored', gpu: intel, card })
    expect([...gpuSwitch.element.querySelectorAll('code')].map((c) => c.textContent)).toEqual([NVIDIA_CHROME_COMMAND])
    expect(gpuSwitch.element.querySelectorAll('.tr-gpu-command button')).toHaveLength(1)
  })

  it('opens Chrome on the card through X11: on Wayland the NVIDIA card gives the room no WebGL context', () => {
    expect(NVIDIA_CHROME_COMMAND).toContain('--ozone-platform=x11')
    expect(NVIDIA_CHROME_COMMAND).not.toContain('wayland')
  })
})

describe('a room that cannot start says why (explainingBootErrors)', () => {
  it('turns a failed WebGL context into the reason and what to do, for the loading screen, and throws on', () => {
    const failure = new Error('Error creating WebGL context.')
    expect(() => explainingBootErrors('pt-BR', () => {
      throw failure
    })).toThrow(failure)
    const explained = (globalThis as { __bootError?: Error }).__bootError?.message ?? ''
    expect(explained).toContain('não conseguiu criar o contexto WebGL')
    expect(explained).toContain(NVIDIA_CHROME_COMMAND)
    expect(explainBootError(new Error('other'), 'en')).toBe('other')
    expect(explainingBootErrors('en', () => 7)).toBe(7)
  })
})
