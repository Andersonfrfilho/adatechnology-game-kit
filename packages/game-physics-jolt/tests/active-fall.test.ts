import { describe, expect, it } from 'vitest'

import { createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import { KIT_WORLD } from '@adatechnology/game-physics'

import { createJoltEngine } from '../src/index'
import { ground } from './scenes'

const STEP = KIT_WORLD.fixedStep ?? 1 / 120
const FRAME = 1 / 60

const adult = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const starts = getUpStartsOf(adult)

/** Runs a fall to its end (standing or `seconds` out), frame by frame at 60 Hz over the kit's 120 Hz world; the lowest the head went and the state at the end. */
const run = async (hit: 'push' | 'blast' | 'limp' | 'sweep' | 'faint' | 'die', seconds = 12): Promise<{ state: string; lowestHead: number; farthest: number; metrics: ReturnType<typeof createActiveFall>['metrics'] }> => {
  const engine = await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  ground(world)
  const fall = createActiveFall({ world, skeleton: adult, at: [0, 0], starts })
  if (hit === 'blast') expect(fall.blast({ point: [0, 0.3, -2.5], energy: 0, tnt: 2, radius: 12 })).toBe(true)
  else if (hit === 'sweep') fall.sweep('behind', true)
  else if (hit === 'faint') fall.faint('back')
  else if (hit === 'die') fall.riseAndDie()
  else fall.push([0, 0, -160], hit === 'push')
  const posed = pure.createPosedSkeleton(adult)
  const head = adult.index.get('head')!
  const pelvis = adult.index.get('pelvis')!
  let lowestHead = Infinity
  let farthest = 0
  for (let t = 0; t < seconds && fall.state !== 'standing' && !(hit === 'die' && fall.state === 'dead' && fall.metrics.restAt > 0 && t > 8); t += FRAME) {
    for (let s = 0; s < Math.round(FRAME / STEP); s++) {
      fall.beforeStep(STEP)
      world.step(STEP)
    }
    fall.pose(posed)
    lowestHead = Math.min(lowestHead, posed.position[head * 3 + 1]!)
    farthest = Math.max(farthest, Math.hypot(posed.position[pelvis * 3]!, posed.position[pelvis * 3 + 2]!))
  }
  fall.dispose()
  world.dispose()
  return { state: fall.state, lowestHead, farthest, metrics: fall.metrics }
}

describe('active fall (prototype): a ragdoll driven to a pose, with a control on top', () => {
  it('a shove from the front lays the body down guarding itself, then it gets up from the nearest clip and stands', async () => {
    const { state, lowestHead, metrics } = await run('push')
    expect(lowestHead).toBeLessThan(0.4)
    expect(metrics.restAt).toBeGreaterThan(0)
    expect(metrics.clip).not.toBe('')
    expect(state).toBe('standing')
  }, 60_000)

  it('a blast throws the body and it gets up after it comes to rest', async () => {
    const { state, farthest, metrics } = await run('blast')
    expect(farthest).toBeGreaterThan(1)
    expect(metrics.clip).not.toBe('')
    expect(state).toBe('standing')
  }, 60_000)

  it('the blast gives the doll the speed the kit gives the body (`knockOf` at the chest), spread over the parts by mass and distance', async () => {
    const { metrics } = await run('blast')
    expect(metrics.predictedSpeed).toBeGreaterThan(2)
    expect(Math.abs(metrics.launchSpeed - metrics.predictedSpeed) / metrics.predictedSpeed).toBeLessThan(0.05)
  }, 60_000)

  it('a sweep from behind lands the hip first and the body gets up', async () => {
    const { state, metrics } = await run('sweep')
    expect(metrics.firstTouch).toBe('pelvis')
    expect(state).toBe('standing')
  }, 60_000)

  it('a faint drops the body where it stood, the knees first (at rest the pelvis lies out from the heels by about a thigh, not thrown)', async () => {
    const { metrics } = await run('faint')
    expect(metrics.restShiftM).toBeGreaterThanOrEqual(0)
    expect(metrics.restShiftM).toBeLessThan(0.7)
    expect(metrics.firstTouch.startsWith('knee')).toBe(true)
  }, 60_000)

  it('a body that tries to get up and dies pushes up from the floor in physics, gives way and stays down, with no pop', async () => {
    const { state, metrics } = await run('die', 16)
    expect(state).toBe('dead')
    expect(metrics.reaction.startsWith('rise-and-die')).toBe(true)
    expect(Math.max(...Object.values(metrics.jumpDeg))).toBeLessThan(45)
  }, 60_000)
})
