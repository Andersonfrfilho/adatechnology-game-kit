import type * as THREE_NS from 'three'
import type { EffectSink, WarmUpProbes } from '@adatechnology/game-contracts'
import type { LightBudget } from '@adatechnology/game-render-three'
import type { ScreenState, VfxOptions, VfxProfileName, VfxWorld } from '@adatechnology/game-vfx'
import type { PuffStyle } from './instanced'

/** The only three.js members the renderer needs at runtime. Pass your own `THREE` instance (the whole namespace works). */
export type ThreeLib = Pick<
  typeof THREE_NS,
  | 'AdditiveBlending'
  | 'BufferAttribute'
  | 'BufferGeometry'
  | 'BoxGeometry'
  | 'CanvasTexture'
  | 'CircleGeometry'
  | 'Color'
  | 'ConeGeometry'
  | 'DodecahedronGeometry'
  | 'DynamicDrawUsage'
  | 'Euler'
  | 'Float32BufferAttribute'
  | 'Group'
  | 'IcosahedronGeometry'
  | 'InstancedBufferAttribute'
  | 'InstancedBufferGeometry'
  | 'InstancedMesh'
  | 'LineBasicMaterial'
  | 'LineSegments'
  | 'LinearSRGBColorSpace'
  | 'Matrix4'
  | 'Mesh'
  | 'MeshBasicMaterial'
  | 'MeshStandardMaterial'
  | 'NormalBlending'
  | 'PlaneGeometry'
  | 'Points'
  | 'PointLight'
  | 'Quaternion'
  | 'RepeatWrapping'
  | 'RingGeometry'
  | 'SRGBColorSpace'
  | 'DoubleSide'
  | 'ShaderMaterial'
  | 'SphereGeometry'
  | 'Vector3'
>

/** A canvas the marks draw their textures on. A browser has one; a test supplies a fake. */
export interface CanvasLike {
  width: number
  height: number
  getContext(kind: '2d'): CanvasContextLike | null
}

/** The drawing calls the scorch and dirt textures use. */
export interface CanvasContextLike {
  fillStyle: unknown
  strokeStyle: unknown
  lineWidth: number
  globalAlpha: number
  clearRect(x: number, y: number, w: number, h: number): void
  fillRect(x: number, y: number, w: number, h: number): void
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  stroke(): void
  arc(x: number, y: number, radius: number, start: number, end: number): void
  fill(): void
  strokeRect(x: number, y: number, w: number, h: number): void
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): { addColorStop(offset: number, color: string): void }
}

export interface VfxRendererOptions {
  /** Where the effects live: everything is added under one group. */
  scene: THREE_NS.Object3D
  camera: THREE_NS.Camera
  /** A shared world (the test room lends one to every renderer) or the options of the world to create. */
  vfx?: VfxWorld | VfxOptions
  /** Pool sizes when the world is created here (`vfx` given as options without a profile). Default `medium`. */
  quality?: VfxProfileName
  /** Where the screen flash goes (the room's container). Without it nothing is drawn on the screen. */
  overlay?: HTMLElement
  /** Skips the flash and the camera shake. Default: what the browser says (`prefers-reduced-motion`). */
  reducedMotion?: boolean
  /** Canvas factory for the textures of the marks. Default `document.createElement('canvas')`. */
  createCanvas?: () => CanvasLike
  /**
   * How flames, fireballs and smoke puffs are drawn: `faceted` (default), the Lab's solid low-poly volumes with banded light and a heat ramp in bands, dissolved by noise as
   * they age; `soft`, round translucent puffs that thin out at the edge and with age.
   */
  puffStyle?: PuffStyle
  /**
   * How see-through the smoke of a lasting fire (a hearth, a campfire, a burning part, a car) is, 0..1: the share one puff hides behind it. Default
   * `LASTING_SMOKE_OPACITY` of `game-vfx`. Its flames and smoke are always drawn soft; a blast's are drawn in `puffStyle`.
   */
  lastingSmokeOpacity?: number
  /** Direction towards the light the puffs are shaded with. Default the Lab's moon. */
  lightDirection?: readonly [number, number, number]
  /** Pixels of point size per metre at a distance of one metre for the sprite kinds; roughly `viewportHeight / (2 * tan(fov / 2))`. Default 700. */
  pointScale?: number
  /** Multiplies the blast and fire lights. Default `Math.PI`: three.js r155+ lights are physical, the Lab's were not (r128). */
  lightScale?: number
  /** The host's light budget: blast, fire and Workshop lights become requests to it instead of lights of their own (spec 005 D4). Without it the renderer creates its lights as before (deprecated). */
  lights?: LightBudget
  /** Caps on the marks kept on the ground; once one is full the oldest is reused for the next, so nothing grows and nothing is allocated. Defaults: 64 scorch and dirt, 512 rocks, 256 blood. */
  markLimits?: { readonly maxGroundMarks?: number; readonly maxRocks?: number; readonly maxBlood?: number }
}

/** The world's counters flattened (`lastBlast` becomes `last_puffs`, `last_sparks`, `last_chunks`, `last_lights`), plus `drawCalls`. */
export type VfxRendererStats = Readonly<Record<string, number>>

export interface VfxRenderer extends EffectSink {
  readonly world: VfxWorld
  /** The one group every effect draws under (added to `scene`): what a warmup of the effects draws alone. */
  readonly root: THREE_NS.Group
  /** Steps the world, then redraws everything from it. Call once per frame (a shared world is stepped here, nowhere else). */
  update(dt: number): void
  /**
   * Puts what rides on a thing (a muzzle flash played with `track`) where the thing is now and redraws it: call it after the frame moved the things (the gun posed, the
   * view turned) and before drawing. A host that does not call it draws those effects where the thing was when `update` ran.
   */
  present(): void
  /** Meshes that use the materials of the solid particles, to render once so that the first effect does not build their shader programs in the middle of a frame. */
  warmUpProbes(): WarmUpProbes
  /** Shakes the camera for the render that follows (the Lab's L1092) and answers the function that puts it back. */
  applyCamera(): () => void
  stats(): VfxRendererStats
  /** The screen state the overlay draws (shake, flash...). */
  screen(): Readonly<ScreenState>
  dispose(): void
}
