import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, DestructionOptions, PartSpec } from '../src'
import { SOFT_BRICK } from './soft-brick'

/**
 * A gun's round on reinforced concrete takes only what it breaks out where it lands: the crater of the face, about two calibres deep (the cratering region of
 * Forrestal et al. 1994, Li et al. 2005), the tunnel of its calibre past it and, when it goes through, the scab of the far face. The cage holds the concrete between
 * its bars: a block of it comes out only once the craters of the rounds in one place dug across it, never at the first round, and the rounds never knock out the
 * blocks round the one they hit. Rounds of the arsenal (`game-weapons` ammo.json, penetration in mm of structural concrete).
 */
const ROUNDS = {
  '5.56x45': { energy: 0.5 * 0.004 * 940 * 940, caliber: 5.56, penetration: { concrete: 90, steel: 4.5, brick: 180, wood: 280 } },
  '7.62x51': { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120, steel: 5, brick: 250, wood: 330 } },
} as const
type Round = (typeof ROUNDS)[keyof typeof ROUNDS]

const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
/** The wall of a spun concrete pole: 5 cm, its concrete in blocks as deep as the wall (as game-urban lays it). */
const SHELL = 0.05

/** A spun concrete pole: a tube 42 cm across with a 5 cm wall, cast round its cage and set in the ground. */
const spunPole = (): DestructibleSpec => ({
  name: 'pole',
  fixed: true,
  parts: [{
    id: 'mast', material: 'concrete', shape: { kind: 'cylinder', radius: 0.21, height: 2.8 }, position: [0, 1.4, 0], anchored: true, thickness: SHELL,
    reinforcement: { ...CAGE }, units: { size: [SHELL, SHELL, SHELL], bond: 'stack', mortar: 'concrete' }, structure: { role: 'column' },
  }],
})

/** A reinforced concrete wall of `thickness`, its concrete in blocks one bay of its cage across. */
const castWall = (thickness: number, reinforced = true): DestructibleSpec => {
  const part: PartSpec = {
    id: 'wall', material: 'concrete', shape: { kind: 'box', size: [3, 2.6, thickness] }, position: [0, 1.3, 0], thickness, anchored: true,
    units: { size: [0.1, 0.1, thickness], bond: 'stack', mortar: 'concrete' }, structure: { role: 'wall' },
    ...(reinforced ? { reinforcement: { ...CAGE } } : {}),
  }
  return { name: 'wall', fixed: true, parts: [part] }
}

/** A wall of fired clay bricks, not reinforced: the units a round knocks out come out as they always did. */
const brickWall = (): DestructibleSpec => ({
  name: 'brick',
  fixed: true,
  parts: [{ id: 'wall', material: 'brick', shape: { kind: 'box', size: [3, 2.6, 0.1] }, position: [0, 1.3, 0], thickness: 0.1, anchored: true, units: { size: [0.2, 0.1, 0.1], bond: 'running', mortar: 'mortar' } }],
})

