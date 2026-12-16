import { describe, expect, it } from 'vitest'

import type { CityPlanInput } from '../../src/cities/types'
import { composeCityNetworks, createPowerNetworkRuntime, layTransmissionCorridor } from '../../src/networks'
import type { NetworkEdge, NetworkNode, UtilityNetworks } from '../../src/networks'

function buildUndergroundWithSolarFixture(): Pick<UtilityNetworks, 'nodes' | 'edges'> {
  const nodes: NetworkNode[] = [
    { id: 'feed:ug', kind: 'feed', at: [0, 0, 0], carries: ['power_mv'] },
    { id: 'pad:tx:1', kind: 'transformer', at: [20, 0, 0], carries: ['power_mv', 'power_lv'], mount: 'pad' },
    { id: 'box:1', kind: 'box', at: [40, 0, 0], invert: -1.1, carries: ['power_mv', 'power_lv'] },
    { id: 'box:2', kind: 'box', at: [60, 0, 0], invert: -1.1, carries: ['power_mv', 'power_lv'] },
    { id: 'lot:1:power', kind: 'connection', at: [40, 0, 10], carries: ['power_lv'], lot: 'lot_1' },
    { id: 'lot:2:power', kind: 'connection', at: [60, 0, 10], carries: ['power_lv'], lot: 'lot_2' },
    { id: 'col:1', kind: 'pole', at: [42, 0, 2], carries: ['lighting'] },
    { id: 'light:1', kind: 'light', at: [42, 7, 2], carries: ['lighting'] },
    { id: 'col:2', kind: 'pole', at: [62, 0, 2], carries: ['lighting'] },
    { id: 'light:2', kind: 'light', at: [62, 7, 2], carries: ['lighting'] },
    { id: 'sig:1', kind: 'signal', at: [63, 0, 0], carries: ['signal'], spec: 'traffic_signal_cantilever' },
    { id: 'cctv:1', kind: 'cctv', at: [64, 0, 0], carries: ['cctv'], spec: 'cctv_pole_6m' },
    { id: 'solar:pole:1', kind: 'pole', at: [100, 0, 0], carries: ['lighting'], spec: 'solar_lamp_7m', offGrid: true },
    { id: 'solar:light:1', kind: 'light', at: [100, 7, 0], carries: ['lighting'], offGrid: true },
    { id: 'solar:pole:2', kind: 'pole', at: [120, 0, 0], carries: ['lighting'], spec: 'solar_lamp_7m', offGrid: true },
    { id: 'solar:light:2', kind: 'light', at: [120, 7, 0], carries: ['lighting'], offGrid: true },
  ]
  const edges: NetworkEdge[] = [
    { id: 'mv_duct:1', kind: 'mv_duct', from: 'feed:ug', to: 'pad:tx:1', diameter: 0.2 },
    { id: 'lv_duct:1', kind: 'lv_duct', from: 'pad:tx:1', to: 'box:1', diameter: 0.15 },
    { id: 'lv_duct:2', kind: 'lv_duct', from: 'box:1', to: 'box:2', diameter: 0.15 },
    { id: 'lat:1', kind: 'service_lateral', from: 'box:1', to: 'lot:1:power', diameter: 0.1 },
    { id: 'lat:2', kind: 'service_lateral', from: 'box:2', to: 'lot:2:power', diameter: 0.1 },
    { id: 'lc:1', kind: 'light_cable', from: 'box:1', to: 'col:1', diameter: 0.08 },
    { id: 'lf:1', kind: 'light_feed', from: 'col:1', to: 'light:1' },
    { id: 'lc:2', kind: 'light_cable', from: 'box:2', to: 'col:2', diameter: 0.08 },
    { id: 'lf:2', kind: 'light_feed', from: 'col:2', to: 'light:2' },
    { id: 'sf:1', kind: 'signal_feed', from: 'box:2', to: 'sig:1' },
    { id: 'cf:1', kind: 'cctv_feed', from: 'box:2', to: 'cctv:1' },
    { id: 'solar:feed:1', kind: 'light_feed', from: 'solar:pole:1', to: 'solar:light:1' },
    { id: 'solar:feed:2', kind: 'light_feed', from: 'solar:pole:2', to: 'solar:light:2' },
  ]
  return { nodes, edges }
}

