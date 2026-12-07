import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent } from '@adatechnology/game-destruction'
import type { PartSpec } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'

/**
 * Upholstery is a frame, springs, foam and cloth, not a solid block of cloth (spec 022). The builders draw a sofa, an armchair and a bed as hardwood and cloth
 * blocks; `furnitureSpec` makes each what it is bought as: a wood frame to the floor, spring steel between its rails or slats, foam cushions and a foam mattress in
 * a cloth cover, held to the frame by a weak tie so a blast lifts them off whole.
 */
const SEATS = ['sofa_3seat', 'sofa_2seat', 'sofa_xl', 'armchair', 'armchair_high']
const BEDS = ['double_bed', 'single_bed', 'queen_bed', 'king_bed']
const made = (type: string) => furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, options: { chairs: false } })
const sizeOf = (p: PartSpec): number[] => (p.shape.kind === 'box' ? [...p.shape.size] : [])
const lo = (p: PartSpec, axis: number): number => p.position[axis]! - sizeOf(p)[axis]! / 2
const hi = (p: PartSpec, axis: number): number => p.position[axis]! + sizeOf(p)[axis]! / 2
const isWood = (p: PartSpec): boolean => p.material.startsWith('wood')
const FOAM_MAX = 0.25
const NEAR = 0.012

describe.each([...SEATS, ...BEDS])('%s is built, not a block', (type) => {
  const { spec } = made(type)
  const springs = spec.parts.filter((p) => p.material === 'spring_steel')
  const wood = spec.parts.filter(isWood)

  it('has a wood frame that reaches the floor', () => {
    const feet = wood.filter((p) => lo(p, 1) < 0.005)
    expect(feet.length).toBeGreaterThanOrEqual(4)
    for (const foot of feet) expect(foot.anchored).toBe(true)
  })

  it('has spring steel parts, each laid between two wood rails or boards', () => {
    expect(springs.length).toBeGreaterThanOrEqual(2)
    for (const spring of springs) {
      const [length] = [0, 2].map((axis) => sizeOf(spring)[axis]!).sort((a, b) => b - a)
      expect(length, spring.id).toBeGreaterThan(0.3)
      const along = sizeOf(spring)[2]! > sizeOf(spring)[0]! ? 2 : 0
      const holds = (side: number): boolean =>
        wood.some((rail) => {
          const edge = side < 0 ? lo(spring, along) : hi(spring, along)
          const reaches = [0, 1, 2].every((axis) => axis === along || Math.min(hi(rail, axis), hi(spring, axis)) - Math.max(lo(rail, axis), lo(spring, axis)) > -NEAR)
          return reaches && lo(rail, along) - NEAR <= edge && hi(rail, along) + NEAR >= edge
        })
      expect(holds(-1), `${spring.id} start`).toBe(true)
      expect(holds(1), `${spring.id} end`).toBe(true)
    }
  })

  it('has no part of cloth or foam thicker than 25 cm', () => {
    for (const part of spec.parts.filter((p) => p.material === 'fabric' || p.material === 'foam')) expect(Math.min(...sizeOf(part)), part.id).toBeLessThanOrEqual(FOAM_MAX)
  })

  it('stands whole in the destruction world', () => {
    const world = createDestruction()
    const id = world.add(spec, { id: type })
    expect(world.state(id)!.groups.length).toBe(1)
  })
})

describe.each([...SEATS])('%s cushions', (type) => {
  const { spec } = made(type)
  const cushions = spec.parts.filter((p) => /^(seat|back)_cushion_/.test(p.id))
  it('are foam parts in a cloth cover, held to the frame by tie joints only', () => {
    expect(cushions.length).toBeGreaterThanOrEqual(type.startsWith('armchair') ? 1 : 2)
    for (const cushion of cushions) {
      expect(cushion.material).toBe('foam')
      expect(cushion.layers?.[0]?.material).toBe('fabric')
      const joints = (spec.joints ?? []).filter((j) => j.a === cushion.id || j.b === cushion.id)
      expect(joints.length, cushion.id).toBeGreaterThan(0)
      for (const joint of joints) expect(joint.kind, joint.id).toBe('tie')
    }
  })
})

describe.each(BEDS)('%s mattress', (type) => {
  const { spec } = made(type)
  it('is a foam core in a cloth cover on the springs, joined by ties', () => {
    const mattress = spec.parts.find((p) => p.id === 'bed_mattress')!
    expect(mattress.material).toBe('foam')
    expect(mattress.layers?.[0]?.material).toBe('fabric')
    const springTop = Math.max(...spec.parts.filter((p) => p.material === 'spring_steel').map((p) => hi(p, 1)))
    expect(lo(mattress, 1)).toBeCloseTo(springTop, 3)
    for (const joint of (spec.joints ?? []).filter((j) => j.a === mattress.id || j.b === mattress.id)) expect(joint.kind).toBe('tie')
  })
  it('has slats across the side rails under the springs', () => {
    expect(spec.parts.filter((p) => /^bed_slat_/.test(p.id)).length).toBeGreaterThanOrEqual(8)
  })
})

describe('weight', () => {
  const massOf = (type: string): number => {
    const world = createDestruction()
    const id = world.add(made(type).spec, { id: type })
    return world.state(id)!.parts.reduce((sum, p) => sum + p.mass, 0)
  }
  it.each([
    ['sofa_3seat', 45, 90],
    ['sofa_2seat', 35, 75],
    ['armchair', 20, 55],
    ['double_bed', 60, 250],
    ['single_bed', 40, 200],
  ])('%s weighs what a real one weighs (%d to %d kg)', (type, min, max) => {
    const mass = massOf(type)
    expect(mass).toBeGreaterThan(min)
    expect(mass).toBeLessThan(max)
  })
})

describe('a blast', () => {
  it.each(['sofa_3seat', 'armchair'])('lifts the cushions of a %s off whole, leaving the frame and the springs', (type) => {
    const { spec } = made(type)
    const world = createDestruction({ seed: 5 })
    const id = world.add(spec, { id: type })
    const events: DestructionEvent[] = []
    events.push(...world.hit(id, { type: 'explosive', point: [0, 0.4, 0.9], direction: [0, 0, -1], energy: 40_000, radius: 1.5 }).events)
    const state = world.state(id)!
    const cushions = state.parts.filter((p) => /^(seat|back)_cushion_/.test(p.id))
    expect(cushions.length).toBeGreaterThan(0)
    const fractured = new Set(events.filter((e): e is Extract<DestructionEvent, { type: 'fracture' }> => e.type === 'fracture').map((e) => e.part))
    const lifted = cushions.filter((p) => !fractured.has(p.id) && p.status !== 'broken')
    expect(lifted.length, 'cushions that come off whole').toBeGreaterThan(0)
    expect(state.groups.length).toBeGreaterThan(1)
  })
})
