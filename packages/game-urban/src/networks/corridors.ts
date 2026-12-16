import type { UtilityConnection } from '@adatechnology/game-contracts'

import type { CityPlanInput, PlanRect } from '../cities/types'
import type { VoltageClass } from '../pole-modular'
import { DISTRIBUTION } from '../pole-distribution'
import type { GroundAt } from './connections'
import { generateNetworks } from './generate'
import type { GeneratedNetworks, PowerModes } from './generate'
import type { NetworkLot } from './runs'
import type { NetworkEdge, NetworkNode, PowerMode, UtilityNetworks } from './types'

export type CorridorKind = 'street' | 'avenue' | 'highway' | 'rail' | 'transmission'

export type CorridorStation = {
  readonly at: readonly [number, number]
  readonly tangent: readonly [number, number]
  readonly normal: readonly [number, number]
  /** Yaw in radians following the pole convention (`+x` local maps to `normal`). */
  readonly yaw: number
  readonly distance: number
  readonly deflectionDeg: number
  readonly isCorner: boolean
  readonly guyed: boolean
}

export type CorridorRun = {
  readonly id: string
  readonly lineId: string
  readonly kind: CorridorKind
  readonly width: number
  readonly points: readonly (readonly [number, number])[]
  readonly length: number
  readonly stations: readonly CorridorStation[]
}

export type NetworkContextId = 'village_rural' | 'suburb_residential' | 'urban_center' | 'highway_corridor'

export type NetworkContextPreset = {
  readonly id: NetworkContextId
  readonly powerMode: PowerMode
  readonly poleSpec: string
  readonly lightingSpec: string
  readonly spacing: number
  readonly guyDeflectionDeg: number
  readonly includeTrafficSignals: boolean
  readonly includeCctv: boolean
  readonly includeSolarJunctions: boolean
}

export const NETWORK_CONTEXT_PRESETS: Readonly<Record<NetworkContextId, NetworkContextPreset>> = {
  village_rural: {
    id: 'village_rural',
    powerMode: 'overhead',
    poleSpec: 'wood_distribution',
    lightingSpec: 'luminaire_crook_hanging_globe',
    spacing: 50,
    guyDeflectionDeg: 5,
    includeTrafficSignals: false,
    includeCctv: false,
    includeSolarJunctions: true,
  },
  suburb_residential: {
    id: 'suburb_residential',
    powerMode: 'overhead',
    poleSpec: 'concrete_distribution',
    lightingSpec: 'luminaire_shoebox_led',
    spacing: 35,
    guyDeflectionDeg: 5,
    includeTrafficSignals: false,
    includeCctv: false,
    includeSolarJunctions: false,
  },
  urban_center: {
    id: 'urban_center',
    powerMode: 'underground',
    poleSpec: 'luminaire_v_twin_shoebox',
    lightingSpec: 'luminaire_v_twin_shoebox',
    spacing: 25,
    guyDeflectionDeg: 8,
    includeTrafficSignals: true,
    includeCctv: true,
    includeSolarJunctions: false,
  },
  highway_corridor: {
    id: 'highway_corridor',
    powerMode: 'overhead',
    poleSpec: 'highway_portal_gantry',
    lightingSpec: 'high_mast_22m',
    spacing: 40,
    guyDeflectionDeg: 5,
    includeTrafficSignals: false,
    includeCctv: true,
    includeSolarJunctions: true,
  },
}

const DEFAULT_GUY_DEFLECTION_DEG = 5
const DEFAULT_HV_SPEC: Readonly<Record<VoltageClass, string>> = {
  lv: 'concrete_distribution',
  mv: 'concrete_distribution',
  '69kV': 'tx_69kv_double',
  '138kV': 'tx_138kv_double',
  '230kV': 'tx_230kv_double',
  '400kV': 'tx_400kv_cathead_double',
  '500kV': 'tx_500kv_double_suspension',
}
const DEFAULT_HV_SPACING: Readonly<Record<VoltageClass, number>> = {
  lv: 35,
  mv: 40,
  '69kV': 140,
  '138kV': 220,
  '230kV': 280,
  '400kV': 340,
  '500kV': 380,
}

