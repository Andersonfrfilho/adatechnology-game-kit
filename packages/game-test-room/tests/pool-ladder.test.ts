// The pool of the furniture (`furniture_pool`, the room's `?area=house_complete` and every room that lays it): dug into the room's ground, the player goes into its water
// and gets out by its ladder. Before, the pool was a flat slab on the floor ("Piscina totalmente errada"): nothing to go into, nothing to climb.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { furnitureSpec } from '@adatechnology/game-floorplan-three'
import { KIT_WORLD } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { ScenarioContext } from '../src'
import type { TestableModule } from '@adatechnology/game-contracts'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'

const STEP = 1 / 60
const PISTOL = 'beretta_92fs'
const AT: [number, number, number] = [0, 0, -8]
const holdKey = (code: string, down: boolean): void => void window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))

const pool = furnitureSpec(THREE, 'pool', { document: fakeDocument, options: { chairs: false } })
const poolModule: TestableModule<ScenarioContext> = {
  id: 'pools',
  name: 'Pools',
  group: 'Pools',
  items: () => [
    {
      id: 'furniture_pool',
      name: 'Pool',
      movable: true,
      build: (T) => pool.build(T as typeof THREE),
      spec: pool.spec as DestructibleSpec,
      ...(pool.pits ? { pits: pool.pits } : {}),
      ...(pool.ladders ? { ladders: pool.ladders } : {}),
    },
  ],
  scenarios: () => [],
}

