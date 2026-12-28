import * as THREE from 'three'
import { expect, it } from 'vitest'

import { openView, press, range, shakes, step } from './helpers/view-shake'

/**
 * The owner: the camera never shakes on bumping into people, walking or throwing a blow; it moves only where that is pertinent (falling, a strong blow taken). The first-person view of the room frame by
 * frame at 60 fps, the mouse not touched.
 */
/** Radians of look a bump or an own blow may not move at all. */
const STILL = 1e-4
/** No part of the own body comes nearer the lens than this in the view, metres: the near plane cuts at 5 cm. */
const CLEAR = 0.055

it('a bump into a body standing, walking, running or crouched, does not shake the view', async () => {
  const { room, play, frames, bodyOf, rested, record, unscript, turned } = await openView()
  const crouch = (): void => {
    press('keydown', 'KeyC')
    frames(2)
    press('keyup', 'KeyC')
  }
  for (const { running, crouched } of [{ running: false, crouched: false }, { running: true, crouched: false }, { running: false, crouched: true }]) {
    rested('tall_m')
    const body = bodyOf('tall_m')
    room.look([body.x + Math.sin(body.yaw) * 2.5, 1.6, body.z + Math.cos(body.yaw) * 2.5], [body.x, 1.6, body.z])
    frames(120)
    unscript()
    frames(10)
    if (crouched) {
      crouch()
      frames(90)
    }
    const before = play.roomBumps.length
    if (running) press('keydown', 'ShiftLeft')
    press('keydown', 'KeyW')
    for (let i = 0; i < 300 && play.roomBumps.length === before; i++) frames(1)
    expect(play.roomBumps.length).toBeGreaterThan(before)
    // from the contact on; the key let go half a second later (a run would go on into the next body)
    const seen = record(60, { each: (i) => {
      if (i !== 30) return
      press('keyup', 'KeyW')
      press('keyup', 'ShiftLeft')
    } })
    expect(turned(seen)).toBeLessThan(STILL)
    expect([shakes(seen.side), shakes(seen.y), shakes(seen.ahead)]).toEqual([0, 0, 0])
    // (along the look a run stopped short by the body goes on over the feet: 4 cm a frame, as it ran)
    for (const axis of [seen.side, seen.y]) expect(step(axis)).toBeLessThan(0.025)
    // the walk's twist took the view 10 cm to the side
    expect(range(seen.side)).toBeLessThan(0.04)
    console.log(`view shake: bump${running ? ' running' : ''}${crouched ? ' crouched' : ''}: range ${[seen.side, seen.y, seen.ahead].map((axis) => (range(axis) * 100).toFixed(1)).join(', ')} cm`)
    if (crouched) crouch()
    frames(900, () => play.playerDown === null && play.playerStumble === null)
  }
}, 300000)

it('an own punch, kick or shove does not shake the view, nor brings the own body into it', async () => {
  const { play, frames, stand, avatar, record, turned } = await openView()
  // the most the view goes in a frame, metres: the head itself goes 35 cm in a front kick and 40 in a sweep (up to 15 a frame), and draws the view after it no faster than 3 m/s
  // `lag`: the farthest the view is from the eyes of the head, held (the documented 10 cm, with the soft limit; a head that jumps goes past it for a moment, `VIEW_DRAWN`, the uppercut's most)
  const blows: readonly (readonly [string, number, number, () => boolean, number])[] = [
    ...(['jab', 'punch_right', 'hook', 'uppercut'] as const).map((id) => [id, 1.6, 0.025, () => play.act(id), id === 'uppercut' ? 0.135 : 0.11] as const),
    ['front kick', 2, 0.055, () => play.kick('front'), 0.11],
    ['shove', 2, 0.025, () => play.shove(), 0.11],
    ['sweep', 1.3, 0.055, () => play.kick('sweep'), 0.18],
  ]
  for (const [name, at, most, thrown, lag] of blows) {
    stand(at)
    expect(thrown(), name).toBe(true)
    const seen = record(90, { own: true })
    console.log(`view shake: ${name}: steps ${[seen.side, seen.y, seen.ahead].map((axis) => (step(axis) * 100).toFixed(1)).join(', ')} cm, own body nearest ${(seen.near * 100).toFixed(1)} cm, view off the head ${(seen.off * 100).toFixed(1)} cm`)
    expect(turned(seen), name).toBeLessThan(STILL)
    expect([shakes(seen.side), shakes(seen.y)], name).toEqual([0, 0])
    // (the sweep's head goes 15 cm ahead and back with the body: that one swing is all)
    console.log(`view shake: ${name}: fore-aft shakes ${shakes(seen.ahead)}`)
    if (name === 'sweep') expect(shakes(seen.ahead), name).toBeLessThanOrEqual(1)
    else expect(shakes(seen.ahead), name).toBe(0)
    // held, and no farther behind the head than that
    expect(seen.off, name).toBeGreaterThan(0.09)
    expect(seen.off, name).toBeLessThan(lag)
    for (const axis of [seen.side, seen.y, seen.ahead]) expect(step(axis), name).toBeLessThan(most)
    expect(seen.near, name).toBeGreaterThan(CLEAR)
    // the blow over, the view is the head's again (two seconds after the sweep who was swept strikes back, and the lens goes back from the fist)
    frames(name === 'sweep' ? 60 : 120)
    expect(avatar().viewEye().distanceTo(avatar().eye()), name).toBeLessThan(0.05)
  }
}, 300000)

it('at 30 frames a second an own cross does not shake the view either', async () => {
  const { play, stand, record } = await openView()
  stand(1.6)
  expect(play.act('punch_right')).toBe(true)
  const seen = record(45, { dt: 1 / 30 })
  for (const axis of [seen.side, seen.y, seen.ahead]) expect(step(axis)).toBeLessThan(0.035)
}, 300000)

it('a strong blow taken and a fall do move the view', async () => {
  const { play, stand, record, turned } = await openView()
  stand(0.65)
  expect(play.blowFrom('tall_m', 'uppercut')).toBe(true)
  const blow = record(100)
  expect(turned(blow)).toBeGreaterThan(THREE.MathUtils.degToRad(2))
  expect(Math.max(range(blow.side), range(blow.y), range(blow.ahead))).toBeGreaterThan(0.05)
  stand(2)
  expect(play.fallPlayer({ cause: 'shove', direction: [0, -1], energy: 1 })).toBe(true)
  const fall = record(150)
  expect(turned(fall)).toBeGreaterThan(THREE.MathUtils.degToRad(10))
  expect(range(fall.y)).toBeGreaterThan(0.5)
}, 300000)
