import type * as THREE_NS from 'three'

import type {
  BoundPoleHandle,
  PoleBrokenEvent,
  PoleDestructionPort,
  PowerGridControl,
  UtilityConnection,
  Vec3,
} from '@adatechnology/game-contracts'
import { polylineLength } from '@adatechnology/game-shapes'
import type { Span, SpanMaterial, SpanVec3 } from '@adatechnology/game-shapes'
import { createSpanCord } from '@adatechnology/game-shapes-three'
import type { SpanCord } from '@adatechnology/game-shapes-three'
import { DEFAULT_MODULAR_SUPPORTS, MODULAR_GAP } from '@adatechnology/game-urban'
import type { DistributionSpec, ModularPrimitive, ModularSupportSpec } from '@adatechnology/game-urban'
import { DISTRIBUTION, createPowerNetworkRuntime, distributionHardwareOf } from '@adatechnology/game-urban/networks'
import type { NetworkEdge, NetworkNode, PowerNetworkRuntime, PowerOutageDiff, UtilityNetworks } from '@adatechnology/game-urban/networks'

import type { DrawnNetworks } from './draw-networks'
import { buildModularPoleObject } from './pole-assembly'
import type { BuiltModularPole } from './pole-assembly'

type Three = typeof THREE_NS

export type SpanMaterialCatalog = Readonly<Record<'aluminium' | 'copper' | 'steel', SpanMaterial>>

export const DEFAULT_SPAN_MATERIALS: SpanMaterialCatalog = {
  aluminium: { density: 2700, elasticGPa: 69, ultimateMPa: 170 },
  copper: { density: 8960, elasticGPa: 117, ultimateMPa: 250 },
  steel: { density: 7850, elasticGPa: 200, ultimateMPa: 400 },
}

export type ExternalConnectionEndpoint = {
  readWorldPoint(out: [number, number, number]): boolean
  applyPullImpulse?(impulse: Vec3, worldPoint: Vec3): void
  isBroken?(): boolean
  readonly spanMaterial?: 'aluminium' | 'copper' | 'steel'
  readonly section?: number
  dispose?(): void
}

export type PolePromotionOptions = {
  readonly networks: UtilityNetworks
  readonly drawn: DrawnNetworks
  readonly scene: THREE_NS.Object3D
  readonly destruction: PoleDestructionPort
  readonly powerGrid?: PowerGridControl
  readonly powerRuntime?: PowerNetworkRuntime
  readonly modularPoles?: ReadonlyMap<string, ModularSupportSpec>
  readonly distributionSpec?: DistributionSpec
  readonly groundAt?: (x: number, z: number) => number
  readonly materials?: SpanMaterialCatalog
  readonly connections?: readonly UtilityConnection[]
  readonly resolveConnectionEndpoint?: (node: NetworkNode, connection?: UtilityConnection) => ExternalConnectionEndpoint | null
  /** Force threshold (Newtons) on an adjacent Tier 0 pole before promoting it under cable pull. Default 800 N. */
  readonly neighborWakePullN?: number
  /** Maximum Tier 0 -> Tier 1 promotions processed per simulation step. Default 4. */
  readonly maxPromotionsPerStep?: number
  /** Cap on simultaneous active dynamic SpanCord instances. Default 64. */
  readonly maxActiveSpans?: number
  /** Called when an energized conductor snaps or an insulator shatters. */
  readonly onArcSpark?: (point: Vec3, edgeId: string) => void
  /** Called whenever a power outage diff occurs. */
  readonly onPowerDiff?: (diff: PowerOutageDiff) => void
}

export type PoleHitBlastParams = {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly radius: number
  /** Joules of the blast at its point (the world's own, after its confinement): what the poles it reaches get as the explosive hit (`PoleDestructionPort.applyBlast`). */
  readonly energy: number
}

export type PolePromotionManager = {
  readonly powerRuntime: PowerNetworkRuntime
  readonly awakeCount: () => number
  readonly activeSpanCount: () => number
  promotePole(poleId: string, immediate?: boolean): BoundPoleHandle | null
  activateEdge(edgeId: string): boolean
  severSpan(edgeId: string, end?: 'from' | 'to'): void
  /** Promotes the Tier 0 poles within the blast's radius and gives each the blast's explosive hit (`PoleDestructionPort.applyBlast`); the poles already in the world are left to the blast that hit them. Returns the ids promoted. */
  hitByBlast(blast: PoleHitBlastParams): readonly string[]
  /** Advances promoted poles & active SpanCords; returns true when at least one object was awake. */
  step(dt: number): boolean
  dispose(): void
}

