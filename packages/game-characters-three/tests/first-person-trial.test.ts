/**
 * The first-person arms answer a trial (specs/golpe-na-mira-design.md §2.5, cause C2): `trial(targets, camera)` is where `update` draws the hands for those targets, from the same
 * solve, nothing drawn. A tool asks the arms the player sees, in the first person as in the third, only for what they give.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'

import { createFirstPersonArms } from '../src'

const DT = 1 / 60

const lens = (): THREE.PerspectiveCamera => {
  const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 140)
  camera.position.set(0.3, 1.62, -0.4)
  camera.rotation.set(-0.2, 0.7, 0, 'YXZ')
  camera.updateMatrixWorld(true)
  return camera
}

/** A hand pose in the camera's space put in the world. */
const inWorld = (camera: THREE.Object3D, x: number, y: number, z: number, pitch: number, yaw: number): HandPose => {
  const at = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorld)
  const turn = camera.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')))
  return { position: [at.x, at.y, at.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
}

/** Where the arms drew a hand, in the world. */
const drawn = (arms: ReturnType<typeof createFirstPersonArms>, camera: THREE.Object3D, side: 'R' | 'L'): THREE.Vector3 => arms.handPose(side).position.clone().applyMatrix4(camera.matrixWorld)

const HOLDS: Record<string, (camera: THREE.Object3D) => HandTargets> = {
  'one hand near': (camera) => ({ R: inWorld(camera, 0.15, -0.25, -0.4, 0.2, -1.4), L: null }),
  'one hand far out': (camera) => ({ R: inWorld(camera, 0.2, -0.1, -0.95, 0, -1.6), L: null }),
  'two hands on a haft': (camera) => ({ R: inWorld(camera, 0.12, -0.3, -0.35, 0, -1.4), L: inWorld(camera, 0.02, -0.25, -0.6, 0, -1.4) }),
  'left hand working': (camera) => ({ R: null, L: inWorld(camera, -0.18, -0.22, -0.45, 0.1, 1.4), working: 'L' }),
}

describe('the first-person arms trial is where update draws the hands', () => {
  for (const [name, holdOf] of Object.entries(HOLDS)) {
    it(name, () => {
      const camera = lens()
      const arms = createFirstPersonArms(THREE)
      const targets = holdOf(camera)
      for (let frame = 0; frame < 30; frame++) arms.update(DT, { camera, stance: 'hold', targets })
      const trial = arms.trial(targets, camera)
      for (const side of ['R', 'L'] as const) {
        if (!targets[side]) continue
        const got = drawn(arms, camera, side)
        const off = got.distanceTo(new THREE.Vector3(...trial[side].position))
        expect(off, `${side}: the trial ${off.toFixed(4)} m off the drawn hand`).toBeLessThanOrEqual(0.001)
        const turn = new THREE.Quaternion(...trial[side].quaternion).angleTo(camera.getWorldQuaternion(new THREE.Quaternion()).multiply(arms.handPose(side).quaternion))
        expect(turn, `${side}: turned ${turn.toFixed(4)} rad off`).toBeLessThan(1e-3)
      }
    })
  }
})

describe('through a blow the first-person shoulders are the body\'s', () => {
  /** The body's shoulder joints, in the world: lower and further back than the arms' own rig, as the third-person body has them. */
  const bodyOf = (camera: THREE.Object3D): { shoulder(side: 'R' | 'L'): THREE.Vector3 } => ({
    shoulder: (side) => new THREE.Vector3(side === 'R' ? 0.19 : -0.19, -0.2, 0.05).applyMatrix4(camera.matrixWorld),
  })
  for (const side of ['R', 'L'] as const) {
    it(`${side === 'R' ? 'right' : 'left'} hand in a blow: drawn from the body's shoulder, and the trial is the drawing`, () => {
      const camera = lens()
      const arms = createFirstPersonArms(THREE)
      const body = bodyOf(camera)
      const sign = side === 'R' ? 1 : -1
      const pose = inWorld(camera, 0.12 * sign, -0.15, -0.5, 0, -1.4 * sign)
      const targets: HandTargets = { [side]: pose, working: side, strike: { weight: 1, commitStep: 0 } }
      for (let frame = 0; frame < 30; frame++) arms.update(DT, { camera, stance: 'hold', targets, body })
      const joint = arms.joints(side).shoulder.applyMatrix4(camera.matrixWorld)
      const off = joint.distanceTo(body.shoulder(side))
      expect(off, `the drawn shoulder ${off.toFixed(4)} m off the body's`).toBeLessThanOrEqual(0.01)
      const trial = arms.trial(targets, camera)
      expect(drawn(arms, camera, side).distanceTo(new THREE.Vector3(...trial[side].position))).toBeLessThanOrEqual(0.001)
    })
  }
})
