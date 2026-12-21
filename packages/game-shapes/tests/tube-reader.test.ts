import { describe, expect, it } from 'vitest'

import { tubeArraysNear, tubeNearReader } from '../src'
import type { TubeArrays, TubeCrater, TubeGaps, TubeHole, TubeNearReader, TubeShape } from '../src'
import { burstAsks, POLES, seeded } from './fixtures/tube-gaps'

type P = readonly [number, number, number]

/** What a round asks of the tube it hits, as the renderer reads it (`Visuals.raycastTubeAsked`, `askedAround`): the segment of each read and its reach. */
const readsOf = (tube: TubeShape, gaps: TubeGaps, rnd: () => number): Array<readonly [P, P, number]> => {
  const off = tube.offset ?? 0
  const r = Math.max(tube.radiusTop, tube.radiusBottom)
  const craters = gaps.craters ?? []
  const c = craters[craters.length - 1]!
  const reads: Array<readonly [P, P, number]> = []
  // the round's ray straight through where it went in, a slanted one beside it, the mark laid round it (`askedAround`, a reach of a few centimetres), and the
  // ray of a mark kept on an older crater
  const dir = (a: number): readonly [number, number] => [Math.sin(a), Math.cos(a)]
  const [sx, sz] = dir(c.angle)
  reads.push([[sx * 3 * r, c.y + off, sz * 3 * r], [-sx * 3 * r, c.y + off, -sz * 3 * r], 0])
  const [tx, tz] = dir(c.angle + (rnd() - 0.5) * 0.3)
  reads.push([[tx * 3 * r, c.y + off + (rnd() - 0.5) * 0.2, tz * 3 * r], [sx * 0.5 * r, c.y + off, sz * 0.5 * r], 0])
  const reach = 0.03 + rnd() * 0.02
  reads.push([[sx * (r + reach), c.y + off, sz * (r + reach)], [sx * (r - reach), c.y + off, sz * (r - reach)], reach])
  const o = craters[Math.floor(rnd() * craters.length)]!
  const [ox, oz] = dir(o.angle)
  reads.push([[ox * 3 * r, o.y + off, oz * 3 * r], [ox * 0.2 * r, o.y + off, oz * 0.2 * r], 0])
  return reads
}

/** Every number of two drawings the same double, in the same place. */
const same = (a: TubeArrays, b: TubeArrays): string | null => {
  for (const key of ['positions', 'normals', 'uvs', 'index'] as const) {
    const x = a[key], y = b[key]
    if (x.constructor !== y.constructor) return `${key}: ${x.constructor.name} against ${y.constructor.name}`
    if (x.length !== y.length) return `${key}: ${x.length} numbers against ${y.length}`
    for (let i = 0; i < x.length; i++) if (!Object.is(x[i], y[i])) return `${key}[${i}]: ${x[i]} against ${y[i]}`
  }
  return null
}

/** A burst read as the renderer reads it: one reader for each tube asked, given the one before (`inherit`), or a fresh read every time (what `tubeArraysNear` is). */
const burst = (tube: TubeShape, asks: readonly TubeGaps[], seed: number, inherit: boolean, check?: (got: TubeArrays, gaps: TubeGaps, read: readonly [P, P, number]) => void): { flooded: number; sized: number; reads: number } => {
  const rnd = seeded(seed * 31 + 7)
  let flooded = 0, sized = 0, reads = 0
  let reader: TubeNearReader | undefined
  for (const gaps of asks) {
    if (inherit) reader = tubeNearReader(tube, gaps, reader)
    for (const read of readsOf(tube, gaps, rnd)) {
      const one = inherit ? reader! : tubeNearReader(tube, gaps)
      const before = one.flooded, beforeSized = one.sized
      const got = one.near(read[0], read[1], read[2])
      flooded += one.flooded - before
      sized += one.sized - beforeSized
      reads++
      check?.(got, gaps, read)
    }
  }
  return { flooded, sized, reads }
}

