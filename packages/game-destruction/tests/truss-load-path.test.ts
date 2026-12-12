import { describe, expect, it } from 'vitest'
import { createDestruction, locales } from '../src'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec, Vec3 } from '../src'

function makeFourLegLatticeTower(id = 'tower'): DestructibleSpec {
  const parts: PartSpec[] = []
  const joints: JointSpec[] = []
  const corners: readonly [number, number][] = [
    [-1.2, -1.2],
    [-1.2, 1.2],
    [1.2, -1.2],
    [1.2, 1.2],
  ]

  for (let c = 0; c < corners.length; c++) {
    const [cx, cz] = corners[c]!
    parts.push({
      id: `footing_${c}`,
      material: 'concrete',
      shape: { kind: 'box', size: [0.6, 0.4, 0.6] },
      position: [cx, 0.2, cz],
      anchored: true,
      structure: { role: 'foundation' },
    })
  }

  const bays = 4
  const bayH = 4.2
  for (let b = 1; b <= bays; b++) {
    const yMid = 0.4 + (b - 0.5) * bayH
    for (let c = 0; c < corners.length; c++) {
      const [cx, cz] = corners[c]!
      const legId = `bay_${b}_leg_${c}`
      const parentId = b === 1 ? `footing_${c}` : `bay_${b - 1}_leg_${c}`
      parts.push({
        id: legId,
        material: 'steel',
        shape: { kind: 'box', size: [0.16, bayH, 0.16] },
        position: [cx, yMid, cz],
        structure: { role: 'truss' },
      })
      joints.push({ id: `${legId}~${parentId}`, a: legId, b: parentId, kind: 'bolt' })
    }

    const diagSpecs: readonly { readonly pos: [number, number, number]; readonly parent: number }[] = [
      { pos: [0, yMid, -1.2], parent: 0 },
      { pos: [0, yMid, 1.2], parent: 1 },
      { pos: [-1.2, yMid, 0], parent: 0 },
      { pos: [1.2, yMid, 0], parent: 2 },
    ]
    for (let d = 0; d < diagSpecs.length; d++) {
      const ds = diagSpecs[d]!
      const diagId = `bay_${b}_diag_${d}`
      const parentId = `bay_${b}_leg_${ds.parent}`
      parts.push({
        id: diagId,
        material: 'steel',
        shape: { kind: 'box', size: [0.06, 4.6, 0.06] },
        position: ds.pos,
        rotation: [0, 0, 0.45],
        structure: { role: 'truss' },
      })
      joints.push({ id: `${diagId}~${parentId}`, a: diagId, b: parentId, kind: 'bolt' })
    }
  }

  const topY = 0.4 + bays * bayH
  parts.push(
    {
      id: 'arm_left',
      material: 'steel',
      shape: { kind: 'box', size: [3.2, 0.24, 0.24] },
      position: [-2.8, topY - 0.4, 0],
      structure: { role: 'beam' },
    },
    {
      id: 'arm_right',
      material: 'steel',
      shape: { kind: 'box', size: [3.2, 0.24, 0.24] },
      position: [2.8, topY - 0.4, 0],
      structure: { role: 'beam' },
    },
    {
      id: 'ins_left',
      material: 'ceramic',
      shape: { kind: 'cylinder', radius: 0.06, height: 1.2 },
      position: [-4.2, topY - 1.1, 0],
      structure: { role: 'none' },
    },
    {
      id: 'shield_peak',
      material: 'steel',
      shape: { kind: 'cylinder', radius: 0.22, height: 2.2 },
      position: [0, topY + 1.1, 0],
      structure: { role: 'truss' },
    },
  )
  joints.push(
    { id: 'arm_left~bay_4_leg_0', a: 'arm_left', b: 'bay_4_leg_0', kind: 'bolt' },
    { id: 'arm_right~bay_4_leg_2', a: 'arm_right', b: 'bay_4_leg_2', kind: 'bolt' },
    { id: 'ins_left~arm_left', a: 'ins_left', b: 'arm_left', kind: 'bolt', tears: true },
    { id: 'shield_peak~bay_4_leg_0', a: 'shield_peak', b: 'bay_4_leg_0', kind: 'bolt' },
  )

  return { name: id, fixed: true, parts, joints }
}

