// The class guard of the plants' destruction (CLAUDE.md §12, "nada quebrado fica no ar"): every species of the pack, in many seeds, is a destructible object in which
// every part reaches the plant's root through joints between parts that touch (the drawn triangles of each piece, 1 cm of slack), so no leaf, flower or fruit is
// held by a joint across the air. The local trees of the house failed this (their upper crown hung over the lower one, `d-foliage-rests` of game-floorplan-three).
import { generate, plantDestructibleSpec, plantPartId, type PlantMesh, type Vec3 } from '@adatechnology/game-vegetation'
import { describe, expect, it } from 'vitest'

import { getSpecies, listIds, toSpec } from '../src'

/** Seeds of every species: branches, leaves and fruit are drawn by seed. */
const SEEDS = 20
/** Two pieces closer than this (m) touch. */
const TOUCH = 0.01

type Box = { readonly min: Vec3; readonly max: Vec3 }

const touches = (a: Box, b: Box): boolean => [0, 1, 2].every((k) => a.min[k]! <= b.max[k]! + TOUCH && b.min[k]! <= a.max[k]! + TOUCH)

/** The parts of a plant's spec that do not reach its root through joints between touching pieces. */
function adrift(plant: PlantMesh, movable: boolean, touch: boolean): string[] {
  const spec = plantDestructibleSpec(plant, { movable })
  const box = new Map(plant.pieces.map((piece) => [plantPartId(piece.id), piece.bounds]))
  const roots = spec.parts.filter((part) => part.anchored === true || (movable && part.tags?.includes('pot'))).map((part) => part.id)
  const reached = new Set(roots)
  const queue = [...roots]
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const joint of spec.joints ?? []) {
      const next = joint.a === id ? joint.b : joint.b === id ? joint.a : null
      if (next === null || reached.has(next)) continue
      const a = box.get(id)
      const b = box.get(next)
      if (!a || !b || (touch && !touches(a, b))) continue
      reached.add(next)
      queue.push(next)
    }
  }
  return spec.parts.filter((part) => !reached.has(part.id)).map((part) => part.id)
}

/**
 * Species whose drawing still has a part held across the air (seeds of 20 that fail the touch check), when this guard was written (2026-12-07): the leaves of a
 * crown clear of every branch (flamboyant, eucalyptus, pitanga), a mango's stalk under a clump of leaves that was thinned away, two pads of a prickly pear. Their joints
 * still reach the root (the first check has no ledger). This list only shrinks: a species fixed leaves it, a new species never enters it.
 */
const KNOWN_ADRIFT: Readonly<Record<string, number>> = { mango_tree: 20, flamboyant: 12, pitanga_bush_tree: 2, eucalyptus: 2, prickly_pear: 2 }

const pottedLoose = (id: string): boolean => {
  const spec = toSpec(id)
  return spec.archetype === 'potted' && spec.pot?.hang === undefined
}

describe('every species is a destructible object held together', () => {
  it.each(listIds())('%s: every part reaches the root through touching joints, in every seed', (id) => {
    expect(getSpecies(id), id).toBeDefined()
    const movable = pottedLoose(id)
    const wrong: string[] = []
    for (let seed = 1; seed <= SEEDS; seed++) {
      const plant = generate(toSpec(id), { seed, species: id })
      const spec = plantDestructibleSpec(plant, { movable })
      const ids = spec.parts.map((part) => part.id)
      expect(new Set(ids).size, `${id} seed ${seed}: part ids are unique`).toBe(ids.length)
      const anchored = spec.parts.filter((part) => part.anchored === true).length
      expect(movable ? anchored === 0 : anchored >= 1, `${id} seed ${seed}: ${anchored} anchored parts`).toBe(true)
      for (const joint of spec.joints ?? []) expect(ids.includes(joint.a) && ids.includes(joint.b), `${id} seed ${seed}: joint ${joint.a}~${joint.b}`).toBe(true)
      for (const part of spec.parts) {
        const size = part.shape.kind === 'box' ? part.shape.size : part.shape.kind === 'cylinder' ? [part.shape.radius, part.shape.height] : [part.shape.radius]
        expect(size.every((n) => Number.isFinite(n) && n > 0) && part.position.every(Number.isFinite), `${id} seed ${seed}: ${part.id} shape`).toBe(true)
      }
      expect(adrift(plant, movable, false), `${id} seed ${seed}: parts no joint holds to the root`).toEqual([])
      const lost = adrift(plant, movable, true)
      if (lost.length > 0) wrong.push(`seed ${seed}: ${lost.slice(0, 5).join(', ')}`)
    }
    const known = KNOWN_ADRIFT[id] ?? 0
    if (known === 0) expect(wrong, `${id}: parts held across the air`).toEqual([])
    else expect(wrong.length, `${id}: seeds with parts held across the air (ledger ${known}, only shrinks):\n${wrong.join('\n')}`).toBe(known)
  })

  it('the hanging fern hangs from its hook: the hanger is the anchored root, the pot hangs from it', () => {
    const plant = generate(toSpec('hanging_fern'), { seed: 1, species: 'hanging_fern' })
    const spec = plantDestructibleSpec(plant)
    const hanger = spec.parts.find((part) => part.id === 'hanger')
    expect(hanger?.anchored).toBe(true)
    expect(hanger?.material).toBe('fabric')
    expect(spec.joints?.some((joint) => joint.a === 'hanger' && joint.b === 'pot')).toBe(true)
    // the hook is at the top: cords and hook stand over the pot
    const pot = plant.pieces.find((piece) => piece.id === 'pot')
    const cords = plant.pieces.find((piece) => piece.id === 'hanger')
    expect((cords?.bounds.max[1] ?? 0) - (pot?.bounds.max[1] ?? 0)).toBeGreaterThan(0.4)
  })

  it.each(listIds())('%s: a wood part stands on its foot, the base of its piece (a stem in a planter grows from the soil, not over it)', (id) => {
    const wrong: string[] = []
    for (let seed = 1; seed <= 5; seed++) {
      const plant = generate(toSpec(id), { seed, species: id })
      const spec = plantDestructibleSpec(plant, { movable: pottedLoose(id) })
      for (const piece of plant.pieces) {
        const part = spec.parts.find((p) => p.id === plantPartId(piece.id))
        if (!part || !piece.base || !piece.axis || !(piece.length !== undefined && piece.length > 0.02) || !(piece.radius !== undefined && piece.radius > 0.01)) continue
        // the wood parts drawn as a tube of the piece's thickness and length (a section, a pad, a pot keep the box of their bounds)
        const { shape } = part
        const tube = shape.kind === 'cylinder' ? shape.height === piece.length : shape.kind === 'box' && shape.size[1] === piece.length && shape.size[0] === shape.size[2]
        if (!tube) continue
        const foot = [0, 1, 2].map((k) => (part.position[k] ?? 0) - (piece.axis?.[k] ?? 0) * (piece.length ?? 0) / 2)
        const off = Math.hypot(...foot.map((v, k) => v - (piece.base?.[k] ?? 0)))
        if (off > 1e-6) wrong.push(`seed ${seed}: ${part.id} foot ${off.toFixed(3)} m off the base`)
      }
    }
    expect(wrong.slice(0, 10)).toEqual([])
  })
})
