import { skeleton as pure } from '@adatechnology/game-characters'
import { UNDEAD_MANNEQUIN_LOOKS, turnedLookOf, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { createCrowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde } from '../src'
import type { HordeCivilian } from '../src/runtime/mannequin-horde'
import { createAvatarStruggle } from '../src/test-area/avatar-struggle'

const FRAME = { camera: { x: 0, z: -8 }, viewYaw: Math.PI }
const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const CAST = 'the_person'
const STEP = 1 / 30
const LIMBS = { armL: false, armR: false, legL: false, legR: false }

type Person = { -readonly [K in keyof HordeCivilian]: HordeCivilian[K] }

describe('a person among the horde', () => {
  it('held, takes the pose of the bite with its soles on the floor; its wound goes with it to the body it dies as', async () => {
    const person: Person = { id: 'p', k: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, state: 'roaming' }
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 17, capacity: 2 })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK, turnedLookOf({ ...LOOK, cast: CAST })], civilians: () => [person], civilianLooks: [LOOK], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    expect(horde.civilianPoseOf(person)).toBeNull()
    expect(horde.civilianBodyOf(person)).not.toBeNull()
    // the living walk upright, in a horde of the undead too, and spare the leg that is hurt
    const headOf = () => horde.civilianPoseOf(person)!.position.slice(skeletonOf.index.get('head')! * 3, skeletonOf.index.get('head')! * 3 + 3)
    const skeletonOf = horde.civilianBodyOf(person)!.skeleton
    for (let n = 0; n < 2; n++) horde.update(STEP, FRAME)
    const upright = headOf()
    person.vz = 1.2
    for (let n = 0; n < 45; n++) {
      horde.update(STEP, FRAME)
      const [, up, ahead] = headOf()
      expect(upright[1]! - up!).toBeLessThan(0.09)
      expect(ahead! - upright[2]!).toBeLessThan(0.15)
    }
    const walking = Float64Array.from(horde.civilianPoseOf(person)!.position)
    person.limp = 'L'
    horde.update(0, FRAME)
    expect(horde.civilianPoseOf(person)!.position).not.toEqual(walking)
    person.vz = 0
    person.limp = null
    const biter = crowd.spawn(0, 0.8, crowd.typeIndex('walker'))
    const step = (times: number) => { for (let n = 0; n < times; n++) horde.update(STEP, FRAME) }
    step(2)
    const { skeleton, posed } = horde.civilianBodyOf(person)!
    const standing = Float64Array.from(posed.position)
    const hold = horde.biteOf(biter, skeleton, 'neck', 'L')!
    const struggle = createAvatarStruggle({ skeleton, setAction: (source) => { person.action = source } }, { pose: hold.victim, side: 'L' })
    step(40)
    const held = horde.civilianBodyOf(person)!.posed
    expect(Math.max(...held.position.map((value, k) => Math.abs(value - standing[k]!)))).toBeGreaterThan(0.1)
    expect(Math.abs(pure.createFloorContact(skeleton)(horde.civilianPoseOf(person)!, LIMBS))).toBeLessThan(0.01)

    const chest = { origin: [0, 1.25, 1] as const, direction: [0, 0, -1] as const, radius: 0.05 }
    expect(horde.woundCivilian(person, chest)![2]).toBeGreaterThan(0)
    const dead = crowd.spawn(0, 0, crowd.typeIndex('walker'))
    horde.arriveAs(crowd.store.identity[dead]!, { cast: CAST, posed: held, x: 0, y: 0, z: 0, yaw: 0, was: person })
    person.state = 'undead'
    step(2)
    expect(horde.civilianPoseOf(person)).toBeNull()

    struggle.end()
    person.state = 'roaming'
    step(20)
    expect(person.action).toBeNull()

    // a round meets it as it is drawn, passes over its head, and the body gives under the hit and comes back
    const met = horde.civilianHit([0, 1.25, 3], [0, 0, -1], 10)!
    expect(met.civilian).toBe(person)
    expect(met.region).toBe(1)
    expect(met.distance).toBeGreaterThan(2.7)
    expect(horde.civilianHit([0, 1.25, 3], [0, 0, -1], 10, new Set([person]))).toBeNull()
    expect(horde.civilianHit([0, 2.4, 3], [0, 0, -1], 10)).toBeNull()
    const still = Float64Array.from(horde.civilianPoseOf(person)!.position)
    const moved = () => Math.max(...horde.civilianPoseOf(person)!.position.map((value, k) => Math.abs(value - still[k]!)))
    horde.woundCivilian(person, chest, 1)
    step(3)
    expect(moved()).toBeGreaterThan(0.01)
    step(60)
    expect(moved()).toBeLessThan(0.002)
    horde.dispose()
  })
})
