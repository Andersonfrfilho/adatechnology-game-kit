/**
 * The body commits to a blow (specs/golpe-na-mira-design.md §2.6, R6): through the strike the hips and the chest turn toward the working side, the trunk bends into it and the hips
 * step forward by the decided `commitStep`; after the recovery the body is back at rest. The trial of the impact (`trialReach` with `strike.weight` 1) sees the body the impact frame
 * has, so the hands it promises are the hands the blow gets.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, clipPhases } from '@adatechnology/game-characters-people'

import { createPlayerAvatar } from '../src'

type Avatar = ReturnType<typeof createPlayerAvatar>
const DT = 1 / 60
const CLIP = 'knife_slash'
const COMMIT = { hipTurn: 0.5, chestTurn: 0.5, lean: 0.3, followTurn: 0.4 } as const
const STEP = 0.18

const standing = (): Avatar => {
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  avatar.root.rotation.set(0, Math.PI, 0) // the body's front is +z, the look -z
  avatar.update(DT, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
  avatar.root.updateMatrixWorld(true)
  return avatar
}

/** A grip ahead of the working shoulder, well inside the arm: the blow's hands, as a tool asks them each frame. */
const targetsOf = (avatar: Avatar, side: 'R' | 'L', weight: number): HandTargets => {
  const joint = avatar.shoulder(side).getWorldPosition(new THREE.Vector3())
  const at = joint.clone().add(new THREE.Vector3(0, -0.1, -0.4))
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)))
  const pose: HandPose = { position: [at.x, at.y, at.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
  return { [side]: pose, [side === 'R' ? 'L' : 'R']: null, working: side, strike: { weight, commitStep: STEP, commit: COMMIT } }
}

const fig = (avatar: Avatar): THREE.Object3D => avatar.rig.fig as unknown as THREE.Object3D
const upper = (avatar: Avatar): THREE.Object3D => avatar.rig.upper as unknown as THREE.Object3D

describe('the body commits to a blow', () => {
  for (const side of ['R', 'L'] as const) {
    it(`${side === 'R' ? 'right' : 'left'}-handed: turns toward the working side, steps forward, and the trial is the impact`, () => {
      const phases = clipPhases(CLIP)!
      const plain = standing()
      const body = standing()
      const restFig = fig(body).getWorldPosition(new THREE.Vector3())
      const restHipYaw = fig(body).rotation.y
      const targets = targetsOf(body, side, 1)
      const clip = ATTACK_CLIPS.find((each) => each.id === CLIP)!
      plain.play(clip)
      body.play(clip)
      const toward = side === 'R' ? 1 : -1
      let tried: Readonly<Record<'R' | 'L', HandPose>> | null = null
      for (let frame = 0; frame < 120; frame++) {
        const time = (frame + 1) * DT
        plain.update(DT, { armed: false, pitch: 0 })
        body.update(DT, { armed: false, pitch: 0 })
        // the tool decides its blow once, at the strike's start: the impact's body is tried then
        if (!tried && time >= phases.strike) {
          const trial = body.trialReach(targets, null)!
          tried = { R: { position: [...trial.R.position], quaternion: [...trial.R.quaternion] }, L: { position: [...trial.L.position], quaternion: [...trial.L.quaternion] } }
        }
        body.reach(targets, null)
        plain.reach({ ...targets, strike: null }, null)
        body.root.updateMatrixWorld(true)
        if (Math.abs(time - phases.impact) < DT / 2) {
          const forward = fig(body).getWorldPosition(new THREE.Vector3()).sub(restFig).dot(new THREE.Vector3(0, 0, -1))
          expect(forward, 'the hips stepped toward the blow').toBeGreaterThanOrEqual(STEP - 0.005)
          expect(toward * (fig(body).rotation.y - restHipYaw), 'the hips turned toward the working side').toBeGreaterThan(0)
          expect(toward * (upper(body).rotation.y - upper(plain).rotation.y), 'the chest turned past the clip toward the working side').toBeGreaterThan(0)
          expect(upper(body).rotation.x - upper(plain).rotation.x, 'the trunk bent into the blow').toBeGreaterThan(0)
          const got = body.reached(side)!
          const promised = tried![side]
          const miss = Math.hypot(got.position[0] - promised.position[0], got.position[1] - promised.position[1], got.position[2] - promised.position[2])
          expect(miss, 'the hand the trial promised is the hand at the impact').toBeLessThanOrEqual(0.001)
        }
      }
      // the clip is over and the hands are no longer in a blow: the body is back at rest
      body.reach(null, null)
      for (let more = 0; more < 30; more++) body.update(DT, { armed: false, pitch: 0 })
      expect(fig(body).getWorldPosition(new THREE.Vector3()).distanceTo(restFig), 'the hips are back').toBeLessThan(1e-4)
      expect(Math.abs(fig(body).rotation.y - restHipYaw), 'the hips face ahead again').toBeLessThan(1e-6)
    })
  }
})
