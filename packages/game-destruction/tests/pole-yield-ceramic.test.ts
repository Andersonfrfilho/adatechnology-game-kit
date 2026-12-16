import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent } from '../src'

const flangedSteelMast = (): DestructibleSpec => ({
  name: 'flanged_lighting_mast',
  fixed: true,
  parts: [
    {
      id: 'base_plate',
      material: 'steel',
      shape: { kind: 'box', size: [0.35, 0.02, 0.35] },
      position: [0, 0.01, 0],
      thickness: 0.02,
      anchored: true,
      structure: { role: 'foundation' },
    },
    {
      id: 'mast_shaft',
      material: 'steel',
      shape: { kind: 'cylinder', radius: 0.07, height: 8.0 },
      position: [0, 4.022, 0],
      thickness: 0.004,
      fill: 0.15,
      structure: { role: 'column' },
    },
  ],
  joints: [{ id: 'mast_shaft~base_plate', a: 'mast_shaft', b: 'base_plate', kind: 'bolt' }],
})

const pinInsulatorPole = (): DestructibleSpec => ({
  name: 'pin_insulator_crossarm',
  fixed: true,
  parts: [
    {
      id: 'crossarm',
      material: 'steel',
      shape: { kind: 'box', size: [1.6, 0.1, 0.1] },
      position: [0, 5.0, 0],
      anchored: true,
      structure: { role: 'beam' },
    },
    {
      id: 'insulator_1',
      material: 'ceramic',
      shape: { kind: 'cylinder', radius: 0.08, height: 0.14 },
      position: [0, 5.122, 0],
      thickness: 0.01,
      fill: 0.25,
      structure: { role: 'none' },
    },
  ],
  joints: [{ id: 'insulator_1~crossarm', a: 'insulator_1', b: 'crossarm', kind: 'bolt', tears: true }],
})

describe('cylindrical thin steel mast yield and ceramic insulator shatter', () => {
  it('yields a 1-piece cylindrical thin steel mast bolted to base_plate via wearsShell/yieldShell with decaying moment to 0 without shattering', () => {
    const world = createDestruction({ seed: 7 })
    world.add(flangedSteelMast(), { id: 'pole' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))

    for (let i = 0; i < 60; i++) {
      world.shoot([0.008 * ((i % 5) - 2), 1.0 + 0.005 * (i % 3), 5], [0, 0, -1], 2000, 7.62, 'test')
      for (let t = 0; t < 0.05; t += 1 / 60) world.update(1 / 60)
      const yields = events.filter((e): e is Extract<DestructionEvent, { type: 'yield' }> => e.type === 'yield')
      if (yields.some((e) => e.moment === 0)) break
    }

    const yields = events.filter((e): e is Extract<DestructionEvent, { type: 'yield' }> => e.type === 'yield')
    expect(yields.length, 'should emit yield events as holes accumulate').toBeGreaterThanOrEqual(2)
    expect(yields[0]!.part).toBe('mast_shaft')
    expect(yields[0]!.joint).toBe('mast_shaft~base_plate')
    expect(yields[0]!.moment).toBeGreaterThan(0)
    expect(yields.at(-1)!.moment).toBe(0)
    for (let i = 1; i < yields.length; i++) {
      expect(yields[i]!.moment).toBeLessThanOrEqual(yields[i - 1]!.moment)
    }
    expect(world.part('pole', 'mast_shaft')!.status, 'ductile steel mast bends, never shatters').not.toBe('broken')
    expect(events.some((e) => e.type === 'detach' && e.joint === 'mast_shaft~base_plate')).toBe(true)
  })

  it('does not yield the free top stretch of a multi-stretch mast when shot at its top tip', () => {
    const world = createDestruction({ seed: 2 })
    const parts = Array.from({ length: 6 }, (_, i) => ({
      id: `pipe_${i}`,
      material: 'steel',
      shape: { kind: 'cylinder' as const, radius: 0.021, height: 0.2 },
      position: [0, 0.2 * (i + 0.5), 0] as [number, number, number],
      fill: 0.24,
      thickness: 0.0026,
      mass: 0.5,
      ...(i === 0 ? { anchored: true } : {}),
    }))
    const joints = Array.from({ length: 5 }, (_, i) => ({ a: `pipe_${i}`, b: `pipe_${i + 1}`, kind: 'weld' as const }))
    world.add({ name: 'service_mast', fixed: true, parts, joints }, { id: 'mast' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))

    for (let i = 0; i < 20; i++) {
      world.shoot([0.004 * ((i % 3) - 1), 1.1, 5], [0, 0, -1], 2000, 7.62, 'test')
    }
    expect(events.some((e) => e.type === 'yield')).toBe(false)
    expect(events.some((e) => e.type === 'detach')).toBe(false)
  })

  it('shatters a thin porcelain insulator in 1-2 ballistic shots with shards and opens its tears joint', () => {
    const world = createDestruction({ seed: 4 })
    world.add(pinInsulatorPole(), { id: 'ins_pole' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))

    let shots = 0
    while (shots < 2 && world.part('ins_pole', 'insulator_1')!.status !== 'broken') {
      world.shoot([0, 5.122, 5], [0, 0, -1], 500, 9, 'test')
      shots++
    }

    expect(shots).toBeLessThanOrEqual(2)
    expect(world.part('ins_pole', 'insulator_1')!.status).toBe('broken')
    const fracture = events.find((e): e is Extract<DestructionEvent, { type: 'fracture' }> => e.type === 'fracture' && e.part === 'insulator_1')
    expect(fracture).toBeDefined()
    expect(fracture!.style).toBe('shatter')
    expect(fracture!.fragments.length).toBeGreaterThan(0)
    expect(events.some((e) => e.type === 'crack' && e.part === 'insulator_1')).toBe(true)
    const joint = world.state('ins_pole')!.joints.find((j) => j.id === 'insulator_1~crossarm')
    expect(joint?.open).toBe(true)
  })
})
