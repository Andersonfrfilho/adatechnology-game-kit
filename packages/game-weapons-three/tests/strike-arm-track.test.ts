/**
 * The blow's arm as one joint track (golpe-antebraco, 2026-12-11): the decision marches the working arm once through the table, from its rest, each sample stepped from the one
 * before (`HandStrike.track`), and every reader draws those joints. Through every blow of every melee family, right- and left-handed, at every sample of the track: the forearm's
 * twist, the elbow's bend and the wrist's swing stay inside the body's ranges (`ARM_REACH`, `ARM_JOINT_LIMITS`, never widened); between neighbouring samples no joint turns faster
 * than `MOST_RATE` (twice an arm's 1000°/s, the strike's own swing), and neither the twist nor the elbow's swivel jumps a branch (`BRANCH`). The ceilings were written before the
 * track existed and have no list of exceptions.
 *
 * The weapons with no family of blows have no hands' path and so no track: their strike is their clip's, the arm the clip's own. They are named here, with that reason.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { HandStrikeTrack } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { ARM_STATE_SIZE, ARM_POSE_SIZE, armForward } from '@adatechnology/game-characters'
import { ARM_JOINT_LIMITS, ARM_REACH, createFirstPersonArms, createPlayerAvatar, strikeArmSpecOf, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES, WEAPONS, meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DEGREES = 180 / Math.PI
/** The most any joint turns per second between two samples (radians): twice an arm's 1000°/s, the strike's own swing. */
const MOST_RATE = (2 * 1000) / DEGREES
/** A neighbour's twist or swivel this far off is another branch of the arm, not a turn. */
const BRANCH = 90 / DEGREES
const SLACK = 1e-6
const BLOW_FRAMES = 50
const BARE = new Set(['hand', 'kick', 'shove', 'fists'])

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type V = [number, number, number]
const sub = (a: ArrayLike<number>, b: ArrayLike<number>): V => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!]
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V): V => {
  const length = Math.hypot(a[0], a[1], a[2])
  return [a[0] / length, a[1] / length, a[2] / length]
}

/** The elbow's hinge off the shoulder-to-wrist line of a pose, and that line. */
const hingeOf = (shoulder: ArrayLike<number>, pose: Float64Array): { line: V; hinge: V; bend: number } => {
  const upper = sub([pose[0]!, pose[1]!, pose[2]!], shoulder)
  const fore = sub([pose[3]!, pose[4]!, pose[5]!], [pose[0]!, pose[1]!, pose[2]!])
  const line = unit(sub([pose[3]!, pose[4]!, pose[5]!], shoulder))
  const raw = cross(upper, fore)
  const along = dot(raw, line)
  const bend = Math.acos(Math.max(-1, Math.min(1, dot(unit(upper), unit(fore)))))
  return { line, hinge: unit([raw[0] - line[0] * along, raw[1] - line[1] * along, raw[2] - line[2] * along]), bend }
}

/** How far the elbow went round the line between two samples: the earlier hinge carried onto the later line by the least turn, then measured about it. */
const swivelBetween = (before: { line: V; hinge: V }, now: { line: V; hinge: V }): number => {
  const axis = cross(before.line, now.line)
  const c = dot(before.line, now.line)
  const turned = cross(axis, before.hinge)
  const k = dot(axis, before.hinge) / (1 + c)
  const carried: V = [0, 1, 2].map((i) => c * before.hinge[i]! + turned[i]! + axis[i]! * k) as V
  return Math.atan2(dot(cross(carried, now.hinge), now.line), dot(carried, now.hinge))
}

type Worst = { limit: number; rate: number; branch: number; where: { limit: string; rate: string; branch: string }; tracks: number }

