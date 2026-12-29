import { afterEach, expect, it } from 'vitest'

import type { skeleton as pure } from '@adatechnology/game-characters'

import { openView, shakes, step } from './helpers/view-shake'

/**
 * The owner: the camera does not shake at the player's own blow, looking down at who it hits too. Close as in play (0.5 to 0.6 m) the look at a chest is 35 to 45 degrees down, and the view went with the head
 * from there on: 4 to 12 swings of over half a centimetre in a blow, where the same blow looking level has none. (`mannequin-view-shake.test.ts` is from 1.6 m.)
 */
type View = Awaited<ReturnType<typeof openView>>

/** No part of the own body comes nearer the lens than this in the view, metres: the near plane cuts at 5 cm. */
const CLEAR = 0.055
/** The most the view goes in a frame, metres: the lens itself goes back from the hands of who is hit at 2 cm (`LENS_ROOM.in`); the head of a front kick, and the view after it, at up to 3 m/s. */
const MOST = 0.03
const KICK_MOST = 0.055
/** How many times the bench waits for the clips of another body of the player's own, solved off the frame. */
const SOLVES = 60

const BLOWS: Readonly<Record<string, (view: View) => boolean>> = {
  jab: ({ play }) => play.act('jab'),
  cross: ({ play }) => play.act('punch_right'),
  'front kick': ({ play }) => play.kick('front'),
  shove: ({ play }) => play.shove(),
}

let failed: string[] = []
afterEach(() => void (failed = []))

/** Throws `blow` at `region` of the old man from `at` metres, his eyes the player's own, and reads the view of it. */
const thrown = (view: View, blow: string, at: number, region: pure.AimRegion, dt = 1 / 60) => {
  const { room, frames, avatar, bodyOf, placeOf, rested, standAt, record } = view
  rested('elder_m')
  standAt('elder_m', at, placeOf('elder_m', region), 0, avatar().eye().y)
  frames(20)
  // a hair back from him: the view is the body's own eyes, as in play (a hair to the side is not made, so near)
  const { yaw } = bodyOf('elder_m')
  room.viewControl.moveBy!(Math.sin(yaw) * 1e-3, Math.cos(yaw) * 1e-3)
  frames(40)
  const pitch = room.camera.rotation.clone().reorder('YXZ').x
  expect(BLOWS[blow]!(view), blow).toBe(true)
  let deep = 0
  const seen = record(Math.round(1.5 / dt), { dt, own: true, each: () => void (deep = Math.max(deep, avatar().stooped)) })
  const swings = [seen.side, seen.y, seen.ahead].map((axis) => shakes(axis, { dt }))
  const most = Math.max(step(seen.side), step(seen.y), step(seen.ahead))
  const what = `${blow} at the ${region} from ${at} m at ${Math.round(1 / dt)} Hz`
  console.log(`view shake close: ${what}: look ${pitch.toFixed(2)}, swings ${swings.join('/')}, most ${(most * 100).toFixed(1)} cm a frame, own body nearest ${(seen.near * 100).toFixed(1)} cm, stoop ${deep.toFixed(2)}`)
  if (seen.near < CLEAR) failed.push(`${what}: own body at ${seen.near}`)
  // (the same speed in a slow frame goes farther in it)
  if (most > (blow === 'front kick' ? KICK_MOST : MOST) * Math.max(1, dt * 60)) failed.push(`${what}: ${most} in a frame`)
  return { swings, deep, pitch, seen, what }
}
const swung = ({ swings, what }: ReturnType<typeof thrown>): void => {
  if (Math.max(...swings) > 1) failed.push(`${what}: swings ${swings.join('/')}`)
}

it.each(['jab', 'cross', 'shove'])('a %s at a body close by does not shake the view, looking down at its chest, belly or thigh', async (blow) => {
  const view = await openView()
  for (const region of ['chest', 'stomach', 'thighL'] as const) {
    const blowSeen = thrown(view, blow, 0.6, region)
    expect(blowSeen.pitch).toBeLessThan(-0.5)
    swung(blowSeen)
  }
  if (blow === 'cross') swung(thrown(view, blow, 0.5, 'chest'))
  expect(failed).toEqual([])
}, 300000)

it.each([30, 144])('nor does a cross looking down at %i frames a second', async (rate) => {
  const view = await openView()
  for (const region of ['chest', 'thighL'] as const) swung(thrown(view, 'cross', 0.6, region, 1 / rate))
  expect(failed).toEqual([])
}, 300000)