const CORRIDOR_KINDS: ReadonlySet<string> = new Set(['street', 'avenue', 'highway', 'rail', 'transmission'])

function unit2D(dx: number, dz: number): readonly [number, number] {
  const len = Math.hypot(dx, dz) || 1
  return [dx / len, dz / len]
}

function yawFromNormal(normal: readonly [number, number]): number {
  return Math.atan2(-normal[1], normal[0])
}

/** Samples stations at `spacing` along an arbitrary polyline `points`, preserving every vertex for corners and deflections. */
export function samplePolylineStations(
  points: readonly (readonly [number, number])[],
  spacing: number,
  guyDeflectionDeg = DEFAULT_GUY_DEFLECTION_DEG,
): { readonly length: number; readonly stations: CorridorStation[] } {
  if (points.length < 2) return { length: 0, stations: [] }
  const step = Math.max(5, spacing)
  const stations: CorridorStation[] = []
  let total = 0

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!
    const b = points[i + 1]!
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (segLen < 1e-6) continue
    const tangent = unit2D(b[0] - a[0], b[1] - a[1])
    const normal: readonly [number, number] = [-tangent[1], tangent[0]]

    let deflectionDeg = 0
    if (i > 0) {
      const prev = points[i - 1]!
      const prevTan = unit2D(a[0] - prev[0], a[1] - prev[1])
      const dot = Math.max(-1, Math.min(1, prevTan[0] * tangent[0] + prevTan[1] * tangent[1]))
      deflectionDeg = (Math.acos(dot) * 180) / Math.PI
    }

    const isEndOrCorner = i === 0 || deflectionDeg >= guyDeflectionDeg
    stations.push({
      at: [a[0], a[1]],
      tangent,
      normal,
      yaw: yawFromNormal(normal),
      distance: total,
      deflectionDeg,
      isCorner: i > 0,
      guyed: isEndOrCorner,
    })

    const subdivisions = Math.max(1, Math.ceil(segLen / step))
    for (let k = 1; k < subdivisions; k++) {
      const t = k / subdivisions
      stations.push({
        at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        tangent,
        normal,
        yaw: yawFromNormal(normal),
        distance: total + segLen * t,
        deflectionDeg: 0,
        isCorner: false,
        guyed: false,
      })
    }
    total += segLen
  }

  const last = points[points.length - 1]!
  const prev = points[points.length - 2]!
  const endTan = unit2D(last[0] - prev[0], last[1] - prev[1])
  const endNorm: readonly [number, number] = [-endTan[1], endTan[0]]
  stations.push({
    at: [last[0], last[1]],
    tangent: endTan,
    normal: endNorm,
    yaw: yawFromNormal(endNorm),
    distance: total,
    deflectionDeg: 0,
    isCorner: false,
    guyed: true,
  })
  return { length: total, stations }
}

/** Extracts polygonal/curved corridor runs (`street`, `avenue`, `highway`, `rail`, `transmission`) from a city plan without requiring axis alignment. */
export function corridorRunsOf(
  plan: CityPlanInput,
  options: { readonly spacing?: number; readonly guyDeflectionDeg?: number } = {},
): CorridorRun[] {
  const spacing = options.spacing ?? 40
  const guyDeflectionDeg = options.guyDeflectionDeg ?? DEFAULT_GUY_DEFLECTION_DEG
  const runs: CorridorRun[] = []
  for (const line of plan.lines ?? []) {
    if (!CORRIDOR_KINDS.has(line.kind)) continue
    const sampled = samplePolylineStations(line.points, spacing, guyDeflectionDeg)
    if (sampled.stations.length < 2) continue
    runs.push({
      id: `corridor:${line.id}`,
      lineId: line.id,
      kind: line.kind as CorridorKind,
      width: line.width,
      points: line.points,
      length: sampled.length,
      stations: sampled.stations,
    })
  }
  return runs
}

export type CorridorBuildResult = {
  readonly nodes: NetworkNode[]
  readonly edges: NetworkEdge[]
}

