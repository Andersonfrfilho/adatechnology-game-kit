import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { JoltEngine } from '@adatechnology/game-physics-jolt'

import { skeleton } from '@adatechnology/game-characters'

import { PEDESTRIAN_DEFAULTS, STREET_KINDS, WALKERS, createPedestrianFlow, nearestOnFootprint } from '../src'
import type { FlowExternal, Pedestrian, PedestrianBump, PedestrianFlow, PedestrianFlowOptions } from '../src'

/**
 * People walking a street (owner, 2026-12-20: "o teste de esbarrões poderia ser feito em um cenário de várias pessoas caminhando"): seeded walkers crossing a street, stepping round each other and
 * now and then failing to, without drawing. The bodies walk in the engine (Jolt, the kit's world: a floor and nothing else); the same seed gives the same bumps at any frame rate.
 */
let engine: JoltEngine | null = null
const made: (() => void)[] = []
afterEach(() => {
  for (const dispose of made.splice(0)) dispose()
})

/** A flow on a bare floor of the kit's world; `frame(dt)` steps the host's loop (the room's job) and answers the bumps of that frame. */
type Walked = { readonly flow: PedestrianFlow; readonly bodies: () => number; readonly world: PhysicsWorld; frame(dt: number): readonly PedestrianBump[] }
const walk = async (options: Omit<PedestrianFlowOptions, 'physics'>): Promise<Walked> => {
  engine ??= await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  const flow = createPedestrianFlow({ ...options, physics: { loop } })
  made.push(() => {
    flow.dispose()
    world.dispose()
  })
  return {
    flow,
    bodies: () => world.bodyCount,
    world,
    frame: (dt) => {
      loop.step(dt)
      return flow.step(dt)
    },
  }
}
const run = async (options: Omit<PedestrianFlowOptions, 'physics'>, seconds: number, dt = 1 / 60): Promise<PedestrianFlow> => {
  const walked = await walk(options)
  for (let t = 0; t < seconds - 1e-9; t += dt) walked.frame(dt)
  return walked.flow
}

