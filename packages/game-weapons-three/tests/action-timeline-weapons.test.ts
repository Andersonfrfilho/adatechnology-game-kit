/**
 * The weapon drivers through the pose sampler (spec 025 TA.0, step 5): a pistol, a launcher and a blade or tool, the first of each family in the arsenal (not a literal id), in both
 * cameras, standing and aimed level. The sampler reads the same hand the arm and grip sweeps read: the hold after the draw lands where `arm-joints` reads it, and every held frame
 * keeps the limits of `arm-joints` (palm on its grip within 2 cm, the turn of the weapon hand within 15°) and of `melee-grip` (palm within 2 cm, turn within 12°).
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { SAMPLES_PER_PHASE, sampleActionTimeline } from '@adatechnology/game-characters-three/testing'
import type { TimelineBody } from '@adatechnology/game-characters-three/testing'
import { createHeadlessRoom } from '@adatechnology/game-test-room'
import type { HeadlessRoom } from '@adatechnology/game-test-room'
import type { PoseSample, TimelineCase } from '@adatechnology/game-contracts'
import type { WeaponDef } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { weaponDrivers } from '../src/testing'
import { hasWeaponModel } from '../src/models'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { GROWN, setupRoom } from './support/arm-joints'
import { roomPhysics } from './support/room-physics'
import { arsenal } from './support/reload-room'

const drawn = [...arsenal.weapons.values()].filter((def) => hasWeaponModel(def.id))
const firstOf = (family: string, test: (def: WeaponDef) => boolean): WeaponDef => {
  const def = drawn.find(test)
  if (!def) throw new Error(`the arsenal has no drawn ${family}`)
  return def
}
const PISTOL = firstOf('pistol', (def) => def.category === 'pistol' && def.action.kind === 'firearm')
const LAUNCHER = firstOf('launcher', (def) => def.action.kind === 'launcher')
// a blade or a tool is drawn by its item, not by a gun model: the first one held in the hand (a mass: the kick and the shove are the body itself)
const MELEE = [...arsenal.weapons.values()].find((def) => (def.action.kind === 'melee' || def.action.kind === 'tool') && def.mass > 0)!

const DEGREES = 180 / Math.PI
/** `arm-joints`: the weapon hand's palm on its grip and its turn, once the hold has settled. */
const ARM_JOINTS = { palm: 0.02, turn: 15 }
/** `melee-grip`: the right palm on the handle and the tool's turn in the fist. */
const MELEE_GRIP = { palm: 0.02, turn: 12 }
/** How near (m) the sampler's hand after the draw is to the one `arm-joints` reads at the same frame: the joint tolerance of the sweep. */
const SAME_FRAME = 0.002

const rooms: HeadlessRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})
const heldOf = (room: HeadlessRoom) => (): THREE.Object3D | null => room.scene.getObjectByName(VIEWMODEL_NODE_NAME) ?? room.scene.getObjectByName('weapon-in-hand') ?? null
const caseOf = (def: WeaponDef, action: string, camera: TimelineCase['camera']): TimelineCase => ({ subject: def.id, action, camera, gait: 'still', aim: 'level' })

/** The worst gap of the weapon hand from its target over the samples of `phases`, and the worst turn off it (°). */
const worstHold = (samples: readonly PoseSample[], phases: (label: string) => boolean): { palm: number; turn: number; at: string } => {
  let palm = 0
  let turn = 0
  let at = ''
  for (const sample of samples) {
    const target = sample.targets?.R
    const hand = sample.hands.R
    if (!phases(sample.phase) || !target || !hand) continue
    const off = new THREE.Vector3(...hand.position).distanceTo(new THREE.Vector3(...target.position))
    const angle = new THREE.Quaternion(...hand.quaternion).angleTo(new THREE.Quaternion(...target.quaternion)) * DEGREES
    if (off > palm) [palm, at] = [off, `${sample.phase} ${sample.k}`]
    turn = Math.max(turn, angle)
  }
  return { palm, turn, at }
}
/** The samples of the hold once it has settled: the end of the draw (the frame `arm-joints` reads), the aim and the shots. */
const settledHold = (label: string): boolean => label === 'aim' || label.startsWith('shot ')

