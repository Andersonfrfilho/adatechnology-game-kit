import { describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltEngine } from '@adatechnology/game-physics-jolt'

import { skeleton } from '@adatechnology/game-characters'

import { WALKERS, createPedestrianFlow, pressedCrowd } from '../src'
import type { PedestrianBump } from '../src'

/**
 * The chain of a bump (owner, 2026-12-21: "efeito em cadeia de esbarrão e queda"): a body a bump throws down or off its feet is a moving mass for the ones its trunk reaches. The scene is a cluster of
 * 15 (3 across, 5 deep; the even ones walking away at 1.1 m/s, the others standing), the player coming at the last one from behind at a jog, a run or a sprint. Counted: who falls, who
 * stumbles, and how far down the line it goes, by how close they stand. Nothing but `bumpOf` decides when it stops.
 *
 * The numbers (mean of 8 seeds, `CHAIN_TABLE=1 npx vitest run tests/pedestrian-chain.test.ts -t "prints the table"`), with `CHAIN_RULES` as they are (rod of 1.4 m, push of 2 m/s at full energy, `decay` 0.6, end mass m / 3;
 * `bump-chain.ts` gives the formulas). Per cell: falls, stumbles and jolts per trial; the farthest row (0 the first) a body fell or stumbled at; second-hand bumps; the deepest chain and most bodies down in
 * one trial; falls and stumbles without the chain:
 *   spacing speed | falls stag twist | reach chains | depth down | no chain: falls stag
 *   0.5  2.8 | 0    1    0.25 |  0     0.13| 0 1 | 0    1
 *   0.5  3.65| 0    1    0.25 |  0     0.13| 0 1 | 0    1
 *   0.5  5   | 0.63 0.88 0.25 |  1     1.63| 1 2 | 0.63 0.38
 *   0.8  2.8 | 0    1    0.13 |  0     0   | 0 1 | 0    1
 *   0.8  3.65| 1    0    0    |  0     0.88| 0 1 | 1    0
 *   0.8  5   | 1    0    0.63 |  0     1.25| 1 1 | 1    0
 *   1.2  2.8 | 0    0.63 0.5  | -0.38  0   | 0 1 | 0    0.63
 *   1.2  3.65| 1    0    0.13 |  0     0   | 0 1 | 1    0
 *   1.2  5   | 1    0    0.63 |  0     0.5 | 1 1 | 1    0
 * A crowd pressed together (`pressedCrowd`: 6 x 6 standing, 0.5 m between axes in hexagonal packing = 4.6 people/m2; the density of a queue or a show; Fruin's levels of service for queues put the
 * jammed end of the scale at about 4 to 5 people/m2, quoted from memory, not checked here), 8 seeds, `CHAIN_TABLE=1 ... -t "pressed crowd"`: falls stag | depth 2 or more (share of trials) | deepest | most down | no chain: falls stag
 *   2.8  | 8.13 1.38 | 1 | 3 | 13 | 1.25 0
 *   3.65 | 7.88 0.75 | 1 | 3 | 13 | 1.25 0
 *   5    | 9.75 1.13 | 1 | 3 | 14 | 1.63 0
 * (the loose cells above have the walkers' steering apart on and no `crowdedGap`; the pressed ones have `separationPush` 0 and `crowdedGap` 0.15: no room to spread, a stumble with a body against it is a fall)
 * With the rod's own physics (the head of a toppling body tops out near 2.5 m/s, and meets with a third of the mass) the chain is weak: second-hand bumps happen (and fell or stumble a body only at a sprint
 * into bodies 0.5 m apart, one more at most), but a body hit by a falling one mostly takes a jolt. Nothing was inflated to make it a domino.
 */
let engine: JoltEngine | null = null

type Line = {
  readonly falls: number
  readonly staggers: number
  readonly twists: number
  /** The farthest row (0 the first the player reaches) a body fell or stumbled at, counted by who fell/stumbled the last. */
  readonly reach: number
  /** Second-hand bumps (a body thrown on another one) and the longest chain of bodies they went through. */
  readonly chains: number
  readonly depth: number
  readonly bumps: readonly PedestrianBump[]
}

