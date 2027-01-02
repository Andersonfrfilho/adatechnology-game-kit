import { skeleton as pure } from '@adatechnology/game-characters'
import type { Survivor } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createSurvivorBodies } from '../src'
import type { SurvivorBodies } from '../src'
import { emptyTool, GRAVITY, KNOCKOUT_THROWN, knockoutHeadSpeedOf } from './helpers/knockout-head'

/**
 * Debt: from standing, the head of the SDK's knockout fall goes faster than a body can fall (a rod about its feet, sqrt(3 g L), 7.2 m/s for this one). The cause is in the clip and how it is
 * played, in `game-characters` (skeleton/falls.ts, fall-motion.ts, skeleton/ground), which is its owner: not the survivor, who only plays it. The ceiling of each side is what it measures today.
 */
const ACCEPTED = { back: 9.57, left: 10.51, right: 9.53 } as const
/** How far under its ceiling a side may measure before the ceiling must come down (m/s). */
const SLACK = 0.05

describe("the head in the SDK's knockout fall from standing", () => {
  const survivor: Survivor = { id: 'standing', gun: undefined as never, x: 0, z: 0, yaw: 0, speed: 0, pitch: 0, hp: 100, alive: true, state: 'aim', target: -1, deadFor: 0, blowX: 0, blowZ: 0, fired: 0 }
  let bodies: SurvivorBodies

  beforeAll(() => {
    bodies = createSurvivorBodies({ THREE, scene: new THREE.Scene(), survivors: [survivor], toolOf: emptyTool, looks: [{ body: { sex: 'male' } }] })
    for (const { skeleton } of bodies.bodies) for (const animation of pure.ground.groundAnimationsOf(skeleton)) if (animation.id.startsWith('knockout_')) expect(animation.keys.length).toBeGreaterThan(0)
  }, 120_000)

  afterAll(() => bodies.dispose())

  it.each(Object.keys(ACCEPTED) as (keyof typeof ACCEPTED)[])('falling %s is over what a body can fall by no more than its ceiling, which only goes down', (side) => {
    const { skeleton } = bodies.bodies[0]!
    const speed = knockoutHeadSpeedOf(skeleton, KNOCKOUT_THROWN[side])
    process.stdout.write(`${side} speed=${speed} physical=${Math.sqrt(3 * GRAVITY * skeleton.measures.stature)}\n`)
    expect(speed).toBeLessThanOrEqual(ACCEPTED[side])
    expect(speed).toBeGreaterThan(ACCEPTED[side] - SLACK)
  })
})
