import type { skeleton as pure } from '@adatechnology/game-characters'

import { createHeadHider } from '../player/head-hiding'
import type { AvatarViewMode } from '../player/head-hiding'
import type { Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'

/** The joints hidden from the eyes of a body down: the chest, and the arms down to the elbow (what is left shows the forearm and the hand). */
const UPPER_JOINTS = ['thoracic', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR'] as const
/** The lower trunk; the legs, from the hips to the toes, go with it (the thighs are one skin with the pelvis). */
const LOWER_JOINTS = ['lumbar', 'pelvis'] as const
const HIPS = ['hipL', 'hipR'] as const
/** How far the flesh about a joint of the lower trunk reaches from it, metres: it is in the view before the joint is. */
const FLESH = 0.25

export type DownView = {
  /** Whether the body is down now, and the view it is seen with. */
  set(down: boolean, mode: AvatarViewMode, camera: THREE_NS.Object3D | null): void
}

/**
 * What the first-person camera draws of a body that is down (falling, lying, getting up): its forearms and hands, and its legs while only they are in the view, never the trunk. The view turns up 25
 * degrees at the most and the head of a body on its back up to 77: the eye, always at the head, looks 35 to 80 degrees under the face, at the chest and into the open neck 10 cm away.
 * Without the chest the waist is an open shell, so the lower body goes whole, from the first frame its hips would be in the view until the body is up (it does not come and go).
 * Every other camera (the shadow, a mirror, the third person) draws the whole body.
 */
export const createDownView = (THREE: Three, mannequin: Mannequin, skeleton: pure.Skeleton): DownView => {
  // every joint's node hangs from the root of the mannequin, never from its parent joint's
  const nodesOf = (ids: Iterable<string>): THREE_NS.Object3D[] => [...ids].map((id) => mannequin.nodes.get(id)).filter((node) => node !== undefined)
  const legs = new Set<string>(HIPS)
  for (const { id, parent } of skeleton.defs) if (parent !== null && legs.has(parent)) legs.add(id)
  const lowest = nodesOf([...HIPS, ...LOWER_JOINTS])
  const view = new THREE.Frustum()
  const projection = new THREE.Matrix4()
  const flesh = new THREE.Sphere(new THREE.Vector3(), FLESH)
  let hipsSeen = false
  /** Read as each piece is drawn: the camera is put at the eyes after the body moved. */
  const seesHips = (camera: THREE_NS.Camera): boolean => {
    if (hipsSeen) return true
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (let i = 0; i < lowest.length && !hipsSeen; i++) {
      flesh.center.setFromMatrixPosition(lowest[i]!.matrixWorld)
      hipsSeen = view.intersectsSphere(flesh)
    }
    return hipsSeen
  }
  const upper = createHeadHider(nodesOf(UPPER_JOINTS))
  const lower = createHeadHider(nodesOf([...LOWER_JOINTS, ...legs]), seesHips)
  return {
    set(down, mode, camera) {
      if (!down) hipsSeen = false
      upper.setView(down ? mode : 'third', camera)
      lower.setView(down ? mode : 'third', camera)
    },
  }
}
