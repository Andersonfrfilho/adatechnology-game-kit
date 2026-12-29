import { skeleton as pure } from '@adatechnology/game-characters'
import type * as GamePlayer from '@adatechnology/game-player'
import type { FightVitals } from '@adatechnology/game-player'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { FloorPlace } from '../src/avatar/mannequin-play-logic'
import { createMannequinBout } from '../src/test-area/mannequin-bout'
import type { BoutBody, MannequinBoutOptions } from '../src/test-area/mannequin-bout'
import { mannequinGridOf, mannequinMeasuresOf } from '../src/test-area/mannequin-bodies'
import { createClinchReader } from './helpers/clinch-bench'

/**
 * The clinch of two bodies of a bout (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"), read on the skins as they are drawn. The rule, the
 * posture and the feet are the SDK's (`clinch*.test.ts` of game-characters); this checks the bout plays them.
 */
/** The vitals the bouts make, to spend a fighter in the middle of a clinch. */
const vitalsMade: FightVitals[] = []
vi.mock('@adatechnology/game-player', async (original) => {
  const real = await original<typeof GamePlayer>()
  return {
    ...real,
    createFightVitals: (...args: Parameters<typeof real.createFightVitals>) => {
      const vitals = real.createFightVitals(...args)
      vitalsMade.push(vitals)
      return vitals
    },
  }
})

const GRID = mannequinGridOf()
const PAIRS = [['average_m', 'average_f'], ['elder_m', 'average_m'], ['average_f', 'elder_m']] as const
/** Metres: the deepest a skin may be in the other's (or what the two guards already were, and a little), the farthest a palm of the holder is from what it holds, the most a joint goes in a frame. */
const DEEP = 0.03
/** The arms past each other, on their way to the other and back (as a palm of the shove on its way, `mannequin-shove-close.test.ts`, 0.07). */
const PASSING = 0.065
/** The forearms across each other's while they hold (as `clinch-move.test.ts` of game-characters). */
const LOCKED = 0.05
const DIGIT = /^(thumb|index|middle|ring|little)/
/** The tips of the fingers go with the hand and open or close at once. */
const FINGER_WAY = 0.145
const ARM = /(clavicle|shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)/
const OFF = 0.03
const WAY = 0.095
/** Two guards put against each other are locked as it begins: out of each other within these frames. */
const DRAWN_OUT = 9

