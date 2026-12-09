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
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const DT = 1 / 60
/** Frames the aim is held before a blow: the decision is ready well before (about 30 ms of trials against the room's 8 ms budget a frame). */
const HELD = 60
/** A blow's first frame may cost this much (ms) once its decision was made ahead. */
const FIRST_FRAME_MS = 2

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Counts = { prepared: number; late: number; beginMs: number }

/** A room with the weapons module, a body looking down -z, and the module's blow counters. `deferred: false` lends the module no deferred queues: every blow is decided at the attack. */
const roomFor = (camera: 'first' | 'third', deferred: boolean): { room: TestRoom; counts: () => Counts } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: 'R' })
  rooms.push(room)
  const weapons = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  const loaded: TestableModule = deferred
    ? weapons
    : { ...weapons, attach: (host: ModuleHost) => weapons.attach!(new Proxy(host, { get: (target, key) => (key === 'defer' ? undefined : Reflect.get(target, key)) })) }
  expect(room.loadModule(loaded).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { cascade: false }), { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.7, -11])
  const metrics = weapons.metrics!('en')
  const read = (id: string): number => Number(metrics.find((metric) => metric.id === id)!.read())
  return { room, counts: () => ({ prepared: read('blows_prepared'), late: read('blows_decided_late'), beginMs: read('blow_begin_ms') }) }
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
        const ahead = roomFor(camera, true)
        const late = roomFor(camera, false)
        const blows: number[][] = [[], []]
        for (const [at, { room }] of [ahead, late].entries()) {
          room.setTool(id)
          expect(room.tool.setHands(hands)).toBe(hands)
          for (let blow = 0; blow < 3; blow++) {
            for (let frame = 0; frame < HELD; frame++) room.update(DT)
            room.use()
            blows[at]!.push(...drawnBlow(room, 50))
            if (at === 0) {
              const counts = ahead.counts()
              expect(counts.prepared, `blow ${blow + 1} was prepared`).toBe(blow + 1)
              expect(counts.beginMs, `blow ${blow + 1} started in ${counts.beginMs.toFixed(2)} ms`).toBeLessThan(FIRST_FRAME_MS)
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
