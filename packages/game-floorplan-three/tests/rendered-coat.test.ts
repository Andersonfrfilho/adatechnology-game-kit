import { MATERIALS, createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { THREE, TEMPLATES, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

type Point = [number, number, number]

const MASONRY = new Set(MATERIALS.filter((m) => m.tags?.includes('masonry')).map((m) => m.id))
/** What the house draws as a coat of plaster: a rendered face and its roughcast (merged meshes are named `group/finish[/piece]`). */
const COATS = new Set(['plaster', 'roughcast'])
/** Rendered concrete pillars of the plan that broke as bare concrete (bugs-rua R34): a gate's, one in the lot's wall, one in a wall of the house. */
const PILLARS = ['lot_column_gate_g1_a', 'lot_column_wall_0_3', 'wall_column_0_3']

const finishes = (items: readonly { mesh?: { name: string } }[]): string[] => items.flatMap((it) => (it.mesh ? [it.mesh.name.split('/')[1] ?? ''] : []))

describe('a part drawn rendered is coated in the destruction world', () => {
  // every typology the house area draws, with its lot (gate pillars, bond beams, the pillars in its wall)
  it.each(Object.values(TEMPLATES))('%s: what is drawn with plaster over masonry or concrete has the plaster coat, what is drawn bare has none', (template) => {
    const { house } = houseOf(planOf(template, 1))
    const spec = house.structure.spec()
    const missing: string[] = []
    const invented: string[] = []
    for (const part of spec.parts) {
      if (!MASONRY.has(part.material) || part.material === 'plaster') continue
      const own = house.structure.meshesOf(part.id) as readonly { mesh?: { name: string } }[]
      if (own.length === 0) continue // a pillar drawn in its wall: the wall's finish, checked below through the shot
      const drawn = finishes(own)
      const coated = part.layers?.some((layer) => layer.material === 'plaster') === true
      const rendered = drawn.some((finish) => COATS.has(finish))
      if (rendered && !coated) missing.push(`${part.id} (${drawn.join(',')})`)
      if (!rendered && coated) invented.push(`${part.id} (${drawn.join(',')})`)
    }
    expect(missing).toEqual([])
    expect(invented).toEqual([])
  })

  // a pillar drawn with its own mesh (the gate's), one drawn as part of the lot's wall and one drawn as part of a wall of the house (`drawnIn`)
  it.each(PILLARS)('a rifle round into the plastered pillar %s takes off its plaster first and leaves its crater in the concrete under it', (id) => {
    const world = createDestruction({ seed: 5 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
    const { house } = houseOf(planOf('single_storey_a', 1), { destruction: world, destructionRenderer: renderer })
    scene.add(house.group)
    house.destruction.activate()
    const visuals = (renderer as unknown as { visuals: Record<string, (...args: unknown[]) => unknown> }).visuals
    const craters: Point[] = []
    const shade = visuals.addGapShadow!.bind(visuals)
    visuals.addGapShadow = (...args: unknown[]) => {
      craters.push((args[1] as { toArray: () => Point }).toArray())
      return shade(...args)
    }
    const spalls: { part: string; layer: number }[] = []
    world.on('*', (ev) => {
      if (ev.type === 'spall') spalls.push({ part: ev.part, layer: ev.layer })
    })
    const pillar = house.structure.spec().parts.find((p) => p.id === id)!
    // from out of the wall it stands in: the way across it that meets the pillar first
    const shot = ([[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]] as Point[]).map((direction) => {
      const origin: Point = [pillar.position[0] - direction[0], 1.2, pillar.position[2] - direction[2]]
      return { origin, direction, first: world.raycast(origin, direction, 2)?.part }
    }).find((s) => s.first === id)!
    expect(shot).toBeDefined()
    const hit = world.shoot(shot.origin, shot.direction, 1700, 5.56)[0]!
    renderer.update(0.016)
    expect(hit.part).toBe(id)
    // the coat comes off where the round went in (layer 0), never the bare concrete's own crater (layer -1) under a face drawn plastered
    expect(spalls.filter((s) => s.part === id).map((s) => s.layer)).toEqual([0])
    // and the concrete under it shows the round's crater, drawn by the destruction renderer while the house cuts the plaster
    expect(craters.length).toBeGreaterThan(0)
  })
})
