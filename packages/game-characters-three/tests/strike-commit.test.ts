/**
 * The body commits to a blow (specs/golpe-na-mira-design.md §2.6, R6): through the strike the hips and the chest turn toward the working side, the trunk bends into it and the hips
 * step forward by the decided `commitStep`; after the recovery the body is back at rest. The trial of the impact (`trialReach` with `strike.weight` 1) sees the body the impact frame
 * has, so the hands it promises are the hands the blow gets.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, clipPhases, phasesOfClip } from '@adatechnology/game-characters-people'

import { BODY_COMMIT, createPlayerAvatar } from '../src'

type Avatar = ReturnType<typeof createPlayerAvatar>
const DT = 1 / 60
const CLIP = 'knife_slash'
const COMMIT = { hipTurn: 0.5, chestTurn: 0.5, lean: 0.3, followTurn: 0.4 } as const
const STEP = 0.18

const standing = (): Avatar => {
  const avatar = createPlayerAvatar(THREE, { cascade: false, phasesOfClip })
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
    // the clip turns the head by itself: tried over the head already bent to look down, it left the bend out and the eye 4 cm too high
    for (const pitch of [0, 0.6]) it(`${side === 'R' ? 'right' : 'left'}-handed, looking ${pitch > 0 ? 'down' : 'level'}: the trial says where the eye will be, moment by moment`, () => {
      const phases = clipPhases(CLIP)!
      const body = standing()
      const targets = targetsOf(body, side, 1)
      const clip = ATTACK_CLIPS.find((each) => each.id === CLIP)!
      const rest = body.eye().clone()
      body.play(clip)
      const frames = [phases.strike, (phases.strike + phases.impact) / 2, phases.impact, phases.recover].map((time) => Math.round(time / DT))
      body.update(DT, { armed: false, pitch })
      const tried = new Map(frames.map((frame) => [frame, new THREE.Vector3(...body.trialReach({ ...targets, strike: { ...targets.strike!, at: frame * DT } }, null)!.eye!)]))
      body.reach(targets, null)
      let moved = 0
      for (let frame = 2; frame <= Math.max(...frames); frame++) {
        body.update(DT, { armed: false, pitch })
        body.reach(targets, null)
        const told = tried.get(frame)
        if (!told) continue
        moved = Math.max(moved, body.eye().distanceTo(rest))
        expect(body.eye().distanceTo(told), `the eye at frame ${frame}`).toBeLessThanOrEqual(0.005)
      }
      expect(moved, 'the blow moves the eye').toBeGreaterThan(0.02)
    })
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
  // 2026-12-25: the turn rose from the blow's start, over a clip that winds the trunk back meanwhile, and carried on past the impact it doubled: a bat was swung from a trunk square to
  // the target and ended with its back to it, the hips at 90 degrees
  for (const side of ['R', 'L'] as const) {
    it(`${side === 'R' ? 'right' : 'left'}-handed: the windup is the clip's own, and carried on the hips keep inside their range`, () => {
      const swing = ATTACK_CLIPS.find((each) => each.id === 'bat_swing')!
      const phases = clipPhases('bat_swing')!
      const plain = standing()
      const body = standing()
      const targets = targetsOf(body, side, 1)
      targets.strike = { ...targets.strike!, commit: { hipTurn: 1, chestTurn: 0.5, lean: 0, followTurn: 1 } }
      const rest = fig(body).rotation.y
      plain.play(swing)
      body.play(swing)
      let most = 0
      for (let frame = 0; frame < Math.round(swing.duration / DT); frame++) {
        plain.update(DT, { armed: false, pitch: 0 })
        body.update(DT, { armed: false, pitch: 0 })
        body.reach(targets, null)
        plain.reach({ ...targets, strike: null }, null)
        if ((frame + 1) * DT <= phases.strike) expect(Math.abs(fig(body).rotation.y - fig(plain).rotation.y), `the hips in the windup, frame ${frame}`).toBeLessThan(1e-6)
        most = Math.max(most, Math.abs(fig(body).rotation.y - rest))
      }
      expect(most, 'the hips turned').toBeGreaterThan(0.1)
      expect(most, 'the hips past their range').toBeLessThanOrEqual(BODY_COMMIT.hipTurn + 1e-6)
    })
  }
  // R1 (§2.6 rev. 3): the stroke rides the chest through the whole blow, so a trial asked at any moment of it is the body then, not the impact's body
  // the chest at every moment; the hands where a stroke is decided (the strike's start and the impact): between them the elbow's swivel search starts from the last frame's
  // (`ArmReach`, smooth by design), so a hand tried from the strike's start lands up to 13 mm off the live one mid-swing; the stroke's path does not read the trial's hands there
  it.each([['at the strike', 'strike'], ['as the blow starts, its clip still coming in', 'start']] as const)('a trial at the blow\'s time, tried %s, is the body at that time: the chest within 1 mm always, each hand at the strike and the impact', (_name, when) => {
    const phases = clipPhases(CLIP)!
    const onFrame = (seconds: number): number => Math.round(seconds / DT) * DT
    const moments = [onFrame(phases.strike), onFrame((phases.strike + phases.impact) / 2), onFrame(phases.impact)]
    for (const side of ['R', 'L'] as const) {
      const body = standing()
      const targets = targetsOf(body, side, 1)
      body.play(ATTACK_CLIPS.find((each) => each.id === CLIP)!)
      const tried = new Map<number, { hand: HandPose; chest: HandPose | undefined }>()
      for (let frame = 0; frame < 120; frame++) {
        const time = (frame + 1) * DT
        body.update(DT, { armed: false, pitch: 0 })
        if (tried.size === 0 && time >= (when === 'strike' ? phases.strike : DT) - DT / 2) {
          for (const at of moments) {
            const trial = body.trialReach({ ...targets, strike: { ...targets.strike!, at } }, null)!
            const chest = trial.chest ? { position: [...trial.chest.position] as HandPose['position'], quaternion: [...trial.chest.quaternion] as HandPose['quaternion'] } : undefined
            tried.set(at, { hand: { position: [...trial[side].position], quaternion: [...trial[side].quaternion] }, chest })
          }
        }
        body.reach(targets, null)
        body.root.updateMatrixWorld(true)
        const at = moments.find((moment) => Math.abs(time - moment) < DT / 2)
        if (at === undefined) continue
        const promised = tried.get(at)!
        const got = body.reached(side)!
        const handMiss = Math.hypot(got.position[0] - promised.hand.position[0], got.position[1] - promised.hand.position[1], got.position[2] - promised.hand.position[2])
        // tried as the blow starts only the chest is promised: the arm's swivel is carried from frame to frame, and a reach made far ahead starts from another (3 to 14 mm on the left)
        if (at !== moments[1] && when === 'strike') expect(handMiss, `${side} hand at ${at.toFixed(3)} s`).toBeLessThanOrEqual(0.001)
        expect(promised.chest, 'the trial lends the chest').toBeDefined()
        const chestAt = upper(body).getWorldPosition(new THREE.Vector3())
        const chestMiss = chestAt.distanceTo(new THREE.Vector3(...promised.chest!.position))
        expect(chestMiss, `chest at ${at.toFixed(3)} s`).toBeLessThanOrEqual(0.001)
        const turn = upper(body).getWorldQuaternion(new THREE.Quaternion())
        expect(turn.angleTo(new THREE.Quaternion(...promised.chest!.quaternion)), `chest turn at ${at.toFixed(3)} s`).toBeLessThanOrEqual(0.002)
      }
    }
  })
})
