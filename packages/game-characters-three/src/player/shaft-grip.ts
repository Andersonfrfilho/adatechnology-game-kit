import { HAND_FIST } from '@adatechnology/game-contracts'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'

import type { Three, THREE_NS } from '../three'

/** A shaft a support hand closes round (`HandTargets.slideL`), world space or the space the arm is solved in. */
export type Shaft = NonNullable<HandTargets['slideL']>

/** What `slideOnShaft` needs of the arm: its shoulder, where the wrist is for the asked grip, how far from the shoulder it puts the wrist, and how many points of the shaft it tries. */
export type ShaftSlideArm = {
  readonly shoulder: THREE_NS.Vector3
  readonly wrist: THREE_NS.Vector3
  readonly reachable: number
  readonly steps: number
}

export type ShaftGrip = {
  /**
   * A fist closed round a shaft holds it at any turn about the shaft: the support hand the wrist could not turn all the way to its grip (`kept` the turn it has) is turned about the
   * shaft's line, through the hollow of the fist (the shaft's `hollow`, `HAND_FIST` without one), by the part of the turn it was short of that lies about the shaft.
   */
  turnedOnShaft(pose: HandPose, kept: THREE_NS.Quaternion, shaft: Shaft): HandPose
  /** A shaft the hand closes round: in the hand's frame it runs nearest the hollow of the fist (z, across the palm), not the fingers' way (x) nor through the back of the hand (y). */
  isAcrossFist(pose: HandPose, shaft: Shaft): boolean
  /**
   * A support grip out of the arm's reach: the palm slides along the shaft to the point nearest its grip that the arm reaches (the wrist kept at its offset from the palm), the hand
   * keeping its turn. With no point in reach, the point of the shaft nearest the shoulder. A grip in reach is answered as it is.
   */
  slideOnShaft(pose: HandPose, shaft: Shaft, arm: ShaftSlideArm): HandPose
}

/**
 * The support hand on a shaft, the same for the body's arms (`ArmReach`) and the first-person ones (specs/golpe-na-mira-design.md R3): what the hand does on the haft is the
 * hand's, not the rig's. Each answer is written in place (one pose per function), nothing made per call.
 */
export const createShaftGrip = (THREE: Three): ShaftGrip => {
  const v = { axis: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), palm: new THREE.Vector3(), at: new THREE.Vector3(), best: new THREE.Vector3() }
  const q = { swing: new THREE.Quaternion(), target: new THREE.Quaternion(), twist: new THREE.Quaternion() }
  const turnedPose: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  const slidPose: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  const write = (out: HandPose, at: THREE_NS.Vector3, quaternion: THREE_NS.Quaternion | readonly number[]): HandPose => {
    out.position[0] = at.x
    out.position[1] = at.y
    out.position[2] = at.z
    if (Array.isArray(quaternion)) for (let index = 0; index < 4; index++) out.quaternion[index] = quaternion[index] ?? 0
    else {
      const turn = quaternion as THREE_NS.Quaternion
      out.quaternion[0] = turn.x
      out.quaternion[1] = turn.y
      out.quaternion[2] = turn.z
      out.quaternion[3] = turn.w
    }
    return out
  }
  return {
    turnedOnShaft(pose, kept, shaft) {
      const axis = v.axis.set(shaft.to[0] - shaft.from[0], shaft.to[1] - shaft.from[1], shaft.to[2] - shaft.from[2]).normalize()
      // the turn from the grip's to the hand's, and its share about the shaft (swing-twist)
      const short = q.swing.copy(kept).multiply(q.target.fromArray(pose.quaternion).invert())
      const along = axis.dot(v.c.set(short.x, short.y, short.z))
      const turn = q.twist.setFromAxisAngle(axis, 2 * Math.atan2(along, short.w))
      const fist = shaft.hollow ?? HAND_FIST
      const hollow = v.a.set(fist.along, -fist.depth, 0).applyQuaternion(q.target.fromArray(pose.quaternion)).add(v.palm.fromArray(pose.position))
      const palm = v.b.fromArray(pose.position).sub(hollow).applyQuaternion(turn).add(hollow)
      const turned = q.target.fromArray(pose.quaternion).premultiply(turn)
      return write(turnedPose, palm, turned)
    },
    isAcrossFist(pose, shaft) {
      const along = v.c.set(shaft.to[0] - shaft.from[0], shaft.to[1] - shaft.from[1], shaft.to[2] - shaft.from[2]).applyQuaternion(q.target.fromArray(pose.quaternion).invert())
      return Math.abs(along.z) > Math.abs(along.x) && Math.abs(along.z) > Math.abs(along.y)
    },
    slideOnShaft(pose, shaft, arm) {
      if (arm.shoulder.distanceTo(arm.wrist) <= arm.reachable) return pose
      // the wrist keeps its offset from the palm while the palm moves along the shaft
      const offset = v.a.copy(arm.wrist).sub(v.palm.fromArray(pose.position))
      const grip = v.b.fromArray(pose.position)
      let found = false
      let bestMiss = 0
      let bestOut = 0
      for (let k = 0; k <= arm.steps; k++) {
        const t = k / arm.steps
        const at = v.at.set(shaft.from[0] + (shaft.to[0] - shaft.from[0]) * t, shaft.from[1] + (shaft.to[1] - shaft.from[1]) * t, shaft.from[2] + (shaft.to[2] - shaft.from[2]) * t)
        const out = Math.max(0, v.c.copy(at).add(offset).distanceTo(arm.shoulder) - arm.reachable)
        const miss = at.distanceTo(grip)
        if (!found || out < bestOut - 1e-6 || (Math.abs(out - bestOut) <= 1e-6 && miss < bestMiss)) {
          found = true
          bestMiss = miss
          bestOut = out
          v.best.copy(at)
        }
      }
      return found ? write(slidPose, v.best, pose.quaternion) : pose
    },
  }
}
