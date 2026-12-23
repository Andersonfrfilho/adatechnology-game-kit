import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'

import { createBodyGuns } from '../src/fx/body-guns'

// The hands stay on a handgun wherever the player looks and however they got there: looking down, the support hand was left up to 18 cm off the gun, and looking up it let go at 10 degrees.
const TURNS = 40
const STEPS = 24
const STEP = 1 / 30
const HAND_OFF = 0.035
const MEAN_OFF = 0.008

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('the hands on a handgun at any pitch, in first person', () => {
  it.each([
    ['beretta_92fs', 'wrap', 'R'],
    ['glock_17', 'wrap', 'L'],
    ['beretta_92fs', 'under', 'R'],
    ['glock_17', 'under', 'L'],
  ] as const)('%s, %s, side %s', (weapon, supportGrip, side) => {
    const guns = createBodyGuns()
    const random = seeded(7)
    let pitch = 0
    let aim = 0
    const camera = new THREE.PerspectiveCamera()
    const eye = new THREE.Vector3()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => aim },
      player: () => ({ pitch, cameraMode: 'first' }) as never,
      camera,
      side,
      settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip, finish: 'blued' },
    })
    gunner.hold(weapon)
    let total = 0
    for (let turn = 0; turn < TURNS; turn++) {
      const from = [pitch, aim] as const
      const to = [random() * 1.5 - 0.75, random() < 0.5 ? 0 : 1] as const
      for (let i = 0; i < STEPS; i++) {
        const share = Math.min(1, i / 8)
        pitch = from[0] + (to[0] - from[0]) * share
        aim = from[1] + (to[1] - from[1]) * share
        gunner.update(STEP, false)
        gunner.avatar.update(STEP, { speed: 0, running: false, crouch: false, down: false, pitch })
        gunner.avatar.root.updateMatrixWorld(true)
        camera.position.copy(gunner.avatar.eye(eye))
      }
      for (const hand of ['R', 'L'] as const) {
        const off = gunner.reach![hand].positionError
        total += off
        expect(off, `${hand} at ${Math.round((pitch * 180) / Math.PI)} degrees, aim ${aim}, turn ${turn}`).toBeLessThan(HAND_OFF)
      }
    }
    expect(total / TURNS / 2).toBeLessThan(MEAN_OFF)
    gunner.dispose()
  })
})