/** Builds a high-voltage transmission corridor (`69kV`–`500kV`) connecting substations across arbitrary terrain. */
export function layTransmissionCorridor(params: {
  readonly id: string
  readonly points: readonly (readonly [number, number])[]
  readonly voltage: VoltageClass
  readonly towerSpec?: string
  readonly spacing?: number
  readonly sag?: number
  readonly groundAt?: GroundAt
}): CorridorBuildResult {
  const groundAt = params.groundAt ?? ((): number => 0)
  const spacing = params.spacing ?? DEFAULT_HV_SPACING[params.voltage]
  const spec = params.towerSpec ?? DEFAULT_HV_SPEC[params.voltage]
  const sag = params.sag ?? (params.voltage === '500kV' ? 4.5 : params.voltage === '400kV' ? 3.8 : 2.6)
  const { stations } = samplePolylineStations(params.points, spacing, 5)
  const nodes: NetworkNode[] = []
  const edges: NetworkEdge[] = []
  if (stations.length < 2) return { nodes, edges }

  const startSubId = `${params.id}:sub:start`
  const endSubId = `${params.id}:sub:end`
  const first = stations[0]!
  const last = stations[stations.length - 1]!
  nodes.push({
    id: startSubId,
    kind: 'substation',
    at: [first.at[0], groundAt(first.at[0], first.at[1]), first.at[1]],
    carries: ['power_hv', 'power_mv'],
    voltage: params.voltage,
  })

  const towerIds: string[] = []
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i]!
    const gy = groundAt(st.at[0], st.at[1])
    const towerId = `${params.id}:tower:${i}`
    const towerSpec = st.guyed && params.voltage === '500kV' ? 'tx_500kv_double_strain' : spec
    nodes.push({
      id: towerId,
      kind: 'transmission_tower',
      at: [st.at[0], gy, st.at[1]],
      carries: ['power_hv'],
      spec: towerSpec,
      voltage: params.voltage,
      guyed: st.guyed,
      yaw: st.yaw,
    })
    towerIds.push(towerId)
    if (st.guyed) {
      const anchorId = `${towerId}:guy`
      const ax = st.at[0] - st.tangent[0] * 10
      const az = st.at[1] - st.tangent[1] * 10
      nodes.push({
        id: anchorId,
        kind: 'guy_anchor',
        at: [ax, groundAt(ax, az), az],
        carries: ['power_mv'],
      })
      edges.push({
        id: `${towerId}:guy_wire`,
        kind: 'guy_wire',
        from: towerId,
        to: anchorId,
        sag: 0,
        conductors: 1,
      })
    }
  }

  nodes.push({
    id: endSubId,
    kind: 'substation',
    at: [last.at[0], groundAt(last.at[0], last.at[1]), last.at[1]],
    carries: ['power_hv', 'power_mv'],
    voltage: params.voltage,
  })

  edges.push({
    id: `${params.id}:tx:feed`,
    kind: 'tx_line',
    from: startSubId,
    to: towerIds[0]!,
    sag: sag * 0.4,
    conductors: 6,
  })
  for (let i = 1; i < towerIds.length; i++) {
    edges.push({
      id: `${params.id}:tx:${i}`,
      kind: 'tx_line',
      from: towerIds[i - 1]!,
      to: towerIds[i]!,
      sag,
      conductors: 6,
    })
    edges.push({
      id: `${params.id}:shield:${i}`,
      kind: 'shield_wire',
      from: towerIds[i - 1]!,
      to: towerIds[i]!,
      sag: sag * 0.75,
      conductors: 2,
    })
  }
  edges.push({
    id: `${params.id}:tx:out`,
    kind: 'tx_line',
    from: towerIds[towerIds.length - 1]!,
    to: endSubId,
    sag: sag * 0.4,
    conductors: 6,
  })
  return { nodes, edges }
}

