import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '@adatechnology/game-characters'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltEngine } from '@adatechnology/game-physics-jolt'

import { WALKERS, createPedestrianFlow } from '../src'
import type { PedestrianBehaviour } from '../src'

/**
 * The player falls when it is taken by surprise (owner, 2026-12-21: "cai se pego de surpresa"): it reads whether it saw the other coming by the walkers' own rule (`prepared`: on its feet and the
 * other within the 60 degrees of its front it braces for), so running backwards or across into a walker it falls as a walker surprised does, and running at it head on it braces and stumbles. Staged: a common
 * walker (60 kg) standing still, the player (75 kg) running into it at the room's gaits (`PLAYER_GAITS` of game-characters-three: 3.6 m/s ahead, 0.74 of it backwards), facing `facing` degrees
 * off the way it runs. The give of each body is drawn from the flow's seed: the rates are over `SEEDS` seeds.
 */
let engine: JoltEngine | null = null

const SEEDS = 20
const RUN = 3.6
const RUN_BACKWARDS = RUN * 0.74

/** The player's own outcome and base of its first bump with the walker, running `speed` m/s along +z facing `facing` degrees off it. */
const runInto = async (seed: number, speed: number, facing: number, toppling?: pure.Toppling): Promise<{ kind: string; base: string }> => {
  engine ??= await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  const behaviour: PedestrianBehaviour = { ...WALKERS, id: 'standing', anticipates: false, startOf: () => [0, 2], speedOf: () => 1.3, goalOf: (agent) => [agent.x, agent.z] }
  const flow = createPedestrianFlow({ seed, count: 1, behaviour, physics: { loop }, kinds: [{ id: 'common', mass: 60, radius: 0.23, speed: [1.3, 1.3], share: 1 }], numbers: { separationPush: 0 } })
  try {
    Object.assign(flow.agents[0]!, { cruise: 0, vx: 0, vz: 0 })
    const yaw = (facing * Math.PI) / 180
    let z = 0
    for (let f = 0; f < 120; f++) {
      z += speed / 60
      flow.setExternal({ x: 0, z, vx: 0, vz: speed, yaw, mass: 75, radius: 0.25, skin: 0.02, ...(toppling ? { toppling: { fall: toppling, at: f / 60, from: [0, 0] } } : {}) })
      loop.step(1 / 60)
      for (const bump of flow.step(1 / 60)) if (bump.b === 'player' && !bump.chain) return { kind: bump.bump.b.outcome.kind, base: bump.bump.b.request.balance.base }
    }
    return { kind: 'none', base: 'none' }
  } finally {
    flow.dispose()
    world.dispose()
  }
}

const rateOf = async (speed: number, facing: number): Promise<{ falls: number; kinds: Record<string, number>; bases: Set<string> }> => {
  const kinds: Record<string, number> = {}
  const bases = new Set<string>()
  for (let seed = 1; seed <= SEEDS; seed++) {
    const seen = await runInto(seed, speed, facing)
    kinds[seen.kind] = (kinds[seen.kind] ?? 0) + 1
    bases.add(seen.base)
  }
  return { falls: (kinds.fall ?? 0) / SEEDS, kinds, bases }
}

describe('the player taken by surprise', () => {
  it('running backwards into a common walker it falls; running at it head on it braces and stumbles', async () => {
    const back = await rateOf(RUN_BACKWARDS, 180)
    const ahead = await rateOf(RUN, 0)
    console.log(`pedestrian-player-surprise: backwards at ${RUN_BACKWARDS.toFixed(2)} m/s ${JSON.stringify(back.kinds)} (${[...back.bases].join(',')}); head on at ${RUN} m/s ${JSON.stringify(ahead.kinds)} (${[...ahead.bases].join(',')}) in ${SEEDS} seeds`)
    expect(back.bases).toEqual(new Set(['turned']))
    expect(back.falls).toBe(1)
    expect(ahead.bases).toEqual(new Set(['running']))
    expect(ahead.falls).toBe(0)
    expect(ahead.kinds.stagger).toBe(SEEDS)
  }, 120_000)

  it('reads its view: across (out of the 60 degrees it braces for) it falls, within them it braces', async () => {
    const field = 60
    const outside = await rateOf(RUN, field + 20)
    const inside = await rateOf(RUN, field - 20)
    console.log(`pedestrian-player-surprise: across at ${RUN} m/s, ${field + 20} degrees off ${JSON.stringify(outside.kinds)} (${[...outside.bases].join(',')}); ${field - 20} degrees off ${JSON.stringify(inside.kinds)} (${[...inside.bases].join(',')})`)
    expect(outside.bases).toEqual(new Set(['one-leg']))
    expect(outside.falls).toBe(1)
    expect(inside.bases).toEqual(new Set(['running']))
    expect(inside.falls).toBe(0)
  }, 120_000)

  it('stumbling (its own toppling under way) it braces for nothing, as a walker that is not walking: head on it falls where on its feet it stumbles', async () => {
    // a light stumble to its left, long enough to last the run in (the toppling's seconds)
    const stumble = pure.topplingOf({ outcome: { kind: 'stagger', steps: 1, hard: false, ratio: 0.6, margin: 1, side: 'left', spin: 0 }, request: { direction: [1, 0], cause: 'bump', energy: 0.05, balance: { base: 'standing', tiredness: 0 }, spin: 0, give: 1 }, kick: [0.2, 0] }, 3)
    expect(stumble).not.toBeNull()
    const kinds: Record<string, number> = {}
    const bases = new Set<string>()
    for (let seed = 1; seed <= SEEDS; seed++) {
      const seen = await runInto(seed, RUN, 0, stumble!)
      kinds[seen.kind] = (kinds[seen.kind] ?? 0) + 1
      bases.add(seen.base)
    }
    console.log(`pedestrian-player-surprise: stumbling, head on at ${RUN} m/s ${JSON.stringify(kinds)} (${[...bases].join(',')})`)
    expect(bases).toEqual(new Set(['one-leg']))
    expect(kinds.fall).toBe(SEEDS)
  }, 120_000)
})
