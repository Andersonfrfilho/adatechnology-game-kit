import { skeleton as pure } from '@adatechnology/game-characters'
import { STREET_KINDS, createImpactTracker, nearestOnFootprint } from '@adatechnology/game-crowd'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinStreet } from '../src/test-area/mannequin-street'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * Jumping into the pressed crowd of the room does not go through its bodies as they are drawn (owner, 2026-12-22: "quando eu pulei na multidão espremida eu atravessei os personagens"): from the
 * frame a walker's fall begins to the end of its getting up, what bars the way is as high as the body drawn (`drawnFootprintOf`), and the one who jumps on it lands on it or slides off.
 */
const JUMP = 3.99

describe('the pressed crowd of the room', () => {
  it.each([
    ['walking', 1.6],
    ['running', 5],
  ] as const)('lets nobody through a drawn body: the player jumps into it %s', async (name, speed) => {
    const skeletons = new Map<string, pure.Skeleton>()
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const loop = createPhysicsLoop(world)
    const at = new Float64Array(3)
    let playing = false
    const track = createImpactTracker()
    const street = createMannequinStreet({
      THREE: () => THREE,
      scene: () => new THREE.Scene(),
      physics: () => loop,
      grid: GRID_ROW,
      skeletonOf: (body) => {
        let found = skeletons.get(body.id)
        if (!found) skeletons.set(body.id, (found = pure.buildSkeleton(mannequinMeasuresOf(body))))
        return found
      },
      animationOf: (skeleton, id) => [...pure.bodyAnimationsOf(skeleton), ...pure.ground.groundAnimationsOf(skeleton)].find((animation) => animation.id === id),
      solve: (_kind, _input, here, wanted, apply, settled) =>
        setTimeout(() => {
          if (wanted()) apply(here())
          settled()
        }, 0),
      player: () => (playing ? { x: at[0]!, z: at[2]!, yaw: 0, mass: 75, radius: 0.3 } : null),
      pushPlayer: () => null,
      kinds: [STREET_KINDS[0]!],
    })
    await street.warm()
    street.start(36, { seed: 1, centre: [0, 0], drawing: 'gpu', pressed: true })
    while (street.stats.built < 36 || street.stats.clipsDone < street.stats.clipsAsked) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      loop.step(1 / 60)
      street.step(1 / 60)
    }
    const me = world.createCharacter({ position: [0.1, 0, -3.2], radius: 0.3, halfHeight: 0.6, mass: 75, strength: 400, stepHeight: 0.4, shadow: 'agent' })
    loop.add({ beforeStep: (h: number) => world.moveCharacter(me, 0, speed, h) }, 'actors')
    world.readCharacter(me, at, 0)
    playing = true
    let jumps = 0
    let inside = 0
    let first = ''
    // through the falls, the lies and the first getting ups, pushing on all the while
    for (let f = 0; f < 60 * 10; f++) {
      if (world.characterSupported(me) && at[2]! > -2 && at[2]! < 2 && f % 20 === 0) {
        world.pushCharacter(me, [0, 75 * JUMP, 0])
        jumps++
      }
      loop.step(1 / 60)
      world.readCharacter(me, at, 0)
      track.step(at[0]!, at[2]!, 1 / 60)
      street.step(1 / 60)
      for (const agent of street.flow!.agents) {
        const walker = street.walker(agent.id)!
        const floor = walker.down ? street.flow!.footprintOf(agent.id) : null
        const near = floor ? nearestOnFootprint(floor, at[0]!, at[2]!).d : Math.hypot(walker.x - at[0]!, walker.z - at[2]!)
        const height = floor?.height ?? 1.7
        // the player's axis within the body's own thickness, and its feet lower than the body's top: inside it
        if (near < 0.25 && at[1]! < height - 0.12) {
          inside++
          if (!first) first = `t ${(f / 60).toFixed(2)} s, ${walker.down ?? walker.state}, body ${height.toFixed(2)} m high, feet at ${at[1]!.toFixed(2)} m, ${(near * 100).toFixed(0)} cm off its axis`
        }
      }
    }
    const falls = street.stats.flow!.falls
    console.log(`street-jump: ${name}: ${jumps} jumps, ${falls} falls, player to z ${at[2]!.toFixed(2)}, ${inside} frames inside a drawn body ${first}`)
    street.stop()
    world.dispose()
    expect(jumps).toBeGreaterThan(0)
    expect(falls).toBeGreaterThan(0)
    expect(inside).toBe(0)
  }, 240_000)
})