type PromotedPole = {
  readonly node: NetworkNode
  readonly spec: ModularSupportSpec
  readonly built: BuiltModularPole
  readonly handle: BoundPoleHandle
  readonly primaryPartId: string
  readonly unbindEvent: () => void
  sleeping: boolean
}

type ActiveSpanEntry = {
  readonly edge: NetworkEdge
  readonly fromNode: NetworkNode
  readonly toNode: NetworkNode
  readonly fromPartId: string
  readonly toPartId: string
  readonly fromLocal: Vec3
  readonly toLocal: Vec3
  readonly externalFrom: ExternalConnectionEndpoint | null
  readonly externalTo: ExternalConnectionEndpoint | null
  readonly cord: SpanCord
  readonly material: THREE_NS.Material
  snapped: boolean
  settled: boolean
}

const POLE_NODE_KINDS = new Set<NetworkNode['kind']>(['pole', 'riser_pole', 'transmission_tower', 'rail_mast', 'signal', 'cctv'])
const SPAN_EDGE_KINDS = new Set<NetworkEdge['kind']>([
  'tx_line',
  'shield_wire',
  'mv_span',
  'lv_span',
  'telecom_span',
  'service_drop',
  'telecom_drop',
  'rail_messenger',
  'rail_contact',
  'guy_wire',
])

const DEFAULT_NEIGHBOR_WAKE_PULL_N = 800
const DEFAULT_MAX_PROMOTIONS_PER_STEP = 4
const DEFAULT_MAX_ACTIVE_SPANS = 64

/** Adapts a legacy `DistributionSpec` into a `ModularSupportSpec` so both paths promote through `buildModularPoleObject` (§17). */
export function distributionToModularSpec(id: string, spec: DistributionSpec, hasTransformer = false): ModularSupportSpec {
  const hw = distributionHardwareOf(spec, { mv: true, transformer: hasTransformer, lamp: true, cables: 1, cableGap: 0.1, lv: true })
  const parts: ModularPrimitive[] = [
    {
      id: 'mast',
      kind: 'cylinder',
      center: [0, spec.mast.height / 2, 0],
      radiusTop: spec.mast.radiusTop,
      radiusBottom: spec.mast.radiusBottom,
      height: spec.mast.height,
      segments: spec.mast.segments ?? 4,
      color: spec.mast.color,
      role: 'column',
      material: 'concrete',
      jointKind: 'rebar',
      anchored: true,
      reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 },
    },
  ]

  hw.boxes.forEach((box, idx) => {
    const isInsulator = box.role === 'insulator' || box.role === 'bushing'
    parts.push({
      id: `${box.role}_${idx}`,
      kind: 'box',
      center: [box.x, box.y + box.height / 2 + MODULAR_GAP, box.z],
      size: [box.width, box.height, box.depth],
      color: box.color,
      role: isInsulator ? 'insulator' : box.role === 'crossarm' || box.role === 'arm' ? 'beam' : 'equipment',
      material: isInsulator ? 'ceramic' : box.role === 'crossarm' ? 'concrete' : 'steel',
      jointKind: isInsulator ? 'tie' : 'bolt',
      parentId: 'mast',
      ...(isInsulator ? { tears: true, tag: 'insulator' as const } : {}),
    })
  })

  hw.cylinders.forEach((cyl, idx) => {
    parts.push({
      id: `tank_${idx}`,
      kind: 'cylinder',
      center: [cyl.x, cyl.y + cyl.height / 2, cyl.z],
      radiusTop: cyl.radius,
      radiusBottom: cyl.radius,
      height: cyl.height,
      segments: cyl.segments,
      color: cyl.color,
      role: 'equipment',
      material: 'steel',
      jointKind: 'bolt',
      parentId: 'mast',
    })
  })

  if (hw.lens) {
    parts.push({
      id: 'lens',
      kind: 'box',
      center: [hw.lens.x, hw.lens.y + hw.lens.height / 2, hw.lens.z],
      size: [hw.lens.width, hw.lens.height, hw.lens.depth],
      color: spec.lens.lit,
      emissive: true,
      role: 'lens',
      material: 'tempered_glass',
      jointKind: 'clip',
      parentId: 'mast',
      tag: 'lens_lit',
    })
  }

  return {
    id,
    category: 'concrete_distribution',
    base: 'buried_embedment',
    mast: 'concrete_double_t',
    height: spec.mast.height,
    embedment: spec.slots.embedment,
    parts,
    attachments: {
      mv: hw.attachments.mv,
      lv: hw.attachments.lv,
      telecom: hw.attachments.telecom,
      guy: hw.attachments.guy,
    },
    light: spec.light,
  }
}

