/**
 * The room cases the strike guards measure (`strike-path-step`, `strike-hand-speed`): third person, one tool, one hand, one aim, every blow of its family in turn. Each blow is
 * pressed, and at the frame its joint track appears `take` reads what the guard measures. The rooms are the module's own, built and disposed here.
 */
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, clipPhases, phasesOfClip } from '@adatechnology/game-characters-people'
import type { ClipPhases } from '@adatechnology/game-characters-people'
import { ARM_STATE_SIZE } from '@adatechnology/game-characters'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES, meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../../src'
import { roomPhysics } from './room-physics'
import { arsenal, stubRenderer } from './reload-room'

/** Where the eye looks for each aim, from [0, 1.7, 5]. */
export const LOOK_AT = { level: [0, 1.7, -11], high: [0, 9, -11], low: [0, -6, -11] } as const
export type Look = keyof typeof LOOK_AT
export const LOOKS = Object.keys(LOOK_AT) as Look[]

/** Frames waited for the blow's track after the press. */
const WAIT = 10

/** The tools of the melee families the arsenal has. */
export const MELEE_TOOLS = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))

/** One blow as the room draws it, at the frame its track appeared (copied: the module writes the track in place). */
export interface BlowCase {
  readonly blow: string
  readonly phases: ClipPhases
  readonly count: number
  readonly times: Float64Array
  readonly states: Float64Array
}

/** Every blow of `id`'s family in turn, third person, `hand`-handed, aimed `look`; `take` is called with each blow at the frame its track appears. */
export const blowsOf = <T>(id: string, hand: 'R' | 'L', look: Look, take: (blow: BlowCase) => T): T[] => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  try {
    if (room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems.length > 0) throw new Error(`${id}: the module does not load`)
    room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
    room.setCameraMode('third')
    room.look([0, 1.7, 5], [...LOOK_AT[look]])
    room.setTool(id)
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    const def = arsenal.weapons.get(id)!
    // the next blow waits for the weapon's rate as well as for the end of this one
    const between = def.action.kind === 'melee' ? 60 / def.action.rpm : 0
    const out: T[] = []
    let seen = -1
    for (const attack of meleeFamilyOf(id)!.attacks) {
      const phases = clipPhases(attack.clip)!
      room.use()
      let waited = 0
      let result: T | null = null
      while (waited < WAIT && result === null) {
        room.update(1 / 60)
        waited++
        const track = room.handState().targets?.strike?.track
        if (!track || track.hand !== hand || track.id === seen) continue
        seen = track.id
        result = take({ blow: attack.id, phases, count: track.count, times: track.times.slice(0, track.count), states: track.states.slice(0, track.count * ARM_STATE_SIZE) })
      }
      if (result === null) throw new Error(`${id} ${attack.id}: no track within ${WAIT} frames of the press`)
      out.push(result)
      const after = Math.max(Math.round(attack.seconds * 60) + 6, Math.ceil(between * 60) + 1) - waited
      for (let frame = 0; frame < after; frame++) room.update(1 / 60)
    }
    return out
  } finally {
    room.dispose()
    document.body.replaceChildren()
  }
}