it('nor does a front kick, and from closer yet it does not bring the own chest to the lens', async () => {
  const view = await openView()
  for (const region of ['chest', 'stomach', 'thighL'] as const) swung(thrown(view, 'front kick', 0.9, region))
  // so near the head goes 30 cm aside and 12 ahead and back, and the lens back from his hands: the view goes along the look with both, not up nor aside more than once
  for (const region of ['chest', 'thighL'] as const) {
    const { swings, what } = thrown(view, 'front kick', 0.6, region)
    if (Math.max(swings[0]!, swings[1]!) > 1) failed.push(`${what}: swings ${swings.join('/')}`)
  }
  expect(failed).toEqual([])
}, 300000)

it('a body that goes down for its blow takes the view down with it in one way, without the swings of the head', async () => {
  const view = await openView()
  const { deep, seen, ...blow } = thrown(view, 'cross', 0.6, 'shinL')
  expect(deep).toBeGreaterThan(0.2)
  expect(seen.y[0]! - Math.min(...seen.y)).toBeGreaterThan(0.15)
  swung({ deep, seen, ...blow })
  expect(failed).toEqual([])
}, 300000)

it.each(['average_f', 'elder_m'])('the same from the eyes of another body (%s)', async (own) => {
  const view = await openView()
  view.play.setBody(own)
  for (let i = 0; i < SOLVES; i++) {
    view.frames(3)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  for (const blow of ['cross', 'shove']) swung(thrown(view, blow, 0.6, 'stomach'))
  thrown(view, 'front kick', 0.6, 'chest')
  expect(failed).toEqual([])
}, 300000)

it('a front kick cut by a sweep, looking down, does not throw the view on with the head, which jumps there', async () => {
  const view = await openView()
  const { room, frames, avatar, placeOf, rested, standAt, unscript, record, play } = view
  rested('elder_m')
  standAt('elder_m', 0.9, placeOf('elder_m', 'thighL'), 0, avatar().eye().y)
  frames(20)
  unscript()
  frames(40)
  expect(room.camera.rotation.clone().reorder('YXZ').x).toBeLessThan(-0.5)
  expect(play.kick('front')).toBe(true)
  record(18)
  const eye = avatar().eye().clone()
  expect(play.kick('sweep')).toBe(true)
  let jump = 0
  // (the sweep itself takes the head, and the view on it, at up to 4 m/s later on)
  const seen = record(6, { each: () => {
    jump = Math.max(jump, avatar().eye().distanceTo(eye))
    eye.copy(avatar().eye())
  } })
  const most = step(seen.ahead)
  console.log(`view shake close: front kick cut by a sweep: the head ${(jump * 100).toFixed(1)} cm in a frame, the view ${(most * 100).toFixed(1)} cm`)
  // what the test is for: were the head not to jump any more, it would prove nothing
  expect(jump).toBeGreaterThan(KICK_MOST)
  expect(most).toBeLessThan(KICK_MOST)
}, 300000)

it('looking a little down, how far the view is left behind the head does not depend on the frame rate', async () => {
  const view = await openView()
  const { room, frames, avatar, placeOf, rested, standAt, unscript, record, play } = view
  const camera = room.camera
  const behind = [30, 144].map((rate) => {
    rested('elder_m')
    standAt('elder_m', 1.15, placeOf('elder_m', 'chest'), 0, avatar().eye().y)
    frames(20)
    unscript()
    frames(40)
    const pitch = camera.rotation.clone().reorder('YXZ').x
    expect(pitch).toBeLessThan(-0.27)
    expect(pitch).toBeGreaterThan(-0.45)
    expect(play.act('punch_right')).toBe(true)
    let sum = 0
    // (read before each frame: the view and the eyes of the one before it)
    record(Math.round(0.6 * rate), { dt: 1 / rate, each: () => {
      const yaw = camera.rotation.clone().reorder('YXZ').y
      const eye = avatar().eye()
      sum += (eye.x - camera.position.x) * -Math.sin(yaw) + (eye.z - camera.position.z) * -Math.cos(yaw)
    } })
    return sum / Math.round(0.6 * rate)
  })
  console.log(`view shake close: behind the head on average ${behind.map((b) => (b * 100).toFixed(2)).join(' cm at 30 Hz, ')} cm at 144 Hz`)
  expect(Math.abs(behind[0]! - behind[1]!)).toBeLessThan(0.01)
}, 300000)
