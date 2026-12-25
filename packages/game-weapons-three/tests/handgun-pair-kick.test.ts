import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-23: with a gun in each hand, seen from outside, one shot moved both: the kick turns the view, and the body followed it with the two arms.
const FRAME = 1 / 60
const KICK = 0.05

describe('one gun of a pair fires, seen from outside', () => {
  it.each([false, true])('the other hand is not thrown up with it (the other hand fires: %s)', (off) => {
    const guns = createBodyGuns()
    const made: GunnerGun[] = []
    let pitch = 0
    const gunner = createMannequinGunner({
      THREE,
      guns: {
        create: (request) => {
          const gun = guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun
          made.push(gun)
          return gun
        },
        show: () => undefined,
        finishesOf: guns.finishesOf,
        aim: () => 0,
      },
      player: () => ({ pitch, yaw: 0, cameraMode: 'third', position: [0, 0, 0] }) as never,
      camera: new THREE.PerspectiveCamera(),
      side: 'R',
      settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    })
    gunner.hold('desert_eagle_mark_xix')
    gunner.pair('desert_eagle_mark_xix')
    const [main, second] = made.slice(-2) as [GunnerGun, GunnerGun]
    const at = (gun: GunnerGun): { up: number; high: number } => {
      const position = new THREE.Vector3(), turn = new THREE.Quaternion()
      gun.tool.model.updateWorldMatrix(true, false)
      gun.tool.model.matrixWorld.decompose(position, turn, new THREE.Vector3())
      return { up: Math.asin(new THREE.Vector3(1, 0, 0).applyQuaternion(turn).y), high: position.y }
    }
    const step = (): void => {
      gunner.update(FRAME, false)
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch })
      gunner.avatar.root.updateMatrixWorld(true)
    }
    for (let i = 0; i < 60; i++) step()
    const [fires, waits] = off ? [second, main] : [main, second]
    const before = { fires: at(fires), waits: at(waits) }
    gunner.fired(1, false, off)
    pitch += KICK
    for (let i = 0; i < 3; i++) {
      step()
      expect(Math.abs(at(waits).up - before.waits.up)).toBeLessThan(KICK * 0.2)
      expect(Math.abs(at(waits).high - before.waits.high)).toBeLessThan(0.006)
    }
    expect(at(fires).up - before.fires.up).toBeGreaterThan(KICK * 0.8)
    for (let i = 0; i < 180; i++) step()
    expect(at(waits).up - before.waits.up).toBeCloseTo(KICK, 2)
    gunner.dispose()
  })
})
