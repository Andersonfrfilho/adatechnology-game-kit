import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, DestructionWorld } from '@adatechnology/game-destruction'

import { CAST_STRETCH_SIDES, DEFAULT_MODULAR_SUPPORTS, castInStretches, partHolding, toPoleAssemblySpec } from '../src'
import type { ModularPrimitive, ModularSupportSpec } from '../src'

/**
 * A 7.62x51 ball round at the muzzle, as the arsenal has it (`game-weapons` data: 9.7 g at 850 m/s, 120 mm into structural concrete): what a rifle puts into a pole.
 */
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120, steel: 5, brick: 250, wood: 400 } }
/** A PG-7V's blast (`game-weapons` explosives: 200 kJ) and how far it reaches the rest of the map (its injury radius). */
const RPG = { energy: 200_000, radius: 16 }
/** A C4 charge (`game-weapons` explosives: 345.6 kJ, 0.57 kg) and its injury radius. */
const C4 = { energy: 345_600, radius: 18 }
/** Where the rounds land: a man's chest height on the pole. */
const AT = 1.5
/**
 * Across the face, where the rounds at that height land in turn: a shooter keeps on the concrete still there, across the whole width of the mast, not on the one line
 * a hole already opened (the rounds would fly through it and wear nothing).
 */
const GROUP = [0, 0.06, -0.06, 0.12, -0.12, 0.03, -0.03, 0.09, -0.09]
/** Rounds a test fires at most before it says the pole still stands. */
const ROUNDS = 200

const isCastColumn = (part: ModularPrimitive): boolean => part.role === 'column' && part.material === 'concrete'
const CONCRETE_POLES = DEFAULT_MODULAR_SUPPORTS.filter((spec) => spec.parts.some(isCastColumn))
const mastOf = (spec: ModularSupportSpec): ModularPrimitive => spec.parts.find(isCastColumn)!

/** The drawn half-width of the four-sided mast at height `y` along the shot's line `x` off its axis: the drawing is a cylinder of four sides, its corners on the radius. */
const drawnFace = (mast: ModularPrimitive, y: number, x: number): number => {
  const bottom = mast.center[1] - mast.height! / 2
  const radius = mast.radiusBottom! + ((mast.radiusTop! - mast.radiusBottom!) * (y - bottom)) / mast.height!
  // turned as the drawing is: with no turn its corners lie on x and z (|x| + |z| = r), turned an eighth its faces do (|z| = r / √2)
  const turned = Math.abs(Math.abs(mast.rotation?.[1] ?? 0) - Math.PI / 4) < 1e-6
  return turned ? radius / Math.SQRT2 : radius - Math.abs(x)
}

const standUp = (spec: ModularSupportSpec): { world: DestructionWorld; events: DestructionEvent[]; settle: (seconds: number) => void } => {
  const world = createDestruction({ seed: 7 })
  world.add(toPoleAssemblySpec(spec, 'p').destructible, { id: 'pole' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const settle = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) world.update(1 / 60)
  }
  settle(1)
  return { world, events, settle }
}

describe('a concrete pole of the catalogue is reinforced concrete cast in stretches', () => {
  it('every one of them has its cage, and its mast is laid in stretches that are members (each at least twice as long as its side)', () => {
    expect(CONCRETE_POLES.map((spec) => spec.id).sort()).toEqual(['concrete_distribution_double', 'riser_pole'])
    for (const spec of CONCRETE_POLES) {
      const mast = mastOf(spec)
      expect(mast.reinforcement, `${spec.id}: a concrete pole has its bars`).toBeDefined()
      const stretches = castInStretches(spec.parts).filter(isCastColumn)
      expect(stretches.length).toBeGreaterThanOrEqual(2)
      const side = Math.max(mast.radiusBottom!, mast.radiusTop!) * Math.SQRT2
      for (const s of stretches) expect(s.height!).toBeGreaterThanOrEqual(CAST_STRETCH_SIDES * side - 1e-9)
      // laid once is laid: the stretches are not laid again
      expect(castInStretches(castInStretches(spec.parts)).length).toBe(castInStretches(spec.parts).length)
      // in the world, each stretch is a member cast in blocks round its cage
      const parts = toPoleAssemblySpec(spec).destructible.parts.filter((p) => stretches.some((s) => s.id === p.id))
      for (const p of parts) expect(p.units?.mortar, `${spec.id}/${p.id}`).toBe('concrete')
    }
  })
})