/** Builds railway electrification masts/portals with coupled messenger and contact catenary wires along a polygonal track. */
export function layRailCatenary(params: {
  readonly id: string
  readonly points: readonly (readonly [number, number])[]
  readonly tracks?: number
  readonly spacing?: number
  readonly sag?: number
  readonly groundAt?: GroundAt
}): CorridorBuildResult {
  const groundAt = params.groundAt ?? ((): number => 0)
  const tracks = params.tracks ?? 1
  const spacing = params.spacing ?? 45
  const sag = params.sag ?? 0.35
  const { stations } = samplePolylineStations(params.points, spacing, 5)
  const nodes: NetworkNode[] = []
  const edges: NetworkEdge[] = []
  if (stations.length < 2) return { nodes, edges }

  const subId = `${params.id}:rail_sub`
  const first = stations[0]!
  nodes.push({
    id: subId,
    kind: 'substation',
    at: [first.at[0], groundAt(first.at[0], first.at[1]), first.at[1]],
    carries: ['rail_catenary'],
  })

  const mastSpec = tracks >= 2 ? 'rail_catenary_portal' : 'rail_catenary_mast'
  const offset = tracks >= 2 ? 0 : 2.8
  const mastIds: string[] = []
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i]!
    const mx = st.at[0] + st.normal[0] * offset
    const mz = st.at[1] + st.normal[1] * offset
    const mastId = `${params.id}:rail_mast:${i}`
    nodes.push({
      id: mastId,
      kind: 'rail_mast',
      at: [mx, groundAt(mx, mz), mz],
      carries: ['rail_catenary'],
      spec: mastSpec,
      guyed: st.guyed,
      yaw: st.yaw,
    })
    mastIds.push(mastId)
  }

  edges.push({
    id: `${params.id}:rail:feed`,
    kind: 'rail_messenger',
    from: subId,
    to: mastIds[0]!,
    sag: 0.1,
    conductors: tracks,
  })
  for (let i = 1; i < mastIds.length; i++) {
    edges.push({
      id: `${params.id}:rail:messenger:${i}`,
      kind: 'rail_messenger',
      from: mastIds[i - 1]!,
      to: mastIds[i]!,
      sag,
      conductors: tracks,
      heights: [6.4, 6.4],
    })
    edges.push({
      id: `${params.id}:rail:contact:${i}`,
      kind: 'rail_contact',
      from: mastIds[i - 1]!,
      to: mastIds[i]!,
      sag: 0.05,
      conductors: tracks,
      heights: [5.5, 5.5],
    })
  }
  return { nodes, edges }
}

/** Builds highway lighting poles, portal gantries and off-grid solar or high-mast interchange poles along a highway corridor. */
export function layHighwayCorridor(params: {
  readonly id: string
  readonly points: readonly (readonly [number, number])[]
  readonly width?: number
  readonly spacing?: number
  readonly portalEvery?: number
  readonly solarRemote?: boolean
  readonly groundAt?: GroundAt
}): CorridorBuildResult {
  const groundAt = params.groundAt ?? ((): number => 0)
  const spacing = params.spacing ?? 40
  const portalEvery = params.portalEvery ?? 6
  const { stations } = samplePolylineStations(params.points, spacing, 5)
  const nodes: NetworkNode[] = []
  const edges: NetworkEdge[] = []
  if (stations.length < 2) return { nodes, edges }

  const feedId = `${params.id}:hwy_feed`
  const first = stations[0]!
  nodes.push({
    id: feedId,
    kind: 'feed',
    at: [first.at[0], groundAt(first.at[0], first.at[1]), first.at[1]],
    carries: ['power_mv'],
  })

  const txId = `${params.id}:hwy_tx`
  nodes.push({
    id: txId,
    kind: 'transformer',
    at: [first.at[0], groundAt(first.at[0], first.at[1]), first.at[1]],
    carries: ['power_mv', 'power_lv'],
    mount: 'pad',
  })
  edges.push({ id: `${params.id}:hwy_mv_feed`, kind: 'mv_span', from: feedId, to: txId, sag: 0.1, conductors: 3 })

  let prevLv = txId
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i]!
    const gy = groundAt(st.at[0], st.at[1])
    const isPortal = portalEvery > 0 && i > 0 && i % portalEvery === 0
    const isInterchange = st.isCorner && st.deflectionDeg >= 15
    const spec = isPortal
      ? 'highway_portal_gantry'
      : isInterchange
        ? 'high_mast_22m'
        : params.solarRemote
          ? 'solar_lamp_7m'
          : 'luminaire_v_twin_shoebox'
    const poleId = `${params.id}:pole:${i}`
    const lightId = `${params.id}:light:${i}`
    const offGrid = spec === 'solar_lamp_7m'
    nodes.push({
      id: poleId,
      kind: 'pole',
      at: [st.at[0], gy, st.at[1]],
      carries: offGrid ? ['lighting'] : ['power_lv', 'lighting'],
      spec,
      offGrid,
      yaw: st.yaw,
    })
    nodes.push({
      id: lightId,
      kind: 'light',
      at: [st.at[0], gy + 8.5, st.at[1]],
      carries: ['lighting'],
      offGrid,
    })
    if (!offGrid) {
      edges.push({ id: `${params.id}:lv:${i}`, kind: 'lv_span', from: prevLv, to: poleId, sag: 0.4, conductors: 4 })
      prevLv = poleId
    }
    edges.push({ id: `${params.id}:light_feed:${i}`, kind: 'light_feed', from: poleId, to: lightId, sag: 0, conductors: 2 })
  }
  return { nodes, edges }
}

