/** What kind of GPU draws the page: a discrete card, the integrated one, or no GPU at all (a software rasteriser). */
export type GpuTier = 'discrete' | 'integrated' | 'software' | 'unknown'

/** The GPU the page's WebGL context runs on, as the browser tells it, and the limits that matter to the room. */
export interface GpuInfo {
  readonly vendor: string
  readonly renderer: string
  /** The renderer without the ANGLE wrapping: `Mesa Intel(R) Graphics (ARL)`, `NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2`. */
  readonly name: string
  readonly tier: GpuTier
  readonly webgl: string
  readonly shadingLanguage: string
  readonly maxTextureSize: number
  readonly maxRenderbufferSize: number
  readonly maxTextureImageUnits: number
  readonly maxVertexUniformVectors: number
  readonly maxFragmentUniformVectors: number
}

/** The part of a WebGL context `readGpuInfo` reads (the room's renderer lends its own). */
export interface GlLike {
  getParameter(name: number): unknown
  getExtension(name: string): unknown
}

/** A GPU of the machine, as the room's dev server finds it (`GET /__room-gpus`, tools/serve-room). */
export interface MachineGpu {
  readonly vendor: 'nvidia' | 'amd' | 'intel' | 'other'
  readonly name: string
}

// WebGL constants: numbers on a real context, absent on a stand-in
const GL = {
  VENDOR: 0x1f00,
  RENDERER: 0x1f01,
  VERSION: 0x1f02,
  SHADING_LANGUAGE_VERSION: 0x8b8c,
  MAX_TEXTURE_SIZE: 0x0d33,
  MAX_RENDERBUFFER_SIZE: 0x84e8,
  MAX_TEXTURE_IMAGE_UNITS: 0x8872,
  MAX_VERTEX_UNIFORM_VECTORS: 0x8dfb,
  MAX_FRAGMENT_UNIFORM_VECTORS: 0x8dfd,
  UNMASKED_VENDOR: 0x9245,
  UNMASKED_RENDERER: 0x9246,
} as const

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i
const NVIDIA = /nvidia|geforce|quadro|\brtx\b/i
/** AMD's integrated GPUs call themselves "Radeon(TM) Graphics" or "Vega N Graphics"; its cards carry a model (RX 7600, Pro W6800). */
const AMD_INTEGRATED = /radeon\(tm\) graphics|vega \d+ graphics|radeon graphics/i
const AMD = /radeon|\bamd\b/i
/** Intel's cards are Arc A-series; everything else Intel draws with is on the processor. */
const INTEL_CARD = /arc\(tm\) a\d|arc a\d/i
const INTEGRATED = /intel|apple|adreno|mali|powervr/i

export function tierOf(renderer: string): GpuTier {
  if (SOFTWARE.test(renderer)) return 'software'
  if (NVIDIA.test(renderer)) return 'discrete'
  if (AMD_INTEGRATED.test(renderer)) return 'integrated'
  if (AMD.test(renderer) || INTEL_CARD.test(renderer)) return 'discrete'
  if (INTEGRATED.test(renderer)) return 'integrated'
  return 'unknown'
}

