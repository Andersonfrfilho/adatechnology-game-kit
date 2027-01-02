import type * as THREE_NS from 'three'

/** A lying body, for the view test: a sphere of this radius just over where it lies. */
const CORPSE_BOUNDS_RADIUS = 1.2

export type CorpseViewParams = {
  readonly THREE: typeof THREE_NS
  readonly camera: THREE_NS.PerspectiveCamera
  readonly groundAt: (x: number, z: number) => number
  /** Metres from the camera, on the ground, past which the horde's drawing does not draw a body (`MannequinHorde.drawDistance`). */
  readonly drawDistance: number
}

export type CorpseView = {
  /** Takes the camera as it is now: once a step, before asking. */
  look(): void
  /** Whether the player sees a body lying at `(x, z)`: in the camera's frustum and near enough to be drawn. */
  sees(x: number, z: number): boolean
}

/** What the player sees of the dead on the ground: a corpse seen is never taken away (`crowd.updateCorpses`). Made once, nothing allocated per step. */
export function createCorpseView({ THREE, camera, groundAt, drawDistance }: CorpseViewParams): CorpseView {
  const viewMatrix = new THREE.Matrix4()
  const frustum = new THREE.Frustum()
  const bounds = new THREE.Sphere(new THREE.Vector3(), CORPSE_BOUNDS_RADIUS)
  return {
    look() {
      frustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    },
    sees(x, z) {
      const dx = x - camera.position.x
      const dz = z - camera.position.z
      if (dx * dx + dz * dz > drawDistance * drawDistance) return false
      bounds.center.set(x, groundAt(x, z) + CORPSE_BOUNDS_RADIUS, z)
      return frustum.intersectsSphere(bounds)
    },
  }
}
