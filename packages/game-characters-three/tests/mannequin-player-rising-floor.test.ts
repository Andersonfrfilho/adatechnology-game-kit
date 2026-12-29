import { expect, it } from 'vitest'

import { KICK, SHOVE, openPlayerRising } from './helpers/player-rising'

/** What the player on the floor is owed when it is struck there: an answer to every blow that gets to it, and always a way back to its feet. */

/** Frames in a second. */
const FPS = 60
/** The longest the player stays down with a body at it all the time, seconds: its fall and its rise twice over (the tired rise takes 9). */
const LONGEST_DOWN = 20

it('struck and shoved without a rest for 30 s, the player goes back down once a fall and then gets up', async () => {
  const { play, room, id, avatar, reset, throwIt, up, fell, bodyOf } = await openPlayerRising('first')
  expect(play.cast(id, 'fighter')).toBe(true)
  reset()
  await fell()
  let [down, longest, relapses, stood, standing, before] = [0, 0, 0, 0, 0, false]
  for (let i = 0; i < 30 * FPS; i++) {
    // it never tires nor is knocked out: a knockout is a fall of its own
    reset()
    avatar().guard(true)
    throwIt([KICK, SHOVE, 'jab'][i % 3]!)
    if (i % 10 === 0) {
      // it follows the player
      const { x, z, yaw } = bodyOf(id)
      const [px, , pz] = room.playerPosition
      room.viewControl.moveBy((x + Math.sin(yaw) * 0.7 - px) * 0.2, (z + Math.cos(yaw) * 0.7 - pz) * 0.2)
    }
    room.update(1 / FPS)
    const { again } = play.playerStruck
    if (again && !before) relapses++
    before = again
    if (up()) {
      stood++
      down = 0
      // half a second on its feet and it is felled again
      if (++standing > FPS / 2) play.fallPlayer({ cause: 'shove', direction: [0, -1], energy: 0.7 })
    } else {
      standing = 0
      longest = Math.max(longest, ++down)
    }
  }
  console.log(`player rising: 30 s of blows: ${relapses} times back down, longest down ${(longest / FPS).toFixed(1)} s, on its feet ${(stood / FPS).toFixed(1)} s, ${JSON.stringify(play.shoves)}`)
  expect(relapses).toBeGreaterThan(1)
  expect(longest).toBeLessThan(LONGEST_DOWN * FPS)
  expect(stood).toBeGreaterThan(0)
}, 600_000)

it('a kick that gets to the player lying is felt there, and it gets up all the same', async () => {
  const { play, frames, vitals, reset, throwIt, up, placeIt, at } = await openPlayerRising('third')
  reset()
  for (let i = 0; i < 60 && !play.fallPlayer({ cause: 'shove', direction: [0, -1], energy: 0.7 }); i++) frames(10)
  frames(600, () => play.playerDown === 'lie')
  placeIt('thoracic', 0.75, at('thoracic').multiplyScalar(0))
  frames(1)
  const { health } = vitals().state
  expect(throwIt(KICK)).toBe(true)
  let region = ''
  let phase = ''
  frames(60, () => {
    region ||= play.playerStruck.region ?? ''
    if (region) phase ||= `${play.playerDown}`
    return region !== ''
  })
  console.log(`player rising: kicked lying: ${JSON.stringify(play.npcOf('average_f')!.kick.last)}, ${phase}, ${region}, lost ${(health - vitals().state.health).toFixed(1)}`)
  expect(region).toBe('ribs')
  expect(vitals().state.health).toBeLessThan(health)
  frames(1800, up)
  expect(up()).toBe(true)
}, 600_000)

it('knocked out as it gets up, the player goes back down, lies out and wakes on its feet', async () => {
  const { play, frames, hips, vitals, reset, throwIt, up, fell, placeIt, at } = await openPlayerRising('first')
  reset()
  await fell()
  frames(30)
  placeIt('thoracic', 0.75, at('thoracic').multiplyScalar(0))
  frames(1)
  vitals().state.health = 1
  expect(throwIt(KICK)).toBe(true)
  frames(60, () => vitals().state.knockedOut)
  expect(vitals().state.knockedOut).toBe(true)
  frames(2)
  expect(play.playerDown).not.toBe('rise')
  let lay = 0
  frames(3000, () => (lay += play.playerDown === 'lie' ? 1 : 0, up()))
  console.log(`player rising: knocked out: lay ${(lay / FPS).toFixed(1)} s, hips ${(hips() * 100).toFixed(0)}%`)
  expect(up()).toBe(true)
  expect(lay).toBeGreaterThan(3 * FPS)
  expect(vitals().state.knockedOut).toBe(false)
}, 600_000)

it('getting up by its own keys (C) it takes a kick as in any rise', async () => {
  const { play, frames, watch, vitals, reset, throwIt, up, placeIt, at } = await openPlayerRising('first')
  reset()
  const press = (seconds: number): boolean => play.pressC(seconds)
  frames(1200, () => play.prone?.ready === true)
  press(100)
  frames(6)
  press(100.1)
  frames(600, () => play.prone?.state === 'prone')
  expect(play.prone?.state).toBe('prone')
  press(200)
  frames(60, () => play.prone?.state === 'rising')
  expect(play.prone?.state).toBe('rising')
  placeIt('thoracic', 0.75, at('thoracic').multiplyScalar(0))
  frames(1)
  const { health } = vitals().state
  expect(throwIt(KICK)).toBe(true)
  let answered = ''
  const steps = watch(60, () => {
    answered ||= play.playerStruck.again ? 'again' : (play.playerStruck.region ?? '')
    return answered !== ''
  })
  const after = watch(1800, () => up() && play.prone?.state === 'up')
  console.log(`player rising: by its keys: ${JSON.stringify(play.npcOf('average_f')!.kick.last)}, ${answered}, joint ${(Math.max(steps.joint, after.joint) * 1000).toFixed(0)} mm (${after.at}), eye ${(after.eye * 1000).toFixed(0)} mm, view ${after.view.toFixed(1)} deg`)
  expect(answered).toBe('again')
  expect(vitals().state.health).toBeLessThan(health)
  expect(play.prone?.state).toBe('up')
  expect(after.joint).toBeLessThan(0.16)
  expect(after.view).toBeLessThan(8)
}, 600_000)
