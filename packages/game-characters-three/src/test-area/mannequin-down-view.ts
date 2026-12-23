import type { skeleton as pure } from '@adatechnology/game-characters'

import { createHeadHider } from '../player/head-hiding'
import type { AvatarViewMode } from '../player/head-hiding'
import type { Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'

/** The joints always hidden from the eyes of a body down: the chest, and the arms down to the elbow. */
const UPPER_JOINTS = ['thoracic', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR'] as const
/** Where each arm is cut: the forearm and the hand under it are drawn only while the cut is out of the view. */
const CUTS = ['elbowL', 'elbowR'] as const
/** How far about the elbow the cut reaches, metres, and how much further out of the view it has to be for the forearm to come back (it does not flicker at the edge). */
const CUT = 0.09
const CUT_BACK = 0.06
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
 * What the first-person camera draws of a body that is down (falling, lying, getting up): its forearms and hands while they come into the view from its edge (never the open end at the elbow), and its legs while only they are in the view, never the trunk. The view turns up 25
 * degrees at the most and the head of a body on its back up to 77: the eye, always at the head, looks 35 to 80 degrees under the face, at the chest and into the open neck 10 cm away.
 * Without the chest the waist is an open shell, so the lower body goes whole, from the first frame its hips would be in the view until the body is up (it does not come and go).
 * Every other camera (the shadow, a mirror, the third person) draws the whole body.
 */
export const createDownView = (THREE: Three, mannequin: Mannequin, skeleton: pure.Skeleton): DownView => {
  // every joint's node hangs from the root of the mannequin, never from its parent joint's
  const nodesOf = (ids: Iterable<string>): THREE_NS.Object3D[] => [...ids].map((id) => mannequin.nodes.get(id)).filter((node) => node !== undefined)
  /** The joints of `roots` and all under them (the definitions come parents first). */
  const under = (roots: Iterable<string>): Set<string> => {
    const out = new Set(roots)
    for (const { id, parent } of skeleton.defs) if (parent !== null && out.has(parent)) out.add(id)
    return out
  }
  const legs = under(HIPS)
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
  const cuts = CUTS.map((elbow) => {
    const node = mannequin.nodes.get(elbow)
    const forearm = under([elbow])
    forearm.delete(elbow)
    const end = new THREE.Sphere(new THREE.Vector3(), CUT)
    let isHidden = true
    /** Read as each piece is drawn, as the hips are. */
    const seesCut = (camera: THREE_NS.Camera): boolean => {
      if (!node) return false
      view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      end.center.setFromMatrixPosition(node.matrixWorld)
      end.radius = isHidden ? CUT + CUT_BACK : CUT
      isHidden = view.intersectsSphere(end)
      return isHidden
    }
    return createHeadHider(nodesOf(forearm), seesCut)
  })
  const upper = createHeadHider(nodesOf(UPPER_JOINTS))
  const lower = createHeadHider(nodesOf([...LOWER_JOINTS, ...legs]), seesHips)
  return {
    set(down, mode, camera) {
      if (!down) hipsSeen = false
      upper.setView(down ? mode : 'third', camera)
      for (const arm of cuts) arm.setView(down ? mode : 'third', camera)
      lower.setView(down ? mode : 'third', camera)
    },
  }
}
