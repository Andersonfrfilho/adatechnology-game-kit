import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-24: walk and run with the pistol in a high or a low guard, as the characters of Resident Evil carry theirs: running, one hand on it and the other arm swinging.
const FRAME = 1 / 60
const FRAMES = 110
/** The most a hand may be from its place on the gun, metres, once the guard is taken. */
const HAND_OFF = 0.012
const MENU = Object.keys(HANDGUNS).filter((id) => !WEAPONS.find((def) => def.id === id)?.offMenu)

const scene = (weapon: string, side: 'R' | 'L', cameraMode: 'first' | 'third', sex: 'male' | 'female' = 'male') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  let running = false, pace = 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode, running, speed: pace, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const step = (speed: number): void => {
    running = speed > 2; pace = speed
    root.position.z -= speed * FRAME
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed, running, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    gunner.avatar.eye(camera.position)
    camera.updateMatrixWorld(true)
  }
  /** Where the barrel points over the level, degrees. */
  const muzzleUp = (): number => (Math.asin(new THREE.Vector3(1, 0, 0).applyQuaternion(gunner.gun!.tool.model.getWorldQuaternion(new THREE.Quaternion())).y) * 180) / Math.PI
  return { gunner, step, muzzleUp }
}

describe('a handgun carried in a guard', () => {
  it.each(MENU.flatMap((weapon) => (['R', 'L'] as const).map((side) => ({ weapon, side }))))('$weapon, $side: high and low, both hands stay on it standing and walking, the working one running', ({ weapon, side }) => {
    const worst: Record<string, string> = {}
    for (const cameraMode of ['first', 'third'] as const) {
      const { gunner, step, muzzleUp } = scene(weapon, side, cameraMode)
      for (const guard of ['high', 'low'] as const) {
        gunner.guard = guard
        for (const [pace, speed] of [['standing', 0], ['walking', 1.2], ['running', 2.6]] as const) {
          let most = 0, at = ''
          for (let i = 0; i < FRAMES; i++) {
            step(speed)
            if (i <= 45) continue
            for (const hand of pace === 'running' ? [side] : (['R', 'L'] as const)) {
              const off = gunner.reach![hand].positionError
              if (off > most) [most, at] = [off, hand]
            }
          }
          if (most > HAND_OFF) worst[`${cameraMode} ${guard} ${pace}`] = `${at} ${(most * 1000).toFixed(0)} mm`
          if (guard === 'high' ? muzzleUp() < 35 : muzzleUp() > -25) worst[`${cameraMode} ${guard} ${pace} muzzle`] = `${muzzleUp().toFixed(0)}°`
        }
      }
      gunner.dispose()
    }
    expect(worst).toEqual({})
  })
  it('running from the aim takes the low guard with one hand, and stopping brings it back to the aim in both', () => {
    const { gunner, step, muzzleUp } = scene('glock_17', 'R', 'third')
    for (let i = 0; i < 30; i++) step(0)
    for (let i = 0; i < 60; i++) step(2.6)
    expect(muzzleUp()).toBeLessThan(-25)
    expect(gunner.gun!.tool.single).toBeGreaterThan(0.95)
    for (let i = 0; i < 60; i++) step(0)
    expect(Math.abs(muzzleUp())).toBeLessThan(6)
    expect(gunner.gun!.tool.single).toBeLessThan(0.05)
    gunner.dispose()
  })
  it('a shot asked for brings it to the aim, and it goes back to its guard after', () => {
    const { gunner, step } = scene('glock_17', 'R', 'third')
    gunner.guard = 'low'
    for (let i = 0; i < 60; i++) step(0)
    expect(gunner.guarded).toBeGreaterThan(0.95)
    gunner.toAim()
    for (let i = 0; i < 30; i++) step(0)
    expect(gunner.guarded).toBeLessThan(0.05)
    for (let i = 0; i < 120; i++) step(0)
    expect(gunner.guarded).toBeGreaterThan(0.95)
    gunner.dispose()
  })
})