/** Connects an overhead pole (`riser_pole`) to an underground duct box via a vertical `riser_drop` transition edge. */
export function layRiserTransition(params: {
  readonly id: string
  readonly overheadPole: NetworkNode
  readonly undergroundBox: NetworkNode
  readonly groundAt?: GroundAt
}): CorridorBuildResult {
  const groundAt = params.groundAt ?? ((): number => 0)
  const gy = groundAt(params.overheadPole.at[0], params.overheadPole.at[2])
  const riserNode: NetworkNode = {
    id: `${params.id}:riser`,
    kind: 'riser_pole',
    at: [params.overheadPole.at[0], gy, params.overheadPole.at[2]],
    carries: ['power_mv', 'power_lv', 'telecom'],
    spec: 'riser_pole',
  }
  const edges: NetworkEdge[] = [
    {
      id: `${params.id}:riser_in`,
      kind: 'mv_span',
      from: params.overheadPole.id,
      to: riserNode.id,
      sag: 0.25,
      conductors: 3,
    },
    {
      id: `${params.id}:riser_drop`,
      kind: 'riser_drop',
      from: riserNode.id,
      to: params.undergroundBox.id,
      conductors: 3,
    },
  ]
  return { nodes: [riserNode], edges }
}

export type ComposeCityNetworksParams = {
  readonly plan: CityPlanInput
  readonly lots: readonly NetworkLot[]
  readonly connections?: readonly UtilityConnection[]
  readonly context?: NetworkContextId
  readonly voltage?: VoltageClass
  readonly tracks?: number
  readonly seed: number
  readonly groundAt?: GroundAt
  readonly power?: PowerModes
  /** Ground no pole may stand on (`GenerateNetworksParams.avoid`): the doors, gates and meter posts of the houses. */
  readonly avoid?: readonly PlanRect[]
}

/**
 * Composes orthogonal street/district networks (`generateNetworks`) with non-orthogonal corridors (highways, rail catenary,
 * 69–500 kV transmission lines) and urban intersection furniture (traffic signals, CCTV, solar junction poles) using a context preset.
 */
