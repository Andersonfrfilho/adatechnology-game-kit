import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerShields } from '@adatechnology/game-characters-three/testing'
import { SHIELDS, forArm } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createBodyShields } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'

// The front knee of a kneeling body went through the shield (print of 2026-12-23): the shield goes ahead of it, and the hand with the shield.
const FRAME = 1 / 60
/** Half the thickness of a knee and of the leg under it, metres. */
const LEG = 0.055
/** How much further from its bar the hand may be than standing, metres. */
const OFF_BAR = 0.012

// each test makes a whole body with its gun and walks it through seconds of frames: 13 s here, up to 31 s on the CI
vi.setConfig({ testTimeout: 120_000 })
// vitest's worker answers its host between two bodies: a minute without it is an error of the run
afterEach(() => new Promise<void>((done) => setTimeout(done)))

describe('kneeling behind a shield', () => {
  it.each([
    ['R', 'male'],
    ['L', 'female'],
    ['R', 'female'],
  ] as const)('gun in the %s hand, %s: the knee behind the shield, the hand on its bar', (side, sex) => {
    const guns = createBodyGuns()
    const camera = new THREE.PerspectiveCamera()
    const eye = new THREE.Vector3()
    let pitch = 0
    const shields = createBodyShields(() => ({ root: new THREE.Group(), remove: () => undefined }) as never)
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
      shields: shields as unknown as GunnerShields,
      player: () => ({ yaw: 0, position: [0, 0, 0], pitch, cameraMode: 'first' }) as never,
      camera,
      side,
      settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, shield: 'ballistic_shield' },
      solve: (_kind, _input, here, _wanted, apply, settled) => {
        apply(here())
        settled()
      },
    })
    gunner.hold('glock_17')
    const other = side === 'R' ? 'L' : 'R'
    const tool = gunner.shield!
    const at = (id: string): THREE.Vector3 => gunner.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())
    const play = (frames: number, crouch: boolean, each?: () => void): void => {
      for (let i = 0; i < frames; i++) {
        gunner.update(FRAME, false)
        gunner.avatar.update(FRAME, { speed: 0, running: false, crouch, down: false, pitch })
        gunner.avatar.root.updateMatrixWorld(true)
        camera.position.copy(gunner.avatar.eye(eye))
        each?.()
      }
    }
    const inShield = (point: THREE.Vector3): THREE.Vector3 => point.sub(tool.placed!.offset).applyQuaternion(tool.placed!.quaternion.clone().invert())
    // the fist may turn round its bar, for the forearm to come from behind it: how far the wrist is from the bar does not change
    const { grip } = SHIELDS.ballistic_shield
    const bar = new THREE.Vector3(grip.at[0], grip.at[1], forArm(other, grip.at[2]))
    const fromBar = (): number => inShield(at(`wrist${other}`)).distanceTo(bar)
    play(40, false)
    const held = fromBar()
    const half = SHIELDS.ballistic_shield.size.height / 2
    const isClear = (): void => {
      for (const leg of ['R', 'L']) for (const share of [0, 0.3, 0.6, 0.75]) {
        const point = inShield(at(`knee${leg}`).lerp(at(`ankle${leg}`), share))
        if (Math.abs(point.y) < half) expect(point.x, `leg ${leg}, ${share} down`).toBeLessThan(-LEG)
      }
    }
    for (const low of [false, true]) {
      gunner.low = low
      play(100, true, isClear)
      // on its sling for the hands to work: on the foot, not through it
      gunner.freeHand()
      for (let i = 0; i < 60; i++) {
        gunner.freeHand()
        play(1, true, isClear)
      }
      expect(tool.hung).toBe(true)
      const front = inShield(at(`toes${other}`))
      expect(Math.abs(front.x), 'the front foot is where the shield comes down').toBeLessThan(0.2)
      expect(front.y, 'the front foot under it').toBeLessThan(-half - 0.03)
      play(120, true, isClear)
      for (const next of [0.5, -0.5, 0]) {
        pitch = next
        play(40, true, isClear)
        expect(Math.abs(fromBar() - held), `the hand on the bar, low ${low}, pitch ${pitch}`).toBeLessThan(OFF_BAR)
      }
    }
    gunner.dispose()
  })
})
