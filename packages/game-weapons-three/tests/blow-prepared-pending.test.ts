/**
 * The prepared blow decision (`StrikeBlow.queue`) reads its inputs again each frame to know whether it still holds: that read asks the body twice and reads both hold frames, so
 * it is the queue's work, run on the host's budget, never in `pending`, which the budget calls outside it every frame (0.24 ms a frame before).
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { DeferredQueue, ModuleHost } from '@adatechnology/game-contracts'
import { DEFERRED_QUEUE_ID } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DT = 1 / 60
const HELD = 60

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

describe("the prepared blow's pending reads nothing", () => {
  for (const camera of ['third', 'first'] as const) {
    it(`${camera} person: the body is asked in run, never in pending`, () => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: 'R' })
      rooms.push(room)
      const weapons = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
      let trials = 0
      let duringPending = 0
      let pendingCalls = 0
      let runTrials = 0
      // the blow queue as the budget sees it, counting the body's trials asked inside each of its calls
      const watched = (lent: DeferredQueue): DeferredQueue => ({
        ...lent,
        id: lent.id,
        pending: (frame) => {
          const before = trials
          const units = lent.pending(frame)
          pendingCalls++
          duringPending += trials - before
          return units
        },
        run: (deadline, clock) => {
          const before = trials
          const units = lent.run(deadline, clock)
          runTrials += trials - before
          return units
        },
      })
      const lend = (host: ModuleHost): ModuleHost =>
        new Proxy(host, {
          get: (target, key) => {
            if (key === 'defer') {
              return (lent: DeferredQueue, options: Parameters<NonNullable<ModuleHost['defer']>>[1]) =>
                target.defer!(lent.id === DEFERRED_QUEUE_ID.BLOW_DECISION ? watched(lent) : lent, options)
            }
            if (key === 'trialReach') return (...asked: Parameters<NonNullable<ModuleHost['trialReach']>>) => (trials++, target.trialReach!(...asked))
            return Reflect.get(target, key)
          },
        })
      expect(room.loadModule({ ...weapons, attach: (host: ModuleHost) => weapons.attach!(lend(host)) }).problems).toEqual([])
      room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
      room.setCameraMode(camera)
      room.look([0, 1.7, 5], [0, 1.7, -11])
      room.setTool('machete')
      for (let frame = 0; frame < HELD; frame++) room.update(DT)
      expect(pendingCalls, 'the budget asks the blow queue').toBeGreaterThan(HELD / 2)
      expect(runTrials, 'the decision and its reads ask the body in run').toBeGreaterThan(0)
      expect(duringPending, 'trials asked in pending').toBe(0)
    }, 60000)
  }
})