function makePortalGantrySpec(): DestructibleSpec {
  return {
    name: 'highway_portal_gantry',
    fixed: true,
    parts: [
      { id: 'foot_l', material: 'concrete', shape: { kind: 'box', size: [0.8, 0.4, 0.8] }, position: [-7, 0.2, 0], anchored: true, structure: { role: 'foundation' } },
      { id: 'foot_r', material: 'concrete', shape: { kind: 'box', size: [0.8, 0.4, 0.8] }, position: [7, 0.2, 0], anchored: true, structure: { role: 'foundation' } },
      { id: 'col_l', material: 'steel', shape: { kind: 'box', size: [0.4, 6.6, 0.4] }, position: [-7, 3.7, 0], structure: { role: 'column' } },
      { id: 'col_r', material: 'steel', shape: { kind: 'box', size: [0.4, 6.6, 0.4] }, position: [7, 3.7, 0], structure: { role: 'column' } },
      { id: 'gantry_truss', material: 'steel', shape: { kind: 'box', size: [14.4, 0.5, 0.5] }, position: [0, 7.25, 0], structure: { role: 'truss' } },
    ],
    joints: [
      { id: 'col_l~foot_l', a: 'col_l', b: 'foot_l', kind: 'bolt' },
      { id: 'col_r~foot_r', a: 'col_r', b: 'foot_r', kind: 'bolt' },
      { id: 'gantry_truss~col_l', a: 'gantry_truss', b: 'col_l', kind: 'bolt' },
    ],
  }
}

function makeMonopoleTrussSpec(): DestructibleSpec {
  return {
    name: 'monopole_tx',
    fixed: true,
    parts: [
      { id: 'base_plate', material: 'steel', shape: { kind: 'box', size: [1.6, 0.04, 1.6] }, position: [0, 0.02, 0], anchored: true, structure: { role: 'foundation' } },
      { id: 'mast', material: 'steel', shape: { kind: 'cylinder', radius: 0.35, height: 24 }, position: [0, 12.04, 0], thickness: 0.008, structure: { role: 'column' } },
      { id: 'truss_peak', material: 'steel', shape: { kind: 'cylinder', radius: 0.2, height: 2.0 }, position: [0, 25.04, 0], structure: { role: 'truss' } },
    ],
    joints: [
      { id: 'mast~base_plate', a: 'mast', b: 'base_plate', kind: 'bolt' },
      { id: 'truss_peak~mast', a: 'truss_peak', b: 'mast', kind: 'bolt' },
    ],
  }
}

function breakPart(
  world: ReturnType<typeof createDestruction>,
  spec: DestructibleSpec,
  objectId: string,
  partId: string
): void {
  const part = spec.parts.find((p) => p.id === partId)!
  world.hitPart(objectId, partId, { type: 'blunt', point: [...part.position] as Vec3, energy: 1e9, source: 'test' })
}

