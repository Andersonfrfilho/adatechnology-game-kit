import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * A punch thrown at a body on the floor that is on its feet by the contact lands as a punch at a body standing (a reaction, and a fall when it knocks it out; nothing kept for the next fall).
 */
const ID = 'average_f'
/** Frames after the body is nearly standing that the punch is pressed, so it is up before the contact. */
const PRESSED_AFTER = 46

/** A body knocked out on the floor. */
const knockedDown = async () => {
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 0.5 }
  })
  const bench = await openPunchBench()
  const { play, room, frames, rested, standAt, placeOf, punch } = bench
  expect(play.cast(ID, 'untrained')).toBe(true)
  rested(ID)
  standAt(ID, 0.65, placeOf(ID, 'head'))
  frames(2)
  play.fightVitals(ID)!.state.health = 1
  punch(ID, 'punch_right')
  for (let i = 0; i < 600 && play.npcOf(ID)!.kick.down === null; i++) {
    frames(1)
    if (play.npcOf(ID)!.kick.down === null) await play.ready()
  }
  expect(play.npcOf(ID)!.kick.down).not.toBeNull()
  kept.mockRestore()
  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${ID}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  return { ...bench, node }
}

describe('a punch at a body that was on the floor', () => {
  it.each([['awake', false], ['knocked out by it', true]] as const)('on its feet by the contact, %s: it lands as on a body standing', async (_, fells) => {
    const { play, room, frames, avatar, node, bodyOf } = await knockedDown()
    // the last of the getting up: the punch is pressed at a body still down, which is up before the fist arrives
    frames(1200, () => play.npcOf(ID)!.kick.down === 'rise' && node('pelvis').y > 0.84)
    frames(PRESSED_AFTER)
    expect(play.npcOf(ID)!.kick.down).toBe('rise')
    const vitals = play.fightVitals(ID)!
    vitals.reset()
    const at = node('kneeL').add(node('kneeR')).divideScalar(2)
    const way = bodyOf(ID).yaw
    room.look([at.x + Math.sin(way) * 0.55, 1.6, at.z + Math.cos(way) * 0.55], [at.x, at.y, at.z])
    frames(1)
    const { contacts, hits } = play.fight
    expect(play.act('punch_right')).toBe(true)
    expect(play.fight.punch).not.toBeNull()
    let fresh = 0
    frames(120, () => {
      if (play.fight.contacts > contacts) return true
      // (a body down gets its health back while the punch flies)
      if (fells) vitals.state.health = 1
      fresh = vitals.state.health
      return false
    })
    expect(avatar().fight.strike).not.toBeNull()
    expect(play.npcOf(ID)!.kick.down).toBeNull()
    expect(play.fight.hits).toBeGreaterThan(hits)
    expect(vitals.state.health).toBeLessThan(fresh)
    expect(play.npcOf(ID)!.kick.groundKicked).toBeNull()
    if (!fells) return
    frames(120, () => play.npcOf(ID)!.kick.down !== null)
    expect(play.npcOf(ID)!.kick.down).not.toBeNull()
  }, 600000)
})
