import type * as ThreeNS from 'three'
import type { PropsApi } from '@adatechnology/game-props3d'

/** The host's `THREE` namespace (or any object with the same classes). Always passed in, never imported at runtime. */
export type ThreeLib = typeof ThreeNS
export type { ThreeNS }

export type Vec3 = [number, number, number]

/** Material keys the mesh api understands (same as `PropsApi` materials). */
export type MaterialKey = 'plain' | 'metal' | 'wood' | 'glass' | 'fabric' | 'foam' | 'plant' | 'water' | 'emissive' | 'atlas_picture' | 'atlas_floor' | 'brick'

export const MATERIAL_KEYS: readonly MaterialKey[] = ['plain', 'metal', 'wood', 'glass', 'fabric', 'foam', 'plant', 'water', 'emissive', 'atlas_picture', 'atlas_floor', 'brick']

export type Quality = 'high' | 'game'

/**
 * What content packs draw through: the props primitives plus `part`.
 * `part(id, pivot, ry, draw)` runs `draw()` and routes every primitive drawn inside it into the movable part `id`.
 * `pivot` is object-local; the primitives drawn inside `draw` are in the part frame (relative to the pivot, turned by `ry`): the part's
 * group origin sits at `pivot`, turned by `ry` around +y.
 */
export interface HouseholdApi extends PropsApi {
  part(id: string, pivot: Vec3, ry: number, draw: () => void): void
  /**
   * The part `part` is enclosed (a brick inside a solid pier): its meshes are drawn hidden, with `userData.revealedBy` naming the parts round it, and the destruction
   * renderer shows them once one of those leaves or breaks.
   */
  hidden?(part: string, revealedBy: readonly string[]): void
}

/** Anything that can create a canvas (the global `document`, or a fake in tests). */
export interface CanvasFactory {
  createElement(tag: 'canvas'): HTMLCanvasElement
}