const standUp = (spec: DestructibleSpec, options: DestructionOptions = {}) => {
  const world = createDestruction({ seed: 7, ...options })
  world.add(spec, { id: 'o' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const fire = (round: Round, x: number, y: number): DestructionEvent[] => {
    const from = events.length
    world.shoot([x, y, 6], [0, 0, -1], round.energy, round.caliber, 'test', { penetration: round.penetration })
    for (let t = 0; t < 0.05; t += 1 / 60) world.update(1 / 60)
    return events.slice(from)
  }
  return { world, events, fire }
}

const chips = (events: readonly DestructionEvent[]): number => events.filter((e) => e.type === 'chip').length
type Spall = Extract<DestructionEvent, { type: 'spall' }>
const craters = (events: readonly DestructionEvent[]): Spall[] => events.filter((e): e is Spall => e.type === 'spall' && e.layer === -1)
type HoleEvent = Extract<DestructionEvent, { type: 'hole' }>
const holes = (events: readonly DestructionEvent[]): HoleEvent[] => events.filter((e): e is HoleEvent => e.type === 'hole')

/** Thirty places on the face, each a fresh one: 6 across, 5 up, 25 cm apart up and 6 cm across (on a 42 cm pole, all on its face). */
const PLACES = Array.from({ length: 30 }, (_, i) => [((i % 6) - 2.5) * 0.06, 0.4 + Math.floor(i / 6) * 0.25] as const)

describe.each(Object.entries(ROUNDS))('%s on reinforced concrete', (_name, round) => {
  const crater = (2 * round.caliber) / 1000

  it('thirty rounds on a spun pole, each in a fresh place, break no block out: each leaves a crater two calibres deep and holes the 5 cm shell', () => {
    const { fire } = standUp(spunPole())
    for (const [x, y] of PLACES) {
      const shot = fire(round, x, y)
      expect(chips(shot), `a block out at the first round at ${x.toFixed(2)}, ${y.toFixed(2)}`).toBe(0)
      const pits = craters(shot)
      expect(pits.length).toBeGreaterThan(0)
      // 1.1 cm for a 5.56, 1.5 cm for a 7.62: inside the 1 to 2 cm of the shallow crater a rifle round leaves in the face
      for (const pit of pits) {
        expect(pit.depth).toBeCloseTo(crater, 6)
        expect(pit.depth!).toBeGreaterThanOrEqual(0.01)
        expect(pit.depth!).toBeLessThanOrEqual(0.02)
      }
      // the round (90 and 120 mm into concrete) goes through the 5 cm wall into the bore
      expect(holes(shot).some((e) => e.hole.through), 'the shell holed through').toBe(true)
    }
  })

  it('rounds on one place of the pole break its block out only once their craters dug across the wall, scab and face together', () => {
    const { fire } = standUp(spunPole())
    // each round through the wall digs the crater of its face and the scab of the far face
    const needed = Math.ceil(SHELL / (2 * crater) - 1e-9)
    let first = -1
    for (let i = 0; i < 12 && first < 0; i++) if (chips(fire(round, 0, 1.2)) > 0) first = i + 1
    expect(needed).toBeGreaterThan(1)
    expect(first).toBe(needed)
  })

  it('a 20 cm reinforced wall stops the round: a crater, no hole through and no block out; the blocks round it keep whole', () => {
    const { fire, events } = standUp(castWall(0.2))
    for (const [x, y] of PLACES) {
      const shot = fire(round, x * 4, y + 0.3)
      expect(chips(shot)).toBe(0)
      expect(holes(shot).some((e) => e.hole.through)).toBe(false)
      for (const pit of craters(shot)) expect(pit.depth).toBeCloseTo(crater, 6)
    }
    expect(chips(events)).toBe(0)
  })
})

describe('what does not change', () => {
  it('a wall of bricks with no shot value of their own, not reinforced, loses the unit a rifle round lands on at the first round, as it always did', () => {
    const { fire } = standUp(brickWall(), { materials: SOFT_BRICK })
    expect(chips(fire(ROUNDS['7.62x51'], 0.05, 1.25))).toBeGreaterThan(0)
  })

  it('a charge against the pole still breaks its blocks out at once', () => {
    const { world, events } = standUp(spunPole())
    world.explode([0, 1, 0.3], 345_600, 18, 'test')
    for (let t = 0; t < 1; t += 1 / 60) world.update(1 / 60)
    expect(chips(events)).toBeGreaterThan(0)
  })
})

describe('a round on a member shakes only the joints where it lands', () => {
  // rifle rounds at the foot of a house's pillar let go of the rafter nailed on its top, 2.5 m up, with no cut in the pillar: the round wore every joint of the part
  // it hit, wherever it was (`wearJoints` from `ballistic`). A member worn where the rounds land takes them in craters there, so they shake a joint within that stretch
  it('60 rifle rounds at a pillar\'s foot leave the rafter on its top nailed on', () => {
    const spec: DestructibleSpec = {
      name: 'pillar',
      parts: [
        { id: 'footing', material: 'concrete', shape: { kind: 'box', size: [1, 0.3, 1] }, position: [0, -0.15, 0], anchored: true, structure: { role: 'foundation' } },
        { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.3, 2.6, 0.14] }, position: [0, 1.3, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, units: { size: [0.1, 0.1, 0.14], bond: 'stack', mortar: 'concrete' } },
        { id: 'rafter', material: 'wood_soft', shape: { kind: 'box', size: [0.06, 0.12, 2] }, position: [0, 2.66, 0], structure: { role: 'beam' } },
      ],
      joints: [
        { a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' },
        { a: 'rafter', b: 'pillar', kind: 'nail', bears: 'a_on_b' },
      ],
    }
    const world = createDestruction({ seed: 1 })
    const id = world.add(spec)
    const round = ROUNDS['7.62x51']
    for (let k = 0; k < 60; k++) {
      world.shoot([0.01 * ((k % 3) - 1), 0.15, -3], [0, 0, 1], round.energy, round.caliber, 'test', { penetration: round.penetration })
      world.update(1 / 30)
    }
    const joint = world.state(id)!.joints.find((j) => j.id === 'rafter~pillar')!
    expect(world.part(id, 'pillar')!.chipped?.length ?? 0, 'the rounds broke the pillar\'s foot').toBeGreaterThan(0)
    expect(joint.open, 'the rafter stays nailed on the pillar\'s top').toBe(false)
  })
})
