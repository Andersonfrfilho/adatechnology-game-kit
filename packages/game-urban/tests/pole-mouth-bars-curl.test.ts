import { describe, expect, it } from 'vitest'

import { blastImpulse, createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, Vec3 } from '@adatechnology/game-destruction'

import { DEFAULT_MODULAR_SUPPORTS, toPoleAssemblySpec } from '../src'

/**
 * The owner's run at the foot of a concrete pole of the catalogue (the room's `destroy.mjs`): 30 rifle rounds at 1 m from one side, a C4 there, 20 s, a C4 on the other
 * side. The first charge cuts the pole; the second finds the bars of the stub already parted at its mouth, held only where the concrete still grips them: cantilevers, which a
 * blast bends far more than a bar clamped at both ends (no membrane force holds them). Rigid-plastic, the free stretch turns Θ = K/M₀ (N. Jones, Structural Impact, ch. 3),
 * K the kinetic energy the impulse gives it, M₀ = σ₀d³/6. Before, the free ends were drawn as the clamped bow left them, a few centimetres off straight and all leaning alike.
 */
const C4 = { energy: 345_600, radius: 18, tnt: 0.76 }
const STEEL = { density: 7850, yield: 250e6, elastic: 200e9, diameter: 0.01 }
/** Energy ratio over which the bar is rigid-plastic (the world's `BAR_BOW_ENERGY_RATIO`, Jones ch. 1 and 3). */
const ENERGY_RATIO = 3

type Expose = Extract<DestructionEvent, { type: 'expose' }>

const run = (id: string) => {
  const spec = DEFAULT_MODULAR_SUPPORTS.find((s) => s.id === id)!
  const world = createDestruction({ seed: 7 })
  const pole = toPoleAssemblySpec(spec, 'p').destructible
  world.add(pole, { id: 'pole' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const settle = (s: number): void => {
    for (let t = 0; t < s; t += 1 / 60) world.update(1 / 60)
  }
  settle(1)
  for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 1.0 + 0.01 * (i % 3), -5], [0, 0, 1], 2000, 7.62, 'test')
  settle(4)
  world.explode([0, 1.0, -0.25], C4.energy, C4.radius, 'test', { charge: { tnt: C4.tnt } })
  settle(20)
  const second: Vec3 = [0, 1.0, 0.25]
  world.explode(second, C4.energy, C4.radius, 'test', { charge: { tnt: C4.tnt } })
  settle(3)
  const sever = events.find((e): e is Extract<DestructionEvent, { type: 'sever' }> => e.type === 'sever')!
  let stub: Expose | undefined
  for (const e of events) if (e.type === 'expose' && e.part === sever.part) stub = e
  return { stub: stub!, mouth: sever.point[1], second, level: pole.parts.find((p) => p.id === sever.part)!.units!.size[1] }
}

const key = (p: readonly number[]): string => p.map((v) => v.toFixed(6)).join(',')

/** The bars drawn as chains of pieces: each chain's end where it leaves the concrete (`root`) and its free end (`tip`), and its length; `level` the blocks' height. */
const chainsOf = (bars: Expose['bars'], level: number) => {
  const adj = new Map<string, { at: Vec3; next: string[] }>()
  for (const [a, b] of bars) {
    for (const [p, q] of [[a, b], [b, a]] as const) {
      const node = adj.get(key(p)) ?? { at: [p[0], p[1], p[2]], next: [] }
      node.next.push(key(q))
      adj.set(key(p), node)
    }
  }
  const seen = new Set<string>()
  const out: Array<{ root: Vec3; tip: Vec3; length: number }> = []
  for (const start of adj.keys()) {
    if (seen.has(start)) continue
    const comp: string[] = []
    const stack = [start]
    while (stack.length) {
      const k = stack.pop()!
      if (seen.has(k)) continue
      seen.add(k)
      comp.push(k)
      stack.push(...adj.get(k)!.next)
    }
    const ends = comp.filter((k) => adj.get(k)!.next.length === 1)
    if (ends.length !== 2) continue
    let length = 0
    for (const k of comp) for (const n of adj.get(k)!.next) length += Math.hypot(...adj.get(k)!.at.map((v, i) => v - adj.get(n)!.at[i]!)) / 2
    // a bar leaves the concrete on the face of a block still cast (a level of the blocks, `level` high, from the foot at 0); the free end is wherever the blast left it.
    // Both on a level (a bar straight, or bowed between two levels): it leaves the concrete at its lower end
    const onLevel = (k: string): boolean => Math.abs(adj.get(k)!.at[1] / level - Math.round(adj.get(k)!.at[1] / level)) < 1e-4
    const lowFirst = onLevel(ends[0]!) === onLevel(ends[1]!) ? adj.get(ends[0]!)!.at[1] <= adj.get(ends[1]!)!.at[1] : onLevel(ends[0]!)
    const [root, tip] = lowFirst ? [ends[0]!, ends[1]!] : [ends[1]!, ends[0]!]
    out.push({ root: adj.get(root)!.at, tip: adj.get(tip)!.at, length })
  }
  return out
}

