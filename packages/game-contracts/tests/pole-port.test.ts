import { describe, expect, it } from 'vitest'
import { checkSpec } from '../src'
import type { PoleAssemblySpec, PoleDestructionPort, PowerGridControl } from '../src'

describe('pole-port contracts', () => {
  it('validates a pole assembly destructible spec with checkSpec', () => {
    const assembly: PoleAssemblySpec = {
      poleId: 'pole:main:01',
      specId: 'concrete_distribution',
      parts: [
        {
          id: 'mast',
          material: 'concrete',
          structuralKind: 'column',
          jointKind: 'rebar',
          reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 },
        },
        {
          id: 'insulator_0',
          material: 'ceramic',
          structuralKind: 'insulator',
          jointKind: 'tie',
          parentId: 'mast',
          tears: true,
        },
      ],
      destructible: {
        fixed: true,
        parts: [
          {
            id: 'mast',
            material: 'concrete',
            shape: { kind: 'cylinder', radius: 0.15, height: 9.3 },
            position: [0, 4.65, 0],
            anchored: true,
            structure: { role: 'column' },
            reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 },
          },
          {
            id: 'insulator_0',
            material: 'ceramic',
            shape: { kind: 'cylinder', radius: 0.04, height: 0.16 },
            position: [0.3, 9.15, 0],
            structure: { role: 'none' },
          },
        ],
        joints: [{ a: 'insulator_0', b: 'mast', kind: 'tie', tears: true }],
      },
    }

    const report = checkSpec(assembly.destructible, { materials: ['concrete', 'ceramic', 'steel'] })
    expect(report).toEqual({ ok: true, problems: [], warnings: [] })
  })

  it('allows implementing PoleDestructionPort and PowerGridControl without three.js', () => {
    const lots = new Map<string, boolean>()
    const grid: PowerGridControl = {
      setLotGrid: (lotId, powered) => lots.set(lotId, powered),
    }
    const port: PoleDestructionPort = {
      spawnPole: ({ poleId, spec }) => ({ id: poleId, partIds: spec.parts.map((p) => p.id) }),
      applyImpulse: () => {},
      readPartWorldPoint: (_h, _p, local, out) => {
        out[0] = local[0]
        out[1] = local[1]
        out[2] = local[2]
        return true
      },
      isSleeping: () => false,
      onEvent: () => () => {},
      dispose: () => {},
    }

    const handle = port.spawnPole({
      poleId: 'pole:1',
      spec: { parts: [{ id: 'mast', material: 'steel', shape: { kind: 'cylinder', radius: 0.1, height: 8 }, position: [0, 4, 0] }] },
      transform: { position: [10, 0, 20], rotationY: 0 },
    })
    expect(handle?.partIds).toEqual(['mast'])
    grid.setLotGrid('lot:1', false)
    expect(lots.get('lot:1')).toBe(false)
  })
})
