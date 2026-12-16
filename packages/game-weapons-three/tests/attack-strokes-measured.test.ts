/**
 * Where the numbers of the melee attack contract come from (specs/golpe-na-mira-design.md §2.8, §16: measured, never tuned): this suite measures them from the motions the
 * families were authored with (`FAMILY_MOTIONS`), the body's clips (`ATTACK_CLIPS` and their phases) and the body's own ranges (`ARM_REACH`, `BODY_COMMIT`, the reach envelope),
 * and holds `melee-families.json` to them. A motion or a clip that changes fails here with the new numbers printed, so the data follows its sources.
 *
 * - arc `windUpTurn`: the angle the tool turns through from the clip's strike share to its impact share; `followTurn`: from the impact to the recovery.
 * - arc `wristLag`: what of that turn the arm does not make: the tool's turn less the angle the grip sweeps about the shoulder at the arm's reach.
 * - thrust `windUpTurn` / `followTurn`: how far the grip travels in those windows, as a share of the arm's extension range (`far - near` of the strike envelope).
 * - `extension`: 0. The motions are drawn in the view's frame, which has no shoulder, so they say nothing of the elbow unfolding.
 * - commit `chestTurn` and `lean`: the share of the body's range the clip leaves out at the impact; `hipTurn`: 1, the clips have no hip turn; `followTurn`: the clip's chest turn
 *   from the impact to the recovery, as a share of the chest's range.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'
import type { MeleeAttack } from '@adatechnology/game-weapons'
import { ATTACK_CLIPS, clipPhases, phasesOfClip } from '@adatechnology/game-characters-people'
import { ARM_REACH, BODY_COMMIT, createPlayerAvatar } from '@adatechnology/game-characters-three'

import { FAMILY_MOTIONS, sampleToolMotion } from '../src/fx/tool-motion'
import type { ToolMotion } from '../src/fx/tool-motion'

const DIGITS = 3

const round = (value: number): number => Number(value.toFixed(DIGITS))
const clamp01 = (value: number): number => Math.max(0, Math.min(1, value))

const turnAt = (motion: ToolMotion, share: number): THREE.Quaternion => {
  const key = sampleToolMotion(motion, share)
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(key.turn[0], key.turn[1], key.turn[2]))
}
const gripAt = (motion: ToolMotion, share: number): THREE.Vector3 => new THREE.Vector3(...sampleToolMotion(motion, share).offset)

/** A clip channel at `time`, straight between its keys. */
const channelAt = (clipId: string, channel: string, time: number): number => {
  const keys = ATTACK_CLIPS.find((clip) => clip.id === clipId)!.keys as readonly { readonly t: number; readonly pose: Readonly<Record<string, number>> }[]
  const after = keys.findIndex((key) => key.t >= time)
  if (after <= 0) return keys[Math.max(0, after)]!.pose[channel] ?? 0
  const a = keys[after - 1]!, b = keys[after]!
  const k = (time - a.t) / (b.t - a.t)
  return (a.pose[channel] ?? 0) + ((b.pose[channel] ?? 0) - (a.pose[channel] ?? 0)) * k
}

/** The arm's strike envelope, metres of the body. */
const armEnvelope = (): { readonly near: number; readonly far: number } => {
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
  avatar.root.updateMatrixWorld(true)
  return avatar.reachEnvelope('R', { strike: true })
}

const measure = (familyId: string, attack: MeleeAttack, arm: { readonly near: number; readonly far: number }): { stroke: Pick<MeleeAttack['stroke'], 'windUpTurn' | 'followTurn' | 'wristLag' | 'extension'>; commit: Pick<MeleeAttack['commit'], 'hipTurn' | 'chestTurn' | 'lean' | 'followTurn'> } => {
  const motion = FAMILY_MOTIONS.get(familyId)!.get(attack.id)!
  const clip = ATTACK_CLIPS.find((each) => each.id === attack.clip)!
  const phases = clipPhases(attack.clip)!
  const strike = phases.strike / clip.duration
  const impact = phases.impact / clip.duration
  const recover = phases.recover / clip.duration
  const commit = {
    hipTurn: 1,
    chestTurn: round(clamp01(1 - channelAt(attack.clip, 'twist', phases.impact) / ARM_REACH.chestTurn)),
    lean: round(clamp01(1 - channelAt(attack.clip, 'lean', phases.impact) / BODY_COMMIT.lean)),
    followTurn: round(clamp01((channelAt(attack.clip, 'twist', phases.recover) - channelAt(attack.clip, 'twist', phases.impact)) / ARM_REACH.chestTurn)),
  }
  if (attack.stroke.path === 'thrust') {
    const range = arm.far - arm.near
    return {
      stroke: { windUpTurn: round(gripAt(motion, strike).distanceTo(gripAt(motion, impact)) / range), followTurn: round(gripAt(motion, impact).distanceTo(gripAt(motion, recover)) / range), wristLag: 0, extension: 0 },
      commit,
    }
  }
  const windUpTurn = turnAt(motion, strike).angleTo(turnAt(motion, impact))
  const gripArc = 2 * Math.asin(Math.min(1, gripAt(motion, strike).distanceTo(gripAt(motion, impact)) / (2 * arm.far)))
  return {
    stroke: { windUpTurn: round(windUpTurn), followTurn: round(turnAt(motion, impact).angleTo(turnAt(motion, recover))), wristLag: round(Math.max(0, windUpTurn - gripArc)), extension: 0 },
    commit,
  }
}

describe('the melee attack contract is measured from its sources', () => {
  it('every attack\'s clip is a body clip with its phases, and its motion is the family\'s', () => {
    for (const family of MELEE_FAMILIES) {
      for (const attack of family.attacks) {
        expect(clipPhases(attack.clip), `${family.id}/${attack.id}: clip ${attack.clip}`).toBeDefined()
        expect(FAMILY_MOTIONS.get(family.id)?.get(attack.id), `${family.id}/${attack.id}: motion`).toBeDefined()
      }
    }
  })

  it('the stroke and the commit of every attack are what its motion and its clip measure', () => {
    const arm = armEnvelope()
    const measured: Record<string, ReturnType<typeof measure>> = {}
    const declared: Record<string, ReturnType<typeof measure>> = {}
    for (const family of MELEE_FAMILIES) {
      for (const attack of family.attacks) {
        const key = `${family.id}/${attack.id}`
        measured[key] = measure(family.id, attack, arm)
        const { stroke, commit } = attack
        declared[key] = {
          stroke: { windUpTurn: stroke.windUpTurn, followTurn: stroke.followTurn, wristLag: stroke.wristLag, extension: stroke.extension },
          commit: { hipTurn: commit.hipTurn, chestTurn: commit.chestTurn, lean: commit.lean, followTurn: commit.followTurn },
        }
      }
    }
    expect(declared, `melee-families.json against what its sources measure: ${JSON.stringify(measured)}`).toEqual(measured)
  })
})