describe('a tube asked round after round, read by one reader a tube (tubeNearReader)', () => {
  it('follows each flake once a tube, and for a round only those round its gaps: a burst of 60 rounds floods a small share of the triangles a fresh read each time floods', () => {
    let fresh = 0, kept = 0, freshSized = 0, keptSized = 0
    for (const seed of [3, 11, 19]) {
      const tube = POLES[seed % 2]!
      const asks = burstAsks(seed, tube, 60)
      const a = burst(tube, asks, seed, false)
      const b = burst(tube, asks, seed, true)
      expect(b.reads).toBe(a.reads)
      fresh += a.flooded
      kept += b.flooded
      freshSized += a.sized
      keptSized += b.sized
    }
    // (a fresh read each time follows every flake a read reaches across the whole stretch broken, again and again, and sizes each of its pieces: the cost grew with
    // the rounds before. Kept, a flake is followed again only where a round's gaps reach it, and a piece no gap reaches is never sized again)
    expect(fresh).toBeGreaterThan(0)
    expect(kept * 2, `${kept} triangles flooded against ${fresh}`).toBeLessThan(fresh)
    expect(keptSized * 4, `${keptSized} pieces sized against ${freshSized}`).toBeLessThan(freshSized)
  }, 300_000)

  it('reads the same segment again with nothing followed nor sized', () => {
    const tube = POLES[1]!
    const asks = burstAsks(19, tube, 40)
    const gaps = asks[39]!
    const reader = tubeNearReader(tube, gaps, tubeNearReader(tube, asks[38]!))
    for (const read of readsOf(tube, gaps, seeded(3))) {
      const first = reader.near(read[0], read[1], read[2])
      const flooded = reader.flooded, sized = reader.sized
      expect(same(reader.near(read[0], read[1], read[2]), first)).toBeNull()
      expect([reader.flooded, reader.sized]).toEqual([flooded, sized])
    }
  })

  it('reads what a fresh read gives, bit for bit, round after round: bursts on every pole, by its ends, through the wall and the bore, with blocks gone', () => {
    let reads = 0
    for (let seed = 1; seed <= 24; seed++) {
      const tube = POLES[seed % POLES.length]!
      const asks = burstAsks(seed, tube, [8, 20, 40][seed % 3]!)
      let prior: TubeNearReader | undefined
      const rnd = seeded(seed * 31 + 7)
      for (const gaps of asks) {
        const reader = tubeNearReader(tube, gaps, prior)
        for (const read of readsOf(tube, gaps, rnd)) {
          const diff = same(reader.near(read[0], read[1], read[2]), tubeArraysNear(tube, gaps, read[0], read[1], read[2]))
          expect(diff, `seed ${seed}, ${gaps.craters?.length} craters, ${gaps.holes?.length} holes`).toBeNull()
          reads++
        }
        prior = reader
      }
    }
    expect(reads).toBeGreaterThan(500)
  }, 300_000)

  it('the reader it took over from still reads what a fresh read gives (nothing it kept is the new gaps\')', () => {
    const tube = POLES[1]!
    const asks = burstAsks(5, tube, 12)
    const rnd = seeded(77)
    const first = tubeNearReader(tube, asks[10]!)
    const reads = readsOf(tube, asks[10]!, rnd)
    for (const read of reads) first.near(read[0], read[1], read[2])
    tubeNearReader(tube, asks[11]!, first)
    for (const read of reads) expect(same(first.near(read[0], read[1], read[2]), tubeArraysNear(tube, asks[10]!, read[0], read[1], read[2]))).toBeNull()
  })

  it('starts over on another shape, a stretch the new gaps reach past, or gaps that are not the ones before and more; a plain tube reads whole', () => {
    const tube = POLES[0]!
    const asks = burstAsks(9, tube, 10)
    const rnd = seeded(5)
    const check = (reader: TubeNearReader, gaps: TubeGaps): void => {
      for (const read of readsOf(tube, gaps, rnd)) expect(same(reader.near(read[0], read[1], read[2]), tubeArraysNear(tube, gaps, read[0], read[1], read[2]))).toBeNull()
    }
    const a = tubeNearReader(tube, asks[5]!)
    check(a, asks[5]!)
    // fewer craters than before (a mesh restored and hit again): nothing is carried, and the read is the fresh one
    const back = tubeNearReader(tube, asks[2]!, a)
    check(back, asks[2]!)
    // a crater far up the pole: the stretch reaches past where it was
    const far = { holes: asks[2]!.holes, craters: [...asks[2]!.craters!, { ...asks[2]!.craters![0]!, y: 0.5 }] }
    check(tubeNearReader(tube, far, back), far)
    // another pole with the same gaps
    const other = POLES[1]!
    const moved = tubeNearReader(other, asks[3]!, tubeNearReader(tube, asks[2]!))
    for (const read of readsOf(other, asks[3]!, rnd)) expect(same(moved.near(read[0], read[1], read[2]), tubeArraysNear(other, asks[3]!, read[0], read[1], read[2]))).toBeNull()
    // nothing broken: the plain tube
    const plain = tubeNearReader(tube, {}, a)
    expect(same(plain.near([1, 0, 1], [-1, 0, -1]), tubeArraysNear(tube, {}, [1, 0, 1], [-1, 0, -1]))).toBeNull()
  })
})

