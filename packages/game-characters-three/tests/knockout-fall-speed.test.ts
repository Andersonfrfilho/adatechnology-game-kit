import { skeleton as pure } from '@adatechnology/game-characters'
import type { Survivor } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createSurvivorBodies } from '../src'
import type { SurvivorBodies } from '../src'
import { emptyTool, GRAVITY, KNOCKOUT_THROWN, knockoutHeadSpeedOf } from './helpers/knockout-head'

/**
 * From standing, the head of the SDK's knockout fall goes no faster than a body can fall (a rod about its feet, sqrt(3 g L), 7.2 m/s for this one): `fall-clock.ts` of `game-characters` holds it
 * under that. Until 2026-12-28 it went at 9.5 to 10.5 m/s. The ceiling of each side is what it measures today.
 */
const ACCEPTED = { back: 5.6, left: 6.05, right: 6.05 } as const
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

  it.each(Object.keys(ACCEPTED) as (keyof typeof ACCEPTED)[])('falling %s is under what a body can fall at, and under its ceiling, which only goes down', (side) => {
    const { skeleton } = bodies.bodies[0]!
    const speed = knockoutHeadSpeedOf(skeleton, KNOCKOUT_THROWN[side])
    const physical = Math.sqrt(3 * GRAVITY * skeleton.measures.stature)
    process.stdout.write(`${side} speed=${speed} physical=${physical}\n`)
    expect(speed).toBeLessThanOrEqual(physical)
    expect(speed).toBeLessThanOrEqual(ACCEPTED[side])
    expect(speed).toBeGreaterThan(ACCEPTED[side] - SLACK)
  })
})