describe('weaponDrivers: the phases of each weapon family', () => {
  it('a firearm draws, aims, fires twice, reloads stage by stage and is put away; a launcher the same way; a blade or tool blows and throws', () => {
    for (const def of [PISTOL, LAUNCHER]) {
      const [fire] = weaponDrivers(def, { THREE, arsenal })
      const labels = fire!.phases.map((phase) => phase.label)
      expect(labels.slice(0, 4)).toEqual(['draw', 'aim', 'shot 1', 'shot 2'])
      expect(labels.filter((label) => label.startsWith('reload: ')).length, `${def.id} has no reload stage`).toBeGreaterThan(1)
      expect(labels.at(-1)).toBe('stow')
    }
    const melee = weaponDrivers(MELEE, { THREE, arsenal }).map((driver) => driver.id)
    expect(melee).toEqual([`weapon:${MELEE.id}:blow`, `weapon:${MELEE.id}:throw`])
  })
})

describe('the sampler reproduces arm-joints, standing and aimed level', () => {
  for (const def of [PISTOL, LAUNCHER]) {
    for (const camera of ['first', 'third'] as const) {
      it(`${camera} person, ${def.category} ${def.id}`, () => {
        const sweep = setupRoom(camera, GROWN)
        rooms.push(sweep.room)
        const [fire] = weaponDrivers(def, { THREE, arsenal })
        const samples = sampleActionTimeline(sweep.room, { avatar: sweep.avatar, arms: sweep.arms, held: heldOf(sweep.room) }, fire!, caseOf(def, 'fire', camera))
        expect(samples).toHaveLength(SAMPLES_PER_PHASE * fire!.phases.length)
        // the same frame read by arm-joints' own steps, in a room of its own: the weapon in hand, 60 frames
        const reference = setupRoom(camera, GROWN)
        rooms.push(reference.room)
        reference.room.setTool(def.id)
        for (let frame = 0; frame < 60; frame++) reference.room.update(1 / 60)
        const joints = reference.sample('R')!
        const afterDraw = samples[SAMPLES_PER_PHASE - 1]!
        expect(afterDraw.phase).toBe('draw')
        expect(new THREE.Vector3(...afterDraw.hands.R!.position).distanceTo(joints.palm), 'the palm after the draw').toBeLessThan(SAME_FRAME)
        const hold = worstHold(samples, settledHold)
        expect(hold.palm, `the weapon hand's palm is off its grip at ${hold.at}`).toBeLessThan(ARM_JOINTS.palm)
        expect(hold.turn, 'the weapon hand turns off its grip').toBeLessThanOrEqual(ARM_JOINTS.turn)
      }, 120_000)
    }
  }
})

describe('the sampler reproduces melee-grip, standing and aimed level', () => {
  for (const camera of ['first', 'third'] as const) {
    it(`${camera} person, ${MELEE.id}`, () => {
      // the body melee-grip holds its tools with
      const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
      const avatar = createPlayerAvatar(THREE, { cascade: false })
      const room = createHeadlessRoom({ physics: roomPhysics(), THREE, catalog: [], arsenal, firstPersonArms: arms })
      rooms.push(room)
      expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
      room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
      const body: TimelineBody = { avatar, arms, held: heldOf(room) }
      const [blow] = weaponDrivers(MELEE, { THREE, arsenal })
      const samples = sampleActionTimeline(room, body, blow!, caseOf(MELEE, 'blow', camera))
      expect(samples).toHaveLength(SAMPLES_PER_PHASE * blow!.phases.length)
      // melee-grip reads the hold 60 frames after the tool comes to the hand ('held') and every frame of the blows
      const hold = worstHold(samples, (label) => label === 'aim' || label.startsWith('blow '))
      expect(hold.palm, `the right palm leaves the handle at ${hold.at}`).toBeLessThan(MELEE_GRIP.palm)
      expect(hold.turn, 'the tool turns loose in the fist').toBeLessThan(MELEE_GRIP.turn)
    }, 120_000)
  }
})
