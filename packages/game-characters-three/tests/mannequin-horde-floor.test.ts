import { skeleton as pure } from '@adatechnology/game-characters'
import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, FALL_SIDE, createCrowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'

const FRAME = { camera: { x: 0, z: -8 }, viewYaw: Math.PI }
const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const STEP = 1 / 60
const DOWN_FOR = 2
const WHOLE = { armL: false, armR: false, legL: false, legR: false }

/** No body hangs over the floor or goes into it, in a clip or from one to the next: down each way, up each way, and on its feet again. */
describe('the horde on the floor', () => {
  it('is on it in every frame of every fall and every rise', async () => {
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 17, capacity: 16 })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    const { store } = crowd
    const liftOf = pure.createFloorContact(playerSkeletonOf(LOOK))
    // each on its own floor: one that fell on another would lie on it
    const cases = Object.entries(FALL_SIDE).flatMap(([side, code]) => [0, 1, 2, ...(side === 'back' ? [3] : [])].map((way) => ({ side, code, way, row: crowd.spawn(way * 4 - 6, code * 4 - 6, crowd.typeIndex('walker')) })))
    const worst = new Map<string, number>()
    const run = (seconds: number): void => {
      for (let n = 0; n < seconds / STEP; n++) {
        for (const { row } of cases) store.balanceTimer[row] = n * STEP
        horde.update(STEP, FRAME)
        for (const { side, way, row } of cases) {
          const off = Math.abs(liftOf(horde.poseOf(row)!, WHOLE))
          const name = `${side} ${way} ${horde.clipOf(row)}`
          worst.set(name, Math.max(worst.get(name) ?? 0, off))
        }
      }
    }
    run(0.5)
    for (const { code, row } of cases) {
      store.balance[row] = BALANCE.FALLEN
      store.fallSide[row] = code
    }
    run(DOWN_FOR)
    for (const { row, way } of cases) {
      store.balance[row] = BALANCE.GETTING_UP
      store.riseWay[row] = way
    }
    run(pure.undeadRiseSecondsOf('relapse'))
    for (const { row } of cases) store.balance[row] = BALANCE.STANDING
    run(1)
    const seen = [...worst.keys()].join(' ')
    for (const clip of ['idle', 'fall', 'rise']) expect(seen).toContain(clip)
    expect([...worst].filter(([, off]) => off > 0.01).map(([name, off]) => `${name} ${(off * 100).toFixed(1)} cm`)).toEqual([])
    horde.dispose()
  }, 60_000)
})
