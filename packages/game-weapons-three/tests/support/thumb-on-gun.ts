import { skeleton as pure } from '@adatechnology/game-characters'
import { createHeldRig, createMannequin, createCarrySockets } from '@adatechnology/game-characters-three'
import * as THREE from 'three'

import type { createBodyGuns } from '../../src'

type Gun = NonNullable<ReturnType<ReturnType<typeof createBodyGuns>['create']>>

/** A gun in the hands of a posed body, and how far the end of the support thumb (or the digit its hold names) really is from where a hold lays it: the arm and the wrist are in it, not the hand alone. */
export const posedWith = (skeleton: pure.Skeleton, gun: Gun, frame = 1 / 60, /** Seen from the body's own eyes. */ inView = false) => {
  const mannequin = createMannequin(skeleton, { THREE })
  const { tool } = gun
  const rig = createHeldRig(skeleton, mannequin, tool, { sockets: createCarrySockets(THREE, mannequin) })
  const posed = pure.createPosedSkeleton(skeleton)
  const camera = new THREE.PerspectiveCamera(), root = new THREE.Object3D()
  const eyes = ['eyeR', 'eyeL'].map((eye) => skeleton.index.get(eye)! * 3)
  if (inView) tool.setView({ camera, root, aim: 0 })
  const step = (fired = 0): void => {
    tool.update(frame, { fired, reloading: false })
    const pose = pure.createPose(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, true)
    camera.position.fromArray([0, 1, 2].map((k) => (posed.position[eyes[0]! + k]! + posed.position[eyes[1]! + k]!) / 2))
    camera.quaternion.set(0, 1, 0, 0)
    camera.updateMatrixWorld(true)
    rig.apply(pose, posed, null, 0)
  }
  const tipOf = (digit: string): number => skeleton.index.get(`${digit === 'index' ? 'indexDIP' : 'thumbIP'}${tool.side === 'R' ? 'L' : 'R'}`)! * 3
  const at = new THREE.Vector3(), point = new THREE.Vector3(), turn = new THREE.Quaternion()
  const thumbOff = (hold: string): number => {
    const { anchor, digits } = tool.holds![hold as 'cock']!
    const tip = tipOf(digits![0]!.digit)
    at.set(posed.end[tip]!, posed.end[tip + 1]!, posed.end[tip + 2]!).sub(tool.placed!.offset).applyQuaternion(turn.copy(tool.placed!.quaternion).invert())
    return point.set(...(digits![0]!.at as [number, number, number])).applyQuaternion(anchor.quaternion).add(anchor.offset).distanceTo(at)
  }
  const wrist = skeleton.index.get(`wrist${tool.side === 'R' ? 'L' : 'R'}`)!
  const palm = pure.palmOfWrist(skeleton, tool.side === 'R' ? 'L' : 'R'), asked = new Float64Array(3), askedTurn = new Float64Array(4)
  const into = new THREE.Matrix4(), gunIn = new THREE.Matrix4(), spun = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3()
  /** How far the support hand really is from how it holds a thing of the gun as that is drawn now (a magazine, an accessory): metres and radians. */
  const handOff = (object: THREE.Object3D, hold: string, /** The hand turned about the thing's axis from how it holds it, radians. */ about = 0): { off: number; turned: number } => {
    const { anchor } = tool.holds![hold as 'cock']!
    tool.model.updateMatrixWorld(true)
    into.copy(tool.model.matrixWorld).invert().multiply(object.matrixWorld).premultiply(gunIn.compose(tool.placed!.offset, tool.placed!.quaternion, one))
    into.multiply(spun.makeRotationX(about)).decompose(point, turn, size)
    at.copy(anchor.offset).applyQuaternion(turn).add(point)
    turn.multiply(anchor.quaternion)
    pure.wristOfHand(palm, tool.side === 'R' ? 'L' : 'R', at.toArray(), [turn.x, turn.y, turn.z, turn.w], asked, askedTurn)
    const dot = [0, 1, 2, 3].reduce((sum, k) => sum + askedTurn[k]! * posed.orientation[wrist * 4 + k]!, 0)
    return { off: Math.hypot(...[0, 1, 2].map((k) => asked[k]! - posed.position[wrist * 3 + k]!)), turned: 2 * Math.acos(Math.min(1, Math.abs(dot))) }
  }
  return { rig, step, thumbOff, handOff, posed, camera }
}
