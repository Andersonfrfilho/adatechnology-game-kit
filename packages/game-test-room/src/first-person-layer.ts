/**
 * The first-person layer over the world: the depth cleared and the lens of the tool, so the gun and its arms never go into a wall and are framed for the eye. The lights are put on the
 * layer now and then, so one added later lights it too.
 */
import type * as THREE_NS from 'three'
import { FIRST_PERSON_LAYER } from '@adatechnology/game-contracts'
import { NEUTRAL_FOG_FAR, NEUTRAL_FOG_NEAR } from '@adatechnology/game-render-three'

export type FirstPersonLayerParams = {
  readonly THREE: typeof THREE_NS
  readonly gl: unknown
  readonly scene: THREE_NS.Scene
}

/** Draws the layer through the eye `camera` with the lens `fov` (degrees). */
export const createFirstPersonLayer = ({ THREE, gl, scene }: FirstPersonLayerParams): ((camera: THREE_NS.PerspectiveCamera, fov: number) => void) => {
  const lens = new THREE.PerspectiveCamera(72, 1, 0.01, 30)
  // the layer is drawn without the world's fog through the neutral fog, not `null`: no fog is a program of its own for every lit material, linked for the gun and the arms alone
  const noFog = new THREE.Fog(0, NEUTRAL_FOG_NEAR, NEUTRAL_FOG_FAR)
  lens.layers.set(FIRST_PERSON_LAYER)
  let passes = 0
  return (camera, fov) => {
    const renderer = gl as Partial<THREE_NS.WebGLRenderer>
    if (typeof renderer.clearDepth !== 'function' || typeof renderer.render !== 'function') return
    if (passes++ % 60 === 0) {
      scene.traverse((node) => {
        if ((node as THREE_NS.Light).isLight) node.layers.enable(FIRST_PERSON_LAYER)
      })
    }
    lens.position.copy(camera.position)
    lens.quaternion.copy(camera.quaternion)
    if (lens.fov !== fov || lens.aspect !== camera.aspect) {
      lens.fov = fov
      lens.aspect = camera.aspect
      lens.updateProjectionMatrix()
    }
    lens.updateMatrixWorld()
    const { autoClear } = renderer
    const { background, fog } = scene
    renderer.autoClear = false
    scene.background = null
    scene.fog = noFog
    renderer.clearDepth()
    renderer.render(scene, lens)
    scene.background = background
    scene.fog = fog
    renderer.autoClear = autoClear ?? true
  }
}
