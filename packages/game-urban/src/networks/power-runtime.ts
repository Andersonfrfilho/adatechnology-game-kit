import { EDGE_NETWORK, isNonRadialEdgeKind } from './classes'
import { buildNetworkGraph, connectedNodes } from './graph'
import type { NetworkGraph } from './graph'
import type { NetworkEdge, NetworkNode, UtilityNetworks } from './types'

/** Live energized state of every power, lighting, signal, CCTV, rail-catenary node and served lot. */
export type PowerNetworkSnapshot = {
  readonly poweredNodes: ReadonlySet<string>
  readonly poweredLots: ReadonlySet<string>
  readonly poweredLights: ReadonlySet<string>
  readonly poweredSignals: ReadonlySet<string>
  readonly poweredCctv: ReadonlySet<string>
}

/** Incremental outage/restoration delta emitted after mutating edges, nodes, lamps, or solar poles. */
export type PowerOutageDiff = {
  readonly newlyDarkLots: readonly string[]
  readonly newlyRestoredLots: readonly string[]
  readonly newlyDarkLights: readonly string[]
  readonly newlyRestoredLights: readonly string[]
  readonly newlyDarkSignals: readonly string[]
  readonly newlyRestoredSignals: readonly string[]
  readonly newlyDarkCctv: readonly string[]
  readonly newlyRestoredCctv: readonly string[]
  readonly changed: boolean
}

/** Mutable runtime that tracks physical damage to utility power networks and computes cascading outages. */
export type PowerNetworkRuntime = {
  severEdge(edgeId: string): PowerOutageDiff
  mendEdge(edgeId: string): PowerOutageDiff
  destroyNode(nodeId: string): PowerOutageDiff
  restoreNode(nodeId: string): PowerOutageDiff
  damageLamp(nodeId: string): PowerOutageDiff
  restoreLamp(nodeId: string): PowerOutageDiff
  damageSolarPole(poleId: string): PowerOutageDiff
  restoreSolarPole(poleId: string): PowerOutageDiff
  isNodePowered(nodeId: string): boolean
  isLotPowered(lotId: string): boolean
  snapshot(): PowerNetworkSnapshot
  reset(): PowerOutageDiff
}

type DamageState = {
  readonly brokenEdges: Set<string>
  readonly brokenNodes: Set<string>
  readonly damagedLamps: Set<string>
  readonly damagedSolarPoles: Set<string>
}

const EMPTY_DIFF: PowerOutageDiff = {
  newlyDarkLots: [],
  newlyRestoredLots: [],
  newlyDarkLights: [],
  newlyRestoredLights: [],
  newlyDarkSignals: [],
  newlyRestoredSignals: [],
  newlyDarkCctv: [],
  newlyRestoredCctv: [],
  changed: false,
}

function pickSentinelId(nodes: ReadonlyMap<string, NetworkNode>): string {
  let id = '__power_runtime_hv_sentinel__'
  while (nodes.has(id)) id = `${id}_`
  return id
}

function findDownstreamHvSubstations(baseGraph: NetworkGraph): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const node of baseGraph.nodes.values()) {
    if (node.kind === 'substation' && node.carries.includes('power_hv') && baseGraph.incoming(node.id, 'power_hv').length > 0) {
      ids.add(node.id)
    }
  }
  return ids
}

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false
  for (const value of a) {
    if (!b.has(value)) return false
  }
  return true
}

function diffSets(prev: ReadonlySet<string>, next: ReadonlySet<string>): { readonly dark: string[]; readonly restored: string[] } {
  const dark: string[] = []
  const restored: string[] = []
  for (const id of prev) {
    if (!next.has(id)) dark.push(id)
  }
  for (const id of next) {
    if (!prev.has(id)) restored.push(id)
  }
  return { dark, restored }
}

function diffSnapshots(prev: PowerNetworkSnapshot, next: PowerNetworkSnapshot): PowerOutageDiff {
  const lots = diffSets(prev.poweredLots, next.poweredLots)
  const lights = diffSets(prev.poweredLights, next.poweredLights)
  const signals = diffSets(prev.poweredSignals, next.poweredSignals)
  const cctv = diffSets(prev.poweredCctv, next.poweredCctv)
  const changed =
    lots.dark.length > 0 ||
    lots.restored.length > 0 ||
    lights.dark.length > 0 ||
    lights.restored.length > 0 ||
    signals.dark.length > 0 ||
    signals.restored.length > 0 ||
    cctv.dark.length > 0 ||
    cctv.restored.length > 0 ||
    !setsEqual(prev.poweredNodes, next.poweredNodes)
  return {
    newlyDarkLots: lots.dark,
    newlyRestoredLots: lots.restored,
    newlyDarkLights: lights.dark,
    newlyRestoredLights: lights.restored,
    newlyDarkSignals: signals.dark,
    newlyRestoredSignals: signals.restored,
    newlyDarkCctv: cctv.dark,
    newlyRestoredCctv: cctv.restored,
    changed,
  }
}

