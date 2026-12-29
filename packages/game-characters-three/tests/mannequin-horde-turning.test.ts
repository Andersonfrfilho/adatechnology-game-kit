import { skeleton as pure } from '@adatechnology/game-characters'
import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, FALL_SIDE, createCrowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'

const FRAME = { camera: { x: 0, z: -8 }, viewYaw: Math.PI }
const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const CAST = 'the_bitten'
const STEP = 1 / 60
const TURNS_IN = 9.6

const hordeOf = async () => {
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 17, capacity: 2 })
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK, { ...LOOK, cast: CAST }], drawDistance: 200, nearAll: 200, fullRate: 200 })
  await horde.warm()
  return { crowd, horde }
}

describe('the horde with one that was bitten', () => {
  it('has it turn on the floor in the last seconds of its death, and only it; and a biter goes down to a leg without leaving the floor', async () => {
    const { crowd, horde } = await hordeOf()
    const { store } = crowd
    const skeleton = playerSkeletonOf(LOOK)
    const liftOf = pure.createFloorContact(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed, true)
    const dead = crowd.spawn(0, 0, crowd.typeIndex('walker'))
    horde.arriveAs(store.identity[dead]!, { cast: CAST, posed, x: 0, y: 0, z: 0, yaw: 0, turnsIn: TURNS_IN })
    store.yaw[dead] = store.renderYaw[dead] = 0
    // no physics here to knock it down: as the crowd has one that was
    store.balance[dead] = BALANCE.FALLEN
    store.fallSide[dead] = FALL_SIDE.back
    const seen: string[] = []
    let turnedAt: number | undefined
    for (let n = 0; n < 11 / STEP; n++) {
      store.balanceTimer[dead] = n * STEP
      horde.update(STEP, FRAME)
      const clip = horde.clipOf(dead)
      if (seen.at(-1) !== clip) seen.push(clip)
      if (clip === 'turning') turnedAt ??= n * STEP
    }
    // past its time it stays as that left it, till it is let up
    expect(seen).toEqual(['fall', 'turning'])
    expect(turnedAt).toBeCloseTo(TURNS_IN - 8, 0)
    crowd.remove(dead)

    const biter = crowd.spawn(0, 0, crowd.typeIndex('walker'))
    for (let n = 0; n < 5; n++) horde.update(STEP, FRAME)
    const hold = horde.biteOf(biter, skeleton, 'leg', 'L')!
    expect(hold.isLow).toBe(true)
    horde.biteAs(store.identity[biter]!, { hold, moment: 'hold' })
    for (let n = 0; n < 30; n++) {
      horde.update(STEP, FRAME)
      expect(Math.abs(liftOf(horde.poseOf(biter)!, { armL: false, armR: false, legL: false, legR: false }))).toBeLessThan(0.01)
    }
    horde.dispose()
  })
})