function spanPropsOf(edge: NetworkEdge, materials: SpanMaterialCatalog): { readonly material: SpanMaterial; readonly section: number; readonly radius: number; readonly color: number } {
  if (edge.kind === 'rail_contact' || edge.kind === 'rail_messenger') {
    return { material: materials.copper, section: 1.07e-4, radius: 0.008, color: 0x9c6b44 }
  }
  if (edge.kind === 'tx_line') {
    return { material: materials.aluminium, section: 2.4e-4, radius: 0.015, color: 0xb0b5ba }
  }
  if (edge.kind === 'shield_wire' || edge.kind === 'guy_wire') {
    return { material: materials.steel, section: 5e-5, radius: 0.006, color: 0x7a7c7e }
  }
  if (edge.kind === 'mv_span') {
    return { material: materials.aluminium, section: 5e-5, radius: 0.007, color: 0x8e9297 }
  }
  return { material: materials.aluminium, section: 2e-5, radius: 0.008, color: 0x1b1c1e }
}

function anchorLocalOf(spec: ModularSupportSpec, kind: NetworkEdge['kind']): Vec3 {
  if (kind === 'tx_line' || kind === 'mv_span') {
    const p = spec.attachments.mv?.[0]
    if (p) return [p[0], p[1], p[2]]
  }
  if (kind === 'shield_wire') {
    const p = spec.attachments.shield?.[0]
    if (p) return [p[0], p[1], p[2]]
  }
  if (kind === 'rail_messenger' && spec.attachments.railMessenger) {
    const p = spec.attachments.railMessenger
    return [p[0], p[1], p[2]]
  }
  if (kind === 'rail_contact' && spec.attachments.railContact) {
    const p = spec.attachments.railContact
    return [p[0], p[1], p[2]]
  }
  if (kind === 'guy_wire' && spec.attachments.guy) {
    const p = spec.attachments.guy
    return [p[0], p[1], p[2]]
  }
  if (spec.attachments.lv) {
    const p = spec.attachments.lv
    return [p[0], p[1], p[2]]
  }
  return [0, Math.max(1, spec.height - 0.5), 0]
}

function localToWorldStatic(node: NetworkNode, local: Vec3): Vec3 {
  const ry = node.yaw ?? 0
  const cos = Math.cos(ry)
  const sin = Math.sin(ry)
  return [
    node.at[0] + local[0] * cos + local[2] * sin,
    node.at[1] + local[1],
    node.at[2] - local[0] * sin + local[2] * cos,
  ]
}

function findConnectionForNode(node: NetworkNode, connections?: readonly UtilityConnection[]): UtilityConnection | undefined {
  if (!connections || node.kind !== 'connection' || node.lot === undefined) return undefined
  const wantsTelecom = node.carries.includes('telecom') && !node.carries.includes('power_lv')
  const preferred = wantsTelecom ? 'telecom' : 'power'
  return (
    connections.find((c) => c.lot === node.lot && c.network === preferred) ??
    connections.find((c) => c.lot === node.lot && (c.network === 'power' || c.network === 'telecom'))
  )
}

