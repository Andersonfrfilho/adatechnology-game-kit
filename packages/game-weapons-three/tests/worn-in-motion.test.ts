import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { wornInBody, wornPieces } from './support/worn-in-body'

vi.setConfig({ testTimeout: 240_000 })

const FRAME = 1 / 60
/** One frame in this many is measured, never the same phase of a stride twice running. */
const EVERY = 7
/** The aim goes up and down this much a frame, radians. */
const PITCH_STEP = 0.07

/** The deepest a worn piece may be in the drawn skin, mm, in any frame of any move: the weave, the edge of a stiff piece on a fold. */
const MOST_IN_SKIN = 15
/** The pieces an arm is pressed into deeper than that, mm (`piece|part`), each just over what was measured: they only go down. */
const DEEPER: Readonly<Record<string, number>> = {
  'bandolier|upperArm': 18,
}

const scene = (sex: 'male' | 'female', vest: boolean, side: 'R' | 'L', thirdHolster: 'thigh' | 'waist') => {
  const guns = createBodyGuns()
  const state = { pitch: 0, speed: 0, running: false, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
    player: () => ({ pitch: state.pitch, yaw: 0, cameraMode: 'third', running: state.running, speed: state.speed, position: [0, 0, 0] }) as never,
    camera: new THREE.PerspectiveCamera(),
    side,
    settings: { sex, holster: vest ? 'chest' : 'waist', thirdHolster, pouch: vest ? 'chest' : 'waist', vest, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.carry({ main: { weapon: 'remington_870', inHand: true }, third: { weapon: 'glock_17', inHand: false } })
  const { root } = gunner.avatar
  const worst = new Map<string, { mm: number; when: string }>()
  let aimed = 0, frame = 0
  const play = async (frames: number, what: string): Promise<void> => {
    for (let i = 0; i < frames; i++) {
      state.pitch += Math.max(-PITCH_STEP, Math.min(PITCH_STEP, aimed - state.pitch))
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: state.speed, running: state.running, crouch: state.crouch || gunner.lying, down: false, pitch: state.pitch })
      root.updateMatrixWorld(true)
      if (frame++ % EVERY) continue
      for (const [piece, { depth, part }] of wornInBody(root, wornPieces(root))) {
        const key = `${piece}|${part.replace(/^skin:|@.*/g, '')}`, mm = depth * 1000
        if (mm > (worst.get(key)?.mm ?? 0)) worst.set(key, { mm, when: `${what}, frame ${i}` })
      }
    }
    // a case takes over a minute: the runner is let speak between the moves, or it gives the worker up
    await new Promise((resolve) => setTimeout(resolve))
  }
  return { gunner, state, worst, play, aim: (pitch: number) => void (aimed = pitch) }
}

const tooDeep = (worst: ReadonlyMap<string, { readonly mm: number; readonly when: string }>): string[] => [...worst].filter(([key, { mm }]) => mm > (DEEPER[key] ?? MOST_IN_SKIN)).map(([key, { mm, when }]) => `${key} ${mm.toFixed(1)} mm (${when})`)

const CASES = [['male', false, 'R', 'thigh'], ['male', true, 'R', 'waist'], ['male', true, 'L', 'waist'], ['female', false, 'L', 'thigh'], ['female', true, 'R', 'thigh']] as const

describe('what a person with a long gun wears, all through the moves', () => {
  it.each(CASES)('%s, vest %s, gun on the %s, holster at the %s: nothing worn goes into the skin', async (sex, vest, side, holster) => {
    const { gunner, state, worst, play, aim } = scene(sex, vest, side, holster)
    await play(90, 'getting dressed')
    worst.clear()
    await play(20, 'standing')
    state.speed = 1.4
    await play(80, 'walking')
    Object.assign(state, { speed: 4.5, running: true })
    await play(70, 'running')
    Object.assign(state, { speed: 0, running: false })
    await play(30, 'stopping')
    aim(0.7)
    await play(40, 'aiming up')
    aim(-0.7)
    await play(50, 'aiming down')
    aim(0)
    state.crouch = true
    await play(90, 'kneeling')
    gunner.low = true
    await play(70, 'sitting on the heel')
    gunner.low = false
    state.speed = 0.8
    await play(80, 'walking crouched')
    state.speed = 0
    state.crouch = false
    await play(80, 'standing up')
    gunner.act('reload')
    await play(90, 'loading')
    gunner.loaded('round')
    await play(40, 'loading')
    gunner.loaded('done')
    await play(60, 'back from loading')
    gunner.act('rack')
    await play(100, 'racking')
    gunner.toggle('main')
    await play(70, 'slinging the gun')
    gunner.toggle('main')
    await play(80, 'bringing the gun up')
    gunner.toggle('third')
    await play(200, 'drawing the pistol')
    gunner.toggle('main')
    await play(200, 'holstering the pistol')
    gunner.lying = true
    await play(220, 'lying down')
    state.speed = 0.8
    await play(120, 'crawling')
    state.speed = 0
    await play(30, 'stopping on the belly')
    gunner.act('reload')
    await play(100, 'loading on the belly')
    gunner.loaded('done')
    await play(60, 'back from loading on the belly')
    gunner.lying = false
    await play(220, 'getting up')
    expect(tooDeep(worst)).toEqual([])
    gunner.dispose()
  })

  it.each(CASES)('%s, vest %s, gun on the %s, holster at the %s: nor as the hand comes back on the belly from a round left half in', async (sex, vest, side, holster) => {
    const { gunner, worst, play } = scene(sex, vest, side, holster)
    gunner.lying = true
    await play(320, 'lying down')
    worst.clear()
    for (const frames of [20, 27, 36]) {
      gunner.act('reload')
      await play(frames, 'loading on the belly')
      gunner.loaded('done')
      await play(50, 'back to the forend')
    }
    expect(tooDeep(worst)).toEqual([])
    gunner.dispose()
  })
})
