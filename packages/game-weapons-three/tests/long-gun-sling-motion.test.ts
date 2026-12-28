import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { gunInBody } from './support/gun-in-body'

vi.setConfig({ testTimeout: 240_000 })

// Owner, 2026-12-27 (D14): put on the back and brought from it, the gun went up to metres in one frame and took the arms with it.
const FRAME = 1 / 60
const WEAPON = Object.keys(LONG_GUNS)[0]!

/**
 * The farthest each may go in one frame of 1/60 s, mm, in the body's own frame. A hand: 110 mm is 6.6 m/s, what a quick punch gives it; one that only slings a gun has no business over that. An elbow
 * goes at most some two thirds as fast, being nearer the shoulder. The ends of the gun: 120 mm is 7.2 m/s, a metre of gun turned about the hand at 7 rad/s, just over a turn a second. A jump from one
 * place to another is several times any of them.
 */
const MOST = { hand: 110, elbow: 73, gun: 120 } as const
/** The deepest the gun may be in the body on its way, metres: what `long-gun-sling.test.ts` allows. */
const MOST_IN_BODY = 0.065
/** One frame in this many is looked into for that. */
const EVERY = 3

type Part = keyof typeof MOST
interface Scene { readonly sex: 'male' | 'female'; readonly side: 'R' | 'L'; readonly vest: boolean; readonly speed: number }

const scene = ({ sex, side, vest, speed }: Scene, pistol = false) => {
  const guns = createBodyGuns()
  const state = { speed, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: state.speed, position: [0, 0, 0] }) as never,
    camera: new THREE.PerspectiveCamera(),
    side,
    settings: { sex, holster: vest ? 'chest' : 'waist', pouch: vest ? 'chest' : 'waist', vest, supportGrip: 'wrap', finishes: {} },
  })
  gunner.carry({ main: { weapon: WEAPON, inHand: true }, ...(pistol ? { third: { weapon: 'glock_17', inHand: false } } : {}) })
  const { root } = gunner.avatar
  const pose = (): void => {
    gunner.update(FRAME, false)
    root.rotation.y = Math.PI
    gunner.avatar.update(FRAME, { speed: state.speed, running: false, crouch: state.crouch, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
  }
  for (let i = 0; i < 90; i++) pose()
  const { tool } = gunner.gun!
  const ends = new THREE.Box3().setFromObject(tool.model.clone().removeFromParent())
  const long = ends.getSize(new THREE.Vector3()).x
  const placesNow = (): { readonly name: string; readonly part: Part; readonly at: THREE.Vector3 }[] => [
    ...[0, 0.5, 1].map((share) => ({ name: `gun ${share}`, part: 'gun' as const, at: root.worldToLocal(tool.model.localToWorld(new THREE.Vector3(share * long, 0, 0))) })),
    ...(['R', 'L'] as const).flatMap((hand) => ([['wrist', 'hand'], ['elbow', 'elbow']] as const).map(([joint, part]) => ({ name: `${joint}${hand}`, part, at: root.worldToLocal(root.getObjectByName(`${joint}${hand}`)!.getWorldPosition(new THREE.Vector3())) }))),
  ]
  let was = placesNow(), frame = 0
  const jumps: string[] = [], inside: string[] = []
  /** Plays `frames`, each measured against the one before it. */
  const play = (what: string, frames: number, isDeep = false): void => {
    for (let i = 0; i < frames; i++) {
      pose()
      const now = placesNow()
      now.forEach(({ name, part, at }, k) => {
        const mm = at.distanceTo(was[k]!.at) * 1000
        if (mm > MOST[part]) jumps.push(`${name} ${mm.toFixed(0)} mm (${what}, frame ${i})`)
      })
      was = now
      if (!isDeep || frame++ % EVERY) continue
      const { depth, part, along } = gunInBody(root, tool.model)
      if (depth > MOST_IN_BODY) inside.push(`${part} ${(depth * 1000).toFixed(0)} mm at ${along.toFixed(2)} (${what}, frame ${i})`)
    }
  }
  const toggle = (): boolean => gunner.toggle('main')
  return { gunner, tool, state, play, toggle, jumps, inside }
}

const CASES: Scene[] = (['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).flatMap((side) => [false, true].flatMap((vest) => [0, 1.4].map((speed) => ({ sex, side, vest, speed })))))

describe('a long gun on its way to the back and from it', () => {
  it.each(CASES)('$sex $side, vest $vest, at $speed m/s: gun and arms go without a jump, and not through the body', (each) => {
    const { gunner, tool, play, toggle, jumps, inside } = scene(each)
    expect(toggle()).toBe(true)
    play('to the back', 70, true)
    expect(tool.holstered).toBe(true)
    expect(toggle()).toBe(true)
    play('from the back', 80, true)
    expect(tool.holstered).toBe(false)
    expect(jumps).toEqual([])
    expect(inside).toEqual([])
    gunner.dispose()
  })

  // the key again, a step taken, a knee bent: none of them may throw the gun from where it is on its way
  it.each(CASES.filter(({ speed }) => speed === 0))('$sex $side, vest $vest: broken in on halfway it does not jump', (each) => {
    const { gunner, tool, state, play, toggle, jumps } = scene(each)
    for (const at of [12, 32, 50]) for (const leg of ['to the back', 'from the back']) {
      expect(toggle()).toBe(true)
      play(leg, at)
      gunner.toggle('main')
      state.speed = 1.4
      play(`${leg}, the key again and a step at frame ${at}`, 80 - at)
      state.speed = 0
      play('standing still', 30)
      expect(tool.holstered).toBe(leg === 'to the back')
    }
    expect(jumps).toEqual([])
    gunner.dispose()
  })

  it.each(CASES.filter(({ speed, vest }) => speed === 0 && !vest))('$sex $side: let hang before the chest for a pistol, it goes there without a jump', (each) => {
    const { gunner, tool, play, jumps } = scene(each, true)
    expect(gunner.toggle('third')).toBe(true)
    // until the gun hangs: what the hand does next is the pistol's
    for (let i = 0; i < 90 && !tool.holstered; i++) play('to the chest', 1)
    expect(tool.holstered).toBe(true)
    expect(jumps).toEqual([])
    gunner.dispose()
  })
})
