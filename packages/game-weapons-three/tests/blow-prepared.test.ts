/**
 * Where a melee blow lands is decided before the attack (`StrikeBlow.prepare`): while the tool is held up and aimed, the decision runs as a deferred job in the host's budget, on the
 * inputs it reads then. The attack takes it as it is: the blow starts with no wait, and draws exactly what a blow decided at the attack draws. A changed input (the aim) leaves the
 * blow to be decided at the attack, and those blows are counted so they can't become the common path.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { ModuleHost, TestableModule } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DT = 1 / 60
/** Frames the aim is held before a blow: the decision is ready well before (about 30 ms of trials against the room's 8 ms budget a frame). */
const HELD = 60
/** Trials a deferred unit of the "three blows" room runs per frame (`splitEvery`): the room's progress counts trials, not the machine's milliseconds. */
const PREPARED_TRIALS = 1000

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The blow counters, and the body trials (`ModuleHost.trialReach`) the module asked so far: the work a decision does, counted whatever the machine's speed. */
type Counts = { prepared: number; late: number; trials: number }

/**
 * The module's deferred queues with each unit's frame time spent after `trials` clock reads: a prepared decision stopped at that point of its trials, whatever the machine's speed.
 */
const splitEvery = (host: ModuleHost, trials: number): ModuleHost['defer'] =>
  (queue, options) =>
    host.defer!({ ...queue, run: (deadline) => {
      let read = 0
      return queue.run(deadline, () => (read++ < trials ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY))
    } }, options)

/**
 * A room with the weapons module, a body looking down -z, and the module's blow counters. `deferred: false` lends the module no deferred queues: every blow is decided at the attack;
 * a number, queues whose units stop after that many trials (`splitEvery`).
 */
const roomFor = (camera: 'first' | 'third', deferred: boolean | number): { room: TestRoom; counts: () => Counts } => {
  let trials = 0
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: 'R' })
  rooms.push(room)
  const weapons = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  const loaded: TestableModule = deferred === true
    ? weapons
    : {
        ...weapons,
        attach: (host: ModuleHost) =>
          weapons.attach!(new Proxy(host, { get: (target, key) => {
            if (key === 'defer') return deferred === false ? undefined : splitEvery(target, deferred)
            if (key === 'trialReach' && target.trialReach) {
              return (...args: Parameters<NonNullable<ModuleHost['trialReach']>>) => {
                trials++
                return target.trialReach!(...args)
              }
            }
            return Reflect.get(target, key)
          } })),
      }
  expect(room.loadModule(loaded).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.7, -11])
  const metrics = weapons.metrics!('en')
  const read = (id: string): number => Number(metrics.find((metric) => metric.id === id)!.read())
  return { room, counts: () => ({ prepared: read('blows_prepared'), late: read('blows_decided_late'), trials }) }
}

/** The tool as drawn, frame after frame of a blow: the world matrix of every node of the hand group it hangs in. */
const drawnBlow = (room: TestRoom, frames: number): number[] => {
  const out: number[] = []
  for (let frame = 0; frame < frames; frame++) {
    room.update(DT)
    room.scene.traverse((node) => {
      if (node.name === 'weapon-in-hand' && node.visible) out.push(...node.matrixWorld.elements)
    })
  }
  return out
}

