import { writeFileSync } from 'node:fs'

import { it } from 'vitest'

import { createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import { KIT_WORLD } from '@adatechnology/game-physics'

import { createJoltEngine } from '../../packages/game-physics-jolt/src/index'
import { ground } from '../../packages/game-physics-jolt/tests/scenes'

const STEP = 1 / 120
const adult = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const starts = getUpStartsOf(adult)

const lines: string[] = []
const log = (s: string): void => {
  lines.push(s)
}

const run = async (name: string, hit: (f: ReturnType<typeof createActiveFall>) => void, tuning: Record<string, number | boolean> = { measure: true }, solverSteps?: { velocity: number; position: number }): Promise<void> => {
  const engine = await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  ground(world)
  const fall = createActiveFall({ world, skeleton: adult, at: [0, 0], starts, tuning, ...(solverSteps ? { solverSteps } : {}) })
  hit(fall)
  const posed = pure.createPosedSkeleton(adult)
  const head = adult.index.get('head')!
  const pelvis = adult.index.get('pelvis')!
  const handL = adult.index.get('wristL')!
  log(`== ${name}`)
  for (let f = 0; f < 60 * 12 && fall.state !== 'standing'; f++) {
    for (let s = 0; s < 2; s++) {
      fall.beforeStep(STEP)
      world.step(STEP)
    }
    fall.pose(posed)
    if (f % 30 === 0) log(`t=${(f / 60).toFixed(2)} ${fall.state} s=${fall.strength.toFixed(2)} pelvis=(${posed.position[pelvis * 3]!.toFixed(2)},${posed.position[pelvis * 3 + 1]!.toFixed(2)},${posed.position[pelvis * 3 + 2]!.toFixed(2)}) head.y=${posed.position[head * 3 + 1]!.toFixed(2)} handL.y=${posed.position[handL * 3 + 1]!.toFixed(2)}`)
  }
  log(`end ${fall.state} ${JSON.stringify(fall.metrics)}`)
  fall.dispose()
  world.dispose()
}

it('diag', async () => {
  await run('push conscious', (f) => f.push([0, 0, -160], true))
  await run('push limp', (f) => f.push([0, 0, -160], false))
  await run('push forward conscious', (f) => f.push([0, 0, 160], true))
  await run('push forward limp', (f) => f.push([0, 0, 160], false))
  await run('push side conscious', (f) => f.push([160, 0, 0], true))
  await run('push side limp', (f) => f.push([160, 0, 0], false))
  await run('blast', (f) => void f.blast({ point: [0, 0.3, -2.5], energy: 0, tnt: 2, radius: 12 }))
  await run('light push conscious', (f) => f.push([0, 0, -160], true), { measure: true }, { velocity: 6, position: 2 })
  await run('light push limp', (f) => f.push([0, 0, -160], false), { measure: true }, { velocity: 6, position: 2 })
  await run('light blast', (f) => void f.blast({ point: [0, 0.3, -2.5], energy: 0, tnt: 2, radius: 12 }), { measure: true }, { velocity: 6, position: 2 })
  for (const conscious of [0.4, 0.8]) for (const frequency of [10, 25, 40]) await run(`sweep back s=${conscious} f=${frequency}`, (f) => f.push([0, 0, -160], true), { measure: true, conscious, frequency })
  writeFileSync(new URL('./diag.log', import.meta.url), lines.join('\n'))
}, 300_000)