function applyOutageDiff(diff: PowerOutageDiff, drawn: DrawnNetworks, powerGrid?: PowerGridControl, onPowerDiff?: (diff: PowerOutageDiff) => void): void {
  if (!diff.changed) return
  if (diff.newlyDarkLights.length > 0) drawn.setLampsPowered(diff.newlyDarkLights, false)
  if (diff.newlyRestoredLights.length > 0) drawn.setLampsPowered(diff.newlyRestoredLights, true)
  if (diff.newlyDarkCctv.length > 0) drawn.setCctvPowered(diff.newlyDarkCctv, false)
  if (diff.newlyRestoredCctv.length > 0) drawn.setCctvPowered(diff.newlyRestoredCctv, true)
  for (const sig of diff.newlyDarkSignals) drawn.setSignalAspect(sig, 'off')
  for (const sig of diff.newlyRestoredSignals) drawn.setSignalAspect(sig, 'green')
  if (powerGrid) {
    for (const lot of diff.newlyDarkLots) powerGrid.setLotGrid(lot, false)
    for (const lot of diff.newlyRestoredLots) powerGrid.setLotGrid(lot, true)
    if (powerGrid.setLampPowered) {
      for (const id of diff.newlyDarkLights) powerGrid.setLampPowered(id, false)
      for (const id of diff.newlyRestoredLights) powerGrid.setLampPowered(id, true)
    }
    if (powerGrid.setSignalPowered) {
      for (const id of diff.newlyDarkSignals) powerGrid.setSignalPowered(id, false)
      for (const id of diff.newlyRestoredSignals) powerGrid.setSignalPowered(id, true)
    }
    if (powerGrid.setCctvPowered) {
      for (const id of diff.newlyDarkCctv) powerGrid.setCctvPowered(id, false)
      for (const id of diff.newlyRestoredCctv) powerGrid.setCctvPowered(id, true)
    }
  }
  onPowerDiff?.(diff)
}

/**
 * Coordinates Tier 0 -> Tier 1 on-demand promotion for poles/towers and couples active `SpanCord` cable physics
 * (`solveSpan` + `MaterialTension`) with neighbor wake-ups and live `PowerNetworkRuntime` outage propagation.
 */
