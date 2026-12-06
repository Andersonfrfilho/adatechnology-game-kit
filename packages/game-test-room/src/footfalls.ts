/** Footfalls and what they sound on. The body's walk says when a heel is down; with no body (or one that does not say) the room counts strides along the ground walked. */
import { surfaceOfMaterial } from '@adatechnology/game-contracts'
import type { GaitId, SurfaceId, Vec3 } from '@adatechnology/game-contracts'
import { GROUND_ID } from '@adatechnology/game-kit-defaults/world'

import { createStrideCounter } from './body-sounds'
import { MAX_STRIDE_SPEED } from './room-constants'

type Foot = 'left' | 'right'

export type FootfallsOptions = {
  readonly player: { readonly position: readonly number[]; readonly running: boolean; readonly grounded: boolean }
  /** The drawn body's own footfall this frame; undefined when there is no body or its walk does not say it. */
  bodyFootfall(): Foot | null | undefined
  /** Seated: no step. */
  seated(): boolean
  onStep(foot: Foot, gait: GaitId): void
}

/** Once a frame with the frame's `dt` (0 paused): a heel that came down this frame is told to `onStep`. */
export function createFootfalls({ player, bodyFootfall, seated, onStep }: FootfallsOptions): (dt: number) => void {
  const strides = createStrideCounter()
  let walked = false
  let lastX = 0
  let lastZ = 0
  return (dt) => {
    const x = player.position[0] as number
    const z = player.position[2] as number
    const moved = walked && dt > 0 ? Math.hypot(x - lastX, z - lastZ) : 0
    walked = true
    lastX = x
    lastZ = z
    if (dt <= 0 || seated()) return
    const gait: GaitId = player.running ? 'run' : 'walk'
    const told = bodyFootfall()
    const foot = told !== undefined ? told : moved / dt > MAX_STRIDE_SPEED ? null : strides.advance(moved, gait)
    if (foot && player.grounded) onStep(foot, gait)
  }
}

export type SurfaceUnderFeetOptions = {
  readonly player: { readonly position: readonly number[] }
  /** The world's ray (what the hands hold left out): the object and part met. */
  ray(origin: Vec3, direction: Vec3, max: number): { readonly object: string; readonly part: string } | null
  /** The material of an object's part, if the world knows it. */
  materialOf(objectId: string, part: string): string | undefined
  /** The material of the ground's top layer at (x, z). */
  groundMaterialAt(x: number, z: number): string
}

/** What the feet stand on, by its sound: the part right under them (a heap of boards, a car roof) or the ground's top layer (a slab, turf, a crater's soil). */
export function createSurfaceUnderFeet({ player, ray, materialOf, groundMaterialAt }: SurfaceUnderFeetOptions): () => SurfaceId {
  return () => {
    const x = player.position[0] as number
    const feet = player.position[1] as number
    const z = player.position[2] as number
    const under = ray([x, feet + 0.15, z], [0, -1, 0], 0.5)
    const material = under && under.object !== GROUND_ID ? materialOf(under.object, under.part) : undefined
    return surfaceOfMaterial(material ?? groundMaterialAt(x, z))
  }
}
