import { describe, expect, it } from 'vitest'

import { createDestruction, rebarBars, ringSectionOf } from '../src'
import type { DestructionEvent, PartSpec } from '../src'

/**
 * Concrete fails across a member along a ragged face, not a sawn plane: where a cast member (a spun pole's tube, a square pillar) is cut through, what of the cut band
 * stands goes, and of the blocks either side up to where the crack across the section ends a share goes with it, fewer the farther (`CUT_CRACK_REACH`). The stub under the cut and what leans over it end
 * in a broken edge with the bars bared across it, never in a flat face at one height.
 */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const WALL = 0.05
const OUTER = 0.18

const tubeStretch = (id: string, y: number, extra: Partial<PartSpec> = {}): PartSpec => ({
  id,
  material: 'concrete',
  structure: { role: 'column' },
  reinforcement: { ...CAGE },
  units: { size: [WALL, WALL, WALL], bond: 'stack', mortar: 'concrete' },
  shape: { kind: 'cylinder', radius: OUTER, height: 1.2 },
  thickness: WALL,
  fill: 1 - ((OUTER - WALL) / OUTER) ** 2,
  position: [0, y, 0],
  ...extra,
})

const pillarStretch = (id: string, y: number, extra: Partial<PartSpec> = {}): PartSpec => ({
  id,
  material: 'concrete',
  structure: { role: 'column' },
  reinforcement: { ...CAGE },
  units: { size: [0.1, 0.1, 0.1], bond: 'stack', mortar: 'concrete' },
  shape: { kind: 'box', size: [0.3, 1.2, 0.3] },
  position: [0, y, 0],
  ...extra,
})

type Chip = Extract<DestructionEvent, { type: 'chip' }>
type Expose = Extract<DestructionEvent, { type: 'expose' }>

/** A 7.62x51 ball round at the muzzle (`game-weapons`: 9.7 g at 850 m/s, 120 mm into concrete). */
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120 } }

/**
 * A column of two stretches cast on each other (the lower one on the ground) under rifle fire across the lower one at one height until it is cut there: the blocks that
 * came out of it from the round that cut it on, and the height of the cut.
 */
