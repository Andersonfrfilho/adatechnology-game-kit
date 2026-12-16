import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import { createVfx } from '@adatechnology/game-vfx'
import { createDestructionRenderer } from '../src/renderer'
import { CRATER_VARIANTS, craterOutline } from '../src/crater-look'
import { PUNCTURE_SIDES, punctureChips, punctureLip } from '../src/sheet-puncture'
import { physicsOption } from './setup-physics'

/**
 * What a round leaves in painted sheet metal is a clean round hole of the round's bore, a few thin petals bent in, and a narrow ring of chipped paint with bare metal in it:
 * never the ragged grey crater of concrete (a bug seen on a gate leaf: grey cut-outs three times the hole, with a deep star in the middle). The shape holds for the class of
 * metal materials, read off the material data (`ductility`), not for one object.
 */
const SEEDS = Array.from({ length: 300 }, (_, i) => 1 + i * 7919)
/** The bore of the rifle round the game's drawing tests fire (m). */
const BORE = 0.00556
const spread = (radii: Float32Array): number => Math.max(...radii) / Math.min(...radii)

describe('the chipped paint round a hole in metal is a narrow, nearly round ring', () => {
  const concrete = Array.from({ length: CRATER_VARIANTS }, (_, k) => spread(craterOutline(k)))

  it('is rounder than every crater outline of concrete in a ductile metal, and never as ragged as it in a brittle one', () => {
    for (const ductility of [0.2, 0.5, 0.85, 0.9, 0.95]) {
      for (const seed of SEEDS) {
        const chips = punctureChips(seed, ductility)
        expect(chips).toHaveLength(PUNCTURE_SIDES)
        expect(spread(chips), `seed ${seed}, ductility ${ductility}`).toBeLessThan(ductility < 0.5 ? Math.max(...concrete) : Math.min(...concrete))
      }
    }
  })

  it('stays within 1.4 to 2.1 hole radii, and a ductile metal (steel, aluminium, copper) keeps it within a fifth of round', () => {
    for (const seed of SEEDS) {
      for (const ductility of [0.2, 0.9]) {
        const chips = punctureChips(seed, ductility)
        expect(Math.min(...chips)).toBeGreaterThanOrEqual(1.4)
        expect(Math.max(...chips)).toBeLessThanOrEqual(2.1)
      }
      expect(spread(punctureChips(seed, 0.9))).toBeLessThan(1.2)
    }
  })

  it('is rougher in a brittle metal (cast iron) than in a ductile one, by the material data', () => {
    const mean = (ductility: number): number => SEEDS.reduce((sum, seed) => sum + spread(punctureChips(seed, ductility)), 0) / SEEDS.length
    expect(mean(0.2)).toBeGreaterThan(mean(0.9))
  })
})

describe('the lip of a hole in metal: a round hole of the round, thin petals bent in', () => {
  it('keeps the petals short (never a deep star) and bends them in more the more ductile the metal is', () => {
    const reach = (ductility: number): number => Math.max(...SEEDS.map((seed) => 1 - Math.min(...punctureLip(seed, ductility))))
    expect(reach(0.9)).toBeLessThanOrEqual(0.5)
    expect(reach(0.2)).toBeLessThan(reach(0.9))
    for (const seed of SEEDS) expect(Math.max(...punctureLip(seed, 0.9))).toBeCloseTo(1, 1)
  })
})

/** A leaf of sheet steel and a tube, each shot at 5.56 mm and drawn by the real renderer: the width of what is drawn round the hole against the hole. */
function drawn(spec: DestructibleSpec, geometry: THREE.BufferGeometry, y: number): { reach: number; round: number } {
  const world = createDestruction({ seed: 5 })
  world.add(spec, { id: 'o' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x2e5a3a }))
  mesh.position.y = y
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, vfx: createVfx({ areaCap: false }), eventBudgetMs: Infinity })
  renderer.bind('o', root, { parts: { [spec.parts[0]!.id]: mesh } })
  world.shoot([0, y, 4], [0, 0, -1], 1700, 5.56, 'test')
  for (let k = 0; k < 3; k++) {
    world.update(1 / 60)
    renderer.update(1 / 60)
  }
  const marks: THREE.Mesh[] = []
  root.traverse((o) => { if (o !== mesh && o.userData.puncture) marks.push(o as THREE.Mesh) })
  expect(marks.length).toBeGreaterThan(0)
  // no crater of the concrete's kind, no flat patch: the metal's mark is the puncture alone
  const others: string[] = []
  root.traverse((o) => { if (o !== root && o !== mesh && !o.userData.puncture) others.push(o.type) })
  expect(others.filter((t) => t === 'Mesh')).toEqual([])
  const pos = marks[0]!.geometry.getAttribute('position')
  const radii = Array.from({ length: pos.count }, (_, i) => Math.hypot(pos.getX(i), pos.getY(i)))
  return { reach: Math.max(...radii) / (BORE / 2), round: Math.max(...marks[0]!.userData.puncture.chips) / Math.min(...marks[0]!.userData.puncture.chips) }
}

describe('a rifle round in the game draws a clean metal hole', () => {
  it('on a leaf of sheet steel: the mark reaches under three times the round, the ring round and the hole open', () => {
    const { reach, round } = drawn({ name: 'leaf', fixed: true, parts: [{ id: 'leaf', material: 'steel', shape: { kind: 'box', size: [1, 1.6, 0.0015] }, position: [0, 0.8, 0], mass: 19, anchored: true }] }, new THREE.BoxGeometry(1, 1.6, 0.0015), 0.8)
    expect(reach).toBeLessThan(3)
    expect(round).toBeLessThan(1.25)
  })

  it('on a steel tube: the same mark', () => {
    const { reach, round } = drawn({ name: 'mast', fixed: true, parts: [{ id: 'mast', material: 'steel', shape: { kind: 'cylinder', radius: 0.05, height: 3 }, position: [0, 1.5, 0], mass: 22, thickness: 0.003, anchored: true }] }, new THREE.CylinderGeometry(0.05, 0.05, 3, 16), 1.5)
    expect(reach).toBeLessThan(3)
    expect(round).toBeLessThan(1.25)
  })

  it('in cast iron the ring is rougher than in steel (the material data, not the object)', () => {
    const iron = drawn({ name: 'plate', fixed: true, parts: [{ id: 'plate', material: 'cast_iron', shape: { kind: 'box', size: [1, 1.6, 0.0015] }, position: [0, 0.8, 0], mass: 19, anchored: true }] }, new THREE.BoxGeometry(1, 1.6, 0.0015), 0.8)
    const steel = drawn({ name: 'plate', fixed: true, parts: [{ id: 'plate', material: 'steel', shape: { kind: 'box', size: [1, 1.6, 0.0015] }, position: [0, 0.8, 0], mass: 19, anchored: true }] }, new THREE.BoxGeometry(1, 1.6, 0.0015), 0.8)
    expect(iron.round).toBeGreaterThan(steel.round)
  })
})