describe.each(CONCRETE_POLES.map((spec) => [spec.id, spec] as const))('%s under fire', (_id, spec) => {
  it('the round lands on the drawn face of the mast, not on the round of its corners in front of it', () => {
    const { world } = standUp(spec)
    const x = 0.05
    const [hit] = world.shoot([x, AT, 6], [0, 0, -1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    expect(hit?.point).toBeDefined()
    expect(Math.abs(hit!.point![2] - drawnFace(mastOf(spec), AT, x))).toBeLessThan(0.01)
  })

  it('rifle rounds at one height crater the concrete without going through, break it out to the bars, and the cut brings the pole down whole with what it carries', () => {
    const { world, events, settle } = standUp(spec)
    let rounds = 0
    for (; rounds < ROUNDS && !events.some((e) => e.type === 'collapse'); rounds++) {
      world.shoot([GROUP[rounds % GROUP.length]!, AT, 6], [0, 0, -1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
      settle(0.1)
    }
    // the rounds stay in the concrete: none holes the mast through
    expect(events.filter((e) => e.type === 'hole' && e.hole.through)).toEqual([])
    const held = partHolding(spec, [0, AT, 0])
    // the first round only craters the face (a spall with its dust), it does not break a block out
    const first = events.findIndex((e) => e.type === 'spall')
    expect(first).toBeGreaterThanOrEqual(0)
    expect(events.findIndex((e) => e.type === 'chip')).toBeGreaterThan(first)
    // a few rounds on the same place break a block out and the bars show there
    expect(events.some((e) => e.type === 'expose' && e.part === held)).toBe(true)
    // what breaks out before the cut is the cover and the concrete behind it, a block at a time: never one through the whole mast, a tunnel the next round flies through
    const cutAt = events.findIndex((e) => e.type === 'collapse')
    const chips = events.slice(0, cutAt).filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip' && !e.severed)
    expect(chips.length).toBeGreaterThan(0)
    for (const chip of chips) {
      const side = Math.min(...(toPoleAssemblySpec(spec, 'p').destructible.parts.find((p) => p.id === chip.part)!.shape as { size: [number, number, number] }).size)
      for (const unit of chip.units ?? []) {
        // across the section (the block's sides but the one along the mast, its local y) no block spans the mast from face to face
        const across = [unit.size[0], unit.size[2]]
        for (const extent of across) expect(extent, `${chip.part}: a block ${extent.toFixed(3)} m across a mast ${side.toFixed(3)} m thick`).toBeLessThan(side - 0.05)
      }
    }
    // and the pole comes down: everything above the cut at once, the top of the mast with its cross arm and what hangs on it
    const collapse = events.find((e): e is Extract<DestructionEvent, { type: 'collapse' }> => e.type === 'collapse')
    expect(collapse, `${spec.id} still stands after ${rounds} rounds`).toBeDefined()
    // every stretch above the cut, and all that is bolted on them (what a wire tears off, an insulator, lets go of its own)
    const cutTop = castInStretches(spec.parts).find((p) => p.id === held)!
    const above = castInStretches(spec.parts).filter((p) => p.center[1] > cutTop.center[1] + cutTop.height! / 2 && !p.tears)
    expect(above.length).toBeGreaterThan(0)
    expect([...collapse!.parts].sort()).toEqual(expect.arrayContaining(above.map((p) => p.id).sort()))
    // the rounds take the concrete of a band 10 cm high across the section, a crater at a time (3.4 calibres across, as deep as the round goes): only the cover
    // spalls off ahead of them, so it takes at least half of what the volume says, never a magazine
    const side = 2 * drawnFace(mastOf(spec), AT, 0)
    const crater = (Math.PI / 3) * ((3.4 * RIFLE.caliber) / 1000) ** 2 * (RIFLE.penetration.concrete / 1000)
    expect(rounds).toBeGreaterThan((0.5 * 0.9 * side * side * 0.1) / crater)
    // the stub stays set in the ground
    expect(world.anchoredParts('pole')).toContain(mastOf(spec).id)
    expect(world.fixedInPlace('pole')).toBe(true)
  })

  /** Where a charge at a face of the mast goes off, at height `y`: the rocket flies square at the face and strikes it there; a charge is set against it. */
  const atFace = (world: DestructionWorld, y: number): [number, number, number] => {
    const face = (mastOf(spec).rotation?.[1] ?? 0) + Math.PI / 4
    const toward: [number, number, number] = [-Math.sin(face), 0, -Math.cos(face)]
    const [hit] = world.shoot([-6 * toward[0], y, -6 * toward[2]], toward, RIFLE.energy, RIFLE.caliber, 'probe', { penetration: RIFLE.penetration })
    return [hit!.point![0], hit!.point![1], hit!.point![2]]
  }

  it.each([0.5, AT, 3])('a charge set against its face at %s m cuts it there, what stands above comes down and the bars do not hold the top up', (y) => {
    const { world, events, settle } = standUp(spec)
    const at = atFace(world, y)
    events.length = 0
    world.explode(at, C4.energy, C4.radius, 'test')
    settle(3)
    const collapse = events.find((e): e is Extract<DestructionEvent, { type: 'collapse' }> => e.type === 'collapse')
    expect(collapse, `${spec.id} still stands after the charge at ${y} m`).toBeDefined()
    expect(collapse!.parts).toContain(partHolding(spec, [0, spec.height - 0.1, 0]))
    // what still stands is the stub, under the cut; none of it is a bare cage
    const standing = world.state('pole')!.groups.find((g) => g.includes(mastOf(spec).id))!
    for (const id of standing) {
      const part = castInStretches(spec.parts).find((p) => p.id === id)
      if (part && isCastColumn(part)) expect(part.center[1] - part.height! / 2).toBeLessThan(y + 0.01)
      expect(world.part('pole', id)?.stripped, `${id} stands as a bare cage`).not.toBe(true)
    }
  })

  it('a rocket at its face breaks the concrete out to the bars there and leaves no bare cage standing', () => {
    const { world, events, settle } = standUp(spec)
    const at = atFace(world, AT)
    events.length = 0
    world.explode(at, RPG.energy, RPG.radius, 'test')
    settle(3)
    expect(events.some((e) => e.type === 'expose' && e.part === partHolding(spec, [0, AT, 0]))).toBe(true)
    for (const part of castInStretches(spec.parts).filter(isCastColumn)) expect(world.part('pole', part.id)?.stripped, `${part.id} stands as a bare cage`).not.toBe(true)
  })
})
