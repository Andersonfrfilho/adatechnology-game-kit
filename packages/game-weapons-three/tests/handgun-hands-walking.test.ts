import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-23: over the shoulder, walking to the right the right hand went stiff and walking to the left both hands came off the gun: the step to the side turns the trunk.
const FRAME = 1 / 60
const FRAMES = 150
/** The most either hand may be from its place on the gun, metres. */
const HAND_OFF = 0.012
const WAYS = { ahead: [0, -1], back: [0, 1], right: [1, 0], left: [-1, 0], 'ahead and left': [-0.7, -0.7], 'back and right': [0.7, 0.7] } as const

describe('the hands stay on a handgun whichever way the body walks, seen from outside', () => {
  it.each(
    (['desert_eagle_mark_xix', 'glock_17', 'sw_model_29'] as const).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['wrap', 'under'] as const).map((supportGrip) => ({ weapon, side, supportGrip })))),
  )('$weapon, $side, $supportGrip', ({ weapon, side, supportGrip }) => {
    const guns = createBodyGuns()
    const camera = new THREE.PerspectiveCamera()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
      player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', position: gunner.avatar.root.position.toArray() }) as never,
      camera,
      side,
      settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip, finishes: {} },
    })
    gunner.hold(weapon)
    const { root } = gunner.avatar
    root.rotation.y = Math.PI
    const worst: Record<string, string> = {}
    for (const [way, [x, z]] of Object.entries(WAYS)) for (const [pace, running] of [[1.2, false], [2.6, true]] as const) {
      let most = 0, at = ''
      for (let i = 0; i < FRAMES; i++) {
        root.position.x += x * pace * FRAME
        root.position.z += z * pace * FRAME
        gunner.update(FRAME, false)
        gunner.avatar.update(FRAME, { speed: pace, running, crouch: false, down: false, pitch: 0 })
        if (i > 20) for (const hand of ['R', 'L'] as const) {
          const off = gunner.reach![hand].positionError
          if (off > most) [most, at] = [off, hand]
        }
      }
      if (most > HAND_OFF) worst[`${way}${running ? ', running' : ''}`] = `${at} ${(most * 1000).toFixed(0)} mm`
    }
    gunner.dispose()
    expect(worst).toEqual({})
  })
})
