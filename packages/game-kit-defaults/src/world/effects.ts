import type * as THREE_NS from 'three'

import { SPRITE_KINDS, createVfx, patchSpriteKinds } from '@adatechnology/game-vfx'
import type { GroundDebris, SpriteKindDef } from '@adatechnology/game-vfx'
import { createVfxRenderer } from '@adatechnology/game-vfx-three'
import type { PuffLook, VfxRenderer } from '@adatechnology/game-vfx-three'
import type { LightBudget } from '@adatechnology/game-render-three'
import type { Terrain } from '@adatechnology/game-terrain'

import type { KitWorldQuality, ThreeNamespace } from './view'

export type KitWorldEffects = VfxRenderer

/** Metres of ground under the surface a blast tears out and throws: the turf and the soil under it, the asphalt and its gravel bed. */
const TORN_DEPTH = 0.4

/** What the terrain throws where a blast tears it: the colours of the layers within `TORN_DEPTH` of what is exposed at (x, z), top first, as the terrain draws its own pieces. */
export function terrainDebrisAt(terrain: Terrain, x: number, z: number): GroundDebris | undefined {
  if (!terrain.contains(x, z)) return undefined
  const column = terrain.columnAt(x, z)
  const profile = terrain.profileList.find((each) => each.id === column.profile)
  if (!profile) return undefined
  const colors: GroundDebris['colors'][number][] = []
  let top = 0
  for (const stratum of profile.strata) {
    const bottom = top + stratum.thickness
    if (bottom > column.depth && top < column.depth + TORN_DEPTH) colors.push(terrain.material(stratum.material).color)
    top = bottom
  }
  return colors.length > 0 ? { colors } : undefined
}

/** One effects world for the whole world: the destruction and fluid renderers and every module draw into it, and the host steps it once per frame. */
export function createEffects(options: {
  readonly THREE: ThreeNamespace
  readonly scene: THREE_NS.Scene
  readonly lights: LightBudget
  readonly camera: THREE_NS.Camera
  readonly container: HTMLElement
  readonly quality: KitWorldQuality
  readonly pointScale: number
  readonly terrain: Terrain
  readonly groundAt: (x: number, z: number) => number
  /** What the scorch and dirt marks are laid on (`KitWorldGround.markAt`). */
  readonly markGroundAt: (x: number, z: number) => number
  readonly particles?: Readonly<Record<string, Partial<SpriteKindDef> | null>>
  readonly fireLook?: PuffLook
}): KitWorldEffects {
  const { THREE, terrain } = options
  return createVfxRenderer(THREE, {
    scene: options.scene,
    lights: options.lights,
    camera: options.camera,
    overlay: options.container,
    quality: options.quality,
    pointScale: options.pointScale,
    ...(options.fireLook ? { puffLook: options.fireLook } : {}),
    vfx: createVfx({
      profile: options.quality,
      ...(options.particles ? { sprites: { kinds: patchSpriteKinds(SPRITE_KINDS, options.particles) } } : {}),
      groundAt: options.groundAt,
      // a scorch lies on the terrain: laid over a table top (the ground the bodies rest on), it stayed in the air, its edges hanging down, after the table broke
      markGroundAt: options.markGroundAt,
      marklessAt: (x, z) => terrain.waterAt(x, z) !== null,
      // the dirt crater of the effects only where the ground is loose; rock, asphalt and a slab keep the soot and the bowl the terrain itself dug
      cratersAt: (x, z) => terrain.material(terrain.columnAt(x, z).material).reposeDegrees !== undefined,
      // a blast tears the terrain itself: its pieces are of its layers and land around the hole it opens, never over it
      groundDebrisAt: (x, z) => terrainDebrisAt(terrain, x, z),
    }),
  })
}