function buildOverheadFixture(): Pick<UtilityNetworks, 'nodes' | 'edges'> {
  const nodes: NetworkNode[] = [
    { id: 'feed:mv', kind: 'feed', at: [0, 0, 0], carries: ['power_mv'] },
    { id: 'pole:1', kind: 'pole', at: [20, 0, 0], carries: ['power_mv', 'power_lv'] },
    { id: 'trafo:1', kind: 'transformer', at: [20, 8, 0], carries: ['power_mv', 'power_lv'] },
    { id: 'pole:2', kind: 'pole', at: [50, 0, 0], carries: ['power_mv', 'power_lv', 'lighting'] },
    { id: 'pole:3', kind: 'pole', at: [80, 0, 0], carries: ['power_mv', 'power_lv', 'lighting'] },
    { id: 'trafo:2', kind: 'transformer', at: [80, 8, 0], carries: ['power_mv', 'power_lv'] },
    { id: 'lot:a:power', kind: 'connection', at: [20, 3, 12], carries: ['power_lv'], lot: 'lot_a' },
    { id: 'lot:b:power', kind: 'connection', at: [50, 3, 12], carries: ['power_lv'], lot: 'lot_b' },
    { id: 'lot:c:power', kind: 'connection', at: [80, 3, 12], carries: ['power_lv'], lot: 'lot_c' },
    { id: 'light:2', kind: 'light', at: [50, 9, 1], carries: ['lighting'] },
    { id: 'light:3', kind: 'light', at: [80, 9, 1], carries: ['lighting'] },
  ]
  const edges: NetworkEdge[] = [
    { id: 'mv_span:1', kind: 'mv_span', from: 'feed:mv', to: 'pole:1' },
    { id: 'mv_span:t1', kind: 'mv_span', from: 'pole:1', to: 'trafo:1' },
    { id: 'mv_span:2', kind: 'mv_span', from: 'pole:1', to: 'pole:3' },
    { id: 'mv_span:t2', kind: 'mv_span', from: 'pole:3', to: 'trafo:2' },
    { id: 'lv_span:1', kind: 'lv_span', from: 'trafo:1', to: 'pole:2' },
    { id: 'drop:a', kind: 'service_drop', from: 'trafo:1', to: 'lot:a:power' },
    { id: 'drop:b', kind: 'service_drop', from: 'pole:2', to: 'lot:b:power' },
    { id: 'drop:c', kind: 'service_drop', from: 'trafo:2', to: 'lot:c:power' },
    { id: 'lf:2', kind: 'light_feed', from: 'pole:2', to: 'light:2' },
    { id: 'lf:3', kind: 'light_feed', from: 'trafo:2', to: 'light:3' },
  ]
  return { nodes, edges }
}

function buildHvCascadeFixture(): Pick<UtilityNetworks, 'nodes' | 'edges'> {
  const hv = layTransmissionCorridor({
    id: 'hv_1',
    points: [
      [0, 0],
      [200, 0],
      [400, 0],
    ],
    voltage: '230kV',
    spacing: 200,
  })
  const downstreamNodes: NetworkNode[] = [
    { id: 'trafo:city', kind: 'transformer', at: [420, 0, 0], carries: ['power_mv', 'power_lv'] },
    { id: 'pole:city', kind: 'pole', at: [440, 0, 0], carries: ['power_lv', 'lighting'] },
    { id: 'lot:city_1:power', kind: 'connection', at: [440, 0, 10], carries: ['power_lv'], lot: 'city_1' },
    { id: 'sig:city', kind: 'signal', at: [442, 0, 0], carries: ['signal'] },
    { id: 'light:city', kind: 'light', at: [440, 8, 1], carries: ['lighting'] },
    { id: 'solar:city:pole', kind: 'pole', at: [460, 0, 0], carries: ['lighting'], spec: 'solar_lamp_7m', offGrid: true },
    { id: 'solar:city:light', kind: 'light', at: [460, 7, 0], carries: ['lighting'], offGrid: true },
  ]
  const downstreamEdges: NetworkEdge[] = [
    { id: 'mv:city', kind: 'mv_span', from: 'hv_1:sub:end', to: 'trafo:city' },
    { id: 'lv:city', kind: 'lv_span', from: 'trafo:city', to: 'pole:city' },
    { id: 'drop:city', kind: 'service_drop', from: 'pole:city', to: 'lot:city_1:power' },
    { id: 'sig:city:feed', kind: 'signal_feed', from: 'pole:city', to: 'sig:city' },
    { id: 'light:city:feed', kind: 'light_feed', from: 'pole:city', to: 'light:city' },
    { id: 'solar:city:feed', kind: 'light_feed', from: 'solar:city:pole', to: 'solar:city:light' },
  ]
  return {
    nodes: [...hv.nodes, ...downstreamNodes],
    edges: [...hv.edges, ...downstreamEdges],
  }
}

