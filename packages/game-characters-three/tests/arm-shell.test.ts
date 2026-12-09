/**
 * The arm's shell (specs/golpe-na-mira-design.md §2.4 rev. 3, R2): a grip is reachable iff its distance from the shoulder joint is within `[near, far]`. The stroke's hands are built inside
 * the shells of the arms holding the tool, so every sample of a blow lands; the shell must be exactly where the arm's own reach lands, whatever the hand's turn.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { ArmShell, HandPose, HandTargets } from '@adatechnology/game-contracts'

import { createFirstPersonArms, createPlayerAvatar } from '../src'

const DT = 1 / 60
const TARGETS = 64
/** A target this near a bound of the shell is left out: the reach lands within a millimetre of it there, either way. */
const EDGE = 0.003

const random = (seed: number): (() => number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

/** A unit vector at random, ahead of the frame (`ahead` its forward, the share of it at least `least`). */
const directionOf = (next: () => number, ahead: THREE.Vector3, least: number): THREE.Vector3 => {
  const d = new THREE.Vector3()
  do d.set(next() * 2 - 1, next() * 2 - 1, next() * 2 - 1)
  while (d.lengthSq() > 1 || d.lengthSq() < 1e-3 || d.dot(ahead) < least * d.length())
  return d.normalize()
}

/** A hand at `distance` from `joint` along `d`, its fingers along the line and turned `roll` about it. */
const handAt = (joint: THREE.Vector3, d: THREE.Vector3, distance: number, roll: number): HandPose => {
  const at = joint.clone().addScaledVector(d, distance)
  const across = new THREE.Vector3(0, 1, 0).projectOnPlane(d)
  if (across.lengthSq() < 1e-6) across.set(1, 0, 0).projectOnPlane(d)
  across.normalize().applyAxisAngle(d, roll)
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, across, d.clone().cross(across)))
  return { position: [at.x, at.y, at.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
}

const missOf = (pose: HandPose, landed: HandPose): number =>
  Math.hypot(landed.position[0] - pose.position[0], landed.position[1] - pose.position[1], landed.position[2] - pose.position[2])

type Probe = { readonly joint: THREE.Vector3; readonly ahead: THREE.Vector3; readonly shell: Pick<ArmShell, 'near' | 'far'>; readonly land: (pose: HandPose) => number }

const checkShell = (label: string, probe: Probe, seed: number): void => {
  const next = random(seed)
  const { near, far } = probe.shell
  expect(far, `${label}: the shell has a thickness`).toBeGreaterThan(near + 0.1)
  for (let k = 0; k < TARGETS; k++) {
    const d = directionOf(next, probe.ahead, 0.3)
    const distance = near - 0.06 + next() * (far - near + 0.12)
    if (Math.abs(distance - near) < EDGE || Math.abs(distance - far) < EDGE) continue
    const miss = probe.land(handAt(probe.joint, d, distance, next() * Math.PI * 2))
    if (Number.isNaN(miss)) continue
    const inside = distance >= near && distance <= far
    if (inside) expect(miss, `${label} #${k}: ${distance.toFixed(3)} m is inside [${near.toFixed(3)}, ${far.toFixed(3)}] and misses`).toBeLessThanOrEqual(0.001)
    else expect(miss, `${label} #${k}: ${distance.toFixed(3)} m is outside [${near.toFixed(3)}, ${far.toFixed(3)}] and lands`).toBeGreaterThan(0.001)
  }
  for (let k = 0; k < 8; k++) {
    const d = directionOf(next, probe.ahead, 0.3)
    const roll = next() * Math.PI * 2
    const past = probe.land(handAt(probe.joint, d, far + 0.02, roll))
    const short = probe.land(handAt(probe.joint, d, near - 0.02, roll))
    if (!Number.isNaN(past)) expect(past, `${label}: 2 cm past far`).toBeGreaterThan(0.01)
    if (!Number.isNaN(short)) expect(short, `${label}: 2 cm inside near`).toBeGreaterThan(0.01)
  }
}

describe('the arm shell is exactly where the arm lands', () => {
  for (const side of ['R', 'L'] as const) {
    it(`third person, ${side === 'R' ? 'right' : 'left'} arm`, () => {
      const body = createPlayerAvatar(THREE, { cascade: false })
      body.update(DT, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
      body.root.updateMatrixWorld(true)
      const shell = body.armShell(side)
      const chest = body.chest()
      const chestAt = chest.getWorldPosition(new THREE.Vector3())
      const chestTurn = chest.getWorldQuaternion(new THREE.Quaternion())
      const joint = new THREE.Vector3(...shell.joint).applyQuaternion(chestTurn).add(chestAt)
      expect(joint.distanceTo(body.shoulder(side).getWorldPosition(new THREE.Vector3())), 'the shell is about the shoulder joint').toBeLessThan(1e-6)
      const land = (pose: HandPose): number => {
        const targets: HandTargets = { [side]: pose, [side === 'R' ? 'L' : 'R']: null, working: side, strike: { weight: 1, commitStep: 0, commit: null } }
        return missOf(pose, body.trialReach(targets, null)![side])
      }
      checkShell(`3p ${side}`, { joint, ahead: new THREE.Vector3(0, 0, 1).applyQuaternion(chestTurn), shell, land }, side === 'R' ? 7 : 13)
    })
    it(`first person in a blow, ${side === 'R' ? 'right' : 'left'} arm`, () => {
      const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 140)
      camera.position.set(0.3, 1.62, -0.4)
      camera.rotation.set(-0.2, 0.7, 0, 'YXZ')
      camera.updateMatrixWorld(true)
      const body = { shoulder: (each: 'R' | 'L') => new THREE.Vector3(each === 'R' ? 0.19 : -0.19, -0.2, 0.05).applyMatrix4(camera.matrixWorld) }
      const arms = createFirstPersonArms(THREE)
      const joint = body.shoulder(side)
      const toCamera = camera.matrixWorld.clone().invert()
      const land = (pose: HandPose): number => {
        // the first-person arms draw nothing behind the eye: a target there is not theirs to reach
        if (new THREE.Vector3(...pose.position).applyMatrix4(toCamera).z > -0.12) return Number.NaN
        const targets: HandTargets = { [side]: pose, working: side, strike: { weight: 1, commitStep: 0 } }
        arms.update(DT, { camera, stance: 'hold', targets, body })
        return missOf(pose, arms.trial(targets, camera)[side])
      }
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))
      checkShell(`1p ${side}`, { joint, ahead, shell: arms.shell(side), land }, side === 'R' ? 17 : 19)
    })
  }
})