describe('StructureRole "truss" stability & load redistribution', () => {
  it('ships locale strings for the truss role in en and pt-BR', () => {
    expect(locales.en.structureRoles.truss).toBe('truss')
    expect(locales['pt-BR'].structureRoles.truss).toBe('treliça')
  })

  it('keeps intact 4-leg tower, 2-leg gantry portal, and 1-leg monopole upright on spawn with zero orphans', () => {
    const world = createDestruction({ seed: 1 })
    world.add(makeFourLegLatticeTower(), { id: 'tx' })
    world.add(makePortalGantrySpec(), { id: 'gantry', position: [30, 0, 0] })
    world.add(makeMonopoleTrussSpec(), { id: 'mono', position: [60, 0, 0] })

    expect(world.fixedInPlace('tx')).toBe(true)
    const txGroups = world.state('tx')!.groups
    expect(txGroups.length).toBeGreaterThanOrEqual(1)
    expect(txGroups.every((g) => g.some((id) => id.startsWith('footing_')))).toBe(true)
    expect(world.state('tx')!.parts.every((p) => p.status === 'intact')).toBe(true)

    expect(world.fixedInPlace('gantry')).toBe(true)
    expect(world.state('gantry')!.groups.every((g) => g.some((id) => id.startsWith('foot_')))).toBe(true)

    expect(world.fixedInPlace('mono')).toBe(true)
    expect(world.state('mono')!.groups).toHaveLength(1)
  })

  it('redistributes load to surviving bay members when 1 diagonal breaks without collapsing the tower', () => {
    const world = createDestruction({ seed: 2 })
    const spec = makeFourLegLatticeTower()
    world.add(spec, { id: 'tx' })

    const diag1Before = world.part('tx', 'bay_1_diag_1')!
    const leg0Before = world.part('tx', 'bay_1_leg_0')!
    const initDiagLoad = diag1Before.load ?? 0
    const initDiagStress = diag1Before.stress ?? 0
    const initLegStress = leg0Before.stress ?? 0

    breakPart(world, spec, 'tx', 'bay_1_diag_0')
    world.update(0.1)

    const diagStatus = world.part('tx', 'bay_1_diag_0')!.status
    expect(diagStatus === 'broken' || diagStatus === 'collapsed').toBe(true)
    expect(world.fixedInPlace('tx')).toBe(true)
    expect(world.part('tx', 'bay_1_leg_0')!.status).toBe('intact')
    expect(world.part('tx', 'arm_left')!.status).toBe('intact')

    const diag1After = world.part('tx', 'bay_1_diag_1')!
    const leg0After = world.part('tx', 'bay_1_leg_0')!
    expect(diag1After.load ?? 0).toBeGreaterThan(initDiagLoad)
    expect(diag1After.stress ?? 0).toBeGreaterThan(initDiagStress)
    expect(leg0After.stress ?? 0).toBeGreaterThan(initLegStress)
  })

  it('overturns the entire superstructure when 2 same-side legs break — zero floating half-tower parts', () => {
    const world = createDestruction({ seed: 3 })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    const spec = makeFourLegLatticeTower()
    world.add(spec, { id: 'tx' })

    breakPart(world, spec, 'tx', 'bay_1_leg_0')
    breakPart(world, spec, 'tx', 'bay_1_leg_1')
    world.update(0.1)

    const st = world.state('tx')!
    // Every structural member above the footings must collapse together; only anchored footings remain grounded.
    const anchoredGroups = st.groups.filter((g) => g.some((id) => id.startsWith('footing_')))
    expect(anchoredGroups).toHaveLength(4)
    for (const group of anchoredGroups) {
      expect(group.every((id) => id.startsWith('footing_'))).toBe(true)
    }

    for (const part of st.parts) {
      if (part.id.startsWith('footing_') || part.id === 'bay_1_leg_0' || part.id === 'bay_1_leg_1') continue
      if (part.id === 'ins_left') {
        expect(anchoredGroups.some((g) => g.includes('ins_left')), 'torn insulator must detach from grounded groups').toBe(false)
        continue
      }
      expect(part.status, `non-footing part ${part.id} must not remain floating intact`).toBe('collapsed')
    }
    expect(events.some((e) => e.type === 'collapse')).toBe(true)
  })

  it('triggers bay buckling collapse when 2 consecutive bays lose all diagonals', () => {
    const world = createDestruction({ seed: 4 })
    const spec = makeFourLegLatticeTower()
    world.add(spec, { id: 'tx' })

    for (const b of [1, 2]) {
      for (const d of [0, 1, 2, 3]) {
        breakPart(world, spec, 'tx', `bay_${b}_diag_${d}`)
      }
    }
    world.update(0.1)

    const st = world.state('tx')!
    const anchoredGroups = st.groups.filter((g) => g.some((id) => id.startsWith('footing_')))
    expect(anchoredGroups).toHaveLength(4)
    for (const group of anchoredGroups) {
      expect(group.every((id) => id.startsWith('footing_'))).toBe(true)
    }
    expect(world.part('tx', 'arm_right')!.status).toBe('collapsed')
    expect(world.part('tx', 'shield_peak')!.status).toBe('collapsed')
  })

  it('overturns a 2-leg highway gantry portal when 1 column fails', () => {
    const world = createDestruction({ seed: 5 })
    const spec = makePortalGantrySpec()
    world.add(spec, { id: 'gantry' })

    breakPart(world, spec, 'gantry', 'col_r')
    world.update(0.1)

    const st = world.state('gantry')!
    expect(world.part('gantry', 'col_l')!.status).toBe('collapsed')
    expect(world.part('gantry', 'gantry_truss')!.status).toBe('collapsed')
    const anchoredGroups = st.groups.filter((g) => g.some((id) => id.startsWith('foot_')))
    expect(anchoredGroups).toEqual([['foot_l'], ['foot_r']])
  })
})
