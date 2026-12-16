import type { NetworkNode, PowerNetworkRuntime, PowerNetworkSnapshot, UtilityNetworks } from '@adatechnology/game-urban/networks'

import type { DrawnNetworks } from './draw-networks'
import type { ModularSignalAspect } from './modular-draw'

const DEFAULT_GREEN_SECONDS = 8
const DEFAULT_AMBER_SECONDS = 2.5
const DEFAULT_ALL_RED_SECONDS = 1

export type SignalPhaseGroup = 0 | 1

export type EquipmentDrawnTarget = Pick<
  DrawnNetworks,
  'setSignalAspect' | 'setCctvPowered' | 'setLampsPowered'
>

export type EquipmentControllerOptions = {
  readonly networks: Pick<UtilityNetworks, 'nodes'> & Partial<Pick<UtilityNetworks, 'edges'>>
  readonly drawn: EquipmentDrawnTarget
  /** Duration of each green phase in seconds. Default 8. */
  readonly greenSeconds?: number
  /** Duration of each amber phase in seconds. Default 2.5. */
  readonly amberSeconds?: number
  /** All-red clearance interval between opposing phases in seconds. Default 1. */
  readonly allRedSeconds?: number
  /** Optional power network runtime for initial and ongoing outage synchronization. */
  readonly powerRuntime?: PowerNetworkRuntime
  /** Optional explicit mapping from signal node id to intersection phase group (`0` = N-S, `1` = E-W). */
  readonly signalGroups?: ReadonlyMap<string, SignalPhaseGroup> | Readonly<Record<string, SignalPhaseGroup>>
}

export type EquipmentController = {
  step(dt: number): void
  aspectOf(signalId: string): ModularSignalAspect
  setSignalPowered(id: string, on: boolean): void
  setCctvPowered(id: string, on: boolean): void
  setLampPowered(id: string, on: boolean): void
  syncFromRuntime(runtime?: PowerNetworkRuntime): void
}

type SignalTiming = {
  readonly green: number
  readonly amber: number
  readonly allRed: number
  readonly half: number
  readonly cycle: number
}

type SignalEntry = {
  readonly id: string
  group: SignalPhaseGroup
  powered: boolean
  lastRuntimePowered: boolean
  lastAspect: ModularSignalAspect
}

type PoweredDeviceEntry = {
  readonly id: string
  powered: boolean
  lastRuntimePowered: boolean
}

type LampEntry = {
  readonly id: string
  readonly isLightNode: boolean
  powered: boolean
  lastRuntimePowered: boolean
}

function isModularLightingPole(node: NetworkNode): boolean {
  if (node.kind !== 'pole') return false
  if (node.carries.includes('lighting')) return true
  const spec = node.spec ?? ''
  return spec.startsWith('luminaire_') || spec.startsWith('solar_lamp_') || spec.startsWith('high_mast_')
}

function readConfiguredGroup(
  signalGroups: EquipmentControllerOptions['signalGroups'],
  id: string,
): SignalPhaseGroup | undefined {
  if (!signalGroups) return undefined
  if (signalGroups instanceof Map) return signalGroups.get(id)
  return (signalGroups as Readonly<Record<string, SignalPhaseGroup | undefined>>)[id]
}

function inferGroupFromYaw(yaw: number | undefined): SignalPhaseGroup {
  const angle = yaw ?? 0
  return Math.abs(Math.sin(angle)) > Math.abs(Math.cos(angle)) ? 1 : 0
}

function aspectForGroup(
  elapsed: number,
  group: SignalPhaseGroup,
  timing: SignalTiming,
): Exclude<ModularSignalAspect, 'off'> {
  if (timing.cycle <= 0) return group === 0 ? 'green' : 'red'
  const inSecondHalf = elapsed >= timing.half
  const local = inSecondHalf ? elapsed - timing.half : elapsed
  const activeGroup: SignalPhaseGroup = inSecondHalf ? 1 : 0
  if (group !== activeGroup) return 'red'
  if (local < timing.green) return 'green'
  if (local < timing.green + timing.amber) return 'amber'
  return 'red'
}

/**
 * Coordinates traffic signal intersection phase timers (`green -> amber -> all-red`) and live powered state for
 * traffic signals, CCTV cameras, and grid/off-grid luminaires without per-frame heap allocations.
 */
