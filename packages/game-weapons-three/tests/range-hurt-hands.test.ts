import { createPhysicsServices } from '@adatechnology/game-physics'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { rangeRoom } from './support/range-room'
import { roomPhysics } from './support/room-physics'

// A hand gravely hurt lets go of its pistol, in the range as it is played (owner, 2026-12-27: "ferida na mão grave: solta a arma na hora"): the gun is on the screen in every frame, from the hand to the floor.
/** The most a gun goes in a frame, metres: a fall from the hand of a tall body is 5 m/s at the floor, 9 cm; a gun put somewhere is more. */
const JUMP = 0.1
/** A gun lying on the floor is under this, metres. */
const ON_FLOOR = 0.08
/** The most a hand goes in a frame as it leaves the gun, metres. */
const HAND_JUMP = 0.12

const played = (weapon: string, sex: string, mode: string) => {
  const loop = roomPhysics()
  loop.world.createBody({ shape: { kind: 'box', half: [20, 0.5, 20] }, motion: 'static', position: [0, -0.5, 0], material: { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0.1 }, user: 1 })
  const room = rangeRoom(0, mode, { weapon, physics: createPhysicsServices({ loop }) })
  room.set('sex', sex)
  const at = new THREE.Vector3()
  /** Where each gun drawn now is. */
  const drawn = () => {
    room.scene.updateMatrixWorld(true)
    return room.made.flatMap(({ tool: { model } }) => {
      let top: THREE.Object3D = model
      for (let up: THREE.Object3D | null = model; up; up = up.parent) {
        if (!up.visible) return []
        top = up
      }
      return top === room.scene || top === room.wears()!.root ? [{ isLoose: model.parent?.name === 'loose-gun', at: model.getWorldPosition(at).clone() }] : []
    })
  }
  const run = (seconds: number, each?: () => void): void => room.run(seconds, () => {
    loop.step(1 / 60)
    each?.()
  })
  const wrist = (side: string): THREE.Vector3 => room.wears()!.root.getObjectByName(`wrist${side}`)!.getWorldPosition(new THREE.Vector3())
  return { ...room, run, drawn, wrist }
}

it.each([
  { weapon: 'glock_17', sex: 'male', mode: 'third', during: 'aim' },
  { weapon: 'glock_17', sex: 'female', mode: 'first', during: 'reload' },
  { weapon: 'colt_python', sex: 'female', mode: 'third', during: 'reload' },
  { weapon: 'colt_python', sex: 'male', mode: 'first', during: 'lying' },
] as const)('$weapon, $sex, $mode person, hurt in the middle of the $during: it falls from the hand to the floor, seen in every frame, and healed it is picked up', async ({ weapon, sex, mode, during }) => {
  const { set, crouch, tell, run, drawn, wrist, wears, detach } = played(weapon, sex, mode)
  run(1.5)
  // C twice
  const lies = (): void => {
    for (let i = 0; i < 2; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', bubbles: true, cancelable: true }))
  }
  const head = (): number => wears()!.root.getObjectByName('head')!.getWorldPosition(new THREE.Vector3()).y
  const stood = head()
  /** Runs until `is`, 12 s at most: the keys of the stoop and of lying down are solved off the frame. `again` now and then. */
  const waits = async (is: () => boolean, again?: () => void): Promise<void> => {
    for (let i = 0; i < 120 && !is(); i++) {
      if (i % 10 === 0) again?.()
      run(0.1)
      await new Promise((next) => setTimeout(next, 0))
    }
  }
  if (during === 'reload') {
    tell({ type: 'reload', phase: 'start', kind: 'tactical', duration: 2.5, weapon })
    run(0.9)
  } else if (during === 'lying') {
    crouch(true)
    lies()
    await waits(() => wrist('R').y < 0.5)
    run(2)
    expect(wrist('R').y).toBeLessThan(0.5)
  }
  let last = drawn()[0]!.at, right = wrist('R'), left = wrist('L')
  const from = last.clone()
  set('wound_player', 'hand_right_grave')
  let most = 0, hands = 0, frames = 0
  run(2.5, () => {
    frames++
    const guns = drawn()
    expect(guns, `the guns drawn, frame ${frames}`).toHaveLength(1)
    if (frames > 1) expect(guns[0]!.isLoose, `still in the hand, frame ${frames}`).toBe(true)
    most = Math.max(most, guns[0]!.at.distanceTo(last))
    last = guns[0]!.at
    hands = Math.max(hands, wrist('R').distanceTo(right), wrist('L').distanceTo(left))
    right = wrist('R')
    left = wrist('L')
  })
  expect(most, 'the gun, metres in a frame').toBeLessThan(JUMP)
  expect(hands, 'a hand, metres in a frame').toBeLessThan(HAND_JUMP)
  expect(last.y, 'where it ends').toBeLessThan(ON_FLOOR)
  expect(Math.hypot(last.x - from.x, last.z - from.z), 'how far from under the hand').toBeLessThan(0.6)
  const press = (code: string): void => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }))
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))
  }
  if (during === 'lying') {
    crouch(false)
    lies()
    run(6)
    expect(head()).toBeGreaterThan(stood * 0.9)
  }
  // the hurt hand takes nothing
  press('KeyE')
  run(1)
  expect(drawn().map(({ isLoose }) => isLoose)).toEqual([true])
  set('wound_player', 'none')
  await waits(() => !drawn().some(({ isLoose }) => isLoose), () => press('KeyE'))
  run(3)
  expect(drawn().map(({ isLoose }) => isLoose)).toEqual([false])
  expect(drawn()[0]!.at.distanceTo(wrist('R')), 'the gun from the hand that took it up').toBeLessThan(0.2)
  detach()
}, 120_000)

it('a gun in each hand: the hurt one lets go of its own, the other keeps the other; healed, another is given to it', () => {
  const { set, run, drawn, panel, detach } = played('glock_17', 'female', 'third')
  run(1)
  set('pair', true)
  run(1.5)
  expect(drawn().map(({ isLoose }) => isLoose)).toEqual([false, false])
  set('wound_player', 'hand_left_grave')
  run(2.5, () => expect(drawn()).toHaveLength(2))
  const [kept, fallen] = [...drawn()].sort((a, b) => b.at.y - a.at.y)
  expect(fallen).toMatchObject({ isLoose: true })
  expect(fallen!.at.y).toBeLessThan(ON_FLOOR)
  expect(kept).toMatchObject({ isLoose: false })
  expect(kept!.at.y).toBeGreaterThan(1)
  set('wound_player', 'none')
  run(0.5)
  set('second_pistol', 'glock_17')
  run(1.5)
  expect(panel['second_pistol']).toBe('glock_17')
  expect(drawn().some(({ isLoose }) => isLoose)).toBe(false)
  detach()
}, 60_000)