describe('a blow decided before the attack', () => {
  for (const camera of ['third', 'first'] as const) {
    for (const [id, hands] of [['axe', 2], ['machete', 1], ['knife', 1]] as const) {
      it(`${camera} person, ${id} in ${hands} hand${hands === 2 ? 's' : ''}: three blows on a held aim start at once, as the ones decided at the attack`, () => {
        // the prepared decision cut by trials, not by the frame's time: on a loaded machine the time-cut queue lagged and the third blow was not prepared within `HELD`
        // frames (a unit spends up to about 1300 trials, so 1000 finishes one in two frames, whatever the machine's speed)
        const ahead = roomFor(camera, PREPARED_TRIALS)
        const late = roomFor(camera, false)
        const blows: number[][] = [[], []]
        for (const [at, { room }] of [ahead, late].entries()) {
          room.setTool(id)
          expect(room.tool.setHands(hands)).toBe(hands)
          for (let blow = 0; blow < 3; blow++) {
            const { counts } = [ahead, late][at]!
            for (let frame = 0; frame < HELD - 1; frame++) room.update(DT)
            // the trials of the aim's last held frame (the hold's own, the decision long made), then the blow's first frame: a prepared blow asks no more at the click,
            // one decided at the attack asks its whole decision there (counted in trials, not in the frame's milliseconds, which a loaded machine stretches)
            const beforeHeld = counts().trials
            room.update(DT)
            const heldTrials = counts().trials - beforeHeld
            room.use()
            blows[at]!.push(...drawnBlow(room, 1))
            const clickTrials = counts().trials - beforeHeld - heldTrials
            blows[at]!.push(...drawnBlow(room, 49))
            if (at === 0) {
              expect(counts().prepared, `blow ${blow + 1} was prepared`).toBe(blow + 1)
              expect(clickTrials, `blow ${blow + 1} asked ${clickTrials} trials at the click, a held frame ${heldTrials}`).toBeLessThanOrEqual(heldTrials)
            } else {
              expect(clickTrials, `blow ${blow + 1} decided at the click`).toBeGreaterThan(heldTrials)
            }
          }
        }
        // the fallbacks: none with the queue, every blow without it
        expect(ahead.counts().late).toBe(0)
        expect(late.counts()).toMatchObject({ prepared: 0, late: 3 })
        expect(blows[0]!.length).toBeGreaterThan(0)
        expect(blows[0]).toEqual(blows[1])
      }, 120000)
    }
    // a unit stopped inside a sample's trial left that sample's elbow seed on the trial, and the next decision started its unseeded trials from it: the grown body's police baton
    // went 77 mm into the hip in one run and not in the next, as the frame's time fell (specs/golpe-na-mira-design.md §12.15)
    it(`${camera} person: blows drawn the same wherever the frame's time stops the prepared decision`, () => {
      const drawn = (deferred: boolean | number): number[] => {
        const { room } = roomFor(camera, deferred)
        room.look([0, 1.7, 5], [0, 1.6, -11])
        room.setTool('police_baton')
        const out: number[] = []
        for (let frame = 0; frame < HELD; frame++) room.update(DT)
        // the second blow right after the first: decided at the attack, after units of its prepared decision stopped part-way
        for (let blow = 0; blow < 2; blow++) {
          room.use()
          out.push(...drawnBlow(room, 50))
        }
        rooms.splice(rooms.indexOf(room), 1)
        room.dispose()
        return out
      }
      const late = drawn(false)
      expect(late.length).toBeGreaterThan(0)
      // the same blows: what a decision made over a few frames replays of its trials is rounded apart from one made at once by 1e-15 (the leaked seed moved the baton by 1.7 m)
      for (const trials of [20, 63, 130]) {
        const split = drawn(trials)
        expect(split.length).toBe(late.length)
        const apart = split.reduce((most, value, at) => Math.max(most, Math.abs(value - late[at]!)), 0)
        expect(apart, `units stopped after ${trials} trials draw the blows ${apart} apart`).toBeLessThan(1e-9)
      }
    }, 240000)
    it(`${camera} person: an aim moved after the decision was made leaves the blow to the attack`, () => {
      const { room, counts } = roomFor(camera, true)
      room.setTool('axe')
      for (let frame = 0; frame < HELD; frame++) room.update(DT)
      // the eye turned in the frame of the attack: the decision made for the old aim is not the blow's
      room.look([0, 1.7, 5], [1, 1.6, -11])
      room.use()
      room.update(DT)
      expect(counts()).toMatchObject({ prepared: 0, late: 1 })
    }, 60000)
  }
})
