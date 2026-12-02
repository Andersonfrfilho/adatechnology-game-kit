import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandTargets } from '@adatechnology/game-contracts'

import { ARM_JOINT_LIMITS, createFirstPersonArms, elbowFlexionOf, wristAnglesOf, wristReachOf } from '../src'

// A reload that takes the new box from the dump bag at the hip (the M2's belt, the M249's) sends the left hand behind the plane of the eye. The first-person shoulders sit where the
// view frames the arms, not where the body's are, so reaching there folded the elbow past its range (150°, 159° in the M2's reload). A hand that goes behind the eye leaves
// the view: the arm keeps a person's range in every frame of the trip.

const DEGREES = 180 / Math.PI
const camera = (): THREE.Object3D => {
  const object = new THREE.Object3D()
  object.updateMatrixWorld(true)
  return object
}
// a hand reaching down into a pouch: the fingers down, the palm to the body
const reachingDown = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, -Math.PI / 2))
const lerp = (from: readonly number[], to: readonly number[], k: number): [number, number, number] => [0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * k) as [number, number, number]

describe('a hand that goes behind the eye in first person', () => {
  it('the left arm on the way from the gun to the dump bag at the hip and back: elbow and wrist in their range, every frame', () => {
    const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] } })
    const view = camera()
    const cover: [number, number, number] = [0.05, -0.14, -0.3]
    const bag: [number, number, number] = [-0.2, -0.74, 0.29]
    let worstElbow = 0
    let worstWrist = 0
    for (let frame = 0; frame <= 240; frame++) {
      const k = frame <= 120 ? frame / 120 : (240 - frame) / 120
      const targets: HandTargets = { R: { position: [0.12, -0.2, -0.35], quaternion: [0, 0, 0, 1] }, L: { position: lerp(cover, bag, k), quaternion: reachingDown.toArray() as [number, number, number, number] } }
      arms.update(1 / 60, { camera: view, targets, stance: 'hold' })
      const { shoulder, elbow, wrist } = arms.joints('L')
      worstElbow = Math.max(worstElbow, elbowFlexionOf(shoulder, elbow, wrist) * DEGREES)
      worstWrist = Math.max(worstWrist, wristReachOf(wristAnglesOf(THREE, { forearm: wrist.clone().sub(elbow), hand: arms.handPose('L').quaternion, side: 'L' })))
    }
    expect(worstElbow, 'the elbow folds past its range').toBeLessThanOrEqual(ARM_JOINT_LIMITS.elbowFlexion * DEGREES + 0.1)
    expect(worstWrist, 'the wrist bends past its range').toBeLessThanOrEqual(1.001)
  })

  it('the hand at the bag is not drawn there: it has left the view, and comes back to the gun when the target does', () => {
    const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] } })
    const view = camera()
    const at = (position: [number, number, number]): void => {
      for (let i = 0; i < 40; i++) arms.update(1 / 60, { camera: view, targets: { L: { position, quaternion: reachingDown.toArray() as [number, number, number, number] } }, stance: 'hold' })
    }
    at([-0.2, -0.74, 0.29])
    expect(arms.handPose('L').position.z).toBeLessThan(0)
    at([0.05, -0.14, -0.3])
    expect(arms.handPose('L').position.distanceTo(new THREE.Vector3(0.05, -0.14, -0.3))).toBeLessThan(0.01)
  })
  it('a grip brought to the eye by a muzzle climbing under fire is still held: it is not behind the eye', () => {
    const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] } })
    const view = camera()
    const climbed: [number, number, number] = [0.22, -0.4, -0.04]
    for (let i = 0; i < 40; i++) arms.update(1 / 60, { camera: view, targets: { R: { position: climbed, quaternion: [0, 0, 0, 1] } }, stance: 'hold' })
    expect(arms.handPose('R').position.distanceTo(new THREE.Vector3(...climbed))).toBeLessThan(0.01)
  })
})