function isOffGridNodeHealthy(node: NetworkNode, state: DamageState): boolean {
  return (
    node.offGrid === true &&
    !state.brokenNodes.has(node.id) &&
    !state.damagedSolarPoles.has(node.id) &&
    !state.damagedLamps.has(node.id)
  )
}

function isOffGridLightPowered(node: NetworkNode, baseGraph: NetworkGraph, state: DamageState): boolean {
  if (state.brokenNodes.has(node.id) || state.damagedLamps.has(node.id)) return false
  const feeds = baseGraph
    .incoming(node.id, 'lighting')
    .filter((edge) => edge.kind === 'light_feed' && baseGraph.nodes.get(edge.from)?.offGrid === true)
  if (feeds.length === 0) return isOffGridNodeHealthy(node, state)
  return feeds.some((edge) => {
    if (state.brokenEdges.has(edge.id)) return false
    const parent = baseGraph.nodes.get(edge.from)
    return parent !== undefined && isOffGridNodeHealthy(parent, state)
  })
}

function buildActiveGraph(params: {
  readonly baseNodes: readonly NetworkNode[]
  readonly baseEdges: readonly NetworkEdge[]
  readonly downstreamHvIds: ReadonlySet<string>
  readonly sentinelId: string
  readonly state: DamageState
}): NetworkGraph {
  const { baseNodes, baseEdges, downstreamHvIds, sentinelId, state } = params
  const activeNodes = baseNodes.filter((node) => !state.brokenNodes.has(node.id))
  const activeNodeIds = new Set(activeNodes.map((node) => node.id))
  const activeEdges = baseEdges.filter(
    (edge) => !state.brokenEdges.has(edge.id) && !state.brokenNodes.has(edge.from) && !state.brokenNodes.has(edge.to),
  )

  const fedHvIds = new Set<string>()
  for (const edge of activeEdges) {
    if (
      EDGE_NETWORK[edge.kind] === 'power_hv' &&
      !isNonRadialEdgeKind(edge.kind) &&
      activeNodeIds.has(edge.from) &&
      activeNodeIds.has(edge.to)
    ) {
      fedHvIds.add(edge.to)
    }
  }

  // Keep downstream HV substations flagged with an incoming unpowered tx_line when their HV feed is severed,
  // so `connectedNodes(graph, 'power_hv')` does not promote an isolated substation into a root source.
  const sentinelEdges: NetworkEdge[] = []
  for (const subId of downstreamHvIds) {
    if (activeNodeIds.has(subId) && !fedHvIds.has(subId)) {
      sentinelEdges.push({ id: `${sentinelId}:${subId}`, kind: 'tx_line', from: sentinelId, to: subId })
    }
  }

  if (sentinelEdges.length === 0) {
    return buildNetworkGraph({ nodes: activeNodes, edges: activeEdges })
  }

  const sentinelNode: NetworkNode = { id: sentinelId, kind: 'pole', at: [0, 0, 0], carries: [] }
  return buildNetworkGraph({
    nodes: [...activeNodes, sentinelNode],
    edges: [...activeEdges, ...sentinelEdges],
  })
}

