/**
 * One reach per arm (specs/golpe-na-mira-design.md §2.5, cause C3): the envelope the body advertises (`reachEnvelope`) is exactly where its reach stops the hand. A hand asked
 * for just inside `far` lands on its target, one asked for past it stops short, along rays high, level and low on both sides, with the room's view (its elbow bend) as the room asks.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'

import { createPlayerAvatar, type ReachView } from '../src'

type Avatar = ReturnType<typeof createPlayerAvatar>
const PITCHES = { high: 0.5, level: 0, low: -0.5 } as const
/** Turns of the ray off the body's forward toward the arm's own side (negative: across the body). */
const YAWS = [-0.3, 0, 0.3, 0.6] as const
/** Inside `far` by this much the palm lands within `LANDS`; past it by `PAST` it stops short by more than `MISSES`. */
const INSIDE = 0.002
const LANDS = 0.001
const PAST = 0.02
const MISSES = 0.01

const standing = (): Avatar => {
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  avatar.root.rotation.set(0, Math.PI, 0) // as the room turns it: the body's front is +z, the look -z
  avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
  avatar.root.updateMatrixWorld(true)
  return avatar
}

const viewOf = (avatar: Avatar): ReachView => {
  const camera = new THREE.Object3D()
  camera.position.copy(avatar.eye())
  camera.updateMatrixWorld(true)
  return { camera }
}

/** The palm `distance` along the ray from the shoulder joint, the fingers along the ray and the back of the hand up as near as it goes. */
const handOnRay = (joint: THREE.Vector3, ray: THREE.Vector3, distance: number): HandPose => {
  const x = ray.clone().normalize()
  const y = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize()
  const z = new THREE.Vector3().crossVectors(x, y)
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  const at = joint.clone().addScaledVector(x, distance)
  return { position: [at.x, at.y, at.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
}

const rayOf = (side: 'R' | 'L', pitch: number, yaw: number): THREE.Vector3 => {
  // the look is -z; the right hand's side is +x in the world as the body faces it
  const out = side === 'R' ? 1 : -1
  return new THREE.Vector3(Math.sin(yaw) * out * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
}

const missOf = (avatar: Avatar, side: 'R' | 'L', pose: HandPose, view: ReachView, strike: boolean): number => {
  const targets: HandTargets = { [side]: pose, [side === 'R' ? 'L' : 'R']: null, working: side, ...(strike ? { strike: { weight: 1, commitStep: 0 } } : {}) }
  const got = avatar.trialReach(targets, view)![side]
  return Math.hypot(got.position[0] - pose.position[0], got.position[1] - pose.position[1], got.position[2] - pose.position[2])
}

describe('the reach envelope is where the reach stops the hand', () => {
  for (const strike of [false, true]) for (const side of ['R', 'L'] as const) {
    for (const [name, pitch] of Object.entries(PITCHES)) {
      for (const yaw of YAWS) {
        it(`${strike ? 'a blow' : 'held'}, ${side === 'R' ? 'right' : 'left'} arm, ${name}, ${yaw} rad toward its side`, () => {
          const avatar = standing()
          const view = viewOf(avatar)
          const joint = avatar.shoulder(side).getWorldPosition(new THREE.Vector3())
          const ray = rayOf(side, pitch, yaw)
          const { far, near } = avatar.reachEnvelope(side, { view: true, strike })
          expect(near).toBeLessThan(far)
          const inside = missOf(avatar, side, handOnRay(joint, ray, far - INSIDE), view, strike)
          const past = missOf(avatar, side, handOnRay(joint, ray, far + PAST), view, strike)
          if (process.env.ENV_REPORT) console.log(`ENV ${strike} ${side} ${name} ${yaw} far ${far.toFixed(3)} near ${near.toFixed(3)} inside ${inside.toFixed(4)} past ${past.toFixed(4)}`)
          expect(inside, `inside far ${far.toFixed(3)}: off by ${inside.toFixed(4)}`).toBeLessThanOrEqual(LANDS)
          expect(past, `past far ${far.toFixed(3)}: off by ${past.toFixed(4)}`).toBeGreaterThan(MISSES)
        })
      }
    }
  }
})
