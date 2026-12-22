import { skeleton as pure } from '@adatechnology/game-characters'
import { STREET_KINDS } from '@adatechnology/game-crowd'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinStreet } from '../src/test-area/mannequin-street'
import { shoveBlowOf } from '../src/test-area/mannequin-street-blows'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * A walker of the street gets up where it lies (owner, 2026-12-21: "quando ele sobe, totalmente pisca e teletransporta para um local perto de onde caiu, em vez de se levantar no mesmo lugar"):
 * the pelvis as drawn, frame after frame, through the fall, the lie, the getting up and the first second on its feet, never leaps.
 */
const skeletons = new Map<string, pure.Skeleton>()
const skeletonOfBody = (body: (typeof GRID_ROW)[number]): pure.Skeleton => {
  let found = skeletons.get(body.id)
  if (!found) skeletons.set(body.id, (found = pure.buildSkeleton(mannequinMeasuresOf(body))))
  return found
}

type Runner = { x: number; z: number; yaw: number; mass: number; radius: number }

const laid = async () => {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const loop = createPhysicsLoop(world)
  let runner: Runner | null = null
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
    player: () => runner,
    pushPlayer: () => null,
    kinds: [STREET_KINDS[0]!],
  })
  await street.warm()
  street.start(1, { seed: 5, centre: [0, 0], drawing: 'gpu' })
  const frame = (): void => {
    loop.step(1 / 60)
    street.step(1 / 60)
  }
  while (street.stats.built < 1 || street.stats.clipsDone < street.stats.clipsAsked) {
    await new Promise((resolve) => setTimeout(resolve, 5))
    frame()
  }
  const agent = street.flow!.agents[0]!
  Object.assign(agent, { vx: 0, vz: 0, cruise: 0, distracted: 1000, nextRoll: 1000 })
  for (let f = 0; f < 6; f++) frame()
  return { street, frame, agent, setRunner: (next: Runner | null) => (runner = next), dispose: () => { street.stop(); world.dispose() } }
}

/** Frames until the walker is on its feet again plus one second: the most the drawn pelvis moved in one frame (cm, along the floor), the most around the end of the getting up, and where it rose against where it lay. */
const watch = (run: Awaited<ReturnType<typeof laid>>, each?: (frame: number) => void) => {
  let last: readonly [number, number, number] | null = null
  let wasDown = false
  let ended = -1
  let step = 0
  let atEnd = 0
  let lying: readonly [number, number, number] | null = null
  let rose: readonly [number, number, number] | null = null
  let after: readonly [number, number, number] | null = null
  const steps: number[] = []
  for (let f = 0; f < 60 * 16; f++) {
    each?.(f)
    run.frame()
    const w = run.street.walker(0)!
    const p = w.pelvis
    const d = last ? Math.hypot(p[0] - last[0], p[2] - last[2]) * 100 : 0
    steps.push(d)
    if (w.down) {
      wasDown = true
      if (w.down.endsWith(':lie')) lying = p
    } else if (wasDown && ended < 0) {
      ended = f
      rose = p
    }
    if (ended >= 0 && f === ended + 60) after = p
    last = p
    if (ended >= 0 && f > ended + 60) break
  }
  for (let f = Math.max(0, ended - 10); f < Math.min(steps.length, ended + 60); f++) atEnd = Math.max(atEnd, steps[f]!)
  step = Math.max(...steps.slice(1))
  // where it stands a second later against where it rose (cm along the floor)
  const drift = rose && after ? Math.hypot(after[0] - rose[0], after[2] - rose[2]) * 100 : Infinity
  return { step, atEnd, ended, lying, wasDown, steps, drift }
}

describe('a walker of the street gets up where it lies', () => {
  it('felled by a shove (limp): the drawn pelvis never leaps a frame at the end of its getting up', async () => {
    const run = await laid()
    run.agent.yaw = 0
    const at = { x: run.agent.x, z: run.agent.z + 0.8, yaw: 0 }
    expect(run.street.strike({ ...shoveBlowOf(90), player: at, reach: 1.2, angle: (35 * Math.PI) / 180 })?.kind).toBe('fall')
    const seen = watch(run)
    console.log(`street-rise: shove, ended at frame ${seen.ended}, most per frame ${seen.step.toFixed(2)} cm, around the end ${seen.atEnd.toFixed(2)} cm, a second later ${seen.drift.toFixed(2)} cm from where it rose`)
    expect(seen.wasDown).toBe(true)
    expect(seen.ended).toBeGreaterThan(0)
    expect(seen.atEnd).toBeLessThan(2)
    expect(seen.drift).toBeLessThan(2)
    run.dispose()
  }, 240_000)

  it('felled by a runner into its back (the bump fall): the drawn pelvis never leaps a frame at the end of its getting up', async () => {
    const run = await laid()
    const agent = run.agent
    const ahead: readonly [number, number] = [Math.sin(agent.yaw), Math.cos(agent.yaw)]
    let x = agent.x - ahead[0] * 2
    let z = agent.z - ahead[1] * 2
    let done = false
    const seen = watch(run, () => {
      if (done) return run.setRunner(null)
      const rest = agent.kind.radius + 0.3 + 0.03
      if (Math.hypot(agent.x - x, agent.z - z) > rest) {
        x += (ahead[0] * 5) / 60
        z += (ahead[1] * 5) / 60
      }
      if (agent.state === 'fall') done = true
      run.setRunner({ x, z, yaw: agent.yaw, mass: 75, radius: 0.3 })
    })
    console.log(`street-rise: bump, ended at frame ${seen.ended}, most per frame ${seen.step.toFixed(2)} cm, around the end ${seen.atEnd.toFixed(2)} cm, a second later ${seen.drift.toFixed(2)} cm from where it rose`)
    expect(seen.wasDown).toBe(true)
    expect(seen.atEnd).toBeLessThan(2)
    expect(seen.drift).toBeLessThan(2)
    run.dispose()
  }, 240_000)
})
