import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'
import { MELEE_FAMILIES, meleeFamilyOf } from '@adatechnology/game-weapons'
import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// In the third person the room seats a rigid tool on the hand that works it where the arm put that hand (`seat`): the whole tool turns about that grip by what the hand fell short of
// its asked turn. On a tool in two hands that turn swings the far end, and the shaft left the support arm's reach (a pickaxe's by 0.2 m, the left palm 3.4 cm off it). The blow asks the
// working grip only for turns the arm gives, so that turn stays as small as a tool turning in a closed fist may (melee-grip: "the tool turns loose in the fist", 12 degrees).
const SEAT_TURN_MAX = 12
const DEGREES = 180 / Math.PI
const TWO_HAND_BLOWS = MELEE_FAMILIES.filter((family) => family.id === 'two_hand_swing' || family.id === 'bat_swing').flatMap((family) => family.weapons)

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The largest turn (degrees) the room seats the tool by, on the working hand, through every blow of `id`, and the frame it was in. */
const worstSeat = (id: string, dominantHand: 'R' | 'L'): { turn: number; frame: string } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, dominantHand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  const avatar = toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS })
  // the first reach of a frame is asked the tool as the module placed it; what the arm gave the working hand there is what the room seats the tool on
  let asked: HandPose | null = null
  let seated = 0
  const reach = avatar.reach?.bind(avatar)
  const reached = avatar.reached?.bind(avatar)
  if (!reach || !reached) throw new Error('the body reaches no hands')
  let first = true
  avatar.reach = (targets: HandTargets | null, view?: Parameters<NonNullable<typeof avatar.reach>>[1]): void => {
    reach(targets, view)
    if (!first || !targets) return
    first = false
    asked = targets[dominantHand] ?? null
    const got = reached(dominantHand)
    if (asked && got) seated = new THREE.Quaternion(...got.quaternion).angleTo(new THREE.Quaternion(...asked.quaternion)) * DEGREES
  }
  room.setAvatar(avatar)
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  let worst = { turn: 0, frame: 'held' }
  const blows = Math.max(2, meleeFamilyOf(id)?.blows.length ?? 1)
  for (let blow = 0; blow < blows; blow++) {
    room.use()
    for (let i = 0; i < 50; i++) {
      first = true
      seated = 0
      room.update(1 / 60)
      if (seated > worst.turn) worst = { turn: seated, frame: `blow ${blow + 1}, frame ${i}` }
    }
  }
  return worst
}

describe('a tool in two hands swung in the third person: the blow asks the working grip only for turns the arm gives', () => {
  for (const dominantHand of ['R', 'L'] as const) {
    for (const id of TWO_HAND_BLOWS) {
      it(`${id}, ${dominantHand === 'R' ? 'right' : 'left'}-handed: the room seats the tool on the working hand by under ${SEAT_TURN_MAX} degrees on every frame`, () => {
        const worst = worstSeat(id, dominantHand)
        expect(worst.turn, `seated ${worst.turn.toFixed(1)} degrees (${worst.frame})`).toBeLessThan(SEAT_TURN_MAX)
      })
    }
  }
})
