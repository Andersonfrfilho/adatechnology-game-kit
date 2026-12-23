import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * What a blow leaves behind when something else takes the body: the player's fall keeps nothing of the punch on its way, and the hips a body pulled back from the player's head come home by time (not held, then let go in one frame) when the bout or a staged action takes it.
 */
let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

/** The most the pelvis moves in the body's own frame in a frame after something else took it, metres: the hips come home at 0.5 m/s, under 1 cm a frame. */
const HIPS_STEP = 0.02

describe('the hips pulled back from the player by a fold', () => {
  it.each([['action', 'tall_m', 'punch_right'], ['bout', 'average_f', 'uppercut']] as const)('come home without a jump when the %s takes the body', async (taker, id, strike) => {
    const { play, room, frames, placeOf, standAt, rested } = bench
    expect(play.cast(id, 'untrained')).toBe(true)
    rested(id)
    // near enough that the hips go back by all they may (19 cm)
    standAt(id, 0.35, placeOf(id, 'stomach'))
    frames(4)
    const root = room.scene.getObjectByName(`play-${id}`)!
    /** The pelvis as drawn, in the body's own frame (the bout draws the body with poses of its own). */
    const hips = (): THREE.Vector3 => {
      root.updateMatrixWorld(true)
      return root.worldToLocal(root.getObjectByName('pelvis')!.getWorldPosition(new THREE.Vector3()))
    }
    const { contacts } = play.fight
    expect(play.act(strike)).toBe(true)
    frames(120, () => play.fight.contacts > contacts)
    frames(12)
    // the fold has the hips well behind their place
    // the fold has the hips well behind their place
    expect(hips().z).toBeLessThan(-0.15)
    const from = hips()
    if (taker === 'bout') expect(play.toggleBout()).toBe(true)
    else {
      expect(play.act('handshake')).toBe(true)
      // the action's staging is solved off the frame
      for (let i = 0; i < 2000 && play.action === null; i++) await new Promise((resolve) => setTimeout(resolve, 2))
      expect(play.action).not.toBeNull()
    }
    frames(1)
    // what the fold itself drops is let go at once; what the hips gave for the head is still there
    let last = hips()
    const after = last.z
    let step = 0
    for (let i = 0; i < 60; i++) {
      frames(1)
      const now = hips()
      // along the floor: the height changes as the fold itself is let go
      step = Math.max(step, Math.hypot(now.x - last.x, now.z - last.z))
      last = now
    }
    console.log(`hips as the ${taker} takes the body: z ${(from.z * 100).toFixed(1)} then ${(after * 100).toFixed(1)} cm, then at most ${(step * 100).toFixed(1)} cm a frame`)
    if (taker === 'bout') play.toggleBout()
    expect(after).toBeLessThan(-0.12)
    expect(step).toBeLessThan(HIPS_STEP)
  }, 600000)
})

// last: it takes the avatar's listeners from the play mode
describe('a punch on its way when the player falls', () => {
  it('is not drawn when the player is up, and leaves the arm no short blow', () => {
    const { play, frames, avatar, placeOf, standAt, rested } = bench
    expect(play.cast('average_f', 'untrained')).toBe(true)
    rested('average_f')
    standAt('average_f', 0.4, placeOf('average_f', 'head'))
    frames(4)
    const me = avatar()
    const lie = pure.ground.groundAnimationsOf(me.skeleton)[0]!
    let drawn = 0
    let reached = 0
    me.onStrikeDrawn(() => drawn++)
    me.onStrikeContact(() => reached++)
    expect(play.act('punch_right')).toBe(true)
    frames(6)
    // too near: it is thrown short
    expect(me.strikeRoom).toBeLessThan(1)
    expect(reached).toBe(0)
    me.setDown(() => ({ animation: lie, t: 0, lids: 0 }))
    frames(60)
    expect(reached).toBe(1)
    expect(me.strikeRoom).toBe(1)
    me.setDown(null)
    frames(30)
    expect(drawn).toBe(0)
  }, 600000)
})