describe('createPowerNetworkRuntime', () => {
  it('darkens downstream lots, streetlights, traffic signals and CCTV on underground duct breach while offGrid solar lamps stay ON', () => {
    const runtime = createPowerNetworkRuntime(buildUndergroundWithSolarFixture())
    const initial = runtime.snapshot()

    expect([...initial.poweredLots].sort()).toEqual(['lot_1', 'lot_2'])
    expect([...initial.poweredLights].sort()).toEqual(['light:1', 'light:2', 'solar:light:1', 'solar:light:2'])
    expect([...initial.poweredSignals]).toEqual(['sig:1'])
    expect([...initial.poweredCctv]).toEqual(['cctv:1'])

    // Cut lv_duct:2 -> only downstream box:2 assets go dark (lot_2, light:2, sig:1, cctv:1)
    const lvCut = runtime.severEdge('lv_duct:2')
    expect(lvCut.changed).toBe(true)
    expect(lvCut.newlyDarkLots).toEqual(['lot_2'])
    expect(lvCut.newlyDarkLights).toEqual(['light:2'])
    expect(lvCut.newlyDarkSignals).toEqual(['sig:1'])
    expect(lvCut.newlyDarkCctv).toEqual(['cctv:1'])
    expect(runtime.isLotPowered('lot_1')).toBe(true)
    expect(runtime.isLotPowered('lot_2')).toBe(false)
    expect(runtime.isNodePowered('solar:light:1')).toBe(true)
    expect(runtime.isNodePowered('solar:light:2')).toBe(true)

    // Cut mv_duct:1 -> remaining upstream lot_1 and light:1 go dark too, solar lamps STILL stay ON
    const mvCut = runtime.severEdge('mv_duct:1')
    expect(mvCut.changed).toBe(true)
    expect(mvCut.newlyDarkLots).toEqual(['lot_1'])
    expect(mvCut.newlyDarkLights).toEqual(['light:1'])
    expect(mvCut.newlyDarkSignals).toEqual([])
    expect(mvCut.newlyDarkCctv).toEqual([])
    expect(runtime.isNodePowered('solar:pole:1')).toBe(true)
    expect(runtime.isNodePowered('solar:light:1')).toBe(true)
    expect(runtime.isNodePowered('solar:light:2')).toBe(true)
    expect(runtime.snapshot().poweredLots.size).toBe(0)
  })

  it('darkens only downstream lots and lights when cutting an aerial span or service drop', () => {
    const runtime = createPowerNetworkRuntime(buildOverheadFixture())

    // Cutting service_drop for lot_b darkens ONLY lot_b
    const dropDiff = runtime.severEdge('drop:b')
    expect(dropDiff.changed).toBe(true)
    expect(dropDiff.newlyDarkLots).toEqual(['lot_b'])
    expect(dropDiff.newlyDarkLights).toEqual([])
    expect(runtime.isLotPowered('lot_a')).toBe(true)
    expect(runtime.isLotPowered('lot_c')).toBe(true)
    expect(runtime.isNodePowered('light:2')).toBe(true)

    // Cutting mv_span:2 darkens downstream trafo:2 -> lot_c and light:3, leaving lot_a and light:2 powered
    const mvSpanDiff = runtime.severEdge('mv_span:2')
    expect(mvSpanDiff.changed).toBe(true)
    expect(mvSpanDiff.newlyDarkLots).toEqual(['lot_c'])
    expect(mvSpanDiff.newlyDarkLights).toEqual(['light:3'])
    expect(runtime.isLotPowered('lot_a')).toBe(true)
    expect(runtime.isNodePowered('light:2')).toBe(true)
    expect(runtime.isNodePowered('light:3')).toBe(false)
  })

  it('turns off ONLY the targeted solar lamp when damaging its solar pole or lens', () => {
    const runtime = createPowerNetworkRuntime(buildUndergroundWithSolarFixture())

    // Damage solar pole 1 -> only solar:light:1 turns off; solar:light:2 and grid stay on
    const poleDiff = runtime.damageSolarPole('solar:pole:1')
    expect(poleDiff.changed).toBe(true)
    expect(poleDiff.newlyDarkLights).toEqual(['solar:light:1'])
    expect(poleDiff.newlyDarkLots).toEqual([])
    expect(runtime.isNodePowered('solar:pole:1')).toBe(false)
    expect(runtime.isNodePowered('solar:light:1')).toBe(false)
    expect(runtime.isNodePowered('solar:pole:2')).toBe(true)
    expect(runtime.isNodePowered('solar:light:2')).toBe(true)

    // Damage lens of solar light 2 -> only solar:light:2 turns off; solar:pole:2 remains healthy
    const lensDiff = runtime.damageLamp('solar:light:2')
    expect(lensDiff.changed).toBe(true)
    expect(lensDiff.newlyDarkLights).toEqual(['solar:light:2'])
    expect(runtime.isNodePowered('solar:light:2')).toBe(false)
    expect(runtime.isNodePowered('solar:pole:2')).toBe(true)

    // Restoring both brings them back individually
    const restorePole = runtime.restoreSolarPole('solar:pole:1')
    expect(restorePole.newlyRestoredLights).toEqual(['solar:light:1'])
    const restoreLens = runtime.restoreLamp('solar:light:2')
    expect(restoreLens.newlyRestoredLights).toEqual(['solar:light:2'])
  })

  it('cascades HV tx_line and substation cuts across downstream power_mv -> power_lv -> lots/signals while offGrid solar stays ON', () => {
    const fixture = buildHvCascadeFixture()
    const runtime = createPowerNetworkRuntime(fixture)

    expect(runtime.isLotPowered('city_1')).toBe(true)
    expect(runtime.isNodePowered('sig:city')).toBe(true)
    expect(runtime.isNodePowered('light:city')).toBe(true)
    expect(runtime.isNodePowered('hv_1:sub:end')).toBe(true)

    // Sever the final tx_line entering the downstream substation (`hv_1:tx:out`)
    const txOutCut = runtime.severEdge('hv_1:tx:out')
    expect(txOutCut.changed).toBe(true)
    expect(txOutCut.newlyDarkLots).toEqual(['city_1'])
    expect(txOutCut.newlyDarkSignals).toEqual(['sig:city'])
    expect(txOutCut.newlyDarkLights).toEqual(['light:city'])
    expect(runtime.isNodePowered('hv_1:sub:end')).toBe(false)
    expect(runtime.isNodePowered('trafo:city')).toBe(false)
    expect(runtime.isNodePowered('solar:city:light')).toBe(true)

    // Restore tx_line, then destroy the root substation node itself
    const mended = runtime.mendEdge('hv_1:tx:out')
    expect(mended.newlyRestoredLots).toEqual(['city_1'])
    expect(mended.newlyRestoredSignals).toEqual(['sig:city'])
    expect(mended.newlyRestoredLights).toEqual(['light:city'])

    const subDestroyed = runtime.destroyNode('hv_1:sub:start')
    expect(subDestroyed.changed).toBe(true)
    expect(subDestroyed.newlyDarkLots).toEqual(['city_1'])
    expect(subDestroyed.newlyDarkSignals).toEqual(['sig:city'])
    expect(subDestroyed.newlyDarkLights).toEqual(['light:city'])
    expect(runtime.isNodePowered('hv_1:sub:start')).toBe(false)
    expect(runtime.isNodePowered('hv_1:sub:end')).toBe(false)
    expect(runtime.isNodePowered('solar:city:light')).toBe(true)
  })

  it('restores power and reports newlyRestored* on mendEdge, restoreNode, and reset', () => {
    const runtime = createPowerNetworkRuntime(buildUndergroundWithSolarFixture())
    const beforeSnapshot = runtime.snapshot()

    // Idempotent no-op mutations return changed: false
    expect(runtime.mendEdge('mv_duct:1').changed).toBe(false)
    expect(runtime.reset().changed).toBe(false)

    runtime.severEdge('mv_duct:1')
    expect(runtime.severEdge('mv_duct:1').changed).toBe(false)
    runtime.destroyNode('sig:1')
    runtime.damageLamp('light:1')
    runtime.damageSolarPole('solar:pole:1')

    // Snapshot captured earlier remains immutable
    expect(beforeSnapshot.poweredLots.size).toBe(2)
    expect(runtime.snapshot().poweredLots.size).toBe(0)

    // Mend mv_duct:1 -> lot_1, lot_2, light:2, cctv:1 restore, but sig:1 (brokenNode), light:1 (damagedLamp), solar:light:1 (damagedSolarPole) stay dark
    const mendDiff = runtime.mendEdge('mv_duct:1')
    expect(mendDiff.changed).toBe(true)
    expect([...mendDiff.newlyRestoredLots].sort()).toEqual(['lot_1', 'lot_2'])
    expect(mendDiff.newlyRestoredLights).toEqual(['light:2'])
    expect(mendDiff.newlyRestoredCctv).toEqual(['cctv:1'])
    expect(mendDiff.newlyRestoredSignals).toEqual([])

    // Restore destroyed signal node
    const nodeRestoreDiff = runtime.restoreNode('sig:1')
    expect(nodeRestoreDiff.newlyRestoredSignals).toEqual(['sig:1'])

    // Reset clears remaining lamp & solar pole damage and restores both lights
    const resetDiff = runtime.reset()
    expect(resetDiff.changed).toBe(true)
    expect([...resetDiff.newlyRestoredLights].sort()).toEqual(['light:1', 'solar:light:1'])
    expect(runtime.reset().changed).toBe(false)
  })

  it('integrates with composeCityNetworks for urban_center and village_rural presets', () => {
    const plan: CityPlanInput = {
      id: 'mixed_city',
      scale: 'town',
      size: [400, 400],
      districts: [{ id: 'core', kind: 'downtown', rect: [-80, -80, 80, 80] }],
      lines: [
        {
          id: 'main',
          kind: 'street',
          width: 10,
          points: [
            [-60, 0],
            [60, 0],
          ],
        },
        {
          id: 'hwy',
          kind: 'highway',
          width: 20,
          points: [
            [-120, 80],
            [120, 80],
          ],
        },
      ],
      landmarks: [],
    }
    const lots = [{ id: 'lot_core', rect: [-20, 8, 0, 28] as const }]

    const rural = composeCityNetworks({ plan, lots, seed: 7, context: 'village_rural' })
    const ruralRuntime = createPowerNetworkRuntime(rural.networks)

    for (const node of rural.networks.nodes) {
      if (node.kind === 'feed') ruralRuntime.destroyNode(node.id)
    }

    const solarLights = rural.networks.nodes.filter((n) => n.kind === 'light' && n.offGrid === true)
    expect(solarLights.length).toBeGreaterThan(0)
    for (const solarLight of solarLights) {
      expect(ruralRuntime.isNodePowered(solarLight.id)).toBe(true)
    }
    expect(ruralRuntime.isLotPowered('lot_core')).toBe(false)

    const urban = composeCityNetworks({ plan, lots, seed: 7, context: 'urban_center' })
    const urbanRuntime = createPowerNetworkRuntime(urban.networks)
    expect(urbanRuntime.snapshot().poweredSignals.size).toBeGreaterThan(0)
    expect(urbanRuntime.snapshot().poweredCctv.size).toBeGreaterThan(0)
    expect(urbanRuntime.isLotPowered('lot_core')).toBe(true)
  })
})