const cutByRounds = (stretch: typeof tubeStretch, seed: number) => {
  const world = createDestruction({ seed })
  world.add({ name: 'column', fixed: true, parts: [stretch('low', 0.6, { anchored: true }), stretch('high', 1.8)], joints: [{ a: 'high', b: 'low', kind: 'rebar' }] }, { id: 'c' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const Y = 0.65
  let at = -1
  for (let round = 0; round < 600 && at < 0; round++) {
    const from = events.length
    world.shoot([-0.12 + 0.24 * ((round * 7) % 25) / 24, Y, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    if (events.slice(from).some((e) => e.type === 'yield')) at = from
  }
  // the stretch parts where it is cut (`sever`): the blocks of the side above the cut are of the piece it parted into
  const low = new Set(['low', ...events.flatMap((e) => (e.type === 'sever' && e.part === 'low' ? [e.into] : []))])
  const units = at < 0 ? [] : events.slice(at).filter((e): e is Chip => e.type === 'chip' && low.has(e.part)).flatMap((c) => c.units ?? [{ center: c.center, size: c.size }])
  // the lumps of concrete drawn on the bars of each side now (the last `expose` of each), with the bars drawn with them
  const last = new Map<string, Expose>()
  for (const e of events) if (e.type === 'expose' && low.has(e.part)) last.set(e.part, e)
  const lumps = [...last.values()].flatMap((e) => (e.lumps ?? []).map((lump) => ({ lump, drawn: e.bars })))
  // and every lump drawn on the way, with the bars drawn with it (bent by the load the part carries, `bendBar`, or not)
  const drawnAll = events.flatMap((e) => (e.type === 'expose' && low.has(e.part) ? (e.lumps ?? []).map((lump) => ({ lump, drawn: e.bars })) : []))
  return { cut: at >= 0, units, Y, lumps, drawnAll }
}

describe('a cast member cut through breaks along a ragged face', () => {
  for (const [name, stretch, block, depth] of [['a spun pole (tube)', tubeStretch, WALL, 2 * OUTER], ['a square pillar', pillarStretch, 0.1, 0.3]] as const) {
    it(`${name}: what breaks out with the cut reaches the bands either side of it, part of them, not a flat slot at one height`, () => {
      const { cut, units, Y } = cutByRounds(stretch, 7)
      expect(cut, 'the rounds did not cut the stretch').toBe(true)
      // rows of blocks by height, off the band the rounds cut (0.6 to 0.7)
      const rows = new Map<number, number>()
      for (const u of units) rows.set(Math.round(u.center[1] / block), (rows.get(Math.round(u.center[1] / block)) ?? 0) + 1)
      const off = units.map((u) => Math.abs(u.center[1] - Y))
      // blocks broke out past the band the rounds cut (0.05 m off its middle), above and below it
      expect(units.some((u) => u.center[1] > Y + 0.05 + 1e-6)).toBe(true)
      expect(units.some((u) => u.center[1] < Y - 0.05 - 1e-6)).toBe(true)
      // and the face is ragged: the rows it reaches past the band are not taken whole
      const counts = [...rows.values()]
      expect(Math.min(...counts)).toBeLessThan(Math.max(...counts))
      // and no farther than the crack across the section goes: a section's depth along the member, half of it either side of the band (`CUT_CRACK_REACH`)
      expect(Math.max(...off)).toBeLessThanOrEqual(0.05 + depth / 2 + 1e-6)
    })

    // past the band, the crack runs round a bar and the bond holds the block it is cast through (Tepfers 1979): the bared bars end in lumps of concrete on them
    it(`${name}: a block past the cut band that a bar runs through stays on the bar as a lump drawn on it, and those between the bars break out`, () => {
      const spec = stretch('low', 0.6)
      const ring = spec.shape.kind === 'cylinder' ? ringSectionOf(spec.shape, spec.thickness) : undefined
      const dims: [number, number, number] = spec.shape.kind === 'cylinder' ? [2 * OUTER, 1.2, 2 * OUTER] : [...(spec.shape as { size: readonly number[] }).size] as [number, number, number]
      // the bars across the section (x, z in the part frame, which is the world's but for height)
      const bars = rebarBars(dims, Math.min(dims[0], dims[2]), CAGE.spacing, 'column', ring).filter(([a, b]) => a[1] !== b[1]).map(([a]) => [a[0], a[2]] as const)
      const pierced = (u: { center: readonly number[]; size: readonly number[] }): boolean => bars.some(([x, z]) => Math.abs(x - u.center[0]!) <= u.size[0]! / 2 && Math.abs(z - u.center[2]!) <= u.size[2]! / 2)
      for (const seed of [3, 7, 11]) {
        const { cut, units, Y, lumps, drawnAll } = cutByRounds(stretch, seed)
        expect(cut).toBe(true)
        const past = units.filter((u) => Math.abs(u.center[1] - Y) > 0.05 + 1e-6)
        expect(past.filter((u) => !pierced(u)).length, 'blocks between the bars break out past the band').toBeGreaterThan(0)
        // the blocks a bar runs through came out of the concrete (the bar is bare there) but hang on the bar: one lump drawn on a drawn bar for each
        const held = past.filter(pierced)
        expect(held.length, `seed ${seed}: no block past the band was on a bar`).toBeGreaterThan(0)
        expect(lumps.length, `seed ${seed}: the blocks on the bars are not drawn on them`).toBeGreaterThanOrEqual(held.length)
        // and the bars bared across the band the rounds cut keep lumps too: a round strips the block it hits, not the blocks a bar runs through a few centimetres off
        // its crater (the bond holds them against what the blow throws them with, `grippedByBars`); the old world left the bars clean there
        expect(lumps.filter(({ lump }) => Math.abs(lump.center[1] - Y) <= 0.05 + 1e-6).length, `seed ${seed}: the bars across the cut band are clean`).toBeGreaterThan(0)
        for (const { lump, drawn } of [...lumps, ...drawnAll]) {
          const inside = (x: readonly number[]) => [0, 1, 2].every((k) => Math.abs(x[k]! - lump.center[k]!) <= lump.size[k]! / 2 + 1e-6)
          // a bar drawn through the lump: some point of a drawn bar inside its box (the part is not turned: its axes are the world's)
          const on = drawn.some(([a, b]) => Array.from({ length: 21 }, (_, n) => [0, 1, 2].map((k) => a[k]! + ((b[k]! - a[k]!) * n) / 20)).some(inside))
          expect(on, `seed ${seed}: a lump at ${lump.center.map((v) => v.toFixed(3))} is on no bar`).toBe(true)
          // and it is no wider than the block it was; along its bar, the blocks the crack left on it side by side are one piece (`clingingPiece`): as long as they are
          expect(Math.max(lump.size[0], lump.size[2])).toBeLessThanOrEqual(block + 1e-6)
          expect(lump.size[1]).toBeLessThanOrEqual(block * held.length + 1e-6)
        }
      }
    })
  }
})
