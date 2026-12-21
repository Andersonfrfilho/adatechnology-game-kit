import type { Camera, Material, Object3D, Scene, Texture, WebGLRenderTarget } from 'three'

import type { FogState, LightBudget } from './lights/types'
import type { RendererState } from './lights/types'
import type { MaterialAnchors } from './pools/anchors'
import type { PropertiesReader } from './program-key'

/** What `warmUpProbes()` of the adapters already returns: a group to draw once. */
export interface WarmupProbe {
  readonly id: string
  /**
   * The group to draw once. `materials` are handed to the warmup's anchor set and are **never** disposed (their programs stay linked);
   * `dispose` frees only what is not a material (geometries of the probe meshes, the group).
   */
  build(): { readonly group: Object3D; readonly materials: readonly Material[]; dispose(): void }
}

/** An effect played once at load so its programs are linked and its buffers and textures reach the GPU before play. */
export interface EffectWarmup {
  readonly id: string
  /** Starts the effect where the camera sees it. */
  play(): void
  /** Advances it; the warmup renders after each step. */
  step(dtSeconds: number): void
  /** Stops and clears everything it left (world, log, sound), keeping the pools filled. */
  stop(): void
  /** Frames to render. Default 3. */
  readonly frames?: number
  /**
   * Where the effect draws. Given, only that subtree (and the lights) is drawn while the effect plays: its programs and buffers are what the frames
   * are for, and the rest of the scene was already drawn in every fog state. Without it the whole scene is drawn each frame.
   */
  readonly root?: () => Object3D | null | undefined
}

export interface WarmupOptions {
  readonly lights?: LightBudget
  /** Fog states to warm; passed on to `lights.seal`. Default: the state of the scene. */
  readonly fogStates?: readonly FogState[]
  /** Where the game really draws: the program key carries the target's colour space and tone mapping. Default null (the canvas). */
  readonly target?: WebGLRenderTarget | null
  /**
   * Materials drawn once each, on a one-triangle mesh (a sprite, points or line for those materials): the registered materials of a `MaterialPool`
   * (`registeredMaterials()`), so every program the pools were told about is drawn before play, not only linked. Never disposed or anchored here.
   */
  readonly materials?: readonly Material[]
  /**
   * Which shadow casters the first draw puts in the shadow maps. `all` (default): every caster of the scene, culling off for that draw, so that each
   * depth and distance program a caster needs links at load wherever the shadow cameras are. `visible`: only those inside a shadow camera now.
   */
  readonly shadowCasters?: 'all' | 'visible'
  /**
   * What is warmed. `all` (default): the scene in every fog state, then every registered effect and texture. `scene`: only the scene in every fog state, for content
   * that entered it after a full warm-up (a module's area): the effects and textures of the first one do not depend on it.
   */
  readonly scope?: 'all' | 'scene'
}

export interface WarmupReport {
  readonly programs: number
  readonly geometries: number
  readonly textures: number
  readonly milliseconds: number
  readonly lightSignature: string
  /** `MAX_FRAGMENT_UNIFORM_VECTORS` of this GPU. */
  readonly uniformVectors: number
  /** Anchors kept alive (one material per program family). */
  readonly anchors: number
}

export type WarmupContext = {
  readonly RGBA?: number
  readonly UNSIGNED_BYTE?: number
  readPixels?(x: number, y: number, width: number, height: number, format: number, type: number, pixels: Uint8Array): void
  getParameter(parameter: number): unknown
  readonly MAX_FRAGMENT_UNIFORM_VECTORS: number
  /** The samples of the bound framebuffer: the warm-up's stand-in for the canvas takes the same. */
  readonly SAMPLES?: number
  linkProgram(program: WebGLProgram): void
  readonly LINK_STATUS?: number
  getProgramParameter?(program: WebGLProgram, parameter: number): unknown
  getProgramInfoLog?(program: WebGLProgram): string | null
}

/** What the warmup needs of a WebGLRenderer: structural, so a counting fake works in Node. */
export type WarmupRenderer = RendererState &
  PropertiesReader & {
    compile(scene: Object3D, camera: Camera): unknown
    /** three r158+: compiles like `compile` and resolves once every program reports done (KHR_parallel_shader_compile), without waiting on the link. */
    compileAsync?(scene: Object3D, camera: Camera): Promise<unknown>
    render(scene: Object3D, camera: Camera): void
    setRenderTarget(target: WebGLRenderTarget | null): void
    initTexture(texture: Texture): void
    getContext(): WarmupContext
    /** three's per-program check (`checkShaderErrors`): the warm-up turns it off and checks each program's link status itself. */
    readonly debug?: { checkShaderErrors: boolean }
    readonly info: { readonly programs?: ReadonlyArray<object> | null; readonly memory: { readonly geometries: number; readonly textures: number } }
  }

export interface ProgramWarmup {
  register(probe: WarmupProbe): () => void
  registerEffect(effect: EffectWarmup): () => void
  registerTexture(texture: Texture): () => void
  /** Seals the budget and the scene state, then warms. */
  warmUp(renderer: WarmupRenderer, scene: Scene, camera: Camera, options?: WarmupOptions): WarmupReport
  /**
   * The same warm-up spread over tasks: the programs of each fog state are linked in parallel (`compileAsync`) before it is drawn, and each state,
   * effect and batch of programs gets its own task, so the page keeps answering while the driver links. Draw nothing else while it runs.
   */
  warmUpAsync(renderer: WarmupRenderer, scene: Scene, camera: Camera, options?: WarmupOptions): Promise<WarmupReport>
  /** Calls to `gl.linkProgram` since warmUp: should stay 0. Counts the calls, not `info.programs.length`, which can hide a release and relink. */
  linkedSince(renderer: WarmupRenderer): number
  /** The three.js cache key of each program linked since warmUp, in link order (what the key says: material kind, defines, light counts, fog): which programs still link in play. A program freed since reads `(program no longer held)`. */
  linkedKeysSince(renderer: WarmupRenderer): string[]
  /** The anchor set: materials that are never disposed while the warmup lives. Pools and probes hand theirs here. */
  readonly anchors: MaterialAnchors
}
