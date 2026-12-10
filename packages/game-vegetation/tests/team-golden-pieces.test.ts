import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { generate } from '../src'
import type { PlantPiece, PlantSpec } from '../src'

/**
 * G-veg-pieces: the Viveiro artifact (newer than the site page) bundles `GameVegetation` with the geometry of every wood piece (`radius`, `length`, `axis`, `base`). Its bundle runs here
 * as the golden, and the SDK must give the same pieces for the same plants.
 */
const here = dirname(fileURLToPath(import.meta.url))
const html = readFileSync(resolve(here, '../../../specs/001-migracao-entregas-dos-times/artefatos/Bs3p84TFhG1A9YfdXSGZaQ.html'), 'utf8')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] as string)
const bundle = (head: string): string => scripts.find((s) => s.startsWith(head)) as string
const teamEngine = new Function(`${bundle('/* @adatechnology/game-vegetation (dist')}; return GameVegetation`)() as { generate(spec: unknown, options: unknown): { pieces: PlantPiece[] } }
const teamSpecies = new Function(`${bundle('/* @adatechnology/game-vegetation-species')}; return GameVegetationSpecies`)() as { getSpecies(id: string): unknown; toSpec(species: unknown): PlantSpec }

const IDS = ['mango_tree', 'coconut_palm', 'araucaria', 'mandacaru', 'prickly_pear', 'crown_cactus', 'banana_with_bunch', 'potted_fern']
const WOOD = new Set(['trunk', 'branch', 'stem', 'arm', 'pad'])
// Owner decision (2026-11-12, CLAUDE.md §13): leaflet cards that shared a plane now roll a degree or two, and leaves sunk under the ground rest 1-5 mm above it, so z-fighting stops.
// The pieces, their ids and kinds stay the artifact's; only the bounds of the leaf pieces moved by millimetres.
// Coordinator decision (2026-12-07, CLAUDE.md §13: z-fighting fixed in the SDK): faces of a plant closer than twice the game depth precision are pushed 2.3 mm apart
// (`separateFaces`); an araucaria's whorls drew needle cards on one plane, so its crown pieces' bounds moved by millimetres.
const Z_FIGHTING_FIXES: ReadonlySet<string> = new Set(['coconut_palm', 'mandacaru', 'prickly_pear', 'potted_fern', 'araucaria'])
// Spec of the plants' destruction (2026-12-07, owner: plants only from the vegetation SDK; CLAUDE.md §12): a fruit hangs from the piece the top of its stalk is in, and a mango's
// stalk reaches into the fruit (it ended 3 to 4 cm over the fruit's shell). Pieces and ids stay the artifact's; a fruit's parent and the stalk's bounds moved.
// Wood held by its centreline (2026-12-09, CLAUDE.md §12): a fruit hangs from wood measured by its tubes, not by its box; a coconut whose stalk top is in the leaning trunk's box
// but off its tube hangs on the crown, as the artifact's other coconuts already do.
const FRUIT_HANG_FIXES: ReadonlySet<string> = new Set(['mango_tree', 'prickly_pear', 'coconut_palm'])
// Owner decision (2026-12-07, branch fix/lista-bugs-varredura): the trunk keeps its own crown, and each crown of a broadleaf tree hangs on the wood it grows on (fitTree moves each branch
// point once; a crown that touches no wood is not drawn). The artifact hands every clump to the nearest branch end, so a mango's crown pieces (their count, order and parents) and
// its wood bounds differ; the trunk, branches and fruit keep the artifact's ids, kinds and parents.
const CROWN_HANG_FIXES: ReadonlySet<string> = new Set(['mango_tree'])
// Wood held by its centreline (2026-12-09, CLAUDE.md §12: the engine holds what is drawn): a wood piece also lists the cylinders the engine holds it by (`solids`), which the artifact
// never had; the drawing and every other field of the piece stay the artifact's. So does the volume it encloses (`volume`, its mass in the destructible), which the artifact
// never measured.
const plain = (pieces: PlantPiece[]): unknown => JSON.parse(JSON.stringify(pieces.map((piece) => ({ ...piece, solids: undefined, volume: undefined }))))