function evaluateSnapshot(params: {
  readonly baseGraph: NetworkGraph
  readonly baseNodes: readonly NetworkNode[]
  readonly baseEdges: readonly NetworkEdge[]
  readonly downstreamHvIds: ReadonlySet<string>
  readonly sentinelId: string
  readonly state: DamageState
}): PowerNetworkSnapshot {
  const { baseGraph, baseNodes, baseEdges, downstreamHvIds, sentinelId, state } = params
  const activeGraph = buildActiveGraph({ baseNodes, baseEdges, downstreamHvIds, sentinelId, state })

  const hv = connectedNodes(activeGraph, 'power_hv')
  const mv = connectedNodes(activeGraph, 'power_mv')
  const lv = connectedNodes(activeGraph, 'power_lv')
  const lighting = connectedNodes(activeGraph, 'lighting')
  const signal = connectedNodes(activeGraph, 'signal')
  const cctv = connectedNodes(activeGraph, 'cctv')
  const rail = connectedNodes(activeGraph, 'rail_catenary')

  const poweredNodes = new Set<string>()
  const poweredLots = new Set<string>()
  const poweredLights = new Set<string>()
  const poweredSignals = new Set<string>()
  const poweredCctv = new Set<string>()

  for (const node of baseNodes) {
    if (state.brokenNodes.has(node.id)) continue

    const inLv = lv.has(node.id)
    const inLighting = lighting.has(node.id) && (node.kind !== 'light' || !state.damagedLamps.has(node.id))
    const inSignal = signal.has(node.id)
    const inCctv = cctv.has(node.id)
    const onGridPowered = hv.has(node.id) || mv.has(node.id) || inLv || rail.has(node.id) || inLighting || inSignal || inCctv

    if (onGridPowered) {
      poweredNodes.add(node.id)
      if (inLv && node.lot !== undefined) poweredLots.add(node.lot)
      if (node.kind === 'light' && inLighting) poweredLights.add(node.id)
      if (node.kind === 'signal' && inSignal) poweredSignals.add(node.id)
      if (node.kind === 'cctv' && inCctv) poweredCctv.add(node.id)
      continue
    }

    if (node.kind === 'light' && node.offGrid !== false) {
      const offGridFeeds = baseGraph
        .incoming(node.id, 'lighting')
        .filter((edge) => edge.kind === 'light_feed' && baseGraph.nodes.get(edge.from)?.offGrid === true)
      if ((offGridFeeds.length > 0 || node.offGrid === true) && isOffGridLightPowered(node, baseGraph, state)) {
        poweredNodes.add(node.id)
        poweredLights.add(node.id)
      }
      continue
    }

    if (node.offGrid === true && isOffGridNodeHealthy(node, state)) {
      poweredNodes.add(node.id)
      if (node.kind === 'signal') poweredSignals.add(node.id)
      else if (node.kind === 'cctv') poweredCctv.add(node.id)
    }
  }

  return { poweredNodes, poweredLots, poweredLights, poweredSignals, poweredCctv }
}

/** Creates an incremental runtime tracker for cascading power outages, repairs, and off-grid solar fixtures. */
export function createPowerNetworkRuntime(networks: Pick<UtilityNetworks, 'nodes' | 'edges'>): PowerNetworkRuntime {
  const baseGraph = buildNetworkGraph(networks)
  const baseNodes = [...baseGraph.nodes.values()]
  const baseEdges = [...baseGraph.edges.values()]
  const downstreamHvIds = findDownstreamHvSubstations(baseGraph)
  const sentinelId = pickSentinelId(baseGraph.nodes)

  const state: DamageState = {
    brokenEdges: new Set<string>(),
    brokenNodes: new Set<string>(),
    damagedLamps: new Set<string>(),
    damagedSolarPoles: new Set<string>(),
  }

  let current = evaluateSnapshot({ baseGraph, baseNodes, baseEdges, downstreamHvIds, sentinelId, state })

  const applyUpdate = (mutated: boolean): PowerOutageDiff => {
    if (!mutated) return EMPTY_DIFF
    const prev = current
    const next = evaluateSnapshot({ baseGraph, baseNodes, baseEdges, downstreamHvIds, sentinelId, state })
    current = next
    return diffSnapshots(prev, next)
  }

  const addTo = (set: Set<string>, id: string): PowerOutageDiff => {
    if (set.has(id)) return EMPTY_DIFF
    set.add(id)
    return applyUpdate(true)
  }

  const removeFrom = (set: Set<string>, id: string): PowerOutageDiff => {
    if (!set.has(id)) return EMPTY_DIFF
    set.delete(id)
    return applyUpdate(true)
  }

  return {
    severEdge: (edgeId) => addTo(state.brokenEdges, edgeId),
    mendEdge: (edgeId) => removeFrom(state.brokenEdges, edgeId),
    destroyNode: (nodeId) => addTo(state.brokenNodes, nodeId),
    restoreNode: (nodeId) => removeFrom(state.brokenNodes, nodeId),
    damageLamp: (nodeId) => addTo(state.damagedLamps, nodeId),
    restoreLamp: (nodeId) => removeFrom(state.damagedLamps, nodeId),
    damageSolarPole: (poleId) => addTo(state.damagedSolarPoles, poleId),
    restoreSolarPole: (poleId) => removeFrom(state.damagedSolarPoles, poleId),
    isNodePowered: (nodeId) => current.poweredNodes.has(nodeId),
    isLotPowered: (lotId) => current.poweredLots.has(lotId),
    snapshot: () => current,
    reset: () => {
      const hadDamage =
        state.brokenEdges.size > 0 ||
        state.brokenNodes.size > 0 ||
        state.damagedLamps.size > 0 ||
        state.damagedSolarPoles.size > 0
      if (!hadDamage) return EMPTY_DIFF
      state.brokenEdges.clear()
      state.brokenNodes.clear()
      state.damagedLamps.clear()
      state.damagedSolarPoles.clear()
      return applyUpdate(true)
    },
  }
}