export function createPolePromotionManager(THREE: Three, options: PolePromotionOptions): PolePromotionManager {
  const { networks, drawn, scene, destruction, powerGrid, onArcSpark, onPowerDiff } = options
  const powerRuntime = options.powerRuntime ?? createPowerNetworkRuntime(networks)
  const materials = options.materials ?? DEFAULT_SPAN_MATERIALS
  const neighborWakePullN = options.neighborWakePullN ?? DEFAULT_NEIGHBOR_WAKE_PULL_N
  const maxPromotionsPerStep = options.maxPromotionsPerStep ?? DEFAULT_MAX_PROMOTIONS_PER_STEP
  const maxActiveSpans = options.maxActiveSpans ?? DEFAULT_MAX_ACTIVE_SPANS
  const distributionSpec = options.distributionSpec ?? DISTRIBUTION

  const modularCatalog = new Map<string, ModularSupportSpec>(DEFAULT_MODULAR_SUPPORTS.map((s) => [s.id, s]))
  if (options.modularPoles) for (const [k, v] of options.modularPoles) modularCatalog.set(k, v)

  const nodeMap = new Map(networks.nodes.map((n) => [n.id, n]))
  const edgesByNode = new Map<string, NetworkEdge[]>()
  for (const edge of networks.edges) {
    edgesByNode.set(edge.from, [...(edgesByNode.get(edge.from) ?? []), edge])
    edgesByNode.set(edge.to, [...(edgesByNode.get(edge.to) ?? []), edge])
  }

  const promoted = new Map<string, PromotedPole>()
  const activeSpans = new Map<string, ActiveSpanEntry>()
  const pendingQueue: string[] = []
  const pendingSet = new Set<string>()
  const outFrom: [number, number, number] = [0, 0, 0]
  const outTo: [number, number, number] = [0, 0, 0]

  const resolveSpec = (node: NetworkNode): ModularSupportSpec => {
    const key = node.spec ?? 'concrete_distribution'
    const found = modularCatalog.get(key)
    if (found) return found
    return distributionToModularSpec(key, distributionSpec, nodeMap.has(`transformer:${node.id}`))
  }

  const primaryPartOf = (spec: ModularSupportSpec): string => {
    const mast = spec.parts.find((p) => p.role === 'column' || p.role === 'truss')
    return mast?.id ?? spec.parts[0]!.id
  }

  const resolveExternal = (node: NetworkNode): ExternalConnectionEndpoint | null => {
    if (node.kind !== 'connection' || !options.resolveConnectionEndpoint) return null
    const conn = findConnectionForNode(node, options.connections)
    return options.resolveConnectionEndpoint(node, conn)
  }

  const endpointWorld = (
    node: NetworkNode,
    partId: string,
    local: Vec3,
    out: [number, number, number],
    external?: ExternalConnectionEndpoint | null,
  ): void => {
    if (external && external.readWorldPoint(out)) return
    const p = promoted.get(node.id)
    if (p && destruction.readPartWorldPoint(p.handle, partId, local, out)) return
    const fallback = localToWorldStatic(node, local)
    out[0] = fallback[0]
    out[1] = fallback[1]
    out[2] = fallback[2]
  }

  const activateSpan = (edge: NetworkEdge): ActiveSpanEntry | null => {
    const existing = activeSpans.get(edge.id)
    if (existing) return existing
    if (activeSpans.size >= maxActiveSpans) return null
    const fromNode = nodeMap.get(edge.from)
    const toNode = nodeMap.get(edge.to)
    if (!fromNode || !toNode) return null

    const fromSpec = POLE_NODE_KINDS.has(fromNode.kind) ? resolveSpec(fromNode) : null
    const toSpec = POLE_NODE_KINDS.has(toNode.kind) ? resolveSpec(toNode) : null
    const fromLocal: Vec3 = fromSpec ? anchorLocalOf(fromSpec, edge.kind) : [0, 0, 0]
    const toLocal: Vec3 = toSpec ? anchorLocalOf(toSpec, edge.kind) : [0, 0, 0]
    const fromPartId = fromSpec ? primaryPartOf(fromSpec) : 'anchor'
    const toPartId = toSpec ? primaryPartOf(toSpec) : 'anchor'
    const externalFrom = resolveExternal(fromNode)
    const externalTo = resolveExternal(toNode)

    endpointWorld(fromNode, fromPartId, fromLocal, outFrom, externalFrom)
    endpointWorld(toNode, toPartId, toLocal, outTo, externalTo)
    const startA: SpanVec3 = [outFrom[0], outFrom[1], outFrom[2]]
    const startB: SpanVec3 = [outTo[0], outTo[1], outTo[2]]
    const sag = edge.sag ?? 0.35
    const mid: SpanVec3 = [(startA[0] + startB[0]) / 2, (startA[1] + startB[1]) / 2 - sag, (startA[2] + startB[2]) / 2]
    const length = polylineLength([startA, mid, startB])

    const props = spanPropsOf(edge, materials)
    const customMaterialKey = externalFrom?.spanMaterial ?? externalTo?.spanMaterial
    const resolvedMaterial = customMaterialKey ? materials[customMaterialKey] : props.material
    const resolvedSection = externalFrom?.section ?? externalTo?.section ?? props.section
    const span: Span = { length: Math.max(0.1, length), section: resolvedSection, material: resolvedMaterial }
    const material = new THREE.MeshStandardMaterial({ color: props.color, roughness: 0.6, metalness: 0.3 })
    const cord = createSpanCord(THREE, {
      span,
      radius: props.radius,
      material,
      ...(options.groundAt ? { ground: options.groundAt } : {}),
      onSnap: (end) => {
        const diff = powerRuntime.severEdge(edge.id)
        applyOutageDiff(diff, drawn, powerGrid, onPowerDiff)
        onArcSpark?.(end === 'from' ? [outFrom[0], outFrom[1], outFrom[2]] : [outTo[0], outTo[1], outTo[2]], edge.id)
      },
    })

    drawn.setSpanVisible(edge.id, false)
    scene.add(cord.mesh)
    cord.update(startA, startB, true)
    const entry: ActiveSpanEntry = {
      edge,
      fromNode,
      toNode,
      fromPartId,
      toPartId,
      fromLocal,
      toLocal,
      externalFrom,
      externalTo,
      cord,
      material,
      snapped: false,
      settled: false,
    }
    activeSpans.set(edge.id, entry)
    return entry
  }

  const handlePoleEvent = (node: NetworkNode, event: PoleBrokenEvent): void => {
    if (event.partId.includes('insulator') || event.kind === 'torn') {
      const edges = edgesByNode.get(node.id) ?? []
      for (const edge of edges) {
        if (!SPAN_EDGE_KINDS.has(edge.kind)) continue
        const end: 'from' | 'to' = edge.from === node.id ? 'from' : 'to'
        severSpan(edge.id, end)
      }
      return
    }
    if (event.partId.includes('solar_panel') || event.partId.includes('solar_battery')) {
      applyOutageDiff(powerRuntime.damageSolarPole(node.id), drawn, powerGrid, onPowerDiff)
      return
    }
    if (event.partId.includes('lens')) {
      const lightId = `light:${node.id}`
      const targetId = nodeMap.has(lightId) ? lightId : node.id
      applyOutageDiff(powerRuntime.damageLamp(targetId), drawn, powerGrid, onPowerDiff)
      return
    }
    if (event.kind === 'broken' || event.kind === 'severed') {
      applyOutageDiff(powerRuntime.destroyNode(node.id), drawn, powerGrid, onPowerDiff)
    }
  }

  const promoteImmediate = (poleId: string): BoundPoleHandle | null => {
    const existing = promoted.get(poleId)
    if (existing) {
      existing.sleeping = false
      return existing.handle
    }
    const node = nodeMap.get(poleId)
    if (!node || !POLE_NODE_KINDS.has(node.kind)) return null

    const spec = resolveSpec(node)
    const built = buildModularPoleObject(THREE, spec, {
      poleId,
      x: node.at[0],
      y: node.at[1],
      z: node.at[2],
      ry: node.yaw ?? 0,
      lit: powerRuntime.isNodePowered(poleId),
    })

    drawn.hidePole(poleId)
    scene.add(built.root)

    const handle = destruction.spawnPole({
      poleId,
      spec: built.assembly.destructible,
      transform: { position: [node.at[0], node.at[1], node.at[2]], ...(node.yaw !== undefined ? { rotationY: node.yaw } : {}) },
      visualRoot: built.root,
    })
    if (!handle) {
      built.dispose()
      drawn.restorePole(poleId)
      return null
    }

    const unbindEvent = destruction.onEvent(handle, (ev) => handlePoleEvent(node, ev))
    promoted.set(poleId, {
      node,
      spec,
      built,
      handle,
      primaryPartId: primaryPartOf(spec),
      unbindEvent,
      sleeping: false,
    })

    for (const edge of edgesByNode.get(poleId) ?? []) {
      if (SPAN_EDGE_KINDS.has(edge.kind)) activateSpan(edge)
    }
    return handle
  }

  const enqueuePromotion = (poleId: string): void => {
    if (promoted.has(poleId) || pendingSet.has(poleId)) return
    const node = nodeMap.get(poleId)
    if (!node || !POLE_NODE_KINDS.has(node.kind)) return
    pendingSet.add(poleId)
    pendingQueue.push(poleId)
  }

  const severSpan = (edgeId: string, end: 'from' | 'to' = 'from'): void => {
    const edge = networks.edges.find((e) => e.id === edgeId)
    if (!edge) return
    const entry = activateSpan(edge)
    if (entry && !entry.snapped) {
      entry.snapped = true
      entry.settled = false
      entry.cord.snap(end)
      endpointWorld(entry.fromNode, entry.fromPartId, entry.fromLocal, outFrom, entry.externalFrom)
      endpointWorld(entry.toNode, entry.toPartId, entry.toLocal, outTo, entry.externalTo)
      entry.cord.update(outFrom, outTo, true)
      onArcSpark?.(end === 'from' ? [outFrom[0], outFrom[1], outFrom[2]] : [outTo[0], outTo[1], outTo[2]], edgeId)
    }
    applyOutageDiff(powerRuntime.severEdge(edgeId), drawn, powerGrid, onPowerDiff)
  }

  return {
    powerRuntime,
    awakeCount: () => {
      let count = 0
      for (const p of promoted.values()) if (!p.sleeping) count++
      return count
    },
    activeSpanCount: () => activeSpans.size,
    promotePole(poleId, immediate = true) {
      if (immediate) return promoteImmediate(poleId)
      enqueuePromotion(poleId)
      return promoted.get(poleId)?.handle ?? null
    },
    activateEdge(edgeId) {
      const edge = networks.edges.find((e) => e.id === edgeId)
      if (!edge || !SPAN_EDGE_KINDS.has(edge.kind)) return false
      return activateSpan(edge) !== null
    },
    severSpan,
    hitByBlast(blast) {
      const hit: string[] = []
      const rSq = blast.radius * blast.radius
      for (const node of networks.nodes) {
        if (!POLE_NODE_KINDS.has(node.kind)) continue
        const dx = node.at[0] - blast.x
        const dz = node.at[2] - blast.z
        const dSq = dx * dx + dz * dz
        // a pole already in the world took the blast with the rest of it
        if (dSq > rSq || promoted.has(node.id)) continue
        const handle = promoteImmediate(node.id)
        if (!handle) continue
        hit.push(node.id)
        destruction.applyBlast?.(handle, { point: [blast.x, blast.y, blast.z], energy: blast.energy, radius: blast.radius })
      }
      return hit
    },
    step(dt) {
      let processed = 0
      while (pendingQueue.length > 0 && processed < maxPromotionsPerStep) {
        const nextId = pendingQueue.shift()!
        pendingSet.delete(nextId)
        promoteImmediate(nextId)
        processed++
      }

      if (promoted.size === 0 && activeSpans.size === 0) return false
      let anyAwake = processed > 0

      for (const span of activeSpans.values()) {
        if (!span.snapped) {
          if (span.externalFrom?.isBroken?.()) {
            severSpan(span.edge.id, 'from')
            anyAwake = true
            continue
          }
          if (span.externalTo?.isBroken?.()) {
            severSpan(span.edge.id, 'to')
            anyAwake = true
            continue
          }
        }
        endpointWorld(span.fromNode, span.fromPartId, span.fromLocal, outFrom, span.externalFrom)
        endpointWorld(span.toNode, span.toPartId, span.toLocal, outTo, span.externalTo)
        const shape = span.cord.update(outFrom, outTo)
        if (shape === null) continue
        span.settled = false
        anyAwake = true
        if (span.snapped) continue
        if (shape.tension > neighborWakePullN) {
          if (POLE_NODE_KINDS.has(span.fromNode.kind) && !promoted.has(span.fromNode.id)) enqueuePromotion(span.fromNode.id)
          if (POLE_NODE_KINDS.has(span.toNode.kind) && !promoted.has(span.toNode.id)) enqueuePromotion(span.toNode.id)
        }
        const pFrom = promoted.get(span.fromNode.id)
        if (pFrom && !pFrom.sleeping) {
          destruction.applyImpulse(pFrom.handle, span.fromPartId, [shape.forceFrom[0] * dt, shape.forceFrom[1] * dt, shape.forceFrom[2] * dt], [outFrom[0], outFrom[1], outFrom[2]])
        } else if (span.externalFrom?.applyPullImpulse) {
          span.externalFrom.applyPullImpulse([shape.forceFrom[0] * dt, shape.forceFrom[1] * dt, shape.forceFrom[2] * dt], [outFrom[0], outFrom[1], outFrom[2]])
        }
        const pTo = promoted.get(span.toNode.id)
        if (pTo && !pTo.sleeping) {
          destruction.applyImpulse(pTo.handle, span.toPartId, [shape.forceTo[0] * dt, shape.forceTo[1] * dt, shape.forceTo[2] * dt], [outTo[0], outTo[1], outTo[2]])
        } else if (span.externalTo?.applyPullImpulse) {
          span.externalTo.applyPullImpulse([shape.forceTo[0] * dt, shape.forceTo[1] * dt, shape.forceTo[2] * dt], [outTo[0], outTo[1], outTo[2]])
        }
        if (span.cord.snapped !== null) {
          span.snapped = true
        }
      }

      for (const entry of promoted.values()) {
        if (entry.sleeping) continue
        if (destruction.isSleeping(entry.handle)) {
          entry.sleeping = true
        } else {
          anyAwake = true
        }
      }

      return anyAwake
    },
    dispose() {
      pendingQueue.length = 0
      pendingSet.clear()
      for (const span of activeSpans.values()) {
        span.externalFrom?.dispose?.()
        span.externalTo?.dispose?.()
        span.cord.dispose()
        span.material.dispose()
      }
      activeSpans.clear()
      for (const entry of promoted.values()) {
        entry.unbindEvent()
        destruction.dispose(entry.handle)
        entry.built.dispose()
      }
      promoted.clear()
    },
  }
}
