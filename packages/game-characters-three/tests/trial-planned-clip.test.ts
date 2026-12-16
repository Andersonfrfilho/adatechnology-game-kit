/**
 * A blow tried before its clip plays (`HandStrike.clip`) is tried on the body `play` would start: the answers are the ones of a body that has just been asked to play it, number for
 * number, at every moment tried; a body already playing the clip is tried on its own run.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, clipPhases, phasesOfClip } from '@adatechnology/game-characters-people'

import { createPlayerAvatar, toRoomAvatar } from '../src'

const DT = 1 / 60
const CLIP = 'knife_slash'
const COMMIT = { hipTurn: 0.5, chestTurn: 0.5, lean: 0.3, followTurn: 0.4 } as const

const standing = (): ReturnType<typeof toRoomAvatar> => {
  const body = createPlayerAvatar(THREE, { cascade: false, phasesOfClip })
  body.root.rotation.set(0, Math.PI, 0)
  const avatar = toRoomAvatar(body, { strikeClips: ATTACK_CLIPS })
  for (let frame = 0; frame < 30; frame++) avatar.update(DT, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
  body.root.updateMatrixWorld(true)
  return avatar
}

const targetsOf = (avatar: ReturnType<typeof toRoomAvatar>, side: 'R' | 'L', at: number, clip?: string): HandTargets => {
  const joint = avatar.shoulder(side).getWorldPosition(new THREE.Vector3())
  const point = joint.clone().add(new THREE.Vector3(0, -0.1, -0.45))
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, -1.1, 0.3))
  const pose: HandPose = { position: [point.x, point.y, point.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
  return { [side]: pose, [side === 'R' ? 'L' : 'R']: null, working: side, strike: { weight: 1, commitStep: 0.18, commit: COMMIT, at, ...(clip ? { clip } : {}) } }
}

const numbersOf = (trial: ReturnType<ReturnType<typeof toRoomAvatar>['trialReach']>): number[] => {
  expect(trial).not.toBeNull()
  return [...trial!.R.position, ...trial!.R.quaternion, ...trial!.L.position, ...trial!.L.quaternion, ...trial!.shoulders!.R, ...trial!.shoulders!.L, ...trial!.chest!.position, ...trial!.chest!.quaternion]
}

describe('a blow tried before its clip plays', () => {
  for (const side of ['R', 'L'] as const) {
    it(`${side === 'R' ? 'right' : 'left'} hand: tried on the clip as \`strike\` would start it`, () => {
      const phases = clipPhases(CLIP)!
      const moments = [0.02, phases.strike, (phases.strike + phases.impact) / 2, phases.impact, phases.recover]
      const ahead = standing()
      const started = standing()
      const planned = moments.map((at) => numbersOf(ahead.trialReach(targetsOf(ahead, side, at, CLIP), null)))
      // the same body asked to play it now (`strike`: a left hand plays the mirror), tried before a frame passes
      started.strike!(CLIP, side === 'L' ? { hand: 'left' } : { hand: 'right' })
      const played = moments.map((at) => numbersOf(started.trialReach(targetsOf(started, side, at), null)))
      expect(planned).toEqual(played)
      // and one tried on the clip it already plays is tried on its own run
      const again = moments.map((at) => numbersOf(started.trialReach(targetsOf(started, side, at, CLIP), null)))
      expect(again).toEqual(played)
      // the clip asked makes a difference: without it the body is tried as it stands
      const standingStill = moments.map((at) => numbersOf(ahead.trialReach(targetsOf(ahead, side, at), null)))
      expect(standingStill).not.toEqual(planned)
    })
  }
})