/** Every sample of every track the blows of `id` make with `hand`: how far past a range (radians, 0 inside), past the rate, and the largest twist or swivel jump. */
const measure = (id: string, hand: 'R' | 'L'): Worst => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const family = MELEE_FAMILIES.find((candidate) => candidate.weapons.includes(id))!
  const worst: Worst = { limit: 0, rate: 0, branch: 0, where: { limit: '', rate: '', branch: '' }, tracks: 0 }
  const pose = new Float64Array(ARM_POSE_SIZE)
  const seen = new Set<number>()
  const check = (track: HandStrikeTrack, label: string): void => {
    const spec = strikeArmSpecOf(track.hand, track.bones, track.reference)
    let before: ReturnType<typeof hingeOf> | null = null
    for (let k = 0; k < track.count; k++) {
      const at = k * ARM_STATE_SIZE
      const s = track.states
      // the shoulder this sample's arm hangs from: the march's, its shoulder blade slid as the track says
      const shoulder: [number, number, number] = [0, 1, 2].map((i) => track.shoulder[i]! + track.slides[k * 3 + i]!) as [number, number, number]
      armForward(spec, shoulder, s, at, pose, 0)
      const now = hingeOf(shoulder, pose)
      const twist = s[at + 4]!
      const swingY = s[at + 5]!
      const swingZ = s[at + 6]!
      const limitY = swingY >= 0 ? spec.swing.towardY : spec.swing.awayY
      const limitZ = swingZ >= 0 ? spec.swing.towardZ : spec.swing.awayZ
      const ellipse = Math.hypot(swingY / limitY, swingZ / limitZ)
      const past = Math.max(
        Math.abs(twist) - ARM_REACH.wristTwist,
        Math.abs(s[at + 3]!) - ARM_REACH.elbowSwivel,
        now.bend - ARM_JOINT_LIMITS.elbowFlexion,
        ARM_REACH.elbowMin - now.bend,
        (ellipse - 1) * Math.min(limitY, limitZ),
      )
      if (past > worst.limit) {
        worst.limit = past
        worst.where.limit = `${label} sample ${k}`
      }
      if (k > 0 && before) {
        const prev = at - ARM_STATE_SIZE
        const dt = track.times[k]! - track.times[k - 1]!
        const swivel = Math.abs(swivelBetween(before, now))
        const turned = Math.max(Math.abs(twist - s[prev + 4]!), Math.hypot(swingY - s[prev + 5]!, swingZ - s[prev + 6]!), swivel)
        const over = turned - MOST_RATE * dt
        if (over > worst.rate) {
          worst.rate = over
          worst.where.rate = `${label} sample ${k} (dt ${dt.toFixed(4)} s)`
        }
        const jump = Math.max(Math.abs(twist - s[prev + 4]!), swivel)
        if (jump > worst.branch) {
          worst.branch = jump
          worst.where.branch = `${label} sample ${k}`
        }
      }
      before = now
    }
  }
  for (let blow = 0; blow < Math.max(1, family.blows.length); blow++) {
    room.use()
    for (let frame = 0; frame < BLOW_FRAMES; frame++) {
      room.update(1 / 60)
      const track = room.handState().targets?.strike?.track
      if (!track || seen.has(track.id)) continue
      seen.add(track.id)
      worst.tracks++
      check(track, `${family.id} blow ${blow + 1}`)
    }
  }
  return worst
}

const weapons = Object.values(WEAPONS).filter((def) => (def.action.kind === 'melee' || def.action.kind === 'tool') && !BARE.has(def.id))
const ids = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))

describe('the weapons with no family of blows are out of the track, by name', () => {
  it('their strike is their clip\'s: no hands\' path, so no track to march', () => {
    expect(weapons.filter((def) => !meleeFamilyOf(def.id)).map((def) => def.id)).toEqual([
      'shovel', 'screwdriver', 'wrench', 'pry_bar', 'hacksaw', 'utility_knife', 'claw_hammer', 'improvised_spear', 'chainsaw', 'brass_knuckles',
    ])
  })
})

for (const hand of ['R', 'L'] as const) {
  describe(`${hand === 'R' ? 'right' : 'left'}-handed: the blow's arm is one track inside the body's ranges, turning no faster than an arm, on one branch`, () => {
    it('the families have tools', () => expect(ids.length).toBeGreaterThan(15))
    it.each(ids)(`${hand} %s`, (id) => {
      const w = measure(id, hand)
      expect(w.tracks, 'every blow has a track').toBeGreaterThan(0)
      expect(w.limit * DEGREES, `a joint past its range (°, ${w.where.limit})`).toBeLessThanOrEqual(SLACK)
      expect(w.rate * DEGREES, `a joint past the rate between samples (°, ${w.where.rate})`).toBeLessThanOrEqual(SLACK)
      expect(w.branch, `a branch jump (°, ${w.where.branch})`).toBeLessThan(BRANCH)
    }, 120000)
  })
}
