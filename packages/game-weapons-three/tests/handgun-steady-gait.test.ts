import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { REVOLVERS } from './support/revolvers'

/**
 * Owner, 2026-12-26: "conforme eu ando ou corro segurando a pistola a mao treme". Walking, the gun was laid on the eye of the frame before; running, it went up and down with the trunk, thrown by 9 g at every change
 * of foot. Read where it is seen: the gun in the camera of the body's own eyes, or over the floor from outside.
 */
const FRAME = 1 / 60
/** What the gun may be thrown up or down by, m/s^2, and how far it goes up and down, metres. */
const LIMITS = {
  first: { walking: { thrown: 3, span: 0.002 }, running: { thrown: 25, span: 0.035 } },
  third: { walking: { thrown: 15, span: 0.05 }, running: { thrown: 36, span: 0.06 } },
} as const

it.each(['glock_17', ...REVOLVERS].flatMap((weapon) => (['first', 'third'] as const).flatMap((view) => (['walking', 'running'] as const).map((pace) => ({ weapon, view, pace })))))('$weapon, $view person, $pace: the gun does not shake', ({ weapon, view, pace }) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const speed = pace === 'running' ? 3.6 : 1.3
  let now = 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: view, running: now > 2, speed: now, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side: 'R',
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const heights: number[] = []
  const at = new THREE.Vector3()
  for (let i = 0; i < 240; i++) {
    now = i < 30 ? 0 : speed
    root.position.z -= now * FRAME
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed: now, running: now > 2, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    gunner.avatar.viewEye(camera.position)
    camera.updateMatrixWorld(true)
    gunner.gun!.tool.model.getWorldPosition(at)
    if (i >= 150) heights.push(view === 'first' ? camera.worldToLocal(at).y : at.y)
  }
  const { thrown, span } = LIMITS[view][pace]
  const jolts = heights.slice(2).map((h, i) => Math.abs(h - 2 * heights[i + 1]! + heights[i]!) / FRAME ** 2)
  expect(Math.max(...jolts)).toBeLessThan(thrown)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(span)
  gunner.dispose()
})