export function createEquipmentController(options: EquipmentControllerOptions): EquipmentController {
  const { networks, drawn } = options
  const green = Math.max(0, options.greenSeconds ?? DEFAULT_GREEN_SECONDS)
  const amber = Math.max(0, options.amberSeconds ?? DEFAULT_AMBER_SECONDS)
  const allRed = Math.max(0, options.allRedSeconds ?? DEFAULT_ALL_RED_SECONDS)
  const half = green + amber + allRed
  const timing: SignalTiming = { green, amber, allRed, half, cycle: half * 2 }

  const signalList: SignalEntry[] = []
  const signalMap = new Map<string, SignalEntry>()
  const cctvList: PoweredDeviceEntry[] = []
  const cctvMap = new Map<string, PoweredDeviceEntry>()
  const lampList: LampEntry[] = []
  const lampMap = new Map<string, LampEntry>()

  const fedPoles = new Set<string>()
  const lightIds = new Set<string>()
  for (const node of networks.nodes) {
    if (node.kind === 'light') lightIds.add(node.id)
  }
  for (const edge of networks.edges ?? []) {
    if (edge.kind === 'light_feed') fedPoles.add(edge.from)
  }

  let hasGroup0 = false
  let hasGroup1 = false

  for (const node of networks.nodes) {
    if (node.kind === 'signal') {
      const explicit = readConfiguredGroup(options.signalGroups, node.id)
      const group = explicit ?? inferGroupFromYaw(node.yaw)
      if (group === 0) hasGroup0 = true
      else hasGroup1 = true
      const entry: SignalEntry = {
        id: node.id,
        group,
        powered: true,
        lastRuntimePowered: true,
        lastAspect: 'off',
      }
      signalList.push(entry)
      signalMap.set(node.id, entry)
      continue
    }
    if (node.kind === 'cctv') {
      const entry: PoweredDeviceEntry = { id: node.id, powered: true, lastRuntimePowered: true }
      cctvList.push(entry)
      cctvMap.set(node.id, entry)
      continue
    }
    if (node.kind === 'light') {
      const entry: LampEntry = { id: node.id, isLightNode: true, powered: true, lastRuntimePowered: true }
      lampList.push(entry)
      lampMap.set(node.id, entry)
      continue
    }
    if (isModularLightingPole(node) && !fedPoles.has(node.id) && !lightIds.has(`light:${node.id}`)) {
      const entry: LampEntry = { id: node.id, isLightNode: false, powered: true, lastRuntimePowered: true }
      lampList.push(entry)
      lampMap.set(node.id, entry)
    }
  }

  for (const edge of networks.edges ?? []) {
    if (edge.kind !== 'light_feed') continue
    const lightEntry = lampMap.get(edge.to)
    if (lightEntry && !lampMap.has(edge.from)) {
      lampMap.set(edge.from, lightEntry)
    }
  }
  for (const node of networks.nodes) {
    if (node.kind !== 'pole') continue
    const prefixed = lampMap.get(`light:${node.id}`)
    if (prefixed && !lampMap.has(node.id)) {
      lampMap.set(node.id, prefixed)
    }
  }

  // If all inferred signals landed in group 1 with no explicit grouping, normalize to group 0 so a lone signal starts green.
  if (!options.signalGroups && !hasGroup0 && hasGroup1) {
    for (let i = 0; i < signalList.length; i++) {
      signalList[i]!.group = 0
    }
  }

  let elapsed = 0
  const dirtyCctvOff: string[] = []
  const dirtyCctvOn: string[] = []
  const dirtyLampOff: string[] = []
  const dirtyLampOn: string[] = []
  const attachedRuntime = options.powerRuntime

  const applySignalAspects = (): void => {
    const g0 = aspectForGroup(elapsed, 0, timing)
    const g1 = aspectForGroup(elapsed, 1, timing)
    for (let i = 0; i < signalList.length; i++) {
      const entry = signalList[i]!
      const next: ModularSignalAspect = entry.powered ? (entry.group === 0 ? g0 : g1) : 'off'
      if (next !== entry.lastAspect) {
        entry.lastAspect = next
        drawn.setSignalAspect(entry.id, next)
      }
    }
  }

  const applySnapshot = (snapshot: PowerNetworkSnapshot, edgeTriggered: boolean): void => {
    const g0 = aspectForGroup(elapsed, 0, timing)
    const g1 = aspectForGroup(elapsed, 1, timing)
    for (let i = 0; i < signalList.length; i++) {
      const entry = signalList[i]!
      const nextPowered = snapshot.poweredSignals.has(entry.id)
      if (!edgeTriggered || nextPowered !== entry.lastRuntimePowered) {
        entry.lastRuntimePowered = nextPowered
        entry.powered = nextPowered
        const nextAspect: ModularSignalAspect = nextPowered ? (entry.group === 0 ? g0 : g1) : 'off'
        if (nextAspect !== entry.lastAspect) {
          entry.lastAspect = nextAspect
          drawn.setSignalAspect(entry.id, nextAspect)
        }
      }
    }

    dirtyCctvOff.length = 0
    dirtyCctvOn.length = 0
    for (let i = 0; i < cctvList.length; i++) {
      const entry = cctvList[i]!
      const nextPowered = snapshot.poweredCctv.has(entry.id)
      if (!edgeTriggered || nextPowered !== entry.lastRuntimePowered) {
        entry.lastRuntimePowered = nextPowered
        if (entry.powered !== nextPowered) {
          entry.powered = nextPowered
          if (nextPowered) dirtyCctvOn.push(entry.id)
          else dirtyCctvOff.push(entry.id)
        }
      }
    }
    if (dirtyCctvOff.length > 0) drawn.setCctvPowered(dirtyCctvOff.slice(), false)
    if (dirtyCctvOn.length > 0) drawn.setCctvPowered(dirtyCctvOn.slice(), true)

    dirtyLampOff.length = 0
    dirtyLampOn.length = 0
    for (let i = 0; i < lampList.length; i++) {
      const entry = lampList[i]!
      const nextPowered = entry.isLightNode
        ? snapshot.poweredLights.has(entry.id)
        : snapshot.poweredNodes.has(entry.id)
      if (!edgeTriggered || nextPowered !== entry.lastRuntimePowered) {
        entry.lastRuntimePowered = nextPowered
        if (entry.powered !== nextPowered) {
          entry.powered = nextPowered
          if (nextPowered) dirtyLampOn.push(entry.id)
          else dirtyLampOff.push(entry.id)
        }
      }
    }
    if (dirtyLampOff.length > 0) drawn.setLampsPowered(dirtyLampOff.slice(), false)
    if (dirtyLampOn.length > 0) drawn.setLampsPowered(dirtyLampOn.slice(), true)
  }

  if (attachedRuntime) {
    applySnapshot(attachedRuntime.snapshot(), false)
  } else {
    applySignalAspects()
  }

  return {
    step(dt) {
      if (!(dt > 0) || !Number.isFinite(dt)) return
      if (timing.cycle > 0) {
        elapsed = (elapsed + dt) % timing.cycle
      }
      if (attachedRuntime) {
        applySnapshot(attachedRuntime.snapshot(), true)
      }
      applySignalAspects()
    },
    aspectOf(signalId) {
      return signalMap.get(signalId)?.lastAspect ?? 'off'
    },
    setSignalPowered(id, on) {
      const entry = signalMap.get(id)
      if (!entry) {
        if (!on) drawn.setSignalAspect(id, 'off')
        return
      }
      entry.powered = on
      const nextAspect: ModularSignalAspect = on
        ? aspectForGroup(elapsed, entry.group, timing)
        : 'off'
      if (nextAspect !== entry.lastAspect) {
        entry.lastAspect = nextAspect
        drawn.setSignalAspect(entry.id, nextAspect)
      }
    },
    setCctvPowered(id, on) {
      const entry = cctvMap.get(id)
      if (!entry) {
        drawn.setCctvPowered([id], on)
        return
      }
      if (entry.powered === on) return
      entry.powered = on
      drawn.setCctvPowered([entry.id], on)
    },
    setLampPowered(id, on) {
      const entry = lampMap.get(id)
      if (!entry) {
        drawn.setLampsPowered([id], on)
        return
      }
      if (entry.powered === on) return
      entry.powered = on
      drawn.setLampsPowered([entry.id], on)
    },
    syncFromRuntime(runtime = attachedRuntime) {
      if (!runtime) return
      applySnapshot(runtime.snapshot(), false)
    },
  }
}
