import { describe, expect, it } from 'vitest'

import { nameOf, readGpuInfo, tierOf, unusedCardOf } from '../src/gpu-info'
import type { GlLike, MachineGpu } from '../src/gpu-info'

const INTEL = 'ANGLE (Intel, Mesa Intel(R) Graphics (ARL), OpenGL ES 3.2)'
const NVIDIA = 'ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)'
const SWIFTSHADER = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'

/** A WebGL context stand-in answering the parameters by number, with or without the debug extension. */
const fakeGl = (renderer: string, debug = true): GlLike => {
  const values: Record<number, unknown> = {
    0x1f00: 'WebKit', 0x1f01: 'WebKit WebGL', 0x1f02: 'WebGL 2.0 (OpenGL ES 3.0 Chromium)', 0x8b8c: 'WebGL GLSL ES 3.00',
    0x0d33: 16384, 0x84e8: 16384, 0x8872: 16, 0x8dfb: 4096, 0x8dfd: 1024, 0x9245: 'Google Inc. (Intel)', 0x9246: renderer,
  }
  return { getParameter: (name) => values[name], getExtension: (name) => (debug && name === 'WEBGL_debug_renderer_info' ? {} : null) }
}

describe('the GPU the room draws on (gpu-info)', () => {
  it('tells a discrete card, the integrated GPU and a software rasteriser apart', () => {
    expect(tierOf(NVIDIA)).toBe('discrete')
    expect(tierOf(INTEL)).toBe('integrated')
    expect(tierOf(SWIFTSHADER)).toBe('software')
    expect(tierOf('ANGLE (AMD, AMD Radeon RX 7600 (radeonsi, navi33), OpenGL ES 3.2)')).toBe('discrete')
    expect(tierOf('ANGLE (AMD, AMD Radeon(TM) Graphics (radeonsi, phoenix), OpenGL ES 3.2)')).toBe('integrated')
    expect(tierOf('llvmpipe (LLVM 17.0.6, 256 bits)')).toBe('software')
    expect(tierOf('some new chip')).toBe('unknown')
  })

  it('names the device inside the ANGLE wrapping', () => {
    expect(nameOf(INTEL)).toBe('Mesa Intel(R) Graphics (ARL)')
    expect(nameOf(NVIDIA)).toBe('NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2')
    expect(nameOf('Apple M2')).toBe('Apple M2')
  })

  it('reads the unmasked renderer and the limits from the context', () => {
    expect(readGpuInfo(fakeGl(INTEL))).toEqual({
      vendor: 'Google Inc. (Intel)', renderer: INTEL, name: 'Mesa Intel(R) Graphics (ARL)', tier: 'integrated', webgl: 'WebGL 2.0 (OpenGL ES 3.0 Chromium)', shadingLanguage: 'WebGL GLSL ES 3.00',
      maxTextureSize: 16384, maxRenderbufferSize: 16384, maxTextureImageUnits: 16, maxVertexUniformVectors: 4096, maxFragmentUniformVectors: 1024,
    })
    // without the debug extension the browser only says "WebKit WebGL"
    expect(readGpuInfo(fakeGl(INTEL, false))).toMatchObject({ renderer: 'WebKit WebGL', tier: 'unknown' })
  })

  it('points at the idle card only when the page draws on the integrated GPU or in software while the machine has one', () => {
    const machine: MachineGpu[] = [{ vendor: 'intel', name: 'Intel' }, { vendor: 'nvidia', name: 'NVIDIA GeForce RTX 5070 Laptop GPU' }]
    expect(unusedCardOf(readGpuInfo(fakeGl(INTEL)), machine)).toEqual({ vendor: 'nvidia', name: 'NVIDIA GeForce RTX 5070 Laptop GPU' })
    expect(unusedCardOf(readGpuInfo(fakeGl(SWIFTSHADER)), machine)?.vendor).toBe('nvidia')
    expect(unusedCardOf(readGpuInfo(fakeGl(NVIDIA)), machine)).toBeUndefined()
    expect(unusedCardOf(readGpuInfo(fakeGl(INTEL)), [{ vendor: 'intel', name: 'Intel' }])).toBeUndefined()
  })
})