export function composeCityNetworks(params: ComposeCityNetworksParams): GeneratedNetworks {
  const preset = NETWORK_CONTEXT_PRESETS[params.context ?? 'suburb_residential']
  const groundAt = params.groundAt ?? ((): number => 0)
  const orthogonalLines = (params.plan.lines ?? []).filter((line) => {
    if (line.kind !== 'street' && line.kind !== 'avenue' && line.kind !== 'river') return false
    for (let i = 1; i < line.points.length; i++) {
      const a = line.points[i - 1]!
      const b = line.points[i]!
      if (Math.abs(a[0] - b[0]) > 1e-6 && Math.abs(a[1] - b[1]) > 1e-6) return false
    }
    return true
  })

  const basePlan: CityPlanInput = { ...params.plan, lines: orthogonalLines }
  const powerModes: PowerModes = params.power ?? { default: preset.powerMode }
  const base = generateNetworks({
    plan: basePlan,
    lots: params.lots,
    connections: params.connections,
    seed: params.seed,
    groundAt,
    power: powerModes,
    ...(params.avoid ? { avoid: params.avoid } : {}),
    pole: { id: preset.poleSpec, spec: DISTRIBUTION },
  })

  const extraNodes: NetworkNode[] = [...base.networks.nodes]
  const extraEdges: NetworkEdge[] = [...base.networks.edges]

  for (const line of params.plan.lines ?? []) {
    if (line.kind === 'transmission') {
      const hv = layTransmissionCorridor({ id: line.id, points: line.points, voltage: params.voltage ?? '230kV', groundAt })
      extraNodes.push(...hv.nodes)
      extraEdges.push(...hv.edges)
    } else if (line.kind === 'rail') {
      const rail = layRailCatenary({ id: line.id, points: line.points, tracks: params.tracks ?? 1, groundAt })
      extraNodes.push(...rail.nodes)
      extraEdges.push(...rail.edges)
    } else if (line.kind === 'highway') {
      const hwy = layHighwayCorridor({ id: line.id, points: line.points, width: line.width, solarRemote: params.context === 'village_rural', groundAt })
      extraNodes.push(...hwy.nodes)
      extraEdges.push(...hwy.edges)
    }
  }

  // Place traffic signals / CCTV on orthogonal street intersections or solar poles on rural junctions
  const lvAnchor = extraNodes.find((n) => n.kind === 'transformer' || (n.kind === 'pole' && n.carries.includes('power_lv')))
  if (preset.includeTrafficSignals && lvAnchor) {
    const sigId = `signal:${params.plan.id}:0`
    extraNodes.push({
      id: sigId,
      kind: 'signal',
      at: [lvAnchor.at[0] + 1.5, groundAt(lvAnchor.at[0] + 1.5, lvAnchor.at[2]), lvAnchor.at[2]],
      carries: ['signal'],
      spec: 'traffic_signal_cantilever',
    })
    extraEdges.push({ id: `${sigId}:feed`, kind: 'signal_feed', from: lvAnchor.id, to: sigId, sag: 0, conductors: 2 })
  }
  if (preset.includeCctv && lvAnchor) {
    const cctvId = `cctv:${params.plan.id}:0`
    extraNodes.push({
      id: cctvId,
      kind: 'cctv',
      at: [lvAnchor.at[0] - 1.5, groundAt(lvAnchor.at[0] - 1.5, lvAnchor.at[2]), lvAnchor.at[2]],
      carries: ['cctv'],
      spec: 'cctv_pole_6m',
    })
    extraEdges.push({ id: `${cctvId}:feed`, kind: 'cctv_feed', from: lvAnchor.id, to: cctvId, sag: 0, conductors: 2 })
  }
  if (preset.includeSolarJunctions) {
    const firstLot = params.lots[0]
    const sx = firstLot ? firstLot.rect[0] - 2 : 0
    const sz = firstLot ? firstLot.rect[1] - 2 : 0
    const solarPoleId = `solar:${params.plan.id}:0`
    const solarLightId = `solar:${params.plan.id}:0:light`
    extraNodes.push(
      { id: solarPoleId, kind: 'pole', at: [sx, groundAt(sx, sz), sz], carries: ['lighting'], spec: 'solar_lamp_7m', offGrid: true },
      { id: solarLightId, kind: 'light', at: [sx, groundAt(sx, sz) + 6.5, sz], carries: ['lighting'], offGrid: true },
    )
    extraEdges.push({ id: `${solarPoleId}:feed`, kind: 'light_feed', from: solarPoleId, to: solarLightId, sag: 0, conductors: 2 })
  }

  const networks: UtilityNetworks = { ...base.networks, nodes: extraNodes, edges: extraEdges }
  return { ...base, networks }
}
