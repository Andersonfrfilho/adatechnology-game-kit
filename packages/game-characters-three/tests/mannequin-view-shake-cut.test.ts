import { expect, it } from 'vitest'

import { openView, press, range, shakes, step } from './helpers/view-shake'

/** What cuts short the view held still in an own blow (`mannequin-view-shake.test.ts`), or keeps it from being held: the view goes to the head little by little, never in one frame. */

const face = (strength: number) => ({ direction: [0, 0, 1], strength, place: 'face' }) as const
/** The most the view goes in a frame when the body goes down or comes up, metres: the head itself goes 2.4, and the lens 2 more out of the way of a fist (`LENS_ROOM.in`). Cut in one frame the view went 7 to 19. */
const DOWN = 0.045
const most = (seen: { readonly side: readonly number[]; readonly y: readonly number[]; readonly ahead: readonly number[] }): number => Math.max(step(seen.side), step(seen.y), step(seen.ahead))

it.each(['jab', 'punch_right'] as const)('a low %s takes the view down with it little by little, thrown from the guard or out of a jab', async (blow) => {
  const { play, room, frames, stand, placeOf, avatar, record, unscript } = await openView()
  stand(0.9, 'thighL')
  expect(play.act(blow)).toBe(true)
  let deep = 0
  const alone = record(90, { each: () => void (deep = Math.max(deep, avatar().stooped)) })
  expect(deep).toBeGreaterThan(0.2)
  expect(most(alone)).toBeLessThan(DOWN)
  frames(120)
  stand(0.9)
  expect(play.act('jab')).toBe(true)
  deep = 0
  const after = record(130, { each: (i) => {
    if (i === 14) {
      room.look(room.camera.position.toArray(), [...placeOf('tall_m', 'thighL')])
      unscript()
    }
    if (i >= 16 && i < 70 && i % 3 === 0) play.act(blow)
    deep = Math.max(deep, avatar().stooped)
  } })
  expect(deep).toBeGreaterThan(0.2)
  expect(most(after)).toBeLessThan(DOWN)
}, 300000)

it('a crouch, a slow frame or a fall in a cross does not cut the view to the head', async () => {
  const { play, room, frames, stand, record } = await openView()
  const crouch = (): void => {
    press('keydown', 'KeyC')
    frames(2)
    press('keyup', 'KeyC')
  }
  stand(1.6)
  expect(play.act('punch_right')).toBe(true)
  const crouched = record(90, { each: (i) => {
    if (i === 18) press('keydown', 'KeyC')
    if (i === 20) press('keyup', 'KeyC')
  } })
  expect(range(crouched.y)).toBeGreaterThan(0.3)
  expect(most(crouched)).toBeLessThan(DOWN)
  crouch()
  frames(90)
  stand(1.6)
  expect(play.act('punch_right')).toBe(true)
  // 0.15 s in one frame: the clip itself goes on by them
  const slow = record(60, { each: (i) => {
    if (i === 18) room.update(0.15)
  } })
  expect(most(slow)).toBeLessThan(0.06)
  stand(1.6)
  expect(play.act('punch_right')).toBe(true)
  record(18)
  expect(play.fallPlayer({ cause: 'shove', direction: [0, -1], energy: 1 })).toBe(true)
  // the first fifth of a second of it: farther on the body hits the floor
  expect(most(record(12))).toBeLessThan(0.06)
}, 300000)

it('a cut in a slow frame still takes the view to the head little by little', async () => {
  const { play, room, stand, avatar, record } = await openView()
  const off = (): number => room.camera.position.distanceTo(avatar().eye())
  stand(1.6)
  expect(play.act('punch_right')).toBe(true)
  record(18)
  expect(off()).toBeGreaterThan(0.06)
  // a strong blow taken cuts the hold, in a frame of 0.15 s: longer than the cut takes (`VIEW_EYE_CUT`)
  avatar().hitBy(face(0.8))
  room.update(0.15)
  console.log(`view shake: cut in a slow frame: view off the head ${(off() * 100).toFixed(1)} cm`)
  expect(off()).toBeGreaterThan(0.04)
}, 300000)

it('a light blow taken does not let go of the view in the punch after it; a strong one does', async () => {
  const { play, frames, stand, avatar, record } = await openView()
  stand(1.6)
  avatar().hitBy(face(0.06))
  frames(20)
  expect(avatar().hurt).not.toBeNull()
  expect(play.act('punch_right')).toBe(true)
  // until the punch is over: after it the view is the head's, which the flinch still sways by half a centimetre
  const light = record(60)
  expect([shakes(light.side), shakes(light.y), shakes(light.ahead)]).toEqual([0, 0, 0])
  // (the head swings 20 cm to the side and comes back at 2.5 a frame, the view after it as smoothly)
  expect(most(light)).toBeLessThan(0.03)
  frames(200)
  stand(1.6)
  expect(play.act('punch_right')).toBe(true)
  const strong = record(90, { each: (i) => {
    if (i === 14) avatar().hitBy(face(0.8))
  } })
  expect(range(strong.ahead)).toBeGreaterThan(range(light.ahead) + 0.05)
  // (let go in a tenth of a second, from up to 10 cm)
  expect(most(strong)).toBeLessThan(0.035)
}, 300000)

it.each(['side', 'round'] as const)('a %s kick takes the view with the head, no faster than the head is let to draw it', async (kind) => {
  const { play, stand, record } = await openView()
  stand(1.3)
  expect(play.kick(kind)).toBe(true)
  const seen = record(90, { own: true })
  console.log(`view shake: ${kind} kick: steps ${[seen.side, seen.y, seen.ahead].map((axis) => (step(axis) * 100).toFixed(1)).join(', ')} cm, own body nearest ${(seen.near * 100).toFixed(1)} cm, view off the head ${(seen.off * 100).toFixed(1)} cm`)
  // 3 m/s, and what the body turns under it
  expect(most(seen)).toBeLessThan(0.055)
  expect(seen.near).toBeGreaterThan(0.055)
}, 300000)

/** The view is never much under the eyes of the head as the body comes up: the way down the view held takes is a unit of the depth the new blow lays, not of the one the body is still at. */
it('a low cross followed by jabs from the guard brings the view up with the head', async () => {
  const { play, room, stand, placeOf, avatar, record, unscript } = await openView()
  stand(1.15, 'thighL')
  expect(play.act('punch_right')).toBe(true)
  let deep = 0, under = 0, after = 0
  record(200, { each: (i) => {
    deep = Math.max(deep, avatar().stooped)
    under = Math.max(under, avatar().eye().y - room.camera.position.y)
    if (i === 30) {
      room.look(room.camera.position.toArray(), [...placeOf('tall_m', 'chest')])
      unscript()
    }
    if (i > 30 && i < 100 && i % 3 === 0 && play.act('jab')) after++
  } })
  expect(deep).toBeGreaterThan(0.2)
  expect(after).toBeGreaterThan(0)
  console.log(`view shake: low cross then jabs: view under the head ${(under * 100).toFixed(1)} cm at the most, jabs ${after}`)
  // with the way down read a unit of the depth still there, 14 cm; the view held lags the head 10 cm at the most
  expect(under).toBeLessThan(0.1)
}, 300000)