/** The clips solved for a skeleton stay with it: one a body for the whole file. */
const skeletons = new Map<string, pure.Skeleton>()
const bodyOf = (id: string, place: FloorPlace): BoutBody => {
  const body = GRID.find((entry) => entry.id === id)!
  const skeleton = skeletons.get(id) ?? pure.buildSkeleton(mannequinMeasuresOf(body))
  skeletons.set(id, skeleton)
  return { body, skeleton, mannequin: createMannequin(skeleton, { THREE }), place, rest: pure.createPose(skeleton) }
}
const animations = new WeakMap<pure.Skeleton, readonly (pure.BodyAnimation | pure.ground.GroundAnimation)[]>()
const animationOf: MannequinBoutOptions['animationOf'] = (skeleton, id) => {
  let all = animations.get(skeleton)
  if (!all) animations.set(skeleton, (all = [...pure.bodyAnimationsOf(skeleton, 'trained'), ...pure.ground.groundAnimationsOf(skeleton)]))
  return all.find((animation) => animation.id === id)
}
/** Two bodies of a bout in their guards, then put `apart` metres from each other with no floor behind either: one grabs. */
const clinchOf = async (ids: readonly [string, string], options: Partial<MannequinBoutOptions> = {}, apart = 0.5) => {
  const bodies = [bodyOf(ids[0], { x: -0.7, z: 0, yaw: Math.PI / 2 }), bodyOf(ids[1], { x: 0.7, z: 0, yaw: -Math.PI / 2 })] as const
  const bout = createMannequinBout({
    animationOf,
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
    wanted: () => true,
    seed: 3,
    room: () => 0,
    ...options,
  })
  bout.start(bodies, { x: 0, z: 0 })
  const step = (): void => bout.step(1 / 60)
  const fighters = () => bout.view!.fighters
  for (let i = 0; i < 1500 && !fighters().every(({ phase }) => phase === 'guard'); i++) {
    await breathe(i)
    step()
  }
  expect(fighters().map(({ phase }) => phase)).toEqual(['guard', 'guard'])
  const press = (): void => fighters().forEach(({ place }, i) => Object.assign(place, { x: (i ? 0.5 : -0.5) * apart, z: 0 }))
  const untilHeld = async (most = 600): Promise<boolean> => {
    for (let i = 0; i < most && !fighters()[0].clinching; i++) {
      await breathe(i)
      if (fighters().every(({ phase }) => phase === 'guard' || phase === 'block')) press()
      step()
    }
    return fighters()[0].clinching !== null
  }
  return { bout, bodies, step, fighters, press, untilHeld, reader: createClinchReader([bodies[0].mannequin.root, bodies[1].mannequin.root], [ids[0], ids[1]]) }
}
/** The run gives way to vitest now and then: minutes with no turn of the loop break its messages. */
const breathe = async (frame: number): Promise<void> => {
  if (frame % 60 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
}
const mm = (metres: number): string => (metres * 1000).toFixed(0)

describe('two bodies of a bout too close to each other, no floor behind', { timeout: 170_000 }, () => {
  it.each(PAIRS)('%s and %s: one grabs the other, hands on it, nobody in anybody, no jump, and they part and fight on', async (a, b) => {
    const { bout, bodies, step, fighters, untilHeld, reader } = await clinchOf([a, b])
    const ids = [...bodies[0].skeleton.index.keys()].filter((id) => bodies[0].mannequin.root.getObjectByName(id))
    expect(await untilHeld()).toBe(true)
    let before = [reader.joints(0, ids), reader.joints(1, ids)]
    const first = reader.deepest()
    let deep = { depth: 0, what: '-' }, passing = 0, locked = 0, fingers = 0, off = 0, way = 0, where = '', held = 0, frames = 0
    for (; frames < 60 * 6 && fighters()[0].clinching; frames++) {
      await breathe(frames)
      step()
      const after = [reader.joints(0, ids), reader.joints(1, ids)]
      after.forEach((joints, i) => joints.forEach((joint, j) => {
        const went = joint.distanceTo(before[i]![j]!)
        if (DIGIT.test(ids[j]!)) fingers = Math.max(fingers, went)
        else if (went > way) [way, where] = [went, `${[a, b][i]} ${ids[j]} frame ${frames}`]
      }))
      before = after
      if (frames % 4 === 0) {
        const now = reader.deepest()
        const holding = frames > 34 && frames < 90
        if (ARM.test(now.what)) [passing, locked] = holding ? [passing, Math.max(locked, now.depth)] : [frames < DRAWN_OUT ? passing : Math.max(passing, now.depth), locked]
        else if (now.depth > deep.depth) deep = { depth: now.depth, what: `${now.what} frame ${frames}` }
      }
      // in the hold: from the reach on, for the shortest it lasts
      if (frames > 34 && frames < 85) {
        held++
        if (frames % 6 === 0) for (const i of [0, 1] as const) {
          const [left, right] = [reader.palm(i, 'L'), reader.palm(i, 'R')]
          // (the one held gets one hand off at a time, to pull it free)
          off = Math.max(off, fighters()[i].clinching === 'holder' ? Math.max(left, right) : Math.min(left, right))
        }
      }
    }
    const [p, q] = fighters().map(({ place }) => place)
    const end = Math.hypot(p!.x - q!.x, p!.z - q!.z)
    console.log(`clinch ${a} x ${b}: first ${mm(first.depth)} (${first.what}) deep ${mm(deep.depth)} (${deep.what}) passing ${mm(passing)} locked ${mm(locked)} fingers ${mm(fingers)} palms off ${mm(off)} way ${mm(way)} (${where}) ${(frames / 60).toFixed(2)} s, end ${end.toFixed(2)} m`)
    expect(fighters().map(({ clinching }) => clinching)).toEqual([null, null])
    expect(held).toBeGreaterThan(40)
    expect(end).toBeGreaterThan(0.85)
    expect(off).toBeLessThan(OFF)
    expect(deep.depth).toBeLessThan(DEEP)
    expect(passing).toBeLessThan(PASSING)
    expect(locked).toBeLessThan(LOCKED)
    expect(way).toBeLessThan(WAY)
    expect(fingers).toBeLessThan(FINGER_WAY)
    // and the fight goes on
    const thrown = (): number => fighters().reduce((sum, { count }) => sum + count.thrown, 0)
    const had = thrown()
    for (let i = 0; i < 60 * 8 && bout.view!.stage === 'fighting' && thrown() === had; i++) {
      await breathe(i)
      step()
    }
    expect(thrown() > had || bout.view!.stage === 'over').toBe(true)
  })
})

describe('a clinch of a bout cut short', { timeout: 170_000 }, () => {
  it('a hand wounded in the middle of it: they let go, nobody stays held', async () => {
    let whole = true
    const { step, fighters, untilHeld } = await clinchOf(PAIRS[0], { hands: () => whole })
    expect(await untilHeld()).toBe(true)
    for (let i = 0; i < 45; i++) step()
    expect(fighters()[0].clinching).not.toBeNull()
    whole = false
    step()
    expect(fighters()[0].clinch?.ending).toBe('release')
    let n = 0
    for (; n < 108 && fighters()[0].clinching; n++) step()
    expect(fighters().map(({ clinching }) => clinching)).toEqual([null, null])
    for (let i = 0; i < 240; i++) step()
    expect(fighters().map(({ clinching }) => clinching)).toEqual([null, null])
  })

  it('knocked out by the knee: the one down falls and the one left is let go', async () => {
    // (how a clinch ends is the seed's: the first that ends in a knee)
    for (let seed = 1; seed <= 12; seed++) {
      await breathe(0)
      vitalsMade.length = 0
      const { bout, step, fighters, untilHeld } = await clinchOf(PAIRS[0], { seed })
      expect(await untilHeld()).toBe(true)
      for (const vitals of vitalsMade) vitals.state.health = 1
      for (let i = 0; i < 300 && fighters()[0].clinching; i++) step()
      if (bout.view!.winner === null) continue
      expect(fighters().map(({ clinching }) => clinching)).toEqual([null, null])
      expect(fighters()[bout.view!.loser!]!.down).not.toBeNull()
      for (let i = 0; i < 240; i++) step()
      expect(fighters().map(({ clinching }) => clinching)).toEqual([null, null])
      return
    }
    expect.fail('no clinch ended in a knee in 12 seeds')
  })
})
