/**
 * The point of a weapon a blow strikes with (`MeleeAttack.with` of game-weapons), in the model's own space as it is drawn (its length along x, the head at +x, a blade's edge toward +z):
 * the middle of the far quarter of its length (a club's barrel, a hammer's head), that middle on the line of the edge for a blade, the end of the far quarter for a thrust, the
 * middle of the length for the haft and the near end for the pommel (a knife's butt, a tonfa's short end).
 */
import type * as THREE_NS from 'three'
import type { StrikePart } from '@adatechnology/game-weapons'

/** The far part of a weapon's length its blow strikes with: its outer quarter. */
const FAR_SHARE = 0.25

/** The box (model space) of a model's vertices past `fromX` along its length: the far end that a tool's head or barrel is. */
export const farQuarterOf = (THREE: typeof THREE_NS, model: THREE_NS.Object3D, fromX: number): THREE_NS.Box3 => {
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  model.updateMatrixWorld(true)
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert()
  const toHere = new THREE.Matrix4()
  model.traverse((node) => {
    const position = (node as THREE_NS.Mesh).isMesh ? (node as THREE_NS.Mesh).geometry.getAttribute('position') : undefined
    if (!position) return
    toHere.multiplyMatrices(toModel, node.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(toHere)
      if (point.x >= fromX) box.expandByPoint(point)
    }
  })
  return box
}

/**
 * Where a model strikes with `part`, in its own space, into `out`. A blade strikes with its edge only when it has one (`bladeEdge`, drawn toward +z); a tool without one strikes with
 * its head. Made once when the weapon is taken in hand, not every frame.
 */
export const strikePointOf = (THREE: typeof THREE_NS, model: THREE_NS.Object3D, part: StrikePart, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
  const whole = farQuarterOf(THREE, model, -Infinity)
  if (part === 'haft') return whole.getCenter(out)
  if (part === 'pommel') return whole.getCenter(out).setX(whole.min.x)
  const far = farQuarterOf(THREE, model, whole.max.x - (whole.max.x - whole.min.x) * FAR_SHARE)
  far.getCenter(out)
  if (part === 'point') return out.setX(far.max.x)
  if (part === 'edge' && model.getObjectByName('bladeEdge')) return out.setZ(far.max.z)
  return out
}
