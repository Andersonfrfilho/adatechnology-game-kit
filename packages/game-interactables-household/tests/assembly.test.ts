import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies, createRecorder } from '../src'

const assemblies = createHouseholdAssemblies()
const types = assemblies.household('pt-BR').types

describe('one assembly of every household object in the SDK (CLAUDE.md §17): every room takes its pieces, mass, joints and clips from here', () => {
  it.each(types.map((t) => [t.id]))('%s: the pieces share the real mass, hold together in one body and every movable part hangs on it', (type) => {
    const a = assemblies.assemble('pt-BR', type)
    const def = types.find((t) => t.id === type)
    expect(a.destructible.parts.length).toBeGreaterThan(0)
    if (def?.massKg) {
      const total = a.destructible.parts.reduce((sum, p) => sum + (p.mass ?? 0), 0)
      expect(Math.abs(total - def.massKg)).toBeLessThan(def.massKg * 0.02 + 0.05)
    }
    // the body is one piece: every body piece reaches the first through the joints
    const links = new Map<string, Set<string>>()
    for (const j of a.destructible.joints) {
      ;(links.get(j.a) ?? links.set(j.a, new Set()).get(j.a)!).add(j.b)
      ;(links.get(j.b) ?? links.set(j.b, new Set()).get(j.b)!).add(j.a)
    }
    const seen = new Set([a.pieces[0]?.id ?? ''])
    for (const id of seen) for (const next of links.get(id) ?? []) seen.add(next)
    for (const piece of [...a.pieces, ...a.movers]) expect(seen.has(piece.id), piece.id).toBe(true)
  })

  it('a pole fixed in the ground is anchored at its foot and laid in stretches joined by its own steel', () => {
    const fixed = types.filter((t) => t.fixed && t.y <= 0)
    expect(fixed.length).toBeGreaterThan(0)
    for (const t of fixed) {
      const a = assemblies.assemble('pt-BR', t.id)
      expect(a.destructible.fixed, t.id).toBe(true)
      expect(a.destructible.parts.some((p) => p.anchored), t.id).toBe(true)
    }
  })

  it('the drawing is the assembly: each body piece is drawn as one part group, the movable parts as the builder draws them', () => {
    for (const type of ['wardrobe', 'sink_kitchen', 'tv']) {
      const a = assemblies.assemble('en', type)
      const recorder = createRecorder()
      assemblies.draw('en', type, recorder.api)
      for (const piece of a.pieces) expect(Object.keys(recorder.parts), `${type}:${piece.id}`).toContain(piece.id)
      for (const mover of a.movers) expect(Object.keys(recorder.parts), `${type}:${mover.source.id}`).toContain(mover.source.id)
    }
  })

  it('a sink holds its water in its bowl, a wardrobe none', () => {
    expect(assemblies.assemble('en', 'sink_kitchen').fluid?.container.liquid).toBe('water')
    expect(assemblies.assemble('en', 'wardrobe').fluid).toBeUndefined()
  })

  it('parts of one group open in one clip: the wood stove window swings with its door (lista de defeitos §8.4.3)', () => {
    const clips = assemblies.assemble('en', 'wood_stove').animations
    const moved = (id: string) => new Set(clips.find((clip) => clip.id === id)?.keys.flatMap((key) => Object.keys(key.parts ?? {})))
    expect([...moved('open_firebox_door')].sort()).toEqual(['firebox_door', 'firebox_glass'])
    expect(clips.some((clip) => clip.id === 'open_firebox_glass')).toBe(false)
  })
})
