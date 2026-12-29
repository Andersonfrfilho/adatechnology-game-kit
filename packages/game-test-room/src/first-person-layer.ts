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

/** From where the layer is drawn, metres from the eye. */
const LAYER_NEAR = 0.01
/** The world's own near plane is centimetres away: an eye that draws from farther than this one is looking through something that stands in the place of what is in the hands (a telescopic sight). */
const PAST_THE_HANDS = 0.3

/** Draws the layer through the eye `camera` with the lens `fov` (degrees). */
export const createFirstPersonLayer = ({ THREE, gl, scene }: FirstPersonLayerParams): ((camera: THREE_NS.PerspectiveCamera, fov: number) => void) => {
  const lens = new THREE.PerspectiveCamera(72, 1, LAYER_NEAR, 30)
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
    const near = camera.near > PAST_THE_HANDS ? camera.near : LAYER_NEAR
    if (lens.fov !== fov || lens.aspect !== camera.aspect || lens.near !== near) {
      lens.fov = fov
      lens.near = near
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

/**
 * How near the eye of a body seen from itself the world's camera draws, metres. The body's arms and its gun are then in the world and not on the layer above: the stock under the cheek is 4 to 5 cm
 * ahead of the eye at the edge of the view (3 with the kick), and the world's own near plane (5 cm) cut it open.
 * No nearer than is needed: the depth of what is far away gets coarser with it.
 */
const OWN_BODY_NEAR = 0.02

/** Draws from `OWN_BODY_NEAR` on while the eye is a body's own, and from where the camera did before once it is not. */
export const createOwnBodyNear = (camera: THREE_NS.PerspectiveCamera): ((own: boolean) => void) => {
  let world: number | null = null
  return (own) => {
    if (own === (world !== null)) return
    const near = own ? Math.min(camera.near, OWN_BODY_NEAR) : world!
    world = own ? camera.near : null
    camera.near = near
    camera.updateProjectionMatrix()
  }
}
