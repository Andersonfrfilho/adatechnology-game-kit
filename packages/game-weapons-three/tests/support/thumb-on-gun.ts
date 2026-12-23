import { skeleton as pure } from '@adatechnology/game-characters'
import { createHeldRig, createMannequin, createCarrySockets } from '@adatechnology/game-characters-three'
import * as THREE from 'three'

import type { createBodyGuns } from '../../src'

type Gun = NonNullable<ReturnType<ReturnType<typeof createBodyGuns>['create']>>

/** A gun in the hands of a posed body, and how far the end of the support thumb really is from where a hold lays it: the arm and the wrist are in it, not the hand alone. */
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
  const tip = skeleton.index.get(`thumbIP${tool.side === 'R' ? 'L' : 'R'}`)! * 3
  const at = new THREE.Vector3(), point = new THREE.Vector3(), turn = new THREE.Quaternion()
  const thumbOff = (hold: string): number => {
    const { anchor, digits } = tool.holds![hold as 'cock']!
    at.set(posed.end[tip]!, posed.end[tip + 1]!, posed.end[tip + 2]!).sub(tool.placed!.offset).applyQuaternion(turn.copy(tool.placed!.quaternion).invert())
    return point.set(...(digits![0]!.at as [number, number, number])).applyQuaternion(anchor.quaternion).add(anchor.offset).distanceTo(at)
  }
  return { rig, step, thumbOff }
}