const COUNT = 15
/** A crowd pressed together (the room's `dense` street): bodies standing 0.5 m apart (axes: the shoulders touch) in the closest packing (rows 0.866 x 0.5 m apart, each between two of the row before), 6 across and 6 deep: 4.6 people/m2. */
const PRESSED = { across: 6, count: 36, hex: true }
/** The body a chain bump hit: the one the player's fall threw is `a`, else `b`. */
const hitOf = (bump: PedestrianBump): number | 'player' => (bump.chain!.from === 'player' ? bump.a : bump.b)
const queue = async (spacing: number, speed: number, options: { readonly chain?: skeleton.ChainRules | null; readonly seed?: number; readonly seconds?: number; readonly across?: number; readonly count?: number; readonly standing?: boolean; readonly hex?: boolean } = {}): Promise<Line> => {
  engine ??= await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  const across = options.across ?? 3
  const count = options.count ?? COUNT
  const walking = (id: number): boolean => !options.standing && id % 2 === 0
  // a few centimetres off the grid, the same for the same body (people never stand on a grid)
  const jitter = (id: number): number => (((id * 2654435761) >>> 0) % 1000) / 1000 * 0.12 - 0.06
  const flow = createPedestrianFlow({
    seed: options.seed ?? 4,
    count,
    physics: { loop },
    street: { centre: [0, 8], length: 6, width: 30 },
    chain: options.chain,
    // a pressed crowd has no room to spread (the walkers' own steering apart is off) nor to step (a stumble with a body against it is a fall)
    ...(options.hex ? { numbers: pressedCrowd({ seed: options.seed ?? 4 }).numbers } : {}),
    // the queue runs along z, the first person the farthest ahead; the walkers go on the same way, the others stand where they are
    behaviour: options.hex
      ? pressedCrowd({ seed: options.seed ?? 4 }).behaviour
      : {
          ...WALKERS,
          startOf: (id) => [((id % across) - (across - 1) / 2) * spacing + (Math.floor(id / across) % 2 === 1 ? spacing / 2 : 0) + jitter(id + 97 * (options.seed ?? 4)), 2 + Math.floor(id / across) * spacing],
          speedOf: (_kind, _random) => 1.1,
          goalOf: (agent) => (walking(agent.id) ? [agent.x, 28] : [agent.x, agent.z]),
          anticipates: false,
        },
  })
  const player = world.createCharacter({ position: [0, 0, -4], radius: 0.3, halfHeight: 0.55, mass: 75, strength: 400, shadow: 'character' })
  const feet = new Float64Array(3)
  const bumps: PedestrianBump[] = []
  const staggered = new Set<number>()
  const fell = new Set<number>()
  const hit = new Set<number>()
  let last = -4
  let peak = 0
  let go = speed
  for (let f = 0; f < 60 * (options.seconds ?? 8); f++) {
    // the player runs until it touches the first body and stops there (the room's driver lets the keys go at the contact): what comes after is the chain's
    if (bumps.some((bump) => bump.b === 'player')) go = 0
    world.moveCharacter(player, 0, go, 1 / 60)
    world.readCharacter(player, feet, 0)
    const moved = (feet[2]! - last) * 60
    last = feet[2]!
    peak = Math.max(moved, peak - 2 / 60)
    flow.setExternal({ x: feet[0]!, z: feet[2]!, vx: 0, vz: moved, yaw: 0, mass: 75, radius: 0.3, skin: 0.036, impact: [0, peak] })
    loop.step(1 / 60)
    for (const bump of flow.step(1 / 60)) {
      bumps.push(bump)
    }
    for (const agent of flow.agents) {
      if (agent.state === 'fall') fell.add(agent.id)
      if (agent.state === 'stagger') staggered.add(agent.id)
      if (agent.reaction) hit.add(agent.id)
    }
  }
  // rows counted from the one the player reaches (row 0)
  const placeOf = (id: number): number => Math.floor(id / across)
  const touched = [...fell, ...staggered]
  const line: Line = {
    falls: fell.size,
    staggers: [...staggered].filter((id) => !fell.has(id)).length,
    twists: [...hit].filter((id) => !fell.has(id) && !staggered.has(id)).length,
    reach: touched.length ? Math.max(...touched.map(placeOf)) : -1,
    chains: flow.stats.chains,
    depth: flow.stats.chainDepth,
    bumps,
  }
  // one engine world per trial: Jolt's memory is small and does not come back by itself
  flow.dispose()
  world.dispose()
  return line
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8]
type Mean = { readonly falls: number; readonly staggers: number; readonly twists: number; readonly reach: number; readonly chains: number; readonly depth: number; readonly down: number }
/** The cluster at `spacing` run into at `speed` over `SEEDS`: the mean of each count, the deepest chain and the most bodies down (fallen or stumbling) in one trial. */
const mean = async (spacing: number, speed: number, chain?: skeleton.ChainRules | null): Promise<Mean> => {
  const all: Line[] = []
  for (const seed of SEEDS) all.push(await queue(spacing, speed, { seed, chain }))
  const avg = (pick: (line: Line) => number): number => +(all.reduce((sum, line) => sum + pick(line), 0) / all.length).toFixed(2)
  return { falls: avg((l) => l.falls), staggers: avg((l) => l.staggers), twists: avg((l) => l.twists), reach: avg((l) => l.reach), chains: avg((l) => l.chains), depth: Math.max(...all.map((l) => l.depth)), down: Math.max(...all.map((l) => l.falls + l.staggers)) }
}

