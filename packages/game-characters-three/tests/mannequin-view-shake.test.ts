import * as THREE from 'three'
import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * The owner: the camera never shakes on bumping into people, walking or throwing a blow; it moves only where that is pertinent (falling, a strong blow taken). The first-person view of the room frame by
 * frame at 60 fps: where the camera is off the body's feet (the player's own walk taken out) and which way it looks (the mouse is not touched).
 */
const DT_FRAMES = 12
/** A shake: the view goes `SWING` metres one way and back within 0.2 s. Before this rule a bump moved it 10 cm to the side and a punch 4 cm in one frame. */
const SWING = 0.005
/** Radians of look a bump or an own blow may not move at all. */
const STILL = 1e-4

/** How many times a signal turns back (by more than `SWING`) within `DT_FRAMES` of the turn before. */
const shakes = (values: readonly number[]): number => {
  let way = 0, far = values[0]!, farAt = 0, last = -Infinity, fast = 0
  values.forEach((value, i) => {
    if (way === 0) {
      if (Math.abs(value - far) > SWING) [way, far, farAt] = [Math.sign(value - far), value, i]
    } else if ((value - far) * way > 0) [far, farAt] = [value, i]
    else if ((far - value) * way > SWING) {
      if (farAt - last <= DT_FRAMES) fast++
      last = farAt
      ;[way, far, farAt] = [-way, value, i]
    }
  })
  return fast
}
const range = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)
const step = (values: readonly number[]): number => Math.max(...values.slice(1).map((v, i) => Math.abs(v - values[i]!)))

const open = async () => {
  const bench = await openPunchBench({ perTest: true, falls: true })
  const { room, host, play, frames, avatar } = bench
  room.setCameraMode('first')
  // the clips of the stumbles and the falls are solved off the frame
  for (let i = 0; i < 200; i++) {
    frames(5)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  const camera = host.camera as THREE.PerspectiveCamera
  const look = new THREE.Euler()
  const record = (count: number, each?: (frame: number) => void) => {
    const seen = { side: [] as number[], y: [] as number[], ahead: [] as number[], yaw: [] as number[], pitch: [] as number[], roll: [] as number[] }
    for (let i = 0; i < count; i++) {
      each?.(i)
      frames(1)
      const feet = avatar().root.position
      look.setFromQuaternion(camera.quaternion, 'YXZ')
      // across and along the look
      const dx = camera.position.x - feet.x, dz = camera.position.z - feet.z
      seen.side.push(dx * Math.cos(look.y) - dz * Math.sin(look.y))
      seen.y.push(camera.position.y)
      seen.ahead.push(-dx * Math.sin(look.y) - dz * Math.cos(look.y))
      seen.yaw.push(look.y)
      seen.pitch.push(look.x)
      seen.roll.push(look.z)
    }
    return seen
  }
  /** A view asked by a script stays where it was asked until the player moves: a hair of a move gives it to the body's eyes, as in play. */
  const unscript = (): void => room.viewControl.moveBy!(1e-4, 0)
  const turned = (seen: ReturnType<typeof record>): number => Math.max(range(seen.yaw), range(seen.pitch), range(seen.roll))
  return { ...bench, record, unscript, turned, play }
}

const press = (type: 'keydown' | 'keyup', code: string): void => void window.dispatchEvent(new KeyboardEvent(type, { code }))

it('a bump into a body standing, walking or running, does not shake the view', async () => {
  const { room, play, frames, bodyOf, rested, record, unscript, turned } = await open()
  for (const running of [false, true]) {
    rested('tall_m')
    const body = bodyOf('tall_m')
    room.look([body.x + Math.sin(body.yaw) * 2.5, 1.6, body.z + Math.cos(body.yaw) * 2.5], [body.x, 1.6, body.z])
    frames(120)
    unscript()
    frames(10)
    const before = play.roomBumps.length
    if (running) press('keydown', 'ShiftLeft')
    press('keydown', 'KeyW')
    for (let i = 0; i < 150 && play.roomBumps.length === before; i++) frames(1)
    expect(play.roomBumps.length).toBeGreaterThan(before)
    // from the contact on; the key let go half a second later (a run would go on into the next body)
    const seen = record(60, (i) => {
      if (i !== 30) return
      press('keyup', 'KeyW')
      press('keyup', 'ShiftLeft')
    })
    expect(turned(seen)).toBeLessThan(STILL)
    expect([shakes(seen.side), shakes(seen.ahead)]).toEqual([0, 0])
    // the walk's twist took the view 10 cm to the side
    expect(range(seen.side)).toBeLessThan(0.04)
    frames(900, () => play.playerDown === null && play.playerStumble === null)
  }
}, 300000)

it('an own punch, kick or shove does not shake the view', async () => {
  const { play, frames, standAt, placeOf, rested, avatar, record, unscript, turned } = await open()
  const blows: readonly (readonly [string, number, () => boolean])[] = [
    ...(['jab', 'punch_right', 'hook', 'uppercut'] as const).map((id) => [id, 1.6, () => play.act(id)] as const),
    ['front kick', 2, () => play.kick('front')],
    ['shove', 2, () => play.shove()],
  ]
  for (const [name, at, thrown] of blows) {
    rested('tall_m')
    standAt('tall_m', at, placeOf('tall_m', 'chest'))
    frames(20)
    unscript()
    frames(40)
    expect(thrown(), name).toBe(true)
    const seen = record(90)
    expect(turned(seen), name).toBeLessThan(STILL)
    expect([shakes(seen.side), shakes(seen.ahead)], name).toEqual([0, 0])
    // followed as the head went, a punch dropped it 4 cm in a frame
    expect(step(seen.y), name).toBeLessThan(0.025)
    // the blow over, the view is the head's again
    frames(120)
    expect(avatar().viewEye().distanceTo(avatar().eye()), name).toBeLessThan(0.05)
  }
}, 300000)

it('a strong blow taken and a fall do move the view', async () => {
  const { play, frames, standAt, placeOf, rested, record, unscript, turned } = await open()
  rested('tall_m')
  standAt('tall_m', 0.65, placeOf('tall_m', 'chest'))
  frames(20)
  unscript()
  frames(40)
  expect(play.blowFrom('tall_m', 'uppercut')).toBe(true)
  expect(turned(record(100))).toBeGreaterThan(THREE.MathUtils.degToRad(2))
  rested('tall_m')
  standAt('tall_m', 2, placeOf('tall_m', 'chest'))
  frames(20)
  unscript()
  frames(40)
  expect(play.fallPlayer({ cause: 'shove', direction: [0, -1], energy: 1 })).toBe(true)
  const fall = record(150)
  expect(turned(fall)).toBeGreaterThan(THREE.MathUtils.degToRad(10))
  expect(range(fall.y)).toBeGreaterThan(0.5)
}, 300000)
