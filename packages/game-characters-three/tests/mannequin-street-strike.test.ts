import { skeleton as pure } from '@adatechnology/game-characters'
import { STREET_KINDS } from '@adatechnology/game-crowd'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinStreet } from '../src/test-area/mannequin-street'
import { kickBlowOf, punchBlowOf, shoveBlowOf } from '../src/test-area/mannequin-street-blows'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The player's blows on the walkers of the street (2026-12-21: "estou batendo neles e nada está acontecendo"): the nearest walker in the blow's reach and cone takes it as a bump's reaction, the
 * player's own punch, kick and shove forces read through `mannequin-street-blows`, and once it is over the walker is back in the flow.
 */
const skeletons = new Map<string, pure.Skeleton>()
const skeletonOfBody = (body: (typeof GRID_ROW)[number]): pure.Skeleton => {
  let found = skeletons.get(body.id)
  if (!found) skeletons.set(body.id, (found = pure.buildSkeleton(mannequinMeasuresOf(body))))
  return found
}
const REACH = 1.2
const CONE = (35 * Math.PI) / 180

/** A street of one walker at rest, the player 0.8 m in front of it looking at it (the room's yaw 0 looks down -z: the player is at +z of the walker). */
const laid = async (): Promise<{ street: ReturnType<typeof createMannequinStreet>; frame: (seconds: number) => void; player: { x: number; z: number; yaw: number }; away: { x: number; z: number; yaw: number }; dispose: () => void }> => {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  const street = createMannequinStreet({
    THREE: () => THREE,
    scene: () => new THREE.Scene(),
    physics: () => loop,
    grid: GRID_ROW,
    skeletonOf: skeletonOfBody,
    animationOf: (skeleton, id) => [...pure.bodyAnimationsOf(skeleton), ...pure.ground.groundAnimationsOf(skeleton)].find((animation) => animation.id === id),
    solve: (_kind, _input, here, wanted, apply, settled) =>
      setTimeout(() => {
        if (wanted()) apply(here())
        settled()
      }, 0),
    player: () => null,
    pushPlayer: () => null,
    kinds: [STREET_KINDS[0]!],
  })
  street.start(1, { seed: 5, centre: [0, 0], drawing: 'gpu' })
  // the flow in the loop, no drawing (the bodies are built by `street.step`, which this test does not call: the drawing of the reaction is measured in the browser, `golpes-rua.mjs`)
  const frame = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      loop.step(1 / 60)
      street.flow!.step(1 / 60)
    }
  }
  // it stands: the flow decides nothing for it until it is struck
  const agent = street.flow!.agents[0]!
  Object.assign(agent, { vx: 0, vz: 0, distracted: 1000, nextRoll: 1000 })
  frame(0.05)
  const at = { x: agent.x, z: agent.z }
  return { street, frame, player: { x: at.x, z: at.z + 0.8, yaw: 0 }, away: { x: at.x, z: at.z - 0.8, yaw: 0 }, dispose: () => { street.stop(); world.dispose() } }
}

describe('a blow of the player on a walker of the street', () => {
  it('a jab to the body takes it in a reaction, the walker leaves the walk and is back in it afterwards', async () => {
    const run = await laid()
    const walker = run.street.flow!.agents[0]!
    walker.yaw = 0
    const hit = run.street.strike({ ...punchBlowOf(0.5, 'body'), player: run.player, reach: REACH, angle: CONE })
    expect(hit?.id).toBe(0)
    expect(['twist', 'stagger']).toContain(hit?.kind)
    run.frame(0.1)
    expect(walker.reaction?.outcome.kind).toBe(hit!.kind)
    expect(walker.state).not.toBe('walking')
    run.frame(14)
    expect(walker.state).toBe('walking')
    run.dispose()
  }, 120_000)

  it('a strong blow throws it down: a cross to the head, a sweep, a shove; and it gets up again', async () => {
    for (const force of [punchBlowOf(0.8, 'head'), kickBlowOf('foot'), shoveBlowOf(90)]) {
      const run = await laid()
      const walker = run.street.flow!.agents[0]!
      walker.yaw = 0
      const hit = run.street.strike({ ...force, player: run.player, reach: REACH, angle: CONE })
      expect(hit?.kind).toBe('fall')
      run.frame(0.1)
      expect(walker.state).toBe('fall')
      expect(walker.reaction?.outcome.kind).toBe('fall')
      // a body on the floor is not struck again
      expect(run.street.strike({ ...punchBlowOf(0.8, 'head'), player: run.player, reach: REACH, angle: CONE })).toBeNull()
      run.frame(15)
      expect(walker.state).not.toBe('fall')
      run.dispose()
    }
  }, 240_000)

  it('a blow that misses does nothing: out of reach, or the player looking away', async () => {
    const run = await laid()
    const walker = run.street.flow!.agents[0]!
    const far = { ...run.player, z: run.player.z + 2 }
    expect(run.street.strike({ ...punchBlowOf(0.8, 'head'), player: far, reach: REACH, angle: CONE })).toBeNull()
    expect(run.street.strike({ ...punchBlowOf(0.8, 'head'), player: { ...run.player, yaw: Math.PI }, reach: REACH, angle: CONE })).toBeNull()
    run.frame(0.2)
    expect(walker.reaction).toBeNull()
    expect(walker.state).toBe('walking')
    run.dispose()
  }, 120_000)

  it('is deterministic: the same blow on the same street gives the same reaction and the same aftermath', async () => {
    const once = async (): Promise<unknown> => {
      const run = await laid()
      const walker = run.street.flow!.agents[0]!
      walker.yaw = 0
      const hit = run.street.strike({ ...punchBlowOf(0.5, 'body'), player: run.player, reach: REACH, angle: CONE })
      const states: string[] = []
      for (let i = 0; i < 60; i++) {
        run.frame(0.25)
        states.push(walker.state)
      }
      const seen = { hit, states, stats: { ...run.street.flow!.stats }, x: Math.round(walker.x * 1000), z: Math.round(walker.z * 1000) }
      run.dispose()
      return seen
    }
    expect(await once()).toEqual(await once())
  }, 240_000)
})