/**
 * The elbow's swivel (§12, round 4): the third-person search goes round from last frame's swivel, and where it stops in a hollow it scans the whole range as the first-person arms do. Any
 * grip the arm reaches, at a roll the forearm's twist gives, lands on its place and its turn. Grips within 5 cm of `near` are left out: the elbow is folded there, its forearm lies along
 * the line the swivel turns about, and no swivel turns it (a 0.002 rad scan of the whole range left one such grip, 2.6 cm past `near`, 1.17 degrees off).
 */
describe('the elbow swivels to where the hand keeps its grip', () => {
  for (const side of ['R', 'L'] as const) {
    it(`third person, ${side === 'R' ? 'right' : 'left'} arm`, () => {
      const body = createPlayerAvatar(THREE, { cascade: false })
      body.update(DT, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
      body.root.updateMatrixWorld(true)
      const shell = body.armShell(side)
      const chest = body.chest()
      const chestTurn = chest.getWorldQuaternion(new THREE.Quaternion())
      const joint = new THREE.Vector3(...shell.joint).applyQuaternion(chestTurn).add(chest.getWorldPosition(new THREE.Vector3()))
      const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(chestTurn)
      const next = random(side === 'R' ? 23 : 29)
      const missed: string[] = []
      for (let k = 0; k < TARGETS; k++) {
        const d = directionOf(next, ahead, 0.3)
        const distance = shell.near + 0.05 + next() * (shell.far - shell.near - 0.07)
        const pose = handAt(joint, d, distance, (next() * 2 - 1) * 1.25)
        const targets: HandTargets = { [side]: pose, [side === 'R' ? 'L' : 'R']: null, working: side, strike: { weight: 1, commitStep: 0, commit: null } }
        const landed = body.trialReach(targets, null)![side]
        const turn = new THREE.Quaternion(...landed.quaternion).angleTo(new THREE.Quaternion(...pose.quaternion))
        const miss = missOf(pose, landed)
        if (miss > 0.001 || turn > Math.PI / 180) missed.push(`#${k} ${(miss * 1000).toFixed(1)} mm ${((turn * 180) / Math.PI).toFixed(2)}°`)
      }
      expect(missed, `${side}: grips the arm reaches but lands off`).toEqual([])
    })
  }
})