/** Radians a free stretch of `length` m straight up from `root` turns at least: the energy of its slowest point over all of it (Θ = K/M₀). */
const leastTurn = (root: Vec3, length: number, charge: Vec3): number => {
  const far = Math.max(...[0, length].map((s) => Math.hypot(root[0] - charge[0], root[1] + s - charge[1], root[2] - charge[2])))
  const speed = (4 * blastImpulse(C4.tnt, far)) / (STEEL.density * Math.PI * STEEL.diameter)
  if ((STEEL.density * speed * speed * STEEL.elastic) / STEEL.yield ** 2 < ENERGY_RATIO) return 0
  return (0.5 * ((STEEL.density * Math.PI * STEEL.diameter ** 2) / 4) * speed * speed * length) / ((STEEL.yield * STEEL.diameter ** 3) / 6)
}

/** How far the free end of an arc of `length` turned `turn` in all lies from where the straight bar ended. */
const arcFlecha = (length: number, turn: number): number => (turn <= 0 ? 0 : (length / turn) * Math.hypot(Math.sin(turn) - turn, 1 - Math.cos(turn)))

describe.each(['concrete_distribution_double', 'riser_pole'])('%s: 30 rounds, C4, 20 s, C4 at the foot', (id) => {
  it('bends the free ends of the bars at the stub mouth as cantilevers, each out of line by at least what the blast gives it, opening out in a fan', () => {
    const { stub, mouth, second, level } = run(id)
    // the bars bared up to the mouth: their root well under it, their length reaching it
    const free = chainsOf(stub.bars, level).filter((c) => c.length > 0.05 && c.root[1] + c.length >= mouth - 1e-3 && c.root[1] < mouth - 0.05)
    expect(free.length, 'bars bared up to the mouth').toBeGreaterThanOrEqual(6)
    const ways: number[] = []
    for (const c of free) {
      const straight: Vec3 = [c.root[0], c.root[1] + c.length, c.root[2]]
      const flecha = Math.hypot(c.tip[0] - straight[0], c.tip[1] - straight[1], c.tip[2] - straight[2])
      // the turn is at least the least one; past it the free end may coil and come back nearer, so the least flecha is the least of any turn from there on
      const turn = leastTurn(c.root, c.length, second)
      const least = turn <= 0 ? 0 : Math.min(...Array.from({ length: 1257 }, (_, k) => arcFlecha(c.length, turn + k * 0.01)))
      expect(least, 'the blast reaches the free stretch over the rigid-plastic limit').toBeGreaterThan(0)
      expect(flecha, `free end from ${c.root.map((v) => v.toFixed(3))} (${c.length.toFixed(2)} m)`).toBeGreaterThanOrEqual(0.9 * least)
      ways.push(Math.atan2(c.tip[2] - c.root[2], c.tip[0] - c.root[0]))
    }
    // a fan, not parallel: the ways the free ends went spread over more than a right angle
    let spread = 0
    for (const a of ways) for (const b of ways) spread = Math.max(spread, Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))))
    expect(spread).toBeGreaterThan(Math.PI / 2)
  })

  it('carries the lumps the bent bars grip with them: each lump stays round a drawn bar', () => {
    const { stub } = run(id)
    const near = (x: Vec3): number => Math.min(...stub.bars.map(([a, b]) => {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const t = Math.max(0, Math.min(1, ((x[0] - a[0]) * ab[0]! + (x[1] - a[1]) * ab[1]! + (x[2] - a[2]) * ab[2]!) / Math.max(1e-12, ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2)))
      return Math.hypot(x[0] - a[0] - t * ab[0]!, x[1] - a[1] - t * ab[1]!, x[2] - a[2] - t * ab[2]!)
    }))
    for (const lump of stub.lumps ?? []) {
      const [a, b] = lump.bar!
      expect(near([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])).toBeLessThan(STEEL.diameter)
    }
  })
})