describe('team golden: Viveiro piece geometry', () => {
  const cases = IDS.flatMap((id) => [1, 2, 3, 4, 5].map((seed) => [id, seed] as const))
  it.each(cases)('%s seed %i has the same pieces as the artifact', (id, seed) => {
    const spec = teamSpecies.toSpec(teamSpecies.getSpecies(id))
    const want = teamEngine.generate(spec, { seed }).pieces
    const got = generate(spec, { seed }).pieces
    if (CROWN_HANG_FIXES.has(id)) {
      const shape = (pieces: PlantPiece[]): unknown => pieces.filter((piece) => piece.kind !== 'crown').map((piece) => [piece.id, piece.kind, piece.kind === 'fruit' ? null : piece.parent])
      expect(shape(got)).toEqual(shape(want))
      const ids = new Set(got.map((piece) => piece.id))
      const crowns = got.filter((piece) => piece.kind === 'crown')
      expect(crowns.some((piece) => piece.id === 'crown' && piece.parent === 'trunk')).toBe(true)
      for (const crown of crowns) expect(ids.has(crown.parent as string), `${crown.id} hangs on ${crown.parent}`).toBe(true)
      return
    }
    if (FRUIT_HANG_FIXES.has(id)) {
      const shape = (pieces: PlantPiece[]): unknown => pieces.map((piece) => [piece.id, piece.kind, piece.kind === 'fruit' ? null : piece.parent])
      expect(shape(got)).toEqual(shape(want))
      return
    }
    if (Z_FIGHTING_FIXES.has(id)) {
      expect(got.map((piece) => [piece.id, piece.kind, piece.parent])).toEqual(want.map((piece) => [piece.id, piece.kind, piece.parent]))
      return
    }
    expect(plain(got)).toEqual(plain(want))
  })

  it('gives every wood piece a radius, a length, an axis and a base, and no other piece', () => {
    for (const id of IDS) {
      const pieces = generate(teamSpecies.toSpec(teamSpecies.getSpecies(id)), { seed: 1 }).pieces
      for (const piece of pieces) {
        const has = piece.radius !== undefined
        if (!WOOD.has(piece.kind)) expect(has, `${id}/${piece.id}`).toBe(false)
        if (has) {
          expect(piece.radius).toBeGreaterThan(0)
          expect(piece.length).toBeGreaterThan(0)
          expect(Math.hypot(...(piece.axis as [number, number, number]))).toBeCloseTo(1, 6)
          expect(piece.base).toHaveLength(3)
        }
      }
      // a potted fern has no wood: its pieces are the pot, the soil and the fronds
      expect(pieces.some((p) => p.radius !== undefined), id).toBe(id !== 'potted_fern')
    }
  })

  it('measures the trunk of the mango tree at its own thickness, and scales with the plant', () => {
    const spec = teamSpecies.toSpec(teamSpecies.getSpecies('mango_tree'))
    const trunk = generate(spec, { seed: 1 }).pieces.find((p) => p.kind === 'trunk') as PlantPiece
    const big = generate(spec, { seed: 1, scale: 2 }).pieces.find((p) => p.kind === 'trunk') as PlantPiece
    expect(trunk.radius).toBeGreaterThan(0.1)
    expect(trunk.radius).toBeLessThan(0.4)
    expect(big.radius).toBeCloseTo((trunk.radius as number) * 2, 6)
    expect(big.length).toBeCloseTo((trunk.length as number) * 2, 6)
  })

  it('keeps the cactus pads as the archetype sets them (radius 0.085 of the pad length)', () => {
    const spec = teamSpecies.toSpec(teamSpecies.getSpecies('prickly_pear'))
    const pads = generate(spec, { seed: 1 }).pieces.filter((p) => p.kind === 'pad' && p.radius !== undefined)
    expect(pads.length).toBeGreaterThan(2)
    for (const pad of pads) expect((pad.radius as number) / (pad.length as number)).toBeCloseTo(0.085, 6)
  })
})
