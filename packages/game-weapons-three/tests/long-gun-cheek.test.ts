import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { gunInBody } from './support/gun-in-body'

// A person drawn whole for some 860 frames a case: 24 to 35 s on the CI machine.
vi.setConfig({ testTimeout: 90_000 })

// Spec 032, D4: the cheek lies on the stock, it does not go into it; as the body goes down to its belly, crawls and gets up, the head comes off the comb and back.
const FRAME = 1 / 60
/** The drawn head without its hair. */
const HEAD = /^cranium/
/** The deepest the gun may be in the head, mm: the cells the depth is read in are 7 mm wide. */
const TOUCHES = 2

describe('the cheek on the stock of a long gun', () => {
  const cases = Object.keys(LONG_GUNS).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))
  it.each(cases)('$weapon $side $sex: down to the belly, crawling and up again, the stock is never in the head', ({ weapon, side, sex }) => {
    const guns = createBodyGuns()
    const camera = new THREE.PerspectiveCamera()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
      player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', position: [0, 0, 0] }) as never,
      camera,
      side,
      settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
      solve: (_kind, _input, here, _wanted, apply, settled) => {
        apply(here())
        settled()
      },
    })
    gunner.hold(weapon)
    const { root } = gunner.avatar
    let speed = 0
    const play = (frames: number, what: string): void => {
      let deepest = 0, at = 0
      for (let i = 0; i < frames; i++) {
        gunner.update(FRAME, false)
        root.rotation.y = Math.PI
        gunner.avatar.update(FRAME, { speed, running: false, crouch: gunner.lying, down: false, pitch: 0 })
        root.updateMatrixWorld(true)
        gunner.avatar.eye(camera.position)
        if (i % 2 !== 0) continue
        const { depth } = gunInBody(root, gunner.gun!.tool.model, HEAD)
        if (depth > deepest) [deepest, at] = [depth, i]
      }
      expect(deepest * 1000, `${what}, at frame ${at}`).toBeLessThan(TOUCHES)
    }
    play(60, 'standing')
    gunner.lying = true
    play(250, 'going down')
    speed = 0.5
    play(160, 'crawling')
    speed = 0
    play(50, 'lying still')
    gunner.lying = false
    play(260, 'getting up')
    gunner.dispose()
  })
})
