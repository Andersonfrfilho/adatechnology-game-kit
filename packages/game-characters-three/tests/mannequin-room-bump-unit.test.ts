import { describe, expect, it } from 'vitest'

import { createRoomBumper } from '../src/test-area/mannequin-room-bump'
import type { RoomBumpBody, RoomBumpPlayer } from '../src/test-area/mannequin-room-bump'

/**
 * The room's bump reader alone (`mannequin-room-bump.ts`, no room): a run into a body bumps once; a body busy (its stumble) keeps the time of its last touch, so the same contact after it is no new
 * bump within the cooldown; a body left out (down, gone) is forgotten; no player, no bump; a jump of the player's place is no speed.
 */

const DT = 1 / 60
const SEPARATION = 0.5
const player = (x: number): RoomBumpPlayer => ({ x, z: 0, yaw: Math.PI / 2, mass: 75, attentive: true })
const body = (bumpable = true): RoomBumpBody => ({ id: 'b', x: 0, z: 0, yaw: 0, mass: 75, attentive: true, bumpable })

/** The player coming from x = `from` toward the body at 3 m/s until it stands at the separation, the body as `who` says each frame; the bumps. */
const approach = (bumper: ReturnType<typeof createRoomBumper>, from: number, who: (frame: number) => RoomBumpBody[], frames = 80) => {
  const made = []
  for (let i = 0; i < frames; i++) {
    const x = Math.min(-from + 3 * DT * i, -SEPARATION)
    made.push(...bumper.step(DT, player(x), who(i)))
  }
  return made
}

describe('the room bump reader', () => {
  it('a run into a body bumps once with the speed it arrived with', () => {
    const bumper = createRoomBumper(SEPARATION)
    const made = approach(bumper, 2, () => [body()])
    expect(made.length).toBe(1)
    expect(made[0]!.bump.closing).toBeGreaterThan(2.5)
  })
  it('a busy body keeps its last touch: the same contact after its stumble is no new bump within the cooldown; one left out is forgotten', () => {
    const bumper = createRoomBumper(SEPARATION)
    // bumped, then busy (stumbling) while still touching
    expect(approach(bumper, 2, (i) => [body(i < 50)]).length).toBe(1)
    // the player steps back a little (out of the release gap) and into it again 0.5 s later, the body free again
    for (let i = 0; i < 10; i++) bumper.step(DT, player(-0.75), [body(false)])
    expect(approach(bumper, 0.75, () => [body()], 30).length).toBe(0)
    // a body left out a frame (down, gone) is forgotten: the next touch is a new one
    const fresh = createRoomBumper(SEPARATION)
    expect(approach(fresh, 2, () => [body()]).length).toBe(1)
    for (let i = 0; i < 10; i++) fresh.step(DT, player(-0.75), [])
    expect(approach(fresh, 0.75, () => [body()], 30).length).toBe(1)
  })
  it('no player (held in a seat or a vehicle), no bump', () => {
    const bumper = createRoomBumper(SEPARATION)
    let made = 0
    for (let i = 0; i < 80; i++) made += bumper.step(DT, null, [body()]).length
    expect(made).toBe(0)
  })
  it('a jump of the player\'s place into contact is no speed: the touch has no closing', () => {
    const bumper = createRoomBumper(SEPARATION)
    for (let i = 0; i < 10; i++) bumper.step(DT, player(-3), [body()])
    const made = bumper.step(DT, player(-SEPARATION), [body()])
    expect(made.length).toBe(1)
    expect(made[0]!.bump.closing).toBe(0)
    expect(made[0]!.bump.a.outcome.kind).toBe('none')
    expect(made[0]!.bump.b.outcome.kind).toBe('none')
  })
})
