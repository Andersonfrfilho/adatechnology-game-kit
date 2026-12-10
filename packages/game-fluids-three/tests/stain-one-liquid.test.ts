import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createFluids, LIQUIDS } from '@adatechnology/game-fluids'
import type { FluidWorld } from '@adatechnology/game-fluids'

import { createFluidRenderer } from '../src'
import { stainColorOf } from '../src/materials'

const FLOOR = { id: 'floor', point: [0, 0, 0] as [number, number, number], normal: [0, 1, 0] as [number, number, number], halfSize: [5, 5] as [number, number], porosity: 0.05 }

type Rgb = readonly [number, number, number]

/** Colour of a drawn stain fan at one vertex (0 = centre, 1 = rim). */
function colourOf(scene: THREE.Scene, name: string, vertex: number): Rgb {
  let mesh: THREE.Mesh | undefined
  scene.traverse((o) => {
    if (o.name === name && o.visible && o.parent?.visible) mesh = o as THREE.Mesh
  })
  if (!mesh) throw new Error(`no visible ${name}`)
  const colour = mesh.geometry.getAttribute('color')
  return [colour.getX(vertex), colour.getY(vertex), colour.getZ(vertex)]
}

const gap = (a: Rgb, b: Rgb): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]))
const hex = (value: number): Rgb => {
  const c = new THREE.Color(value)
  return [c.r, c.g, c.b]
}

function pour(liquid: string): { world: FluidWorld; scene: THREE.Scene; renderer: ReturnType<typeof createFluidRenderer> } {
  const world = createFluids({ seed: 3 })
  world.addSurface(FLOOR)
  world.splash(liquid, [0, 0.02, 0], 0.6, [0, -1, 0])
  const scene = new THREE.Scene()
  const renderer = createFluidRenderer(THREE, { scene, fluids: world })
  for (let t = 0; t < 1.5; t += 0.05) {
    world.update(0.05)
    renderer.update(0.05)
  }
  return { world, scene, renderer }
}

/**
 * A pool of liquid on the floor is one liquid: the film around it and the glossy wet fan in it are the same colour, the liquid's own, while it is wet.
 * The film used to be the stain colour darkened by wetness: water read as a dark slate ring around a light-blue pool, two fluids instead of one.
 */
describe('a fresh pool is drawn as one liquid', () => {
  it.each(['water', 'coffee', 'fuel', 'blood'])('%s: the film around the pool is the colour of the liquid in it', (liquid) => {
    const { scene, renderer } = pour(liquid)
    const film = colourOf(scene, 'fluid_stain_film', 1)
    const wet = colourOf(scene, 'fluid_stain_wet', 1)
    expect(gap(film, wet)).toBeLessThan(0.08)
    renderer.dispose()
  })

  it('water: the pool is water-blue, not the slate of its dried mark', () => {
    const { scene, renderer } = pour('water')
    const water = LIQUIDS.find((def) => def.id === 'water')!
    expect(gap(colourOf(scene, 'fluid_stain_film', 1), hex(water.color))).toBeLessThan(0.12)
    renderer.dispose()
  })

  it('once dry, the mark left behind takes the stain colour', () => {
    const { world, scene, renderer } = pour('coffee')
    for (let i = 0; i < 240; i++) {
      world.update(10)
      renderer.update(10)
    }
    const coffee = LIQUIDS.find((def) => def.id === 'coffee')!
    expect(world.stains()[0]!.mark).toBe(true)
    expect(gap(colourOf(scene, 'fluid_stain_film', 1), hex(stainColorOf(coffee)))).toBeLessThan(0.05)
    renderer.dispose()
  })
})
