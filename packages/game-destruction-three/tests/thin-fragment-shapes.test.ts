import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '@adatechnology/game-destruction'
import type { Fragment, SplitForm } from '@adatechnology/game-destruction'

import { FragmentSystem } from '../src/fragments'

const formOf = (id: string): SplitForm | undefined => MATERIALS.find((material) => material.id === id)?.splitForm
const system = (): FragmentSystem => new FragmentSystem(THREE, { scene: new THREE.Scene(), gravity: 9.8, groundAt: () => 0, life: 0, max: 100, formOf })
const fragment = (id: string, shape: Fragment['shape'], material: string): Fragment => ({
  id, part: 'p', material, shape, center: [0, 1, 0], size: [0.2, 0.08, 0.004], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angularVelocity: [0, 0, 0], mass: 0.02,
})
const spawn = (s: FragmentSystem, f: Fragment): THREE.BufferGeometry => s.spawn(f, s.materialFor(f.material, 0x888888, false), 'home', 100)!.geometry

describe('plastic, cloth, paper and metal come apart by their material, never as cut boxes (criterion 2)', () => {
  it('every one of them has a form of its own in the SDK materials', () => {
    expect([formOf('plastic'), formOf('paper'), formOf('fabric'), formOf('leather'), formOf('rubber'), formOf('steel'), formOf('aluminium')]).toEqual(['plates', 'strips', 'strips', 'strips', 'strips', 'sheets', 'sheets'])
  })

  it.each([['plastic'], ['fabric'], ['steel'], ['paper']])('a %s fragment is not a box, stays in the unit box and is shared among a few shapes', (material) => {
    const s = system()
    const geometries = new Set<THREE.BufferGeometry>()
    for (let i = 0; i < 30; i++) {
      for (const shape of ['chunk', 'scrap', 'slab'] as const) {
        const geometry = spawn(s, fragment(`${material}#${shape}${i}`, shape, material))
        expect(geometry).not.toBeInstanceOf(THREE.BoxGeometry)
        geometry.computeBoundingBox()
        const box = geometry.boundingBox!
        for (const v of [box.min.x, box.min.y, box.min.z]) expect(v).toBeGreaterThanOrEqual(-0.5 - 1e-5)
        for (const v of [box.max.x, box.max.y, box.max.z]) expect(v).toBeLessThanOrEqual(0.5 + 1e-5)
        geometries.add(geometry)
      }
    }
    expect(geometries.size).toBeGreaterThan(1)
    expect(geometries.size).toBeLessThanOrEqual(6)
  })

  it('a thick lump of steel or of solid plastic is a block, not a sheet: the form is for what is thin, whatever the material', () => {
    const s = system()
    for (const material of ['steel', 'plastic', 'fabric']) {
      const lump = spawn(s, { ...fragment(`${material}#lump`, 'chunk', material), size: [0.1, 0.09, 0.08] })
      expect(lump, material).toBeInstanceOf(THREE.BoxGeometry)
    }
  })

  it('paper tears into ragged ribbons, never cracks straight as a plastic plate does', () => {
    const s = system()
    expect(spawn(s, fragment('paper#1', 'scrap', 'paper'))).not.toBeInstanceOf(THREE.ExtrudeGeometry)
  })

  it('a plastic plate is outlined by a few straight cracks; a ribbon of cloth sags; a piece of sheet metal is bent along a fold', () => {
    const s = system()
    const plate = spawn(s, fragment('a#1', 'chunk', 'plastic'))
    expect(plate).toBeInstanceOf(THREE.ExtrudeGeometry)
    const zs = (geometry: THREE.BufferGeometry): Set<number> => {
      const position = geometry.getAttribute('position')
      const out = new Set<number>()
      for (let i = 0; i < position.count; i++) out.add(Math.round(position.getZ(i) * 100))
      return out
    }
    // a flat plate has two faces; the ribbon and the folded sheet do not lie in two planes
    expect(zs(plate).size).toBe(2)
    expect(zs(spawn(s, fragment('c#1', 'scrap', 'fabric'))).size).toBeGreaterThan(4)
    expect(zs(spawn(s, fragment('m#1', 'scrap', 'steel'))).size).toBeGreaterThan(4)
  })
})