/** The device inside ANGLE's `ANGLE (Vendor, Device, Backend)`, or the string as it is. */
export function nameOf(renderer: string): string {
  const inside = /^ANGLE \((.*)\)$/.exec(renderer.trim())?.[1]
  if (!inside) return renderer
  const parts = inside.split(', ')
  return parts.length >= 3 ? parts.slice(1, -1).join(', ') : inside
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const count = (value: unknown): number => (typeof value === 'number' ? value : 0)

export function readGpuInfo(gl: GlLike): GpuInfo {
  // the real names need the debug extension; without it the browser answers a generic "WebKit WebGL"
  const debug = gl.getExtension('WEBGL_debug_renderer_info') !== null
  const vendor = text(gl.getParameter(debug ? GL.UNMASKED_VENDOR : GL.VENDOR))
  const renderer = text(gl.getParameter(debug ? GL.UNMASKED_RENDERER : GL.RENDERER))
  return {
    vendor,
    renderer,
    name: nameOf(renderer),
    tier: tierOf(renderer),
    webgl: text(gl.getParameter(GL.VERSION)),
    shadingLanguage: text(gl.getParameter(GL.SHADING_LANGUAGE_VERSION)),
    maxTextureSize: count(gl.getParameter(GL.MAX_TEXTURE_SIZE)),
    maxRenderbufferSize: count(gl.getParameter(GL.MAX_RENDERBUFFER_SIZE)),
    maxTextureImageUnits: count(gl.getParameter(GL.MAX_TEXTURE_IMAGE_UNITS)),
    maxVertexUniformVectors: count(gl.getParameter(GL.MAX_VERTEX_UNIFORM_VECTORS)),
    maxFragmentUniformVectors: count(gl.getParameter(GL.MAX_FRAGMENT_UNIFORM_VECTORS)),
  }
}

const isGlLike = (value: unknown): value is GlLike =>
  typeof value === 'object' && value !== null && typeof (value as Partial<GlLike>).getParameter === 'function' && typeof (value as Partial<GlLike>).getExtension === 'function'

/** The GPU behind a renderer's context, when it is a WebGL context (a test's stand-in renderer has none to read). */
export const gpuInfoOf = (context: unknown): GpuInfo | undefined => (isGlLike(context) ? readGpuInfo(context) : undefined)

/** The discrete GPU the page is not using: the page draws on the integrated one or in software while the machine has a card. */
export function unusedCardOf(info: GpuInfo, machine: readonly MachineGpu[]): MachineGpu | undefined {
  if (info.tier !== 'integrated' && info.tier !== 'software') return undefined
  return machine.find((gpu) => gpu.vendor === 'nvidia' || gpu.vendor === 'amd')
}

/**
 * How to open Chrome on the NVIDIA card on Linux (Intel + NVIDIA laptop, PRIME offload), tested with the whole room loading on the card. Chrome on Linux ignores
 * the page's `powerPreference` and draws on the GPU its process started on. On Wayland with the NVIDIA EGL vendor the card does give a small canvas a context,
 * but not the room's (`BindToCurrentSequence failed`): Chrome runs on X11 (XWayland) here. Chrome must be closed first, or the launch only opens a window in
 * the running process.
 */
export const NVIDIA_CHROME_COMMAND = '__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia google-chrome-stable --ozone-platform=x11'

const WEBGL_CONTEXT_FAILED = /webgl context|could not create a webgl|error creating webgl/i

/**
 * The line the loading screen shows when the room could not start: the error, and when the browser could not give the page a WebGL context (a GPU the
 * browser cannot drive, a blocked context), what to do about it instead of the stray error that follows.
 */
export function explainBootError(error: unknown, locale: 'en' | 'pt-BR'): string {
  const message = error instanceof Error ? error.message : String(error)
  if (!WEBGL_CONTEXT_FAILED.test(message)) return message
  return locale === 'en'
    ? `The browser could not give the room a WebGL context on this GPU (${message}). Close Chrome and open it as usual, or on the NVIDIA card with: ${NVIDIA_CHROME_COMMAND}`
    : `O navegador não conseguiu criar o contexto WebGL da sala nesta placa (${message}). Feche o Chrome e abra como sempre, ou na NVIDIA com: ${NVIDIA_CHROME_COMMAND}`
}

/** Makes the room; when that throws, keeps the explained reason where the page's boot reads it (`__bootError`) and throws on. */
export function explainingBootErrors<T>(locale: 'en' | 'pt-BR', make: () => T): T {
  try {
    return make()
  } catch (error) {
    ;(globalThis as { __bootError?: Error }).__bootError = new Error(explainBootError(error, locale))
    throw error
  }
}
