/**
 * A blow's tool motion carries the phases of the body clip it plays (`HostEvent` `motion`.`phases`): the strike, the impact and the recovery come from the clip's own events
 * (`clipPhases` of game-characters-people), and the second the body is back on its guard (`BlowPhases.end`) is the clip's end, never from a second copy in the weapon's data, so the
 * tool strikes on the body's beat.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { HostEvent } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, clipPhases, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

describe('a blow sends the phases of its body clip with the tool motion', () => {
  for (const family of MELEE_FAMILIES) {
    const id = family.weapons[0]!
    it(`${family.id} (${id})`, () => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const arms = createFirstPersonArms(THREE, { clips: FIRST_PERSON_CLIPS })
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
      rooms.push(room)
      expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
      const motions: Extract<HostEvent, { type: 'motion' }>[] = []
      room.loadModule({ id: 'probe', name: 'Probe', group: 'Probe', items: () => [], attach: (host) => host.on((event) => void (event.type === 'motion' && motions.push(event))) })
      room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
      room.setTool(id)
      for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
      room.use()
      expect(motions.length, 'one motion').toBe(1)
      // with the clip's own end, which the chained blows count from (`BlowPhases.end`)
      const clip = ATTACK_CLIPS.find((each) => each.id === family.blows[0]!.clip)!
      expect(motions[0]!.phases).toEqual({ ...clipPhases(clip.id), end: clip.duration })
    })
  }
})
