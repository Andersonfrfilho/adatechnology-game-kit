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
import { hipPlaceOf, hipYawOf, turnBetween } from './support/hip-yaw'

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
const laid = async (drawn = false, withhold = false, drawing: 'gpu' | 'rich' = 'gpu'): Promise<{ scene: THREE.Scene; street: ReturnType<typeof createMannequinStreet>; frame: (seconds: number) => void; player: { x: number; z: number; yaw: number }; away: { x: number; z: number; yaw: number }; dispose: () => void }> => {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  // a body of its own whose limp fall clips the worker has not solved yet (`withhold`: their keys never come back)
  const fresh = new Map<string, pure.Skeleton>()
  const scene = new THREE.Scene()
  const street = createMannequinStreet({
    THREE: () => THREE,
    scene: () => scene,
    physics: () => loop,
    grid: GRID_ROW,
    skeletonOf: withhold ? (body) => (fresh.get(body.id) ?? (fresh.set(body.id, pure.buildSkeleton(mannequinMeasuresOf(body))), fresh.get(body.id)!)) : skeletonOfBody,
    animationOf: (skeleton, id) => [...pure.bodyAnimationsOf(skeleton), ...pure.ground.groundAnimationsOf(skeleton)].find((animation) => animation.id === id),
    solve: (_kind, input, here, wanted, apply, settled) =>
      setTimeout(() => {
        const clip = (input as { clip?: string }).clip
        if (wanted() && !(withhold && clip?.startsWith('knockout_'))) apply(here())
        settled()
      }, 0),
    player: () => null,
    pushPlayer: () => null,
    kinds: [STREET_KINDS[0]!],
  })
  if (drawn) await street.warm()
  street.start(1, { seed: 5, centre: [0, 0], drawing })
  // the flow in the loop; the bodies are drawn (`street.step`) only when asked: most of these tests read the flow, the browser's `golpes-rua.mjs` the print
  const frame = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      loop.step(1 / 60)
      if (drawn) street.step(1 / 60)
      else street.flow!.step(1 / 60)
    }
  }
  if (drawn) {
    while (street.stats.built < 1 || street.stats.clipsDone < street.stats.clipsAsked) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      frame(1 / 60)
    }
  }
  // it stands: the flow decides nothing for it until it is struck
  const agent = street.flow!.agents[0]!
  Object.assign(agent, { vx: 0, vz: 0, cruise: 0, distracted: 1000, nextRoll: 1000 })
  frame(0.05)
  const at = { x: agent.x, z: agent.z }
  return { scene, street, frame, player: { x: at.x, z: at.z + 0.8, yaw: 0 }, away: { x: at.x, z: at.z - 0.8, yaw: 0 }, dispose: () => { street.stop(); world.dispose() } }
}

