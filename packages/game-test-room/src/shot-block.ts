/**
 * What stands in the way of a shot over the shoulder: the crosshair is the camera's, the shot leaves the player's eye for the point under it, and an edge beside the player can stop it
 * first. The place it would hit is marked on the screen, so the player sees that the shot does not get to the crosshair.
 */
import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-contracts'

/** How far short of the crosshair's point the shot has to stop to be marked (m): less than that is the same surface seen from another place. */
const SHORT = 0.35

export type ScreenPoint = { /** Share of the width of the view from its left. */ x: number; /** Share of its height from its top. */ y: number }

export const createShotBlock = (deps: {
  readonly THREE: typeof THREE_NS
  /** The point under the crosshair. */
  readonly target: () => Vec3
  readonly ray: (origin: Vec3, direction: Vec3, max: number) => { readonly distance: number } | null
}): ((eye: THREE_NS.Vector3, camera: THREE_NS.Camera) => ScreenPoint | null) => {
  const way = new deps.THREE.Vector3()
  const at: ScreenPoint = { x: 0, y: 0 }
  const from: [number, number, number] = [0, 0, 0], along: [number, number, number] = [0, 0, 0]
  return (eye, camera) => {
    way.fromArray(deps.target()).sub(eye)
    const length = way.length()
    if (length < SHORT * 2) return null
    way.divideScalar(length)
    eye.toArray(from)
    way.toArray(along)
    const hit = deps.ray(from, along, length)
    if (!hit || hit.distance > length - SHORT) return null
    way.multiplyScalar(hit.distance).add(eye).project(camera)
    if (way.z > 1 || Math.abs(way.x) > 1 || Math.abs(way.y) > 1) return null
    at.x = (way.x + 1) / 2
    at.y = (1 - way.y) / 2
    return at
  }
}