describe('the chain of a bump', () => {
  it('a body thrown by the player hits the ones behind it: without the chain there is no second-hand bump, with it there is, from a body that is down or stumbling', { timeout: 120000 }, async () => {
    let seen = 0
    for (const seed of SEEDS) {
      const without = await queue(0.5, 5, { seed, chain: null })
      expect(without.chains).toBe(0)
      expect(without.bumps.filter((bump) => bump.chain)).toEqual([])
      const one = await queue(0.5, 5, { seed })
      const second = one.bumps.filter((bump) => bump.chain)
      expect(second.length).toBe(one.chains)
      seen += second.length
      for (const bump of second) {
        expect(bump.chain!.generation).toBeGreaterThanOrEqual(1)
        // the one thrown was itself hit before, by the player or by another one thrown, and the one it hit felt it
        expect(bump.bump.closing).toBeGreaterThan(0)
        expect(bump.bump.b.request.energy).toBeGreaterThan(0)
        expect(one.bumps.some((first) => first.time <= bump.time && (first.b === bump.a || first.a === bump.a))).toBe(true)
      }
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('dies out: a body is hit once by one thrown, and at ordinary spacing the push never takes the crowd: at most 5 of 15 down (3 from 0.8 m), a chain no deeper than 3', { timeout: 300000 }, async () => {
    for (const spacing of [0.5, 0.8, 1.2]) {
      for (const speed of [2.8, 3.65, 5]) {
        for (const seed of SEEDS) {
          const line = await queue(spacing, speed, { seed })
          expect(line.falls + line.staggers, `spacing ${spacing}, speed ${speed}, seed ${seed}`).toBeLessThanOrEqual(5)
          expect(line.depth).toBeLessThanOrEqual(3)
          if (spacing >= 0.8) expect(line.falls + line.staggers).toBeLessThanOrEqual(3)
          // one fall hits a body once: no pair of (thrown, hit) twice
          const pairs = line.bumps.filter((bump) => bump.chain).map((bump) => `${bump.a}:${bump.b}`)
          expect(new Set(pairs).size).toBe(pairs.length)
        }
      }
    }
  })

  it('passes on less than it received: the push a thrown body gives is under the one that threw it', { timeout: 120000 }, async () => {
    let compared = 0
    for (const seed of SEEDS) {
      const line = await queue(0.5, 5, { seed })
      for (const [i, bump] of line.bumps.entries()) {
        if (!bump.chain || bump.chain.from === 'player') continue
        // what the thrower itself took, in the bump that threw it (the player's or another's)
        const received = line.bumps.slice(0, i).filter((first) => (first.b === bump.a && first.chain?.from !== 'player') || (first.a === bump.a && first.b !== 'player' && !first.chain)).map((first) => (first.b === bump.a ? first.bump.b.request.energy : first.bump.a.request.energy))
        const took = line.bumps.slice(0, i).filter((first) => first.b === 'player' && first.a === bump.a).map((first) => first.bump.a.request.energy)
        const energy = Math.max(0, ...received, ...took)
        if (energy === 0) continue
        compared++
        expect(bump.bump.b.request.energy).toBeLessThan(energy)
      }
    }
    expect(compared).toBeGreaterThan(0)
  })

  it('is the same for the same seed, and a body takes a chain bump at most once in `reactEvery` s (the safety limit, not a count of levels)', { timeout: 120000 }, async () => {
    const one = await queue(0.5, 5, { seed: 3 })
    const two = await queue(0.5, 5, { seed: 3 })
    expect(one.bumps.map((bump) => [bump.time, bump.a, bump.b, bump.bump.b.outcome.kind])).toEqual(two.bumps.map((bump) => [bump.time, bump.a, bump.b, bump.bump.b.outcome.kind]))
    const every = skeleton.CHAIN_RULES.reactEvery
    for (const seed of SEEDS) {
      const line = await queue(0.5, 5, { seed })
      const last = new Map<number | 'player', number>()
      for (const bump of line.bumps.filter((b) => b.chain)) {
        const hit = hitOf(bump)
        const before = last.get(hit)
        if (before !== undefined) expect(bump.time - before).toBeGreaterThanOrEqual(every - 1e-9)
        last.set(hit, bump.time)
      }
    }
    // with a limit of 10 s a body takes one chain bump and no more in the whole run
    const slow = await queue(0.5, 5, { seed: 3, chain: { ...skeleton.CHAIN_RULES, reactEvery: 10 } })
    const once = new Set<number | 'player'>()
    for (const bump of slow.bumps.filter((b) => b.chain)) {
      const hit = hitOf(bump)
      expect(once.has(hit)).toBe(false)
      once.add(hit)
    }
  })

  it('the player is a body of the chain too: one a walker falls on is felled or staggered by it, and the player down throws the walkers it falls on', { timeout: 120000 }, async () => {
    engine ??= await createJoltEngine()
    const world: PhysicsWorld = engine.createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const loop = createPhysicsLoop(world)
    // body 0 runs at 5 m/s into body 1 standing, which is thrown onto the player standing behind it
    const flow = createPedestrianFlow({
      seed: 2,
      count: 2,
      physics: { loop },
      street: { centre: [0, 4], length: 6, width: 12 },
      behaviour: { ...WALKERS, startOf: (id) => [0, id === 0 ? 0 : 1.5], speedOf: (_kind, _random) => 0, goalOf: (agent) => [agent.x, agent.z], anticipates: false },
    })
    const player = world.createCharacter({ position: [0, 0, 2.5], radius: 0.3, halfHeight: 0.55, mass: 75, strength: 400, shadow: 'character' })
    const feet = new Float64Array(3)
    const onPlayer: PedestrianBump[] = []
    const first = flow.agents[0]!
    for (let f = 0; f < 60 * 4; f++) {
      if (f === 0) Object.assign(first, { cruise: 5, vx: 0, vz: 5, goal: [0, 20] })
      world.readCharacter(player, feet, 0)
      world.moveCharacter(player, 0, 0, 1 / 60)
      flow.setExternal({ x: feet[0]!, z: feet[2]!, vx: 0, vz: 0, yaw: Math.PI, mass: 75, radius: 0.3 })
      loop.step(1 / 60)
      onPlayer.push(...flow.step(1 / 60).filter((bump) => bump.b === 'player'))
    }
    const chained = onPlayer.filter((bump) => bump.chain)
    flow.dispose()
    world.dispose()
    expect(chained.length).toBeGreaterThan(0)
    expect(chained[0]!.a).toBe(1)
    expect(chained[0]!.chain!.generation).toBeGreaterThanOrEqual(1)
    expect(chained[0]!.bump.b.request.energy).toBeGreaterThan(0)
  })

  it('the player falling throws the walkers its trunk falls on', { timeout: 60000 }, async () => {
    engine ??= await createJoltEngine()
    const world: PhysicsWorld = engine.createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const loop = createPhysicsLoop(world)
    const flow = createPedestrianFlow({
      seed: 2,
      count: 2,
      physics: { loop },
      street: { centre: [0, 4], length: 6, width: 12 },
      behaviour: { ...WALKERS, startOf: (id) => [id === 0 ? 0.1 : -2, 1.7], speedOf: (_kind, _random) => 0, goalOf: (agent) => [agent.x, agent.z], anticipates: false },
    })
    // the player at the origin thrown forward (+z) at the walker 1.7 m ahead, over 0.75 s
    const thrown = skeleton.topplingOf({ outcome: { kind: 'fall', ratio: 1, margin: 1, steps: 0, hard: false, side: 'forward', spin: 0 }, request: { direction: [0, 1], cause: 'bump', energy: 1, balance: { base: 'standing', tiredness: 0 }, spin: 0, give: 1 }, kick: [0, 1] }, 1)!
    const hits: PedestrianBump[] = []
    for (let f = 0; f < 60 * 2; f++) {
      flow.setExternal({ x: 0, z: 0, vx: 0, vz: 0, yaw: 0, mass: 75, radius: 0.3, ...(f / 60 < thrown.seconds ? { toppling: { fall: thrown, at: f / 60, from: [0, 0] as const } } : {}) })
      loop.step(1 / 60)
      hits.push(...flow.step(1 / 60).filter((bump) => bump.chain))
    }
    flow.dispose()
    world.dispose()
    expect(hits.length).toBe(1)
    expect(hits[0]!.chain!.from).toBe('player')
    expect(hits[0]!.a).toBe(0)
    expect(hits[0]!.bump.a.request.energy).toBeGreaterThan(0)
  })

  it('in a pressed crowd (4.6 people/m2, shoulders touching, no room to step) the chain goes past one level, most of the time at a run, and still dies out', { timeout: 300000 }, async () => {
    // measured over SEEDS (`prints the pressed crowd`, `pressedCrowd` of the kit): every trial goes 2 deep or more at 2.8, 3.65 and 5 m/s (3 the deepest); falls a trial 8.1, 7.9 and 9.8 (1.25, 1.25 and 1.63
    // without the chain), the most down in one trial 13, 13 and 14 of 36. The bounds are under those measures, not at them
    for (const speed of [3.65, 5]) {
      let deep = 0
      let falls = 0
      let plain = 0
      for (const seed of SEEDS) {
        const line = await queue(0.5, speed, { seed, ...PRESSED, standing: true })
        const without = await queue(0.5, speed, { seed, ...PRESSED, standing: true, chain: null })
        if (line.depth >= 2) deep++
        falls += line.falls
        plain += without.falls
        expect(line.falls + line.staggers, `speed ${speed}, seed ${seed}`).toBeLessThanOrEqual(PRESSED.count / 2)
      }
      expect(deep, `speed ${speed}`).toBeGreaterThanOrEqual(SEEDS.length * 0.75)
      expect(falls).toBeGreaterThan(plain * 2)
    }
  })

  it('prints the pressed crowd', { timeout: 600000 }, async () => {
    if (!process.env.CHAIN_TABLE) return
    const rows: string[] = ['pressed 0.5 m, 6x6 standing | speed | falls staggers | depth>=2 share | depth>=1 share | deepest | most down | no chain: falls staggers']
    for (const speed of [2.8, 3.65, 5]) {
      const on: Line[] = []
      const off: Line[] = []
      for (const seed of SEEDS) {
        on.push(await queue(0.5, speed, { seed, ...PRESSED, standing: true }))
        off.push(await queue(0.5, speed, { seed, ...PRESSED, standing: true, chain: null }))
      }
      const avg = (all: Line[], pick: (line: Line) => number): number => +(all.reduce((sum, line) => sum + pick(line), 0) / all.length).toFixed(2)
      rows.push(`${speed} | ${avg(on, (l) => l.falls)} ${avg(on, (l) => l.staggers)} | ${avg(on, (l) => (l.depth >= 2 ? 1 : 0))} | ${avg(on, (l) => (l.depth >= 1 ? 1 : 0))} | ${Math.max(...on.map((l) => l.depth))} | ${Math.max(...on.map((l) => l.falls + l.staggers))} | ${avg(off, (l) => l.falls)} ${avg(off, (l) => l.staggers)}`)
    }
    console.log(rows.join('\n'))
  })

  it('prints the table', { timeout: 600000 }, async () => {
    if (!process.env.CHAIN_TABLE) return
    const rows: string[] = ['spacing speed | mean falls staggers twists | mean reach (rows) chains | deepest chain, most down in one | without the chain: falls staggers']
    for (const spacing of [0.5, 0.8, 1.2]) {
      for (const speed of [2.8, 3.65, 5]) {
        const one = await mean(spacing, speed)
        const off = await mean(spacing, speed, null)
        rows.push(`${spacing} ${speed} | ${one.falls} ${one.staggers} ${one.twists} | ${one.reach} ${one.chains} | ${one.depth} ${one.down} | ${off.falls} ${off.staggers}`)
      }
    }
    console.log(rows.join('\n'))
  })
})