describe('a blow of the player on a walker of the street', () => {
  it('tells whether a blow would reach a walker, striking none', async () => {
    const run = await laid()
    const walker = run.street.flow!.agents[0]!
    expect(run.street.reaches({ player: run.player, reach: REACH, angle: CONE })).toBe(true)
    expect(run.street.reaches({ player: { ...run.player, yaw: Math.PI }, reach: REACH, angle: CONE })).toBe(false)
    run.frame(0.1)
    expect(walker.reaction).toBeFalsy()
    run.dispose()
  }, 120_000)

  it('a jab to the body takes it in a reaction, the walker leaves the walk and is back in it afterwards', async () => {
    const run = await laid()
    const walker = run.street.flow!.agents[0]!
    walker.yaw = 0
    const hit = run.street.strike({ ...punchBlowOf('jab', 'body'), player: run.player, reach: REACH, angle: CONE })
    expect(hit?.id).toBe(0)
    expect(['twist', 'stagger']).toContain(hit?.kind)
    run.frame(0.1)
    expect(walker.reaction?.outcome.kind).toBe(hit!.kind)
    expect(walker.state).not.toBe('walking')
    run.frame(14)
    expect(walker.state).toBe('walking')
    run.dispose()
  }, 120_000)

  it('a strong blow throws it down: a knocking cross to the head, a sweep, a shove; and it gets up again', async () => {
    for (const force of [punchBlowOf('punch_right', 'head'), kickBlowOf('sweep', 'foot'), shoveBlowOf(90)]) {
      const run = await laid()
      const walker = run.street.flow!.agents[0]!
      walker.yaw = 0
      const hit = run.street.strike({ ...force, player: run.player, reach: REACH, angle: CONE })
      expect(hit?.kind).toBe('fall')
      run.frame(0.1)
      expect(walker.state).toBe('fall')
      expect(walker.reaction?.outcome.kind).toBe('fall')
      // a body on the floor is not struck again
      expect(run.street.strike({ ...punchBlowOf('punch_right', 'head'), player: run.player, reach: REACH, angle: CONE })).toBeNull()
      run.frame(15)
      expect(walker.state).not.toBe('fall')
      run.dispose()
    }
  }, 240_000)

  it('getting up, its hips keep their heading and place from the last frame on the floor to the first standing', async () => {
    // the rich drawing: its joints are objects of the scene
    const run = await laid(true, false, 'rich')
    const walker = run.street.flow!.agents[0]!
    // shoved from its side (it faces +x, the push goes to -z): it lands on a side and turns over to get up
    walker.yaw = Math.PI / 2
    expect(run.street.strike({ ...shoveBlowOf(90), player: run.player, reach: REACH, angle: CONE })?.kind).toBe('fall')
    run.frame(0.1)
    let last = Number.NaN
    let first = Number.NaN
    const place = new THREE.Vector2()
    const before = new THREE.Vector2()
    for (let f = 0; f < 60 * 20 && Number.isNaN(first); f++) {
      run.frame(1 / 60)
      const yaw = hipYawOf(run.scene)
      hipPlaceOf(run.scene, place)
      if (run.street.walker(0)!.down) {
        last = yaw
        before.copy(place)
      } else first = yaw
    }
    // and their place: the flow walks the walker there, the drawing does not jump
    expect(place.distanceTo(before)).toBeLessThan(0.05)
    expect(Math.abs(turnBetween(last, first))).toBeLessThan((20 * Math.PI) / 180)
    // it did get up facing another way than it walked
    expect(Math.abs(turnBetween(Math.PI / 2, walker.yaw))).toBeGreaterThan(Math.PI / 4)
    run.dispose()
  }, 240_000)

  it('a blow that misses does nothing: out of reach, or the player looking away', async () => {
    const run = await laid()
    const walker = run.street.flow!.agents[0]!
    const far = { ...run.player, z: run.player.z + 2 }
    expect(run.street.strike({ ...punchBlowOf('punch_right', 'head'), player: far, reach: REACH, angle: CONE })).toBeNull()
    expect(run.street.strike({ ...punchBlowOf('punch_right', 'head'), player: { ...run.player, yaw: Math.PI }, reach: REACH, angle: CONE })).toBeNull()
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
      const hit = run.street.strike({ ...punchBlowOf('jab', 'body'), player: run.player, reach: REACH, angle: CONE })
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

  it('goes down limp (a knockout clip, never the lying down of the sweep), arms by the body while the legs still stand, and the street draws it', async () => {
    const run = await laid(true)
    const walker = run.street.flow!.agents[0]!
    walker.yaw = 0
    // a jab then a cross: the second one while it stumbles throws it down
    expect(run.street.strike({ energy: 0.3, player: run.player, reach: REACH, angle: CONE })?.kind).toBe('stagger')
    run.frame(0.3)
    expect(run.street.strike({ ...punchBlowOf('punch_right', 'head'), player: run.player, reach: REACH, angle: CONE })?.kind).toBe('fall')
    const skeleton = skeletonOfBody(GRID_ROW.find((body) => body.id === 'average_m')!)
    const posed = pure.createPosedSkeleton(skeleton)
    const at = (id: string): number[] => {
      const j = skeleton.index.get(id)! * 3
      return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
    }
    /** How much a limb points up (-1 down, 0 level): from its upper joint to its lower. */
    const rise = (a: string, b: string): number => {
      const u = at(a)
      const v = at(b)
      return (v[1]! - u[1]!) / Math.hypot(v[0]! - u[0]!, v[1]! - u[1]!, v[2]! - u[2]!)
    }
    const clips = new Set<string>()
    let seen = 0
    let inAttention = 0
    for (let f = 0; f < 60 * 12; f++) {
      run.frame(1 / 60)
      const one = run.street.walker(0)!
      if (!one.down) continue
      seen++
      clips.add(one.down.split(':')[0]!)
      pure.poseSkeleton(skeleton, one.pose, posed, false)
      // a pose of attention: the arms out level while the legs stand straight (the shove's open arms in the first 0.6 s of the fall)
      const arms = Math.max(rise('shoulderL', 'elbowL'), rise('shoulderR', 'elbowR'))
      const legs = Math.min(rise('hipL', 'kneeL'), rise('hipR', 'kneeR'))
      if (seen < 36 && arms > -0.5 && legs < -0.85) inAttention++
    }
    expect(seen).toBeGreaterThan(60)
    expect([...clips].every((clip) => clip.startsWith('knockout_'))).toBe(true)
    expect(clips.has('lie_down')).toBe(false)
    expect(inAttention).toBe(0)
    run.dispose()
  }, 240_000)

  it('knocked out, it gets up one leg after the other, the leg of its strong side ahead (its handedness by its id)', async () => {
    const run = await laid(true)
    const walker = run.street.flow!.agents[0]!
    walker.yaw = 0
    expect(run.street.strike({ energy: 0.3, player: run.player, reach: REACH, angle: CONE })?.kind).toBe('stagger')
    run.frame(0.3)
    expect(run.street.strike({ ...punchBlowOf('punch_right', 'head'), player: run.player, reach: REACH, angle: CONE })?.kind).toBe('fall')
    let rise: string | null = null
    for (let f = 0; f < 60 * 12 && !rise; f++) {
      run.frame(1 / 60)
      rise = run.street.walker(0)!.rise
    }
    const side = pure.handednessOfSeed(walker.id) === 'left' ? 'l' : 'r'
    expect(rise).toMatch(new RegExp(`^knockout_get_up_(back|left|right)_tired_${side}(_wobble)?$`))
    const skeleton = skeletonOfBody(GRID_ROW.find((body) => body.id === 'average_m')!)
    const lunge = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === rise)!.keys.some((k) => k.posture === (side === 'l' ? 'rise_lunge' : 'rise_lunge_m'))
    expect(lunge, `${rise}: the ${side} leg ahead`).toBe(true)
    run.dispose()
  }, 240_000)

  it('while the limp clips are not back a blow never falls as a shove does: no shove_fall_ and no lie_down, it stumbles', async () => {
    const run = await laid(true, true)
    const walker = run.street.flow!.agents[0]!
    walker.yaw = 0
    expect(run.street.strike({ ...kickBlowOf('sweep', 'foot'), player: run.player, reach: REACH, angle: CONE })?.kind).toBe('fall')
    const clips = new Set<string>()
    for (let f = 0; f < 60 * 4; f++) {
      run.frame(1 / 60)
      const down = run.street.walker(0)?.down
      if (down) clips.add(down.split(':')[0]!)
    }
    expect([...clips]).toEqual([])
    run.dispose()
  }, 240_000)
})
