/**
 * The blow's arm drawn from its one joint track (golpe-antebraco, 2026-12-11): the decision marches the working arm once (`HandStrike.track`) and both views play those joints, the
 * third person's body and the first person's arms, never solving the arm anew in a frame (the forearm flipped between the two ends of its twist where each view solved alone).
 * Through every blow of every melee family, right- and left-handed, at every frame of the blow's body (its first and last `ENDS` of the track are the reach blending in and out):
 * the drawn hand turns as the track's hand at that moment, up to the rig's own fixed frame of the hand, within `TURN_MOST` (so the forearm's twist and the wrist's swing are the
 * track's); between neighbouring frames the drawn hand never turns `BRANCH` or more (another branch of the arm, not a turn); and in the first person the hand stays on the screen
 * at every frame. The views do not play the track yet (the table asks the hand where the joint
 * track does not reach; spec golpe-tabela-por-familia): the guard counts the views, hands and tools that fail any measure and holds the count at `FAILING_CEILING`, written at the
 * measured value. The number only falls, never rises, and there is no list of names.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { HandStrikeTrack } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { ARM_STATE_SIZE, ARM_POSE_SIZE, armBlend, armForward } from '@adatechnology/game-characters'
import { createFirstPersonArms, createPlayerAvatar, strikeArmSpecOf, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DEGREES = 180 / Math.PI
/** The most the drawn hand may be off the track's (degrees), past the rig's fixed frame of the hand. */
const TURN_MOST = 2
/** A drawn hand turning this far (degrees) between two frames is another branch of the arm. */
const BRANCH = 90
/** The share of the track at each end where the views blend their reach in and out. */
const ENDS = 0.15
const BLOW_FRAMES = 50
/** The view, hand and tool triples (of 76) that may fail a measure: the count measured when the guard was written, lowered as the views play the track, never raised. */
const FAILING_CEILING = 72

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type View = 'third' | 'first'
type Worst = { off: number; branch: number; screen: number; frames: number; where: { off: string; branch: string; screen: string } }

const state = new Float64Array(ARM_STATE_SIZE)
const pose = new Float64Array(ARM_POSE_SIZE)

/** The track's hand at its time, in the world (carried by its chest), into `out`. */
const trackHand = (track: HandStrikeTrack, out: THREE.Quaternion): void => {
  const spec = strikeArmSpecOf(track.hand, track.bones, track.reference)
  let k = 0
  while (k < track.count - 2 && track.times[k + 1]! <= track.time) k++
  const span = track.times[k + 1]! - track.times[k]!
  const share = span > 0 ? Math.max(0, Math.min(1, (track.time - track.times[k]!) / span)) : 0
  armBlend(spec, track.shoulder, track.states, k * ARM_STATE_SIZE, track.states, (k + 1) * ARM_STATE_SIZE, share, state, 0)
  armForward(spec, track.shoulder, state, 0, pose, 0)
  out.set(pose[6]!, pose[7]!, pose[8]!, pose[9]!).premultiply(new THREE.Quaternion().fromArray(track.chest.quaternion))
}

const measure = (id: string, hand: 'R' | 'L', view: View): Worst => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(view)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const family = MELEE_FAMILIES.find((candidate) => candidate.weapons.includes(id))!
  const worst: Worst = { off: 0, branch: 0, screen: 0, frames: 0, where: { off: '', branch: '', screen: '' } }
  const handNode = (hand === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!).el as unknown as THREE.Object3D
  const groupNode = handNode.getObjectByName(`hand_group_${hand}`)!
  const fk = new THREE.Quaternion()
  const drawn = new THREE.Quaternion()
  const before = new THREE.Quaternion()
  const palm = new THREE.Vector3()
  const camera = room.camera as THREE.PerspectiveCamera
  for (let blow = 0; blow < Math.max(1, family.blows.length); blow++) {
    room.use()
    // the rig's frame of the hand against the track's, per frame of the blow's body: one fixed turn when the view plays the track
    const offsets: { q: THREE.Quaternion; label: string }[] = []
    let id0 = -1
    let had = false
    for (let frame = 0; frame < BLOW_FRAMES; frame++) {
      room.update(1 / 60)
      const track = room.handState().targets?.strike?.track
      if (view === 'third') {
        avatar.root.updateMatrixWorld(true)
        groupNode.getWorldQuaternion(drawn)
        groupNode.getWorldPosition(palm)
      } else {
        arms.root.updateMatrixWorld(true)
        const at = arms.handPose(hand)
        palm.copy(at.position).applyMatrix4(arms.root.matrixWorld)
        drawn.copy(arms.root.getWorldQuaternion(new THREE.Quaternion()).multiply(at.quaternion))
      }
      const label = `${family.id} blow ${blow + 1} frame ${frame}`
      if (had) {
        const turn = 2 * Math.acos(Math.min(1, Math.abs(before.dot(drawn)))) * DEGREES
        if (turn > worst.branch) {
          worst.branch = turn
          worst.where.branch = label
        }
      }
      before.copy(drawn)
      had = true
      if (!track || track.hand !== hand) continue
      if (id0 >= 0 && track.id !== id0) break
      id0 = track.id
      const end = track.times[track.count - 1]!
      if (track.time < ENDS * end || track.time > (1 - ENDS) * end) continue
      worst.frames++
      trackHand(track, fk)
      offsets.push({ q: fk.clone().invert().multiply(drawn), label })
      if (view === 'first') {
        camera.updateMatrixWorld(true)
        const ndc = palm.clone().project(camera)
        const out = Math.max(Math.abs(ndc.x) - 1, Math.abs(ndc.y) - 1, ndc.z > 1 ? ndc.z - 1 : 0, 0)
        if (out > worst.screen) {
          worst.screen = out
          worst.where.screen = `${label} ndc (${ndc.x.toFixed(2)}, ${ndc.y.toFixed(2)})`
        }
      }
    }
    const middle = offsets[offsets.length >> 1]
    if (!middle) continue
    for (const { q, label } of offsets) {
      const off = 2 * Math.acos(Math.min(1, Math.abs(q.dot(middle.q)))) * DEGREES
      if (off > worst.off) {
        worst.off = off
        worst.where.off = label
      }
    }
  }
  return worst
}

const ids = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))

const failing: string[] = []

for (const view of ['third', 'first'] as const) {
  for (const hand of ['R', 'L'] as const) {
    describe(`${view} person, ${hand === 'R' ? 'right' : 'left'}-handed: the drawn arm plays the blow's track`, () => {
      it('the families have tools', () => expect(ids.length).toBeGreaterThan(15))
      it.each(ids)(`${view} ${hand} %s`, (id) => {
        const w = measure(id, hand, view)
        expect(w.frames, 'the blow has frames on its track').toBeGreaterThan(0)
        if (w.off > TURN_MOST || w.branch >= BRANCH || (view === 'first' && w.screen !== 0)) {
          failing.push(`${view} ${hand} ${id} (off ${w.where.off}; branch ${w.where.branch}; screen ${w.where.screen})`)
        }
      }, 120000)
    })
  }
}

describe('the count of views, hands and tools whose blow breaks a measure', () => {
  it(`is at most ${FAILING_CEILING}`, () => {
    expect(failing.length, failing.join('\n')).toBeLessThanOrEqual(FAILING_CEILING)
  })
})
