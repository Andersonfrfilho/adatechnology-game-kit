/**
 * A trial on the body the last trial read reaches on that trial's frames again (`trialReach` keeps them while nothing it reads has changed): its answers are the ones a trial posing the
 * body afresh gives, number for number. Two bodies play the same blow: one is tried at one moment over and over (every trial after the first is kept), the other with a trial at another
 * moment between each (every trial is fresh).
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, clipPhases } from '@adatechnology/game-characters-people'

import { createPlayerAvatar } from '../src'
import type { TrialPoses } from '../src/player/avatar'

type Avatar = ReturnType<typeof createPlayerAvatar>
const DT = 1 / 60
const CLIP = 'knife_slash'
const COMMIT = { hipTurn: 0.5, chestTurn: 0.5, lean: 0.3, followTurn: 0.4 } as const

const standing = (): Avatar => {
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  avatar.root.rotation.set(0, Math.PI, 0)
  avatar.update(DT, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
  avatar.root.updateMatrixWorld(true)
  return avatar
}

/** Hands round the working shoulder: some well inside the arm, some past it (the chest turns, the shoulder blade slides), the support hand asked or not. */
const targetsOf = (avatar: Avatar, side: 'R' | 'L', both: boolean, commit: boolean): HandTargets[] => {
  const joint = avatar.shoulder(side).getWorldPosition(new THREE.Vector3())
  const out: HandTargets[] = []
  for (let k = 0; k < 8; k++) {
    const at = joint.clone().add(new THREE.Vector3(Math.sin(k) * 0.3, -0.1 + 0.08 * (k % 3), -0.3 - 0.07 * k))
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * k, -1.2 + 0.2 * k, 0.1 * k))
    const pose: HandPose = { position: [at.x, at.y, at.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
    const other = at.clone().add(new THREE.Vector3(side === 'R' ? 0.25 : -0.25, 0.05, 0.1))
    const support: HandPose | null = both ? { position: [other.x, other.y, other.z], quaternion: [turn.x, turn.y, turn.z, turn.w] } : null
    out.push({ [side]: pose, [side === 'R' ? 'L' : 'R']: support, working: side, strike: { weight: 1, commitStep: 0.18, commit: commit ? COMMIT : null } })
  }
  return out
}

const numbersOf = (trial: TrialPoses | null): number[] => {
  if (!trial) return []
  const out = [...trial.R.position, ...trial.R.quaternion, ...trial.L.position, ...trial.L.quaternion]
  if (trial.shoulders) out.push(...trial.shoulders.R, ...trial.shoulders.L)
  if (trial.chest) out.push(...trial.chest.position, ...trial.chest.quaternion)
  return out
}

describe('a trial on the body the last one read', () => {
  for (const side of ['R', 'L'] as const)
    for (const both of [false, true])
      for (const commit of [true, false])
        it(`${side}, ${both ? 'both hands' : 'one hand'}, ${commit ? 'committed' : 'no commit'}: kept answers are the fresh ones, number for number`, () => {
          const phases = clipPhases(CLIP)!
          const clip = ATTACK_CLIPS.find((each) => each.id === CLIP)!
          const kept = standing()
          const fresh = standing()
          // the kept body's own matrices are updated only by a trial that poses it afresh
          let posed = 0
          const update = kept.root.updateMatrixWorld.bind(kept.root)
          kept.root.updateMatrixWorld = (force?: boolean): void => {
            posed++
            update(force)
          }
          kept.play(clip)
          fresh.play(clip)
          const moments = [phases.strike, phases.impact, undefined]
          let trials = 0
          let posedTrials = 0
          for (let frame = 0; frame < 24; frame++) {
            kept.update(DT, { armed: false, pitch: 0 })
            fresh.update(DT, { armed: false, pitch: 0 })
            if (frame % 4 !== 3) continue
            const asked = targetsOf(kept, side, both, commit)
            for (const at of moments) {
              const before = posed
              let afterFirst = -1
              for (const targets of asked) {
                const atTargets = { ...targets, strike: { ...targets.strike!, ...(at === undefined ? {} : { at }) } }
                const got = numbersOf(kept.trialReach(atTargets, null))
                if (afterFirst < 0) afterFirst = posed
                // another moment in between: the next trial poses the body afresh
                fresh.trialReach({ ...atTargets, strike: { ...atTargets.strike, at: phases.windup ?? 0.01 } }, null)
                const want = numbersOf(fresh.trialReach(atTargets, null))
                expect(got.length).toBeGreaterThan(0)
                expect(got).toEqual(want)
                trials++
              }
              if (afterFirst > before) posedTrials++
              // the other trials at that moment pose nothing
              expect(posed).toBe(afterFirst)
            }
          }
          // once per moment and frame the body is posed; the other trials at that moment are kept
          expect(trials).toBe(6 * 3 * 8)
          expect(posedTrials).toBe(6 * 3)
        })
})
