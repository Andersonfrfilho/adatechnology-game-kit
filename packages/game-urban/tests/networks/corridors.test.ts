import { describe, expect, it } from 'vitest'

import {
  buildNetworkGraph,
  composeCityNetworks,
  connectedNodes,
  corridorRunsOf,
  layHighwayCorridor,
  layRailCatenary,
  layRiserTransition,
  layTransmissionCorridor,
  validateNetworks,
} from '../../src/networks'
import type { CityPlanInput } from '../../src/cities/types'
import { DEFAULT_NETWORK_RULES } from '../../src/networks'

describe('non-orthogonal corridors, HV transmission, rail catenary, highways and risers', () => {
  it('extracts diagonal and curved corridor stations and flags guyed corners past deflection threshold', () => {
    const plan: CityPlanInput = {
      id: 'diag',
      scale: 'town',
      size: [1000, 1000],
      districts: [],
      lines: [
        {
          id: 'hwy_1',
          kind: 'highway',
          width: 24,
          points: [
            [-200, -100],
            [0, 50],
            [200, 300],
          ],
        },
        {
          id: 'rail_1',
          kind: 'rail',
          width: 8,
          points: [
            [-200, 0],
            [200, 120],
          ],
        },
      ],
      landmarks: [],
    }
    const runs = corridorRunsOf(plan, { spacing: 100, guyDeflectionDeg: 5 })
    expect(runs).toHaveLength(2)
    const hwy = runs.find((r) => r.lineId === 'hwy_1')!
    expect(hwy.stations.some((s) => s.isCorner && s.guyed)).toBe(true)
    expect(hwy.length).toBeGreaterThan(400)
  })

  it('builds a 230kV/500kV transmission corridor connecting substations across terrain and feeds downstream MV', () => {
    const { nodes, edges } = layTransmissionCorridor({
      id: 'hv_line',
      points: [
        [-400, -200],
        [0, 0],
        [400, 150],
      ],
      voltage: '500kV',
      groundAt: (x) => (x > -50 && x < 50 ? 12 : 0),
    })
    const graph = buildNetworkGraph({ nodes, edges })
    const reachedHv = connectedNodes(graph, 'power_hv')
    expect(reachedHv.has('hv_line:sub:end')).toBe(true)
    const reachedMv = connectedNodes(graph, 'power_mv')
    expect(reachedMv.has('hv_line:sub:end')).toBe(true)
    expect(nodes.some((n) => n.spec === 'tx_500kv_double_strain')).toBe(true)
    expect(edges.some((e) => e.kind === 'shield_wire')).toBe(true)
  })

  it('builds curved rail catenary with messenger and contact wires', () => {
    const { nodes, edges } = layRailCatenary({
      id: 'rail_north',
      points: [
        [-100, 0],
        [0, 30],
        [100, 80],
      ],
      tracks: 2,
    })
    const graph = buildNetworkGraph({ nodes, edges })
    expect(connectedNodes(graph, 'rail_catenary').size).toBeGreaterThanOrEqual(4)
    expect(nodes.some((n) => n.spec === 'rail_catenary_portal')).toBe(true)
    expect(edges.some((e) => e.kind === 'rail_contact')).toBe(true)
  })

  it('builds highway corridor with portals, high-mast interchanges and off-grid solar lamps', () => {
    const { nodes, edges } = layHighwayCorridor({
      id: 'br_101',
      points: [
        [-200, 0],
        [0, 0],
        [200, 120],
      ],
      portalEvery: 2,
      solarRemote: true,
    })
    expect(nodes.some((n) => n.spec === 'highway_portal_gantry')).toBe(true)
    expect(nodes.some((n) => n.spec === 'high_mast_22m')).toBe(true)
    expect(nodes.some((n) => n.spec === 'solar_lamp_7m' && n.offGrid === true)).toBe(true)
    expect(edges.some((e) => e.kind === 'light_feed')).toBe(true)
  })

  it('transitions overhead distribution into underground box via riser_pole and validates cleanly', () => {
    const riser = layRiserTransition({
      id: 'tr1',
      overheadPole: { id: 'pole:1', kind: 'pole', at: [0, 0, 0], carries: ['power_mv', 'power_lv'] },
      undergroundBox: { id: 'box:1', kind: 'box', at: [1, 0, 0], invert: -1.2, carries: ['power_mv', 'power_lv', 'telecom'] },
    })
    expect(riser.nodes[0]?.kind).toBe('riser_pole')
    expect(riser.edges.some((e) => e.kind === 'riser_drop')).toBe(true)

    const violations = validateNetworks({
      nodes: [
        { id: 'feed:1', kind: 'feed', at: [-20, 0, 0], carries: ['power_mv'] },
        { id: 'pole:1', kind: 'pole', at: [0, 0, 0], carries: ['power_mv', 'power_lv'] },
        ...riser.nodes,
        { id: 'box:1', kind: 'box', at: [1, 0, 0], invert: -1.2, carries: ['power_mv', 'power_lv', 'telecom'] },
      ],
      edges: [
        { id: 'mv:0', kind: 'mv_span', from: 'feed:1', to: 'pole:1', sag: 0.3, conductors: 3 },
        ...riser.edges,
      ],
      seed: 7,
      rules: DEFAULT_NETWORK_RULES,
    })
    expect(violations.filter((v) => v.id === 'tr1:riser_drop')).toEqual([])
  })

  it('composes urban_center and village_rural networks with context presets', () => {
    const plan: CityPlanInput = {
      id: 'mixed_town',
      scale: 'town',
      size: [400, 400],
      districts: [{ id: 'core', kind: 'downtown', rect: [-80, -80, 80, 80] }],
      lines: [
        { id: 'main', kind: 'street', width: 10, points: [[-60, 0], [60, 0]] },
        { id: 'rail', kind: 'rail', width: 6, points: [[-150, -90], [150, -40]] },
        { id: 'hwy', kind: 'highway', width: 20, points: [[-180, 90], [180, 120]] },
      ],
      landmarks: [],
    }
    const lots = [{ id: 'lot:1', rect: [-20, 8, 0, 28] as const }]

    const urban = composeCityNetworks({ plan, lots, seed: 7, context: 'urban_center' })
    expect(urban.networks.nodes.some((n) => n.kind === 'signal')).toBe(true)
    expect(urban.networks.nodes.some((n) => n.kind === 'cctv')).toBe(true)
    expect(urban.networks.nodes.some((n) => n.kind === 'rail_mast')).toBe(true)

    const rural = composeCityNetworks({ plan, lots, seed: 7, context: 'village_rural' })
    expect(rural.networks.nodes.some((n) => n.offGrid === true)).toBe(true)
  })
})