describe('the pedestrian flow', () => {
  it('gives the same number of bumps for the same seed: 30 walkers, 60 simulated seconds', { timeout: 60000 }, async () => {
    const one = await run({ seed: 1, count: 30 }, 60)
    const two = await run({ seed: 1, count: 30 }, 60)
    expect(one.time).toBeCloseTo(60, 6)
    expect({ ...one.stats }).toEqual({ ...two.stats })
    expect(one.agents.map((a) => [a.x, a.z, a.state])).toEqual(two.agents.map((a) => [a.x, a.z, a.state]))
    // the number this seed makes (recorded: it changes only when the flow or BUMP_RULES change on purpose). 25 when the flow moved the bodies itself and pushed overlaps apart; 16 since the
    // engine walks them (2026-12-20): two capsules never sink into each other, they touch only pressed at the engine's skin, and the separation turns them before that; 15 since the end of
    // a stumble walks the body to where its steps left it instead of putting it there
    // 19 since a body that stands has no velocity for the others to read (and the bumper is who advanced); 14 before; 14 was since the stop-and-stare draw left the flow's stream for the aftermath's own (`aftermath.ts`) and the bodies' radius grew 3 cm to the width over the hanging arms (2026-12-20)
    // 26 since a light bump is shrugged off by a body with little give or who walked into the other or braced (`BumpRules.shrugBelow`, `give` drawn per contact; the turn it lets in is `keep` of
    // `bumpOf`: its give, less its stride into the other and less when it braced, `braceTurn`): it walks on at its pace instead of slowing for a jolt (2026-12-20)
    // 22 since a walker dead ahead of a body steps to the side that has room, not always to its right (the kerb held that dodge: `roomAlong`; 2026-12-21): fewer bumps, none of them new (measured: 22 with only that dodge on, `stuckAfter: Infinity`, and 22 with the passage too: it does not come into play in this seed)
    expect(one.stats.bumps).toBe(22)
    // each bump is two reactions (the one who bumps feels it too): jolts, stumbles, falls or nothing felt
    const s = one.stats
    expect(s.none + s.twists + s.staggers + s.falls).toBeLessThanOrEqual(s.bumps * 2)
    expect(s.twists).toBeGreaterThan(s.staggers)
    // another seed, other walks
    expect((await run({ seed: 7, count: 30 }, 60)).stats.bumps).not.toBe(one.stats.bumps)
  })

  it('walks the same at any frame rate (the fixed steps of the engine)', { timeout: 60000 }, async () => {
    const at60 = await run({ seed: 5, count: 20 }, 20, 1 / 60)
    const at30 = await run({ seed: 5, count: 20 }, 20, 1 / 30)
    expect(at30.time).toBeCloseTo(at60.time, 9)
    expect({ ...at30.stats }).toEqual({ ...at60.stats })
    expect(at30.agents.map((a) => +a.x.toFixed(9))).toEqual(at60.agents.map((a) => +a.x.toFixed(9)))
  })

  it('crosses the street in every way and keeps the walkers on it', { timeout: 60000 }, async () => {
    const { flow, frame } = await walk({ seed: 3, count: 30 })
    const headings = new Set<number>()
    for (let f = 0; f < 60 * 30; f++) {
      frame(1 / 60)
      for (const a of flow.agents) if (Math.hypot(a.vx, a.vz) > 0.5) headings.add(Math.round((Math.atan2(a.vx, a.vz) / Math.PI) * 4))
    }
    // the ways cross: at least six of the eight compass sectors are walked
    expect(headings.size).toBeGreaterThanOrEqual(6)
    const { centre, length, width } = flow.street
    for (const a of flow.agents) {
      expect(Math.abs(a.x - centre[0])).toBeLessThanOrEqual(length / 2)
      expect(Math.abs(a.z - centre[1])).toBeLessThanOrEqual(width / 2)
    }
  })

  it('bumps less when nobody is distracted: the avoidance works and the lapses make it fail', { timeout: 60000 }, async () => {
    const lapses = (await run({ seed: 2, count: 30 }, 60)).stats.bumps
    const attentive = (await run({ seed: 2, count: 30, numbers: { distractedChance: 0 } }, 60)).stats.bumps
    const blind = (await run({ seed: 2, count: 30, behaviour: { ...WALKERS, id: 'blind', anticipates: false } }, 60)).stats.bumps
    expect(attentive).toBeLessThan(lapses)
    expect(lapses).toBeLessThan(blind)
    // the separation is the crowd's
    expect(PEDESTRIAN_DEFAULTS.separation).toBeGreaterThan(0)
  })

  it('turns sometimes the one, sometimes the other, sometimes both of two that meet, the same for the same seed (each body\'s give drawn from it)', { timeout: 60000 }, async () => {
    const tally = async (): Promise<string> => {
      const { frame } = await walk({ seed: 1, count: 30 })
      const kinds = { one: 0, other: 0, both: 0, neither: 0, unfelt: 0 }
      const gives: number[] = []
      for (let f = 0; f < 60 * 60; f++)
        for (const bump of frame(1 / 60)) {
          const a = bump.bump.a.outcome.kind !== 'none'
          const b = bump.bump.b.outcome.kind !== 'none'
          // a contact neither body felt (`feltFrom`) is not a bump of anyone's
          const felt = Math.max(bump.bump.a.request.energy, bump.bump.b.request.energy) >= skeleton.BUMP_RULES.feltFrom
          kinds[a && b ? 'both' : a ? 'one' : b ? 'other' : felt ? 'neither' : 'unfelt']++
          gives.push(bump.bump.a.request.give, bump.bump.b.request.give)
        }
      expect(Math.min(...gives)).toBeGreaterThanOrEqual(PEDESTRIAN_DEFAULTS.give[0])
      return JSON.stringify(kinds)
    }
    const first = await tally()
    console.log(`pedestrians: who turned of the two in each bump (seed 1): ${first}`)
    const kinds = JSON.parse(first) as Record<string, number>
    expect(kinds.one!).toBeGreaterThan(0)
    expect(kinds.other!).toBeGreaterThan(0)
    expect(kinds.both!).toBeGreaterThan(0)
    // a felt contact turns at least one of the two
    expect(kinds.neither).toBe(0)
    expect(await tally()).toBe(first)
  })

  it('makes the one bumped look at the other, and the bumps are told with what they did to each', { timeout: 60000 }, async () => {
    const { flow, frame } = await walk({ seed: 1, count: 30 })
    let seen = 0
    for (let f = 0; f < 60 * 60; f++) {
      for (const bump of frame(1 / 60)) {
        // each body of the bump (either may be the one bumped): its reaction to this bump (a body down or stumbling keeps the one it is playing)
        const sides = bump.b === 'player' ? [[bump.a, bump.b] as const] : ([[bump.a, bump.b], [bump.b, bump.a]] as const)
        for (const [id, other] of sides) {
          const body = flow.agents[id]!
          const reacted = body.reaction !== null && body.reaction.with === other && body.held === 0
          // (the ones that walk on without looking back, `follow`, have no plan pending: the others look)
          if (reacted && body.reaction!.outcome.kind !== 'twist' && body.pending !== null) {
            expect(body.lookAt).toBe(other)
            expect(body.look).toBeGreaterThan(0)
            seen++
          }
        }
        expect(bump.bump.a.request.cause).toBe('bump')
      }
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('walks the bodies in the engine: no two sink into each other, and dispose takes them out of it', { timeout: 60000 }, async () => {
    const { flow, frame, bodies } = await walk({ seed: 1, count: 30 })
    // the floor and one shadow capsule per walker
    expect(bodies()).toBe(31)
    let least = Infinity
    for (let f = 0; f < 60 * 30; f++) {
      frame(1 / 60)
      for (let i = 0; i < flow.agents.length; i++)
        for (let j = i + 1; j < flow.agents.length; j++) {
          const a = flow.agents[i]!
          const b = flow.agents[j]!
          least = Math.min(least, Math.hypot(a.x - b.x, a.z - b.z) - a.kind.radius - b.kind.radius)
        }
    }
    // the flow that moved them itself let shoulders sink 4 cm into each other before pushing them apart; the engine keeps its skin between them
    expect(least).toBeGreaterThan(0)
    flow.dispose()
    expect(bodies()).toBe(1)
  })

  it('lays a body that falls low in the engine (no standing column where it lies) and stands it again when it gets up', async () => {
    const { flow, frame, world } = await walk({ seed: 4, count: 1, numbers: { distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01] } })
    const walker = flow.agents[0]!
    frame(1 / 60)
    /** Whether a ray straight down from 3 m meets a walker's capsule above knee height (0.8 m). */
    const standsTall = (): boolean => world.rayFirst([walker.x, 3, walker.z], [0, -1, 0], 2.2, { layers: ['character'] }) !== null
    expect(standsTall()).toBe(true)
    // down (as a bump's fall leaves it), for two seconds
    Object.assign(walker, { state: 'fall', hold: 2, held: 0, vx: 0, vz: 0 })
    for (let f = 0; f < 30; f++) frame(1 / 60)
    expect(walker.state).toBe('fall')
    expect(standsTall()).toBe(false)
    for (let f = 0; f < 120; f++) frame(1 / 60)
    expect(walker.state).not.toBe('fall')
    expect(standsTall()).toBe(true)
  })

  it('does not walk off while the body still faces away from its way (turned by getting up): it turns first, never sliding backwards or sideways', async () => {
    for (const turn of [Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const { flow, frame } = await walk({ seed: 4, count: 1, numbers: { distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01] } })
      const walker = flow.agents[0]!
      for (let f = 0; f < 90; f++) frame(1 / 60)
      // down, then up again facing `turn` from where it walked
      Object.assign(walker, { state: 'fall', hold: 0.1, held: 0, vx: 0, vz: 0 })
      frame(1 / 60)
      flow.moveBy(walker.id, 0, 0, turn)
      let widest = 0
      for (let f = 0; f < 180; f++) {
        frame(1 / 60)
        if (walker.state !== 'walking' || Math.hypot(walker.vx, walker.vz) < 0.1) continue
        const off = Math.atan2(walker.vx, walker.vz) - walker.yaw
        widest = Math.max(widest, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))))
      }
      expect((widest * 180) / Math.PI).toBeLessThan(62)
      expect(Math.hypot(walker.vx, walker.vz)).toBeGreaterThan(0.5)
    }
  })

  it('held by the others in the middle of that turn, it still turns before it walks', async () => {
    const { flow, frame } = await walk({ seed: 4, count: 1, numbers: { distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01] } })
    const walker = flow.agents[0]!
    for (let f = 0; f < 90; f++) frame(1 / 60)
    const cruise = walker.cruise
    Object.assign(walker, { state: 'fall', hold: 0.1, held: 0, vx: 0, vz: 0 })
    frame(1 / 60)
    flow.moveBy(walker.id, 0, 0, Math.PI)
    let widest = 0
    for (let f = 0; f < 240; f++) {
      // no way to go for a third of a second, just up
      walker.cruise = f > 8 && f < 28 ? 0 : cruise
      frame(1 / 60)
      if (walker.state !== 'walking' || Math.hypot(walker.vx, walker.vz) < 0.1) continue
      const off = Math.atan2(walker.vx, walker.vz) - walker.yaw
      widest = Math.max(widest, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))))
    }
    expect((widest * 180) / Math.PI).toBeLessThan(62)
    expect(Math.hypot(walker.vx, walker.vz)).toBeGreaterThan(0.5)
  })

  it('a body that stops to complain turns to the other only once it is up: holding it for its getting up holds the stare too', async () => {
    const { flow, frame } = await walk({ seed: 4, count: 1, numbers: { distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01] } })
    const walker = flow.agents[0]!
    for (let f = 0; f < 60; f++) frame(1 / 60)
    // struck down again and again until it draws the one that stops to complain
    for (let i = 0; i < 40 && !(walker.state === 'fall' && walker.pending?.kind === 'stop'); i++) {
      Object.assign(walker, { state: 'walking', reaction: null, pending: null, hold: 0, held: 0 })
      flow.strike(walker.id, { away: [1, 0], fell: true })
    }
    expect(walker.pending?.kind).toBe('stop')
    const stare = walker.pending!.seconds
    flow.holdFor(walker.id, 9)
    for (let t = 0; t < 8.8; t += 1 / 60) {
      frame(1 / 60)
      expect(walker.state).toBe('fall')
    }
    for (let f = 0; f < 30; f++) frame(1 / 60)
    expect(walker.state).toBe('staring')
    // and the stare lasts its own seconds after the body is up
    for (let t = 0; t < stare - 0.8; t += 1 / 60) frame(1 / 60)
    expect(walker.state).toBe('staring')
  })

  it('moves a body the flow sends somewhere by walking it there in the engine: never into another body', async () => {
    // time enough to cross the street (the default 0.6 s carries a body 1.8 m, more than any stumble)
    const { flow, frame } = await walk({ seed: 4, count: 2, numbers: { distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01], shiftSeconds: 4 } })
    const [a, b] = flow.agents as [Pedestrian, Pedestrian]
    frame(1 / 60)
    // both held still; `a` sent onto `b`'s feet (as the end of a stumble's steps would put it there)
    for (const agent of [a, b]) Object.assign(agent, { state: 'staring', hold: 5, held: 0, vx: 0, vz: 0 })
    // `b` a metre from `a` first (a stumble's steps carry a body well under that)
    flow.moveBy(b.id, a.x + 1 - b.x, a.z - b.z)
    for (let f = 0; f < 150; f++) frame(1 / 60)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1, 1)
    flow.moveBy(a.id, b.x - a.x, b.z - a.z)
    let least = Infinity
    for (let f = 0; f < 60; f++) {
      frame(1 / 60)
      least = Math.min(least, Math.hypot(a.x - b.x, a.z - b.z) - a.kind.radius - b.kind.radius)
    }
    // it walked up to `b` and stopped at the engine's skin, never inside it
    expect(least).toBeGreaterThan(0)
    expect(least).toBeLessThan(0.05)
    // sent to free ground, it gets there
    const goal = [a.x, a.z - 0.6] as const
    flow.moveBy(a.id, 0, -0.6)
    for (let f = 0; f < 30; f++) frame(1 / 60)
    expect(Math.hypot(a.x - goal[0], a.z - goal[1])).toBeLessThan(0.02)
  })

  it('lets a body from outside run through it: the walker it runs into falls or stumbles, the runner feels less', async () => {
    const { flow, frame } = await walk({ seed: 4, count: 1, numbers: { distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01] } })
    const walker = flow.agents[0]!
    frame(1 / 30)
    // the runner comes at the walker from its side at 4.5 m/s
    const side = walker.yaw + Math.PI / 2
    let x = walker.x + Math.sin(side) * 1.5
    let z = walker.z + Math.cos(side) * 1.5
    const reactions = []
    for (let f = 0; f < 30; f++) {
      const dx = walker.x - x
      const dz = walker.z - z
      const d = Math.hypot(dx, dz) || 1
      const runner: FlowExternal = { x, z, vx: (dx / d) * 4.5, vz: (dz / d) * 4.5, yaw: Math.atan2(dx, dz), mass: 78, radius: 0.22 }
      flow.setExternal(runner)
      for (const bump of frame(1 / 30)) if (bump.b === 'player') reactions.push(bump.bump)
      x += runner.vx / 30
      z += runner.vz / 30
    }
    expect(reactions.length).toBe(1)
    expect(flow.stats.playerBumps).toBe(1)
    const [bump] = reactions
    expect(['fall', 'stagger']).toContain(bump!.a.outcome.kind)
    expect(bump!.b.outcome.ratio).toBeLessThan(bump!.a.outcome.ratio)
    expect(STREET_KINDS.length).toBeGreaterThan(0)
  })
  it('bumps the walker whose back a runner runs into, with the runner stopped by its capsule at its skin: the walker is not pushed out of the way first and it stumbles or falls', async () => {
    // owner, 2026-12-21: "quando corro e esbarro de costas não tem interação". The player's capsule rests 2.8 cm beyond the radii (measured in the room, `FlowExternal.skin`), and the separation used to hurry the walker ahead and aside
    const trial = async (speed: number): Promise<{ kinds: string[]; walkerSpeed: number; contacts: number }> => {
      const { flow, frame } = await walk({ seed: 4, count: 1, numbers: { distractedChance: 0 } })
      const walker = flow.agents[0]!
      for (let f = 0; f < 60; f++) frame(1 / 60)
      const ahead: readonly [number, number] = [Math.sin(walker.yaw), Math.cos(walker.yaw)]
      let x = walker.x - ahead[0] * 3
      let z = walker.z - ahead[1] * 3
      const kinds: string[] = []
      let fastest = 0
      for (let f = 0; f < 240; f++) {
        // the capsule stops the runner at the walker's radius, the player's own (0.3 m) and the skin: it keeps the speed it came with, the flow reads it
        const rest = walker.kind.radius + 0.3 + 0.028
        const d = Math.hypot(walker.x - x, walker.z - z)
        const stopped = d <= rest
        flow.setExternal({ x, z, vx: ahead[0] * speed, vz: ahead[1] * speed, yaw: walker.yaw, mass: 75, radius: 0.3, skin: 0.028 })
        for (const bump of frame(1 / 60)) if (bump.b === 'player') kinds.push(bump.bump.a.outcome.kind)
        fastest = Math.max(fastest, Math.hypot(walker.vx, walker.vz))
        if (!stopped) {
          x += (ahead[0] * speed) / 60
          z += (ahead[1] * speed) / 60
          // never inside: the capsule holds it at the skin
          const back = Math.hypot(walker.x - x, walker.z - z)
          if (back < rest) {
            x = walker.x - ((walker.x - x) / back) * rest
            z = walker.z - ((walker.z - z) / back) * rest
          }
        }
      }
      return { kinds, walkerSpeed: fastest, contacts: kinds.length }
    }
    const run = await trial(5)
    expect(run.contacts).toBe(1)
    expect(['stagger', 'fall']).toContain(run.kinds[0])
    // the walker kept its own pace to the contact: the runner's separation push does not make it sprint off
    expect(run.walkerSpeed).toBeLessThan(1.7)
    // the same walker is not touched by a walk of the same player behind it that never catches up
    expect((await trial(1.0)).contacts).toBe(0)
  })
  it('never jams at a player standing in a narrow street: on the owner seed (3) at most one held under 3 s (chain on) and none over 2 s (chain off), with a body down taking the floor at most one held under 2.5 s; over six seeds the passage leaves under half (chain on) or a quarter (chain off) of the walkers held that the old rule held, and the flow keeps crossing its line', { timeout: 200000 }, async () => {
    // owner, 2026-12-21: "tem um momento que meu personagem trava outros": a line of walkers pressed behind and beside the player, none passing. A street 2.8 m wide with the player standing in its
    // middle (0.6 m of the 2.4 the walkers may use) and 30 walkers going both ways: the lane left is one body wide. Held is read the way the flow reads it, by where the body went (not by the speed it
    // asked for), over a walker that is walking, within 3 m of the player and not at its goal
    const trial = async (numbers: Partial<typeof PEDESTRIAN_DEFAULTS>, chain: null | undefined, seed: number): Promise<{ longest: number; held: number; crossed: number[]; far: number; down: number }> => {
      const { flow, world, frame } = await walk({
        seed,
        count: 30,
        chain,
        numbers,
        street: { centre: [0, 0], length: 20, width: 2.8 },
        behaviour: { ...WALKERS, goalOf: (a, street, random) => [street.centre[0] + (a.x > 0 ? -1 : 1) * (street.length / 2 - 0.8), street.centre[1] + (random() - 0.5) * 0.2] },
      })
      const player = world.createCharacter({ position: [0, 0, 0], radius: 0.3, halfHeight: 0.55, mass: 75, strength: 400, shadow: 'character' })
      const feet = new Float64Array(3)
      const last = new Map<number, readonly [number, number]>()
      const side = new Map<number, boolean>()
      const still = new Map<number, number>()
      const crossed = [0, 0, 0, 0]
      let longest = 0
      const held = new Set<number>()
      const far = new Set<number>()
      const down = new Set<number>()
      for (let f = 0; f < 60 * 40; f++) {
        world.moveCharacter(player, 0, 0, 1 / 60)
        world.readCharacter(player, feet, 0)
        flow.setExternal({ x: feet[0]!, z: feet[2]!, vx: 0, vz: 0, yaw: 0, mass: 75, radius: 0.3 })
        frame(1 / 60)
        for (const a of flow.agents) {
          const before = last.get(a.id)
          last.set(a.id, [a.x, a.z])
          const east = a.x > feet[0]!
          if (side.has(a.id) && side.get(a.id) !== east) crossed[Math.min(3, Math.floor(f / 600))]!++
          side.set(a.id, east)
          if (!before || a.state !== 'walking' || Math.hypot(a.x - feet[0]!, a.z - feet[2]!) >= 3 || Math.hypot(a.goal[0] - a.x, a.goal[1] - a.z) < 1.5) {
            still.set(a.id, 0)
            continue
          }
          if ((Math.hypot(a.x - before[0], a.z - before[1]) * 60) < 0.1) {
            const t = (still.get(a.id) ?? 0) + 1 / 60
            still.set(a.id, t)
            longest = Math.max(longest, t)
            if (t > 2 && !held.has(a.id)) {
              held.add(a.id)
              // what holds it: the gap (m) between its shoulders and the player's or a body down's surface, whichever is nearer; held a metre or more from both is held by nothing
              let gap = Math.hypot(a.x - feet[0]!, a.z - feet[2]!) - 0.3 - a.kind.radius
              for (const other of flow.agents) {
                const footprint = flow.footprintOf(other.id)
                const toBody = footprint ? nearestOnFootprint(footprint, a.x, a.z).d - footprint.radius - a.kind.radius : Infinity
                if (toBody < gap) down.add(a.id)
                gap = Math.min(gap, toBody)
              }
              if (gap > 1) far.add(a.id)
            }
          } else still.set(a.id, 0)
        }
      }
      // one engine world per trial: Jolt's memory does not come back by itself
      for (const dispose of made.splice(0)) dispose()
      return { longest, held: held.size, crossed, far: far.size, down: down.size }
    }
    // The jam is a chaotic thing: one seed jams where the next does not (measured, longest s / bodies held, [chain on, chain off] with the passage and without it:
    //   seed 1: 5.0/4 5.5/9    |  34.4/27 34.4/28      seed 2: 2.3/1 1.3/0   |  1.3/0 1.3/0      seed 3: 2.1/1 1.7/0   |  27.3/27 9.8/16
    //   seed 4: 1.1/0 1.1/0    |  4.2/4 4.2/4          seed 5: 2.4/2 2.4/2   |  26.7/26 32.3/28  seed 6: 3.2/2 3.2/2   |  27.8/22 27.8/22)
    // so what holds over seeds is a share: the passage leaves under a half of the bodies held without it with the chain on (10 against 106) and under a quarter with it off (13 against 98), and every
    // tenth of the 40 s has walkers crossing the player's line. Two walkers meeting head on in the lane between the player and the kerb (0.8 m: axes 0.55 m apart at most, two bodies need 0.5) are what is left
    // seed 3, the owner's street: with the passage at most one body held, for under 3 s, with the chain on (two walkers head on in the lane, measured 2.07 s); none and 2 s with it off (as on main).
    // The chain's pressed body (no slack, on one leg) belongs to a pressed crowd only: read on walkers in single file it made a fall that held this lane (5.7 s, 10 held)
    // the owner's seed is read as it was measured, a body down not taking the floor (`lyingFloor: false`): seed 3 has one fall at 9 s (chain off) and from it the walks are another street (the
    // bodies are where they were on main to the frame before it); the share over six seeds below is read with the floor taken (the default)
    const owner = await trial({ lyingFloor: false }, undefined, 3)
    expect(owner.held).toBeLessThanOrEqual(1)
    expect(owner.longest).toBeLessThanOrEqual(3)
    const ownerOff = await trial({ lyingFloor: false }, null, 3)
    expect(ownerOff.held).toBe(0)
    expect(ownerOff.longest).toBeLessThanOrEqual(2)
    // the same seed as the flow runs it (a body down takes the floor it lies on, the default): measured 2.07 s / 1 held with the chain on (as without the floor) and 2.02 s / 1 held with it off,
    // where without the floor none is held (at the player, never at a body down: none is down when they are held); the fall at 9 s takes the floor, and from it the walks are another street, as a
    // different seed is (the jam is chaotic: see the seeds above). So what holds over the floor: the limits measured with a margin, none held at a body down nor away from everything, and the line
    // crossed in every tenth
    const floor = await trial({}, undefined, 3)
    expect(floor.held).toBeLessThanOrEqual(1)
    expect(floor.longest).toBeLessThanOrEqual(3)
    const floorOff = await trial({}, null, 3)
    expect(floorOff.held).toBeLessThanOrEqual(1)
    expect(floorOff.longest).toBeLessThanOrEqual(2.5)
    console.log(`never-jams seed 3 with the floor: longest ${floor.longest.toFixed(2)} and ${floorOff.longest.toFixed(2)} s, held ${floor.held} (${floor.down} at a body down, ${floor.far} by nothing) chain on, ${floorOff.held} (${floorOff.down} at a body down, ${floorOff.far} by nothing) chain off`)
    expect(floor.down + floorOff.down).toBe(0)
    expect(floor.far + floorOff.far).toBe(0)
    for (const count of [...floor.crossed, ...floorOff.crossed]) expect(count).toBeGreaterThan(0)
    const seeds = [1, 2, 3, 4, 5, 6]
    for (const [chain, share] of [[undefined, 0.5], [null, 0.25]] as const) {
      let kept = 0
      let jammed = 0
      const crossed = [0, 0, 0, 0]
      for (const seed of seeds) {
        const withPassage = await trial({}, chain, seed)
        kept += withPassage.held
        withPassage.crossed.forEach((count, window) => (crossed[window] = crossed[window]! + count))
        jammed += (await trial({ stuckAfter: Infinity }, chain, seed)).held
      }
      expect(jammed, `chain ${chain === null ? 'off' : 'on'}`).toBeGreaterThan(40)
      expect(kept, `chain ${chain === null ? 'off' : 'on'}`).toBeLessThan(jammed * share)
      for (const count of crossed) expect(count).toBeGreaterThan(0)
    }
  })
})