describe('a round asked reads again only what its gaps change (tubeNearReader, CLAUDE.md §15, §16)', () => {
  it('reads what a fresh read gives, bit for bit, with blocks a charge blew out beside the blocks rounds went through, round after round', () => {
    let reads = 0
    for (let seed = 30; seed < 46; seed++) {
      const tube = POLES[seed % POLES.length]!
      const asks = burstAsks(seed, tube, [12, 24, 36][seed % 3]!, 0.25)
      let prior: TubeNearReader | undefined
      const rnd = seeded(seed * 17 + 3)
      for (const gaps of asks) {
        const reader = tubeNearReader(tube, gaps, prior)
        for (const read of readsOf(tube, gaps, rnd)) {
          const diff = same(reader.near(read[0], read[1], read[2]), tubeArraysNear(tube, gaps, read[0], read[1], read[2]))
          expect(diff, `seed ${seed}, ${gaps.craters?.length} craters, ${gaps.holes?.length} holes`).toBeNull()
          reads++
        }
        prior = reader
      }
    }
    expect(reads).toBeGreaterThan(300)
  }, 300_000)

  it('a burst through the wall, a block out each round, follows round after round the triangles round its gaps, not the flakes they cut across the stretch (triangles flooded)', () => {
    // a burst through the pole's wall as a rifle's goes: every round through, its entry, its exit's scab and the block it broke out (`craterTubeMesh`,
    // `holeTubeMesh`), each read where it went in as the renderer reads it (`readsOf`), by one reader a tube; each round checked against a fresh read
    let kept = 0, fresh = 0, keptSized = 0, freshSized = 0
    for (const seed of [2, 5, 8, 13]) {
      const tube = POLES[seed % 2]!
      const rnd = seeded(seed)
      const { wall } = tube
      const aim = rnd() * Math.PI * 2
      const craters: TubeCrater[] = []
      const holes: TubeHole[] = []
      let reader: TubeNearReader | undefined
      for (let i = 0; i < 30; i++) {
        const angle = aim + (rnd() - 0.5) * 0.8, y = (rnd() - 0.5) * 0.16, caliber = 0.00545
        craters.push({ angle, y, radius: caliber * (3.4 / 1.5), depth: wall * 0.42, face: 1, seed: rnd(), caliber, penetration: wall })
        craters.push({ angle: angle + (rnd() - 0.5) * 0.02, y: y + (rnd() - 0.5) * 0.01, radius: caliber * (3.4 / 1.5) * 1.8, depth: wall * 0.6, face: -1, seed: rnd(), exit: true })
        holes.push({ angle, width: wall * (1 + rnd() * 0.3), y0: y - wall / 2, y1: y + wall / 2 })
        const gaps = { holes: [...holes], craters: [...craters] }
        reader = tubeNearReader(tube, gaps, reader)
        const alone = tubeNearReader(tube, gaps)
        for (const read of readsOf(tube, gaps, seeded(seed * 100 + i))) {
          expect(same(reader.near(read[0], read[1], read[2]), alone.near(read[0], read[1], read[2])), `seed ${seed}, round ${i}`).toBeNull()
        }
        if (i < 10) continue
        kept += reader.flooded
        fresh += alone.flooded
        keptSized += reader.sized
        freshSized += alone.sized
      }
    }
    // (before, a block a round went through was taken to reach as far as a blind breach's scab, half the stretch and more, and every flake a round cut was
    // followed again across the stretch: a round followed and sized as many triangles as a fresh read, 139 919 of 139 919. Now a block a round went through
    // reaches only itself, and of a flake a round cut only what the cut changed is followed again: 0.79 of them followed, 0.47 sized)
    expect(fresh).toBeGreaterThan(0)
    expect(kept * 10, `${kept} triangles flooded against ${fresh}`).toBeLessThan(fresh * 9)
    expect(keptSized * 10, `${keptSized} pieces sized against ${freshSized}`).toBeLessThan(freshSized * 6)
  }, 300_000)
})
