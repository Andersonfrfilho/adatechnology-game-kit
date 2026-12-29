import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import './support/yield-after-test'

vi.setConfig({ testTimeout: 90_000 })

/** The farthest from the vertical an upper arm hangs with every gun put away, degrees: over bare clothes, and round a plate carrier with what is slung on it. */
const MOST_OUT = { bare: 17, vest: 17 } as const
/** The least a relaxed elbow and a relaxed index finger are bent, degrees. */
const LEAST_ELBOW = 10
const LEAST_FINGER = 15
/** With a long gun alone, on the back, its strap goes down under the other arm: neither is held out for it (owner, 2026-12-28: "the arms stay a little open"; 15.6 before). The one over the belt of shells lies on them. */
const LONG_ON_BACK = 10

const CASES = (['male', 'female'] as const).flatMap((sex, i) => [false, true].flatMap((vest) => ['remington_870', null].map((long) => ({ sex, vest, long, side: (i ? 'L' : 'R') as 'R' | 'L' }))))

type Loadout = Parameters<ReturnType<typeof createMannequinGunner>['carry']>[0]
/** Whoever carries `loadout`, standing with every gun put away. */
const rested = (loadout: Loadout, { sex, vest, side }: { sex: 'male' | 'female'; vest: boolean; side: 'R' | 'L' }) => {
  const guns = createBodyGuns()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera: new THREE.PerspectiveCamera(),
    side,
    settings: { sex, holster: vest ? 'chest' : 'waist', thirdHolster: 'thigh', pouch: vest ? 'chest' : 'waist', vest, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.carry(loadout)
  const { root } = gunner.avatar
  for (let frame = 0; frame < 90; frame++) {
    gunner.update(1 / 60, false)
    gunner.avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
  }
  root.updateMatrixWorld(true)
  return { gunner, root }
}
/** How far from the vertical an upper arm is, to its side, degrees. */
const outOf = (root: THREE.Object3D, hand: 'R' | 'L'): number => {
  const upper = root.getObjectByName(`elbow${hand}`)!.getWorldPosition(new THREE.Vector3()).sub(root.getObjectByName(`shoulder${hand}`)!.getWorldPosition(new THREE.Vector3()))
  return THREE.MathUtils.radToDeg(Math.atan2(Math.abs(upper.x), -upper.y))
}

describe('the arms of one whose guns are put away hang relaxed', () => {
  it.each(CASES)('$sex, vest $vest, long gun $long', ({ sex, vest, long, side }) => {
    const { gunner, root } = rested(long ? { main: { weapon: long, inHand: false }, third: { weapon: 'glock_17', inHand: false } } : { main: { weapon: 'glock_17', inHand: false } }, { sex, vest, side })
    const at = (name: string): THREE.Vector3 => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
    const bendAt = (from: string, joint: string, to: string): number => THREE.MathUtils.radToDeg(at(joint).sub(at(from)).angleTo(at(to).sub(at(joint))))
    for (const hand of ['R', 'L'] as const) {
      expect(outOf(root, hand), `arm ${hand} out`).toBeLessThan(vest ? MOST_OUT.vest : MOST_OUT.bare)
      expect(bendAt(`shoulder${hand}`, `elbow${hand}`, `wrist${hand}`), `elbow ${hand}`).toBeGreaterThan(LEAST_ELBOW)
      expect(bendAt(`indexMCP${hand}`, `indexPIP${hand}`, `indexDIP${hand}`), `index ${hand}`).toBeGreaterThan(LEAST_FINGER)
    }
    gunner.dispose()
  })

  it.each(['remington_870', 'mossberg_500', 'mossberg_590', 'cbc_pump_military_3_0'].flatMap((weapon) => (['R', 'L'] as const).map((side) => ({ weapon, side }))))('$weapon $side alone on the back: the arms hang by the body', ({ weapon, side }) => {
    const { gunner, root } = rested({ main: { weapon, inHand: false } }, { sex: 'male', vest: false, side })
    for (const hand of ['R', 'L'] as const) expect(outOf(root, hand), `arm ${hand} out`).toBeLessThan(LONG_ON_BACK)
    gunner.dispose()
  })
})
