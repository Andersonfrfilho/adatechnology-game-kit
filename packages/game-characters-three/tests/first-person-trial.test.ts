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

describe('the first-person support hand slides on the haft it cannot reach (R3)', () => {
  const bodyOf = (camera: THREE.Object3D): { shoulder(side: 'R' | 'L'): THREE.Vector3 } => ({
    shoulder: (side) => new THREE.Vector3(side === 'R' ? 0.19 : -0.19, -0.2, 0.05).applyMatrix4(camera.matrixWorld),
  })
  /** The nearest distance from `at` to the segment `from`–`to`. */
  const offShaft = (at: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3): number => {
    const line = to.clone().sub(from)
    const t = Math.max(0, Math.min(1, at.clone().sub(from).dot(line) / line.lengthSq()))
    return at.distanceTo(from.clone().addScaledVector(line, t))
  }
  for (const working of ['R', 'L'] as const) {
    it(`${working === 'R' ? 'right' : 'left'}-handed blow: a support grip 0.15 m beyond the arm lands on the shaft within 2 cm`, () => {
      const camera = lens()
      const arms = createFirstPersonArms(THREE)
      const body = bodyOf(camera)
      const support = working === 'R' ? 'L' : 'R'
      const sign = working === 'R' ? 1 : -1
      // the working grip low ahead of its shoulder, the haft running from it across the view and forward, the support grip on it past the support arm's reach
      const grip = new THREE.Vector3(0.1 * sign, -0.3, -0.45).applyMatrix4(camera.matrixWorld)
      const away = new THREE.Vector3(-0.75 * sign, 0.25, -0.6).normalize().transformDirection(camera.matrixWorld)
      const reach = arms.shell(support).far
      const shoulder = body.shoulder(support)
      let along = 0.05
      while (grip.clone().addScaledVector(away, along).distanceTo(shoulder) < reach + 0.15) along += 0.002
      const supportAt = grip.clone().addScaledVector(away, along)
      const from = grip.clone().addScaledVector(away, -0.2)
      const to = grip.clone().addScaledVector(away, along + 0.2)
      // each hand closed round the haft: the haft runs across the fist (the hand's z), the fingers round it, pointing down
      const fingers = new THREE.Vector3(0, -1, 0).transformDirection(camera.matrixWorld).projectOnPlane(away).normalize()
      const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fingers, away.clone().cross(fingers), away))
      const poseAt = (at: THREE.Vector3): HandPose => ({ position: [at.x, at.y, at.z], quaternion: [turn.x, turn.y, turn.z, turn.w] })
      const targets: HandTargets = {
        [working]: poseAt(grip),
        [support]: poseAt(supportAt),
        working,
        strike: { weight: 1, commitStep: 0 },
        slideL: { from: [from.x, from.y, from.z], to: [to.x, to.y, to.z] },
      }
      for (let frame = 0; frame < 30; frame++) arms.update(DT, { camera, stance: 'hold', targets, body })
      const trial = arms.trial(targets, camera)
      const landed = new THREE.Vector3(...trial[support].position)
      const off = offShaft(landed, from, to)
      expect(off, `the support palm ${off.toFixed(3)} m off the shaft`).toBeLessThanOrEqual(0.02)
      expect(drawn(arms, camera, support).distanceTo(landed), 'the trial is the drawing').toBeLessThanOrEqual(0.001)
    })
  }
})

describe('a hand on a tool in a blow holds it behind the eye too', () => {
  const bodyOf = (camera: THREE.Object3D): { shoulder(side: 'R' | 'L'): THREE.Vector3 } => ({
    shoulder: (side) => new THREE.Vector3(side === 'R' ? 0.19 : -0.19, -0.2, 0.05).applyMatrix4(camera.matrixWorld),
  })
  for (const side of ['R', 'L'] as const) {
    it(`${side === 'R' ? 'right' : 'left'} hand: a windup over the shoulder, behind the plane of the eye and back, the fist where the arm reaches within 2 cm every frame, the trial the drawing`, () => {
      const camera = lens()
      const arms = createFirstPersonArms(THREE)
      const body = bodyOf(camera)
      const sign = side === 'R' ? 1 : -1
      const raw = (k: number): HandTargets => ({ [side]: inWorld(camera, (0.12 + 0.18 * k) * sign, -0.15 + 0.2 * k, -0.35 + 0.6 * k, 0, -1.4 * sign), working: side, strike: { weight: 1, commitStep: 0 } })
      // the hand where the arm reaches for each raw pose (the trial's answer): a target the arm holds, in front of the eye or behind it
      const held = (k: number): HandTargets => {
        const trial = arms.trial(raw(k), camera, body)[side]
        return { [side]: { position: [...trial.position], quaternion: [...trial.quaternion] }, working: side, strike: { weight: 1, commitStep: 0 } }
      }
      for (let frame = 0; frame < 30; frame++) arms.update(DT, { camera, stance: 'hold', targets: held(0), body })
      let worst = 0
      let worstFrame = -1
      let behind = 0
      for (let frame = 0; frame <= 60; frame++) {
        const k = frame <= 30 ? frame / 30 : (60 - frame) / 30
        const targets = held(k)
        const asked = new THREE.Vector3(...targets[side]!.position)
        if (asked.clone().applyMatrix4(camera.matrixWorld.clone().invert()).z > 0.1) behind++
        arms.update(DT, { camera, stance: 'hold', targets, body })
        const off = drawn(arms, camera, side).distanceTo(asked)
        if (off > worst) {
          worst = off
          worstFrame = frame
        }
        const trial = arms.trial(targets, camera, body)
        expect(drawn(arms, camera, side).distanceTo(new THREE.Vector3(...trial[side].position)), `frame ${frame}: the trial off the drawn hand`).toBeLessThanOrEqual(0.001)
      }
      expect(behind, 'frames behind the eye').toBeGreaterThan(10)
      expect(worst, `the fist ${worst.toFixed(3)} m off where the arm reaches (frame ${worstFrame})`).toBeLessThanOrEqual(0.02)
    })
  }
})
