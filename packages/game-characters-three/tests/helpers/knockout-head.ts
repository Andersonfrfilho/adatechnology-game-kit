import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import type { HeldTool } from '../../src'

export const DT = 1 / 60
export const GRAVITY = 9.81
/** Seconds drawn after the death: past the settling and the rock of any knockout fall. */
export const WATCHED = 4
export const BLADE = 0.4

/** The way each side of the SDK's knockout fall is thrown, in the body's own frame (+x left, +z front). */
export const KNOCKOUT_THROWN = { back: [0, -1], left: [1, 0], right: [-1, 0] } as const

/** A tool with nothing to hold: the rig hangs an empty model on the wrist. */
export const emptyTool = (): HeldTool => {
  const anchor = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const haft = { along: 0, depth: 0.02, half: 0.015 }
  return { id: 'empty', side: 'R', hands: 1, model: new THREE.Group(), working: anchor, workingNow: anchor, support: null, hafts: { working: haft, support: null }, blade: BLADE, motionOf: () => undefined, place: () => ({}), dispose: () => undefined }
}

/** The fastest the head goes in the SDK's own knockout fall thrown `direction` from standing, on the floor, as played. */
export const knockoutHeadSpeedOf = (skeleton: pure.Skeleton, direction: readonly [number, number]): number => {
  const plan = pure.fallOf(skeleton, { cause: 'knockout', direction, energy: 1 }, 0.5)!
  const motion = pure.fallMotionOf(skeleton, plan, undefined, true, 0.5)
  const animation = pure.ground.groundAnimationsOf(skeleton).find((entry) => entry.id === plan.down)!
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const head = skeleton.index.get('head')! * 3
  const before = new THREE.Vector3()
  const now = new THREE.Vector3()
  let fastest = 0
  for (let k = 0; k * DT <= WATCHED; k++) {
    const t = motion.sample(k * DT, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
    now.fromArray(posed.position, head)
    if (k > 0) fastest = Math.max(fastest, now.distanceTo(before) / DT)
    before.copy(now)
  }
  return fastest
}