describe('the dug pool in the room', () => {
  it('brings its pit and its ladder: the pit as deep as its shell, the ladder from the floor of the water to the deck', () => {
    expect(pool.fixed).toBe(true)
    expect(pool.pits).toHaveLength(1)
    expect(pool.pits![0]!.depth).toBeGreaterThan(1.5)
    expect(pool.pits![0]!.water?.level).toBeGreaterThan(0)
    const ladder = pool.ladders![0]!
    expect(ladder.foot[1]).toBeLessThan(-1.3)
    expect(ladder.exit[1]).toBeGreaterThanOrEqual(0)
    // the ladder's rungs are in the pit, its exit on the deck outside it
    const [, z0, , z1] = pool.pits![0]!.rect
    for (const rung of ladder.rungs) expect(rung[2] > z0 && rung[2] < z1).toBe(true)
    expect(ladder.exit[2]).toBeGreaterThan(z1)
  })

  it('the player walks off the deck into the water, swims in it (deeper than the chest: it floats, the eyes out, off the floor) and climbs out by the ladder onto the deck within a few seconds', { timeout: 120000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const room = makeRoom({ physics: world, scenery: { table: null, shelf: null, target_wall: null } as never })
    try {
      room.loadModule(poolModule)
      const ladder = pool.ladders![0]!
      const [, , , pitFront] = pool.pits![0]!.rect
      const x = AT[0] - 1
      // on the deck in front of where the pool goes, the ground under the player laid already; then the pool is laid (a room's area lays its items after it opened)
      room.look([x, 1.7, AT[2] + pitFront + 1.2], [x, 1.7, AT[2] - 10])
      room.look([x, 1.7, AT[2] - 2], [x, 1.7, AT[2] - 10])
      for (let i = 0; i < 30; i++) room.update(STEP, { live: true })
      room.spawn('furniture_pool', AT, 0)
      room.look([x, 1.7, AT[2] + pitFront + 1.2], [x, 1.7, AT[2] - 10])
      holdKey('KeyW', true)
      let lowest = Infinity
      for (let i = 0; i < 4 * 60 && room.playerPosition[2] > AT[2]; i++) {
        room.update(STEP, { live: true })
        lowest = Math.min(lowest, room.playerPosition[1] + 1.7)
      }
      holdKey('KeyW', false)
      for (let i = 0; i < 60; i++) room.update(STEP, { live: true })
      // in the water and swimming: off the deck, never down on the pool's floor, the body floats with the eyes just over the water
      const waterTop = -pool.pits![0]!.water!.level
      expect(room.log.entries({ type: 'swim' }).length).toBeGreaterThan(0)
      // down from the deck (eyes 1.7 m over it) to the water's line: in the pool, not walking over it
      expect(lowest).toBeLessThan(waterTop + 0.25)
      // lying in the water, the floor at least a body's depth under the eyes
      expect(lowest + 1.7).toBeGreaterThan(ladder.foot[1] + 0.4)
      expect(room.playerPosition[1] + 1.7).toBeGreaterThan(waterTop)
      expect(room.playerPosition[1] + 1.7).toBeLessThan(waterTop + 0.25)
      // to the foot of the ladder, facing it, and on toward it
      room.look([AT[0] + ladder.foot[0], ladder.foot[1] + 1.7, AT[2] + ladder.foot[2] - 0.6], [AT[0] + ladder.foot[0], ladder.foot[1] + 1.7, AT[2] + 10])
      holdKey('KeyW', true)
      let seconds = 0
      let climbed = false
      for (; seconds < 8 && !room.log.entries({ type: 'ladder_top' }).length; seconds += STEP) {
        room.update(STEP, { live: true })
        if (room.log.entries({ type: 'ladder_climb' }).length) climbed = true
      }
      holdKey('KeyW', false)
      for (let i = 0; i < 30; i++) room.update(STEP, { live: true })
      expect(climbed).toBe(true)
      expect(seconds).toBeLessThan(6)
      // out on the deck, in front of the pool, standing
      expect(room.playerPosition[1]).toBeGreaterThan(-0.05)
      expect(room.playerPosition[1]).toBeLessThan(0.2)
      expect(room.playerPosition[2]).toBeGreaterThan(AT[2] + pitFront)
    } finally {
      room.dispose()
      world.dispose()
    }
  })

  it('put down in the pool (a teleport, the start of a scenario) the player is not held in its slab under it: the water lifts it, it swims on and dives to the floor, never through it', { timeout: 120000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const room = makeRoom({ physics: world, scenery: { table: null, shelf: null, target_wall: null } as never })
    try {
      room.loadModule(poolModule)
      const ladder = pool.ladders![0]!
      room.spawn('furniture_pool', AT, 0)
      for (let i = 0; i < 30; i++) room.update(STEP, { live: true })
      const floor = ladder.foot[1]
      const waterTop = -pool.pits![0]!.water!.level
      room.look([AT[0] - 1.5, floor + 1.7, AT[2]], [AT[0] - 1.5, floor + 1.7, AT[2] - 10])
      expect(room.playerPosition[1]).toBeCloseTo(floor, 1)
      for (let i = 0; i < 90; i++) room.update(STEP, { live: true })
      // never under the floor, lifted to the surface with the eyes out
      expect(room.playerPosition[1]).toBeGreaterThan(floor - 0.3)
      expect(room.playerPosition[1] + 1.7).toBeGreaterThan(waterTop)
      const from = room.playerPosition[2]
      holdKey('KeyW', true)
      for (let i = 0; i < 60; i++) room.update(STEP, { live: true })
      holdKey('KeyW', false)
      // it swims on: not held in the slab
      expect(from - room.playerPosition[2]).toBeGreaterThan(0.5)
      expect(room.playerPosition[1] + 1.7).toBeGreaterThan(waterTop)
      // a dive (Ctrl) takes the eyes under and the body, lying in the water, stops on the pool's floor with the eyes a head over it (`reachUnderEyes`), never through its
      // shell; let go, the air brings it back up
      holdKey('ControlLeft', true)
      let lowest = Infinity
      for (let i = 0; i < 180; i++) {
        room.update(STEP, { live: true })
        lowest = Math.min(lowest, room.playerPosition[1] + 1.7)
      }
      holdKey('ControlLeft', false)
      expect(room.playerPosition[1] + 1.7).toBeLessThan(waterTop)
      expect(lowest).toBeGreaterThan(floor + 0.35)
      for (let i = 0; i < 240; i++) room.update(STEP, { live: true })
      expect(room.playerPosition[1] + 1.7).toBeGreaterThan(waterTop)
    } finally {
      room.dispose()
      world.dispose()
    }
  })

  it('a body whose eyes stand lower than the room\'s 1.7 m floats them out of the water all the same: the swim keeps the eyes the view is drawn from over the surface', { timeout: 120000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const room = makeRoom({ physics: world, scenery: { table: null, shelf: null, target_wall: null } as never })
    try {
      const EYES = 1.55
      room.setAvatar({ root: new THREE.Group(), update: () => undefined, standingEyeHeight: EYES })
      room.loadModule(poolModule)
      const ladder = pool.ladders![0]!
      room.spawn('furniture_pool', AT, 0)
      for (let i = 0; i < 30; i++) room.update(STEP, { live: true })
      const floor = ladder.foot[1]
      const waterTop = -pool.pits![0]!.water!.level
      room.look([AT[0] - 1.5, floor + 1.7, AT[2]], [AT[0] - 1.5, floor + 1.7, AT[2] - 10])
      for (let i = 0; i < 180; i++) room.update(STEP, { live: true })
      expect(room.log.entries({ type: 'swim' }).length).toBeGreaterThan(0)
      // the body's own eyes, not the room's 1.7 m, are the ones out of the water
      expect(room.playerPosition[1] + EYES).toBeGreaterThan(waterTop + 0.1)
      expect(room.playerPosition[1] + EYES).toBeLessThan(waterTop + 0.25)
    } finally {
      room.dispose()
      world.dispose()
    }
  })

  it('both hands take the rails: the weapon in hand goes to the body for the climb and comes back on top, and the view goes down to the hands', { timeout: 120000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const room = makeRoom({ physics: world, scenery: { table: null, shelf: null, target_wall: null } as never })
    try {
      room.loadModule(poolModule)
      const ladder = pool.ladders![0]!
      room.spawn('furniture_pool', AT, 0)
      for (let i = 0; i < 30; i++) room.update(STEP, { live: true })
      room.setTool(PISTOL)
      for (let i = 0; i < 60; i++) room.update(STEP, { live: true })
      expect(room.tool?.def.id).toBe(PISTOL)
      room.look([AT[0] + ladder.foot[0], ladder.foot[1] + 1.7, AT[2] + ladder.foot[2] - 0.6], [AT[0] + ladder.foot[0], ladder.foot[1] + 1.7, AT[2] + 10])
      holdKey('KeyW', true)
      let pitch = 0
      let tookAt = -1
      const seen: InstanceType<typeof THREE.Vector3>[] = []
      const stances: string[] = []
      for (let i = 0; i < 8 * 60 && !room.log.entries({ type: 'ladder_top' }).length; i++) {
        room.update(STEP, { live: true })
        if (tookAt < 0 && room.log.entries({ type: 'ladder_climb' }).length) tookAt = i
        if (tookAt >= 0 && i === tookAt + 30) {
          pitch = Math.asin(new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion).y)
          const hands = room.handState()
          // the first-person arms follow the targets only in the hold stance: in the rest stance of the empty hands (fists) they stay at the bottom of the view
          stances.push(hands.stance)
          const targets = hands.targets
          room.camera.updateMatrixWorld()
          for (const hand of [targets?.R, targets?.L]) {
            expect(hand).toBeTruthy()
            seen.push(new THREE.Vector3(...hand!.position).project(room.camera))
          }
        }
      }
      holdKey('KeyW', false)
      expect(tookAt).toBeGreaterThanOrEqual(0)
      // the pistol went to the body as the hands took the rails
      expect(room.log.entries({ type: 'hands_holster' }).length).toBeGreaterThan(0)
      // the eye looks down at the hands on the rails (first person shows them)
      expect(pitch).toBeLessThan(-0.4)
      // both hands on the rails are inside the first-person view, not under its bottom edge
      expect(seen).toHaveLength(2)
      expect(stances).toEqual(['hold'])
      for (const at of seen) expect(Math.abs(at.x) < 0.9 && Math.abs(at.y) < 0.9 && at.z < 1).toBe(true)
      for (let i = 0; i < 120; i++) room.update(STEP, { live: true })
      // on top it is back in the hand
      expect(room.log.entries({ type: 'hands_draw' }).length).toBeGreaterThan(0)
      expect(room.tool?.def.id).toBe(PISTOL)
    } finally {
      room.dispose()
      world.dispose()
    }
  })

  it('empty hands (fists) take the rails too: the first-person arms follow the rails, not the fists rest', { timeout: 120000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const room = makeRoom({ physics: world, scenery: { table: null, shelf: null, target_wall: null } as never })
    try {
      room.loadModule(poolModule)
      const ladder = pool.ladders![0]!
      room.spawn('furniture_pool', AT, 0)
      for (let i = 0; i < 30; i++) room.update(STEP, { live: true })
      room.setTool('fists')
      for (let i = 0; i < 30; i++) room.update(STEP, { live: true })
      expect(room.tool?.def.id).toBe('fists')
      room.look([AT[0] + ladder.foot[0], ladder.foot[1] + 1.7, AT[2] + ladder.foot[2] - 0.6], [AT[0] + ladder.foot[0], ladder.foot[1] + 1.7, AT[2] + 10])
      holdKey('KeyW', true)
      const stances: string[] = []
      let tookAt = -1
      for (let i = 0; i < 8 * 60 && !room.log.entries({ type: 'ladder_top' }).length; i++) {
        room.update(STEP, { live: true })
        if (tookAt < 0 && room.log.entries({ type: 'ladder_climb' }).length) tookAt = i
        if (tookAt >= 0 && i === tookAt + 30) stances.push(room.handState().stance)
      }
      holdKey('KeyW', false)
      expect(stances).toEqual(['hold'])
    } finally {
      room.dispose()
      world.dispose()
    }
  })
})
