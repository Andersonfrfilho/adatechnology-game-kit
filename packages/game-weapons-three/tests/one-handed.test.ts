import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerSettings } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { REVOLVERS } from './support/revolvers'

const FRAME = 1 / 60

const scene = (weapon: string, side: 'R' | 'L') => {
  const bodyGuns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  camera.rotation.y = -Math.PI
  const settings: GunnerSettings = { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, oneHanded: true }
  const gunner = createMannequinGunner({
    THREE, camera, side, settings,
    guns: { create: (request: object) => bodyGuns.create(request as Parameters<typeof bodyGuns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: bodyGuns.finishesOf, handguns: bodyGuns.handguns, aim: () => 0 } as never,
    player: () => ({ yaw: -Math.PI, position: [0, 0, 0], pitch: 0, cameraMode: 'third' }) as never,
    solve: () => undefined,
  })
  gunner.hold(weapon)
  const step = (): void => {
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
  }
  const until = (done: () => boolean): void => {
    for (let i = 0; i < 400 && !done(); i++) step()
    expect(done()).toBe(true)
  }
  return { gunner, settings, step, until }
}

describe('fired with one hand', () => {
  it.each([['beretta_92fs', 'R'], ...REVOLVERS.map((id) => [id, 'L'] as const)] as const)('%s in the %s hand: the other comes for the reload alone, and goes away again', (weapon, side) => {
    const { gunner, settings, step, until } = scene(weapon, side)
    const { tool } = gunner.gun!
    until(() => tool.single === 1)
    expect(gunner.grip.hands).toBe(1)
    // the thumb works the hammer by itself
    expect(gunner.act('cock')).toBe(true)
    for (let i = 0; i < 20; i++) step()
    expect(tool.alone).toBe(true)
    until(() => tool.action === null)
    expect(gunner.act('reload')).toBe(true)
    let least = 1
    until(() => {
      least = Math.min(least, tool.single)
      return tool.action === null
    })
    expect(least).toBeLessThan(0.05)
    until(() => tool.single === 1)
    settings.oneHanded = false
    until(() => tool.single === 0)
    gunner.dispose()
  })
})
