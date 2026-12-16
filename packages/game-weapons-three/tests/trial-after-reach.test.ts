/**
 * The body answers as its `update` left it (`RoomAvatar.whileUpdated`): a hold frame and a trial asked in the host's deferred drain, after the room's reach has turned the chest and
 * drawn the arms, are the ones asked in the modules' frame before it, number for number. A decision prepared in a deferred job reads the body the attack's decision reads.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { DeferredQueue, HandTargets, ModuleHost, ReachTrialOf, TestableModule } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** What a module reads of the body: the working hold frame, and a trial of a blow of the axe's clip at a moment of its strike. */
const readBody = (host: ModuleHost, who: ReachTrialOf): number[] => {
  const frame = host.holdFrame!('R')!
  const targets: HandTargets = {
    R: { position: frame.position, quaternion: [0, 0, 0, 1] },
    L: null,
    working: 'R',
    strike: { weight: 1, commitStep: 0, commit: { hipTurn: 0.5, chestTurn: 0.5, lean: 0.3, followTurn: 0.4 }, at: 0.2, clip: 'axe_chop' },
  }
  const trial = host.trialReach!(targets, who)
  expect(trial, 'the body answers the trial').not.toBeNull()
  return [...frame.position, ...frame.joint!, ...frame.chest!.position, ...frame.chest!.quaternion, ...frame.shell!.joint, ...trial!.R!.position, ...trial!.R!.quaternion, ...(trial!.chest?.quaternion ?? [])]
}

describe('a body read after the reach answers as its update left it', () => {
  for (const camera of ['third', 'first'] as const) {
    for (const who of ['drawn', 'body'] as const) {
      it(`${camera} person, a ${who} trial and the hold frame, in the idle drain and in the modules' frame`, () => {
        const container = document.createElement('div')
        document.body.appendChild(container)
        const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
        const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: 'R' })
        rooms.push(room)
        expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
        const body = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
        const chestTurn = new THREE.Quaternion()
        const seen = { frame: [] as number[], drain: [] as number[], chestFrame: 0, chestDrain: 0 }
        const probe: TestableModule = {
          id: 'body_probe',
          name: 'body probe',
          group: 'probe',
          items: () => [],
          attach: (host) => {
            const offFrame = host.onFrame(() => {
              seen.frame = readBody(host, who)
              seen.chestFrame = body.chest().getWorldQuaternion(chestTurn).w
            })
            let open = true
            const queue: DeferredQueue = {
              id: 'body_probe.drain',
              // read every frame until the room lets go of it
              pending: () => (open ? 1 : 0),
              flush: () => {
                open = false
              },
              run: () => {
                seen.drain = readBody(host, who)
                seen.chestDrain = body.chest().getWorldQuaternion(chestTurn).w
                return 1
              },
            }
            const offQueue = host.defer!(queue, { priority: 1, phase: 'idle' })
            return () => {
              offQueue()
              offFrame()
            }
          },
        }
        expect(room.loadModule(probe).problems).toEqual([])
        room.setAvatar(toRoomAvatar(body, { strikeClips: ATTACK_CLIPS }))
        room.setCameraMode(camera)
        room.look([0, 1.7, 5], [0, 1.7, -11])
        room.setTool('axe')
        for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
        // the reach between the two turned the chest the scene draws
        expect(Math.abs(seen.chestDrain - seen.chestFrame), 'the reach turned the chest').toBeGreaterThan(0.01)
        expect(seen.drain).toEqual(seen.frame)
      }, 60000)
    }
  }
})
