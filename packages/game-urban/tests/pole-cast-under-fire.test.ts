import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, DestructionWorld } from '@adatechnology/game-destruction'

import { CAST_STRETCH_SIDES, DEFAULT_MODULAR_SUPPORTS, SPUN_POLE_WALL, castInStretches, partHolding, toPoleAssemblySpec } from '../src'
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
/**
 * Rounds a test fires at most before it says the pole still stands: a rifle round takes only its crater, its tunnel and the scab of the wall (some 20 cm³ through a
 * 5 cm wall), so the 10 cm band of the ring is cut after some 350 of them.
 */
const ROUNDS = 600

const isCastColumn = (part: ModularPrimitive): boolean => part.role === 'column' && part.material === 'concrete'
const CONCRETE_POLES = DEFAULT_MODULAR_SUPPORTS.filter((spec) => spec.parts.some(isCastColumn))
const mastOf = (spec: ModularSupportSpec): ModularPrimitive => spec.parts.find(isCastColumn)!

/** The drawn half-width of the round mast at height `y` along the shot's line `x` off its axis: a spun pole is round (a tube, `SPUN_POLE_WALL`). */
const drawnFace = (mast: ModularPrimitive, y: number, x: number): number => {
  const bottom = mast.center[1] - mast.height! / 2
  const radius = mast.radiusBottom! + ((mast.radiusTop! - mast.radiusBottom!) * (y - bottom)) / mast.height!
  return Math.sqrt(radius * radius - x * x)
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
      // a round mast: its widest side is its diameter at the base
      const side = 2 * Math.max(mast.radiusBottom!, mast.radiusTop!)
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

  // a gun's round on reinforced concrete takes only its crater (two calibres deep), its tunnel and the scab of the wall it goes through: thirty rounds of a 5.56 or a
  // 7.62, each in a fresh place, break no block of the 5 cm wall out; rounds on one place break it out once their craters dug across the wall (`game-destruction`)
  it.each([
    ['5.56x45', { energy: 0.5 * 0.004 * 940 * 940, caliber: 5.56, penetration: { concrete: 90, steel: 4.5, brick: 180, wood: 280 } }, 3],
    ['7.62x51', RIFLE, 2],
  ] as const)('thirty %s rounds, each in a fresh place, break no block out; on one place a block comes out at the round its craters dig across the wall', (_name, round, needed) => {
    const { world, events, settle } = standUp(spec)
    const fire = (x: number, y: number): number => {
      const from = events.length
      world.shoot([x, y, 6], [0, 0, -1], round.energy, round.caliber, 'test', { penetration: round.penetration })
      settle(0.05)
      return events.slice(from).filter((e) => e.type === 'chip').length
    }
    for (let i = 0; i < 30; i++) expect(fire(((i % 3) - 1) * 0.07, 0.8 + Math.floor(i / 3) * 0.2), `round ${i}`).toBe(0)
    const at = Array.from({ length: 6 }, () => fire(0, 0.5)).findIndex((n) => n > 0) + 1
    expect(at).toBe(needed)
  })

  it('rifle rounds at one height hole the wall into the bore, break it out to the bars, and the cut brings the pole down whole with what it carries', () => {
    const { world, events, settle } = standUp(spec)
    let rounds = 0
    for (; rounds < ROUNDS && !events.some((e) => e.type === 'collapse'); rounds++) {
      world.shoot([GROUP[rounds % GROUP.length]!, AT, 6], [0, 0, -1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
      settle(0.1)
    }
    // a rifle round (120 mm into concrete) holes the 5 cm wall into the bore and goes on to the far wall, holed from inside: the pole is a tube, not a solid round
    const mastParts = new Set(castInStretches(spec.parts).filter(isCastColumn).map((p) => p.id))
    const through = events.filter((e): e is Extract<DestructionEvent, { type: 'hole' }> => e.type === 'hole' && e.hole.through && mastParts.has(e.part))
    expect(through.some((e) => e.hole.point[2] > 0), 'the near wall holed through').toBe(true)
    expect(through.some((e) => e.hole.point[2] < 0 && e.hole.normal[2] > 0), 'the far wall struck from the bore').toBe(true)
    const held = partHolding(spec, [0, AT, 0])
    // the first round only craters the face (a spall with its dust), it does not break a block out
    const first = events.findIndex((e) => e.type === 'spall')
    expect(first).toBeGreaterThanOrEqual(0)
    expect(events.findIndex((e) => e.type === 'chip')).toBeGreaterThan(first)
    // a few rounds on the same place break a block out and the bars show there
    expect(events.some((e) => e.type === 'expose' && e.part === held)).toBe(true)
    // what breaks out before the cut is the wall of the tube, a block at a time, each no deeper than the wall: never one across the bore
    const cutAt = events.findIndex((e) => e.type === 'collapse')
    const chips = events.slice(0, cutAt).filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip' && !e.severed)
    expect(chips.length).toBeGreaterThan(0)
    // a cut parts the mast where it is (`sever`): the blocks of the side that came off are of the new part
    const drawn = world.serialize().objects.find((o) => o.id === 'pole')!.spec.parts
    for (const chip of chips) {
      const part = drawn.find((p) => p.id === chip.part)!
      expect(part.shape.kind, `${chip.part} is a tube`).toBe('cylinder')
      for (const unit of chip.units ?? []) {
        // across the section (the block's sides but the one along the mast, its local y) a block is as deep as the wall, never across the bore
        for (const extent of [unit.size[0], unit.size[2]]) expect(extent, `${chip.part}: a block ${extent.toFixed(3)} m across`).toBeLessThanOrEqual(SPUN_POLE_WALL + 1e-9)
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
    // the rounds take the concrete of the ring of the wall in a band 10 cm high, a crater at a time (3.4 calibres across, as deep as the wall): only the cover
    // spalls off ahead of them, so it takes at least half of what the volume says, never a magazine
    const outer = drawnFace(mastOf(spec), AT, 0)
    const ring = Math.PI * (outer * outer - (outer - SPUN_POLE_WALL) ** 2)
    const crater = (Math.PI / 3) * ((3.4 * RIFLE.caliber) / 1000) ** 2 * SPUN_POLE_WALL
    expect(rounds).toBeGreaterThan((0.5 * ring * 0.1) / crater)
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

  it('a charge at 1 m parts the mast in the concrete it broke out: what comes down starts at the cut, not at the seam the mast was cast in', () => {
    const { world, events, settle } = standUp(spec)
    const at = atFace(world, 1)
    events.length = 0
    world.explode(at, C4.energy, C4.radius, 'test')
    settle(3)
    const sever = events.find((e): e is Extract<DestructionEvent, { type: 'sever' }> => e.type === 'sever')
    expect(sever, `${spec.id}: the mast is not parted where the charge broke it`).toBeDefined()
    const cut = sever!.point[1]
    // in the breach the charge opened round it (a contact charge breaks the ring out over most of a metre), and away from every seam of the stretches
    expect(Math.abs(cut - at[1])).toBeLessThan(0.6)
    const seams = castInStretches(spec.parts).filter(isCastColumn).map((p) => p.center[1] - p.height! / 2)
    for (const seam of seams) expect(Math.abs(cut - seam), `cut at ${cut.toFixed(2)} m, a seam at ${seam.toFixed(2)} m`).toBeGreaterThan(0.05)
    // what comes down starts at the cut, and the stub ends there
    // (the stretches the cut piece carried may come down first, the bowed bars letting it go after them: `dropAboveCut`)
    const collapsed = events.flatMap((e) => (e.type === 'collapse' ? e.parts : []))
    expect(collapsed).toContain(sever!.into)
    const object = world.serialize().objects.find((o) => o.id === 'pole')!
    const span = (id: string): [number, number] => {
      const p = object.spec.parts.find((part) => part.id === id)!
      const half = (p.shape as { height: number }).height / 2
      return [object.state.position[1] + p.position[1] - half, object.state.position[1] + p.position[1] + half]
    }
    expect(span(sever!.into)[0]).toBeCloseTo(cut, 3)
    expect(span(sever!.part)[1]).toBeCloseTo(cut, 3)
  })

  // The bars of a cut that a charge bares and does not cut are left bowed by its impulse (N. Jones, Structural Impact, Cambridge 1989, ch. 7: the clamped beam under an
  // impulsive velocity, a 10 mm bar bared a metre bows centimetres), and a bowed bar buckles at a fraction of what a straight one holds (Perry-Robertson, Timoshenko &
  // Gere 1961, 1.11; EN 1993-1-1 6.3.1.2). Straight, the bars left across this cut held the top at some 9.7 kN·m; bowed they hold nothing (the owner's decision, 2026-12-16).
  it('after a burst opened its wall, a charge at the burst leaves the bars it did not cut bowed: they no longer hold the top on the cut', () => {
    const { world, events, settle } = standUp(spec)
    for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 1 + 0.01 * (i % 3), -5], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    settle(1)
    events.length = 0
    world.explode([0, 1, -0.25], C4.energy, C4.radius, 'test')
    settle(3)
    const sever = events.find((e): e is Extract<DestructionEvent, { type: 'sever' }> => e.type === 'sever')
    expect(sever, `${spec.id}: the charge did not cut the mast`).toBeDefined()
    const yields = events.filter((e): e is Extract<DestructionEvent, { type: 'yield' }> => e.type === 'yield' && e.part === sever!.part)
    expect(yields.length).toBeGreaterThan(0)
    // the first hinge is the bars as the cut found them; once the blast has bowed those it did not cut, what is left holds nothing
    expect(yields[0]!.moment).toBeGreaterThan(0)
    expect(yields.at(-1)!.moment).toBe(0)
  })

  // The bar the world buckles is the bar on screen (CLAUDE.md §17): the stretches a charge bowed are drawn bent the way it pushed them (`blastBowed`), the bars of the
  // far side bulging out of the ring they were cast on.
  it('the bars that charge bowed are drawn bowed: those of the far side bulge out past the ring they were cast on', () => {
    const { world, events, settle } = standUp(spec)
    for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 1 + 0.01 * (i % 3), -5], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    settle(1)
    // how far off the face of the mast a bar point on the line of the shots is drawn, the taper of the mast taken out (`side` the face: -1 the shots', 1 the far one)
    const furthest = (side: number): number => {
      let most = Number.NEGATIVE_INFINITY
      for (const event of events)
        if (event.type === 'expose')
          for (const bar of event.bars) for (const [x, y, z] of bar) if (z * side > 0 && Math.abs(x) <= 0.05 && y >= 0.3 && y <= 1.7) most = Math.max(most, Math.hypot(x, z) - drawnFace(mastOf(spec), y, 0))
      return most
    }
    // the bars the rounds bared are straight: they lie on the ring they were cast on
    const straight = furthest(-1)
    expect(straight).toBeGreaterThan(-SPUN_POLE_WALL)
    events.length = 0
    world.explode([0, 1, -0.25], C4.energy, C4.radius, 'test')
    settle(3)
    expect(furthest(1) - straight, 'the far bars bulge out of their ring by their bow').toBeGreaterThan(0.005)
    // the blocks the cut left on the bars (`clinging`) are drawn on them where they are drawn, bowed or not: none hangs off its bar in the air (CLAUDE.md §12)
    const last = new Map<string, Extract<DestructionEvent, { type: 'expose' }>>()
    for (const event of events) if (event.type === 'expose') last.set(event.part, event)
    const lumps = [...last.values()].flatMap((e) => (e.lumps ?? []).map((lump) => ({ lump, bars: e.bars })))
    expect(lumps.length, 'no lump of concrete is left on the bars').toBeGreaterThan(0)
    const bowedOn: number[] = []
    for (const { lump, bars } of lumps) {
      // a drawn bar point inside the lump's box (in the lump's axes: the part's)
      const [qx, qy, qz, qw] = lump.rotation
      const inLump = (x: readonly number[]): boolean => {
        const d = [x[0]! - lump.center[0], x[1]! - lump.center[1], x[2]! - lump.center[2]]
        // the conjugate turn: v + 2w(-q×v) + 2(-q)×(-q×v)
        const t = [2 * (-qy * d[2]! + qz * d[1]!), 2 * (-qz * d[0]! + qx * d[2]!), 2 * (-qx * d[1]! + qy * d[0]!)]
        const l = [d[0]! + qw * t[0]! + (-qy * t[2]! + qz * t[1]!), d[1]! + qw * t[1]! + (-qz * t[0]! + qx * t[2]!), d[2]! + qw * t[2]! + (-qx * t[1]! + qy * t[0]!)]
        return [0, 1, 2].every((k) => Math.abs(l[k]!) <= lump.size[k]! / 2 + 1e-6)
      }
      const on = bars.flatMap(([a, b]) => Array.from({ length: 11 }, (_, n) => [0, 1, 2].map((k) => a[k]! + ((b[k]! - a[k]!) * n) / 10))).filter(inLump)
      expect(on.length, `a lump at ${lump.center.map((v) => v.toFixed(3))} is on no drawn bar`).toBeGreaterThan(0)
      for (const [x, y, z] of on) if (z! > 0 && y! >= 0.3 && y! <= 1.7) bowedOn.push(Math.hypot(x!, z!) - drawnFace(mastOf(spec), y!, 0))
    }
    // and those on the bars the charge bowed went out with them
    expect(Math.max(...bowedOn) - straight, 'no lump rides a bowed bar').toBeGreaterThan(0.005)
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

// The owner's sequence on the street pole (2026-12-16): bursts that only chip the mast at 1 m, then a rocket at its face a little higher. The blast takes the ring
// out over more than the cut's band, rows gone all round; the crack of the cut runs on from where the concrete starts again, not from the band inside the breach, so
// the piece that comes down ends in a broken edge, never the level mouth of the rows the blast took (`breakRagged`).
describe('chipped by bursts, then cut by a rocket', () => {
  it.each(CONCRETE_POLES.map((spec) => [spec.id, spec] as const))('%s: the top the rocket parts off ends in a ragged break, not the level rows the blast took', (_id, spec) => {
    const { world, events, settle } = standUp(spec)
    // two bursts on the same places: a round breaks a block of the wall out only once the craters there dug across it (two 7.62 rounds)
    for (let i = 0; i < 60; i++) world.shoot([0.04 * ((i % 5) - 2), 1 + 0.01 * (i % 3), -5], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    settle(1)
    const [hit] = world.shoot([0, 1.3, -6], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'probe', { penetration: RIFLE.penetration })
    events.length = 0
    world.explode([hit!.point![0], hit!.point![1], hit!.point![2]], RPG.energy, RPG.radius, 'test')
    settle(3)
    // the piece that comes down with the top of the pole (a short piece left between two cuts with its concrete all gone has nothing to break)
    const top = partHolding(spec, [0, spec.height - 0.1, 0])
    const down = new Set(events.flatMap((e) => (e.type === 'collapse' && e.parts.includes(top) ? e.parts : [])))
    const severs = events.flatMap((e, i) => (e.type === 'sever' && down.has(e.into) ? [{ e, i }] : []))
    expect(severs.length, `${spec.id}: the rocket did not cut the mast under its top`).toBeGreaterThan(0)
    for (const { e, i } of severs) {
      // the blocks the crack broke out of the piece parted off, after it parted: more than a block, over more than one row of the mast
      const units = events.slice(i + 1).flatMap((c) => (c.type === 'chip' && c.part === e.into ? (c.units ?? []) : []))
      expect(units.length, `${e.into}: its end is the level mouth the blast left`).toBeGreaterThan(5)
      expect(new Set(units.map((u) => u.center[1].toFixed(2))).size, `${e.into}: broken on one row`).toBeGreaterThan(1)
    }
  })
})

describe('bursts low on the mast, then a rocket: the bars it bares keep lumps of their concrete', () => {
  // the room's run (a PKM from 5 m at the foot of the pole, then an RPG-7 from 16 m): every bar bared, on the stub, on the faces of the cut and on a cage left on its
  // own, keeps the blocks its bond held against what the blows threw them with (`grippedByBars`); the old world stripped every block a round or a blast took out
  it.each(CONCRETE_POLES.flatMap((spec) => [0.6, 1].map((aim) => [spec.id, aim, spec] as const)))('%s, bursts at %s m: the stub, the faces of the cut and a cage left bare keep lumps on their bars', (_id, aim, spec) => {
    const { world, events, settle } = standUp(spec)
    for (let i = 0; i < 60; i++) world.shoot([0.04 * ((i % 5) - 2), 1.6, -5], [0, (aim + 0.02 * (i % 4) - 1.6) / 5, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    settle(1)
    const [hit] = world.shoot([0, 1.3, -16], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'probe', { penetration: RIFLE.penetration })
    world.explode([hit!.point![0], hit!.point![1], hit!.point![2]], RPG.energy, RPG.radius, 'test')
    settle(3)
    const last = new Map<string, Extract<DestructionEvent, { type: 'expose' }>>()
    for (const e of events) if (e.type === 'expose') last.set(e.part, e)
    // the parts the rounds and the rocket bared: the stub, the pieces parted off at the cut, and any piece whose concrete all went (a bare cage)
    const stub = partHolding(spec, [0, 0.1, 0])
    const parted = events.flatMap((e) => (e.type === 'sever' ? [e.part, e.into] : []))
    const bare = [...last.values()].filter((e) => e.bars.length > 0)
    expect(bare.some((e) => e.part === stub), 'the rocket did not bare the stub').toBe(true)
    // the stub's bars the bursts bared well under the cut keep lumps there too, not only where the crack of the cut ended (it reaches half the mast's side past
    // the cut, `CUT_CRACK_REACH`)
    const cuts = events.flatMap((e) => (e.type === 'sever' && e.part === stub ? [e.point[1]] : []))
    if (cuts.every((y) => y - aim > 0.3)) {
      const far = (last.get(stub)?.lumps ?? []).filter((l) => cuts.every((y) => Math.abs(l.center[1] - y) > 0.25))
      expect(far.length, `${stub}: lumps only where the crack of the cut ended, none where the bursts bared its bars`).toBeGreaterThan(0)
    }
    for (const e of bare) {
      if (e.part !== stub && !parted.includes(e.part) && !world.part('pole', e.part)?.stripped) continue
      expect((e.lumps ?? []).length, `${e.part}: its bars are bare of concrete`).toBeGreaterThan(0)
    }
  })
})

describe('a burst at the foot of the pole, a charge, then another: the lumps left on the bars are large and small', () => {
  // the room's run (30 rifle rounds from 1 m at the foot, a C4 there, 20 s, another C4). A blow cracks two blocks it knocks out next to each other on one bar apart only
  // where it drives them apart with more than the fracture energy of the face they share (fib MC2010 5.1.5.2): far from it neighbours go alike and stay one lump, next to
  // it each block is a lump; the old world drew every gripped block as a lump of its own, all one block long, small plates of one size
  it.each(CONCRETE_POLES.map((spec) => [spec.id, spec] as const))('%s: some lumps run several blocks along their bar, others are one block', (_id, spec) => {
    const { world, events, settle } = standUp(spec)
    for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 0.3 + 0.01 * (i % 3), -1], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    settle(1)
    world.explode([0, 0.3, -0.25], C4.energy, C4.radius, 'test')
    settle(20)
    world.explode([0, 0.3, -0.25], C4.energy, C4.radius, 'test')
    settle(3)
    const last = new Map<string, Extract<DestructionEvent, { type: 'expose' }>>()
    for (const e of events) if (e.type === 'expose') last.set(e.part, e)
    // a lump's length along its bar (the mast's axis, the part's y)
    const lengths = [...last.values()].flatMap((e) => (e.lumps ?? []).map((l) => l.size[1]))
    expect(lengths.length, 'no lump is left on the bars').toBeGreaterThan(0)
    const block = Math.min(...lengths)
    expect(block, 'a block next to the blows is a lump of its own').toBeLessThan(0.05)
    expect(Math.max(...lengths), 'no lump is longer than one block: every lump is a plate of the same size').toBeGreaterThan(2 * block)
  })
})
