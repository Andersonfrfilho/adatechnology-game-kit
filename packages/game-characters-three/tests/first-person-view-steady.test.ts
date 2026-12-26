import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createMannequinAvatar } from '../src/avatar/mannequin-avatar'
import { createMannequin } from '../src/mannequin'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/** What the view may be thrown up or down by, m/s^2: twice what the legs push a runner with (`RUN_PUSH`). */
const SHAKEN = 36
const second = (values: readonly number[], dt: number): number => Math.max(...values.slice(2).map((v, i) => Math.abs(v - 2 * values[i + 1]! + values[i]!) / dt ** 2))

const open = (gaits: readonly string[]) => {
  const body = GRID_ROW.find((entry) => entry.id === 'average_m')!
  const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
  const mannequin = createMannequin(skeleton, { THREE })
  const clips = pure.bodyAnimationsOf(skeleton).filter((clip) => gaits.includes(clip.id))
  const avatar = createMannequinAvatar({ skeleton, mannequin, THREE, sex: body.sex, animationOf: (id) => clips.find((clip) => clip.id === id) })
  return { avatar, skeleton }
}

// the owner, 2026-12-26: "conforme eu ando ou corro segurando a pistola a mao treme"
it.each(['walk', 'run'] as const)('the view of a body that goes at the %s is not thrown about at the steps', (gait) => {
  const { avatar } = open(['walk', 'run'])
  const heights: number[] = []
  for (let i = 0; i < 200; i++) {
    avatar.update(1 / 60, { speed: avatar.gaits()[gait], running: gait === 'run', crouch: false, down: false })
    if (i >= 100) heights.push(avatar.viewEye().y)
  }
  expect(avatar.locomotion.id).toBe(gait)
  expect(second(heights, 1 / 60)).toBeLessThan(SHAKEN)
  avatar.dispose()
})

it.each(['walk', 'run'] as const)('what is laid on the eye while the body is posed at the %s stays where it is in the view of that very frame, at any frame time', (gait) => {
  const { avatar, skeleton } = open(['walk', 'run'])
  const [left, right] = [skeleton.index.get('eyeL')! * 3, skeleton.index.get('eyeR')! * 3]
  const laid = new THREE.Vector3()
  avatar.setHeld({
    apply(_pose, { position }) {
      laid.set((position[left]! + position[right]!) / 2, (position[left + 1]! + position[right + 1]!) / 2, (position[left + 2]! + position[right + 2]!) / 2)
      avatar.steadiedEye(laid)
    },
  })
  let most = 0
  for (let i = 0; i < 200; i++) {
    avatar.update((1 / 60) * (0.6 + 0.8 * ((i * 0.618) % 1)), { speed: avatar.gaits()[gait], running: gait === 'run', crouch: false, down: false })
    most = Math.max(most, avatar.root.localToWorld(laid.clone()).distanceTo(avatar.viewEye()))
  }
  expect(most).toBeLessThan(1e-4)
  avatar.dispose()
})

/** The most the soles come down in one frame of a run let go, metres: the whole height of the stride (1 to 2 cm) in one frame is a drop. */
const SET_DOWN = 0.005

it('a run let go at any moment of its stride, in the air or not, sets the body down little by little', () => {
  const { avatar, skeleton } = open(['walk', 'run', 'idle'])
  let sole = 0
  avatar.setHeld({ apply: (_pose, posed) => void (sole = pure.lowestSupport(skeleton, posed)) })
  const step = (speed: number): number => {
    avatar.update(1 / 60, { speed, running: speed > 0, crouch: false, down: false })
    return sole
  }
  const { run } = avatar.gaits()
  let most = 0, highest = 0
  for (let phase = 0; phase < 21; phase++) {
    // one frame more each time: the run is let go at every moment of a step
    for (let i = 0; i < 42 + phase; i++) step(run)
    let last = step(run)
    highest = Math.max(highest, last)
    for (let i = 0; i < 40; i++) {
      const now = step(0)
      most = Math.max(most, last - now)
      last = now
    }
    expect(Math.abs(last)).toBeLessThan(1e-6)
  }
  expect(highest).toBeGreaterThan(SET_DOWN)
  expect(most).toBeLessThan(SET_DOWN)
  avatar.dispose()
})
