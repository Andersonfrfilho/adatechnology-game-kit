import type * as THREE_NS from 'three'

import { markKitOrigin } from '@adatechnology/game-contracts'
import { LIGHT_PRIORITY } from '@adatechnology/game-render-three'
import { shapeGeometries } from '@adatechnology/game-shapes-three'
import type { LightBudget, SourceHandle } from '@adatechnology/game-render-three'
import { DEFAULT_POLES, flickerPhaseOf, lampStateOf } from '@adatechnology/game-urban'
import type { DistributionSpec, LampLightSpec, LampShares, ModularSupportSpec, PoleDef } from '@adatechnology/game-urban'
import { networkLampsOf, slotsOfPole } from '@adatechnology/game-urban/networks'
import type { NetworkLamp, NetworkSurface, UtilityNetworks } from '@adatechnology/game-urban/networks'

import { flickerGroupOf, flickerGroupPhase, flickerLevel, physicalIntensityOf } from '../lamp-light'
import { drawPieces } from './draw-pieces'
import { drawWires } from './draw-wires'
import type { SpanRange } from './draw-wires'
import type { WorldBox, WorldCylinder } from './pieces'
import { drawModularNodes, worldAnchorOf } from './modular-draw'
import type { ModularPoleRegistry, ModularSignalAspect } from './modular-draw'
import { piecesOf } from './pieces'
import { indexOf, poleFramesOf, worldOf } from './pole-frames'
import { guysOf, wireRunsOf } from './wire-runs'

type Three = typeof THREE_NS

/** Every lamp works unless the host says otherwise. */
const ALL_LAMPS_WORK: LampShares = { lit: 1, flicker: 0 }
/** Spans farther than this from the focus are drawn as lines. */
const NEAR_DISTANCE = 90

export type NetworkDrawOptions = {
  /** Night lights the lamps whose state is on. Default false. */
  readonly isNight?: boolean
  /** At night, the share of lamps that work and the share that flicker (`lampStateOf`). Default every lamp works. */
  readonly lamps?: LampShares
  /** Road, sidewalk or lot under a point (`GeneratedNetworks.surfaceAt`): a guy anchors on the sidewalk only. */
  readonly surfaceAt?: (x: number, z: number) => NetworkSurface
  /** The pole registry the nodes' `spec` ids are read from (`urban.poles`). Default the kit's `DEFAULT_POLES`. */
  readonly poles?: { get(id: string): { readonly def: PoleDef } }
  /** Modular pole/tower/signal/CCTV registry (`DEFAULT_MODULAR_SUPPORTS` fallback when omitted or missing an id). */
  readonly modularPoles?: ModularPoleRegistry
  /** Spans within this of the focus (`setFocus`) are tubes, the others lines. Default 90 m. */
  readonly nearDistance?: number
  readonly root?: THREE_NS.Object3D
}

/** A lit lamp of the network drawn through the host's light budget. */
export type NetworkLight = { readonly bulb: THREE_NS.Object3D; readonly lamp: NetworkLamp; readonly source: SourceHandle }

/** A distribution pole as drawn: its foot and turn, its spec and every piece fixed on it, in the world. */
export type PoleDrawing = {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly ry: number
  readonly spec: DistributionSpec
  readonly boxes: readonly WorldBox[]
  readonly cylinders: readonly WorldCylinder[]
  readonly lens?: WorldBox
}

export type DrawnNetworks = {
  readonly root: THREE_NS.Object3D
  /** Every light node with its lamp's state. */
  readonly lamps: readonly NetworkLamp[]
  readonly lights: readonly NetworkLight[]
  /** Each span's index ranges in its class's merged mesh and in the far lines (R8): what a torn span hides. */
  readonly spans: ReadonlyMap<string, SpanRange>
  /** Draw calls of the near level (tubes and instanced hardware) and of the far lines, as they stand. */
  drawCalls(): { readonly near: number; readonly far: number }
  /** Moves the near level of detail to around a point (the camera), at most one index upload per mesh when a span changes side. */
  setFocus(x: number, z: number): void
  /** Blinks the failing lamps (lens and light on their flicker group). */
  animate(t: number): void
  /** Cuts or gives back the power of street lights (`light` node ids, a `NetworkOutage.lights`): a cut lamp's lens goes dark and its light out. */
  setLampsPowered(ids: readonly string[], on: boolean): void
  /** Night falls or ends: the lamps light by their state or go out, the cut ones stay dark. */
  setNight(isNight: boolean): void
  /** Whether the lamp of a pole (or of a light node) is lit as things stand. */
  isLampLit(id: string): boolean
  /** A distribution pole's drawing, what its body of the world is made from; undefined for any other node. */
  poleDrawing(id: string): PoleDrawing | undefined
  /** Hides a modular node's instanced parts (e.g. while promoted to active physics/destruction). */
  hidePole(id: string): void
  /** Restores a previously hidden modular node's instanced parts. */
  restorePole(id: string): void
  /** Hides or restores a single span by id in both near tubes and far lines. */
  setSpanVisible(id: string, visible: boolean): void
  /** Switches a traffic signal node's aspect (`'red' | 'amber' | 'green' | 'off'`). */
  setSignalAspect(id: string, aspect: ModularSignalAspect): void
  /** Cuts or restores power to CCTV nodes. */
  setCctvPowered(ids: readonly string[], on: boolean): void
  dispose(): void
}

const isDistributionSpecResolver = (poles: NetworkDrawOptions['poles']): ((id: string) => boolean) => {
  return (id) => {
    try {
      const def = poles ? poles.get(id).def : DEFAULT_POLES.find((pole) => pole.id === id)
      return def !== undefined && slotsOfPole({ id, shape: 'distribution', spec: def.spec }) !== undefined
    } catch {
      return false
    }
  }
}

const specResolver = (poles: NetworkDrawOptions['poles']): ((id: string) => DistributionSpec) => {
  return (id) => {
    const def = poles ? poles.get(id).def : DEFAULT_POLES.find((pole) => pole.id === id)
    if (!def || !slotsOfPole({ id, shape: 'distribution', spec: def.spec })) throw new Error(`the pole "${id}" a network stands on has no slots (a distribution pole)`)
    return def.spec as DistributionSpec
  }
}

export type { ModularSupportSpec }

const DEFAULT_MODULAR_LIGHT_COLOR = 0xebdbb2
const DEFAULT_MODULAR_LIGHT_INTENSITY = 1.3
const DEFAULT_MODULAR_LIGHT_DISTANCE = 22

function isModularLightingSpec(spec: ModularSupportSpec): boolean {
  return (
    spec.category === 'lighting' ||
    spec.category === 'solar_lighting' ||
    spec.category === 'high_mast' ||
    spec.id.startsWith('luminaire_') ||
    spec.id.startsWith('solar_lamp_') ||
    spec.id.startsWith('high_mast_')
  )
}

function lightSpecOfModular(spec: ModularSupportSpec): LampLightSpec | undefined {
  if (spec.light) return spec.light
  if (!isModularLightingSpec(spec)) return undefined
  const lens = spec.parts.find(
    (part) => part.tag === 'lens_lit' || part.role === 'lens' || part.emissive === true,
  )
  return {
    color: lens?.color ?? DEFAULT_MODULAR_LIGHT_COLOR,
    intensity: DEFAULT_MODULAR_LIGHT_INTENSITY,
    distance: DEFAULT_MODULAR_LIGHT_DISTANCE,
    y: lens ? Math.max(0.5, lens.center[1] - 0.1) : Math.max(1, spec.height - 0.4),
    reach: lens?.center[0] ?? 0,
    z: lens?.center[2] ?? 0,
  }
}

/**
 * Draws the aerial networks of `game-urban/networks`: the distribution poles (masts instanced per spec, hardware and cylinders instanced), the
 * conductors merged per class with the sag the network was laid with, guys at the corner and end poles, the lamps lit by their state
 * (`networkLampsOf`) through the host's light budget. About ten draw calls near whatever the size of the district, one far.
 */
export function drawNetworks(THREE: Three, { networks, options, budget, physicalLights }: { readonly networks: UtilityNetworks; readonly options: NetworkDrawOptions; readonly budget?: LightBudget; readonly physicalLights?: boolean }): DrawnNetworks {
  const root = markKitOrigin(options.root ?? new THREE.Group(), { owner: 'game-urban-three', kind: 'networks' })
  const isDist = isDistributionSpecResolver(options.poles)
  const specOf = specResolver(options.poles)
  const index = indexOf(networks)
  const modular = drawModularNodes(THREE, {
    networks,
    ...(options.modularPoles ? { modularPoles: options.modularPoles } : {}),
    isNight: options.isNight ?? false,
    isDistributionSpec: isDist,
  })
  const legacyNetworks: UtilityNetworks =
    modular.nodes.size === 0
      ? networks
      : { ...networks, nodes: networks.nodes.filter((node) => !modular.nodes.has(node.id)) }
  const frames = new Map(poleFramesOf({ networks: legacyNetworks, index, specOf }).map((frame) => [frame.id, frame]))
  const guys = guysOf({ index, frames, ...(options.surfaceAt ? { surfaceAt: options.surfaceAt } : {}) })
  const wires = drawWires(THREE, {
    runs: wireRunsOf(
      { frames, index, ...(modular.nodes.size > 0 ? { modularNodes: modular.nodes } : {}) },
      networks.edges,
    ),
    guys,
  })
  const pieces = piecesOf({ frames, index, guys })
  const drawn = drawPieces(THREE, { masts: pieces.masts, boxes: pieces.boxes, cylinders: pieces.cylinders, specOf })
  const shares = options.lamps ?? ALL_LAMPS_WORK
  let isNight = options.isNight ?? false
  const lamps: NetworkLamp[] = []
  const lampById = new Map<string, NetworkLamp>()
  const lampByPole = new Map<string, NetworkLamp>()
  const byPole = lampByPole
  const lensMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const lenses = new THREE.InstancedMesh(new (shapeGeometries(THREE).BoxGeometry)(1, 1, 1), lensMaterial, Math.max(pieces.lenses.length, 1))
  lenses.name = 'network:lenses'
  lenses.count = pieces.lenses.length
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  const flickering: Array<{ index: number; lit: number; phase: number; lamp: string }> = []
  const cut = new Set<string>()
  const lensSlots = new Map<string, Array<{ readonly slot: number; readonly color: number }>>()
  const lensMatrices = pieces.lenses.map(({ box }, slot) => {
    const composed = new THREE.Matrix4().compose(new THREE.Vector3(box.x, box.y, box.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), box.ry), new THREE.Vector3(box.width, box.height, box.depth))
    lenses.setMatrixAt(slot, composed)
    return composed
  })
  const lights: NetworkLight[] = []
  const lightsByKey = new Map<string, NetworkLight[]>()
  const animators: Array<(t: number) => void> = []
  const intensities = new Map<string, number>()
  const indexLightKey = (key: string, entry: NetworkLight): void => {
    const list = lightsByKey.get(key)
    if (list) list.push(entry)
    else lightsByKey.set(key, [entry])
  }
  const isCut = (lamp: NetworkLamp): boolean => cut.has(lamp.id) || (lamp.pole !== '' && cut.has(lamp.pole))
  const addLamp = (lamp: NetworkLamp): void => {
    lamps.push(lamp)
    lampById.set(lamp.id, lamp)
    if (lamp.pole) lampByPole.set(lamp.pole, lamp)
    else if (lamp.id.startsWith('light:')) lampByPole.set(lamp.id.slice(6), lamp)
  }
  const dropLights = (): void => {
    for (const light of lights.splice(0)) {
      light.source.remove()
      // eslint-disable-next-line kit/no-bare-remove -- the bulb is an empty anchor of a leased light, it holds nothing on the GPU
      light.bulb.removeFromParent()
    }
    lightsByKey.clear()
    animators.length = 0
  }
  /** The lamps as they are at this hour: their state, the lens colours and the lights leased from the host's budget. */
  const lightLamps = (): void => {
    dropLights()
    lamps.length = 0
    lampById.clear()
    lampByPole.clear()
    lensSlots.clear()
    flickering.length = 0
    for (const lamp of networkLampsOf({ networks, shares, isNight })) addLamp(lamp)
    for (const [modId, modEntry] of modular.nodes) {
      if (lampByPole.has(modId) || lampById.has(modId) || lampById.has(`light:${modId}`)) continue
      if (!lightSpecOfModular(modEntry.spec)) continue
      const [x, , z] = modEntry.node.at
      const state = isNight ? lampStateOf({ seed: networks.seed, x, z, shares }) : { on: false, flicker: false }
      addLamp({ id: modId, pole: modId, at: modEntry.node.at, ...state, ...(state.flicker ? { flickerPhase: flickerPhaseOf(x, z) } : {}) })
    }
    pieces.lenses.forEach((lens, slot) => {
      const lamp = byPole.get(lens.pole)
      const spec = frames.get(lens.pole)!.spec
      const lit = lamp?.on === true && !isCut(lamp)
      lenses.setColorAt(slot, color.set(lit ? spec.lens.lit : spec.lens.unlit))
      if (lamp) lensSlots.set(lamp.id, [...(lensSlots.get(lamp.id) ?? []), { slot, color: lamp.on ? spec.lens.lit : spec.lens.unlit }])
      if (lamp) lensSlots.set(`${lamp.id}:unlit`, [{ slot, color: spec.lens.unlit }])
      if (lamp?.flicker && lamp.flickerPhase !== undefined) flickering.push({ index: slot, lit: spec.lens.lit, phase: flickerGroupPhase(flickerGroupOf(lamp.flickerPhase)), lamp: lamp.id })
    })
    if (lenses.instanceColor) lenses.instanceColor.needsUpdate = true
    for (const lamp of lamps) {
      const frame = frames.get(lamp.pole)
      const modEntry = frame
        ? undefined
        : (modular.nodes.get(lamp.pole) ??
          modular.nodes.get(lamp.id) ??
          (lamp.id.startsWith('light:') ? modular.nodes.get(lamp.id.slice(6)) : undefined))
      if (modEntry) modular.setNodeLit(modEntry.node.id, lamp.on && !isCut(lamp))
      if (!lamp.on || !budget) continue
      const light = frame ? frame.spec.light : (modEntry ? lightSpecOfModular(modEntry.spec) : undefined)
      if (!light) continue
      const bulb = new THREE.Object3D()
      if (frame) {
        bulb.position.set(...worldOf(frame, [light.reach ?? frame.spec.lamp.reach, light.y, light.z ?? 0]))
      } else if (modEntry) {
        bulb.position.set(...worldAnchorOf(modEntry.node, [light.reach ?? 0, light.y, light.z ?? 0]))
      }
      root.add(bulb)
      const intensity = physicalLights ? physicalIntensityOf({ intensity: light.intensity, distance: light.distance, decay: 2, y: light.y }) : light.intensity
      const source = budget.addSource({ owner: 'urban.light', priority: LIGHT_PRIORITY.street, color: light.color, intensity: isCut(lamp) ? 0 : intensity, distance: light.distance, decay: 2, position: [0, 0, 0], follow: bulb })
      const networkLight: NetworkLight = { bulb, lamp, source }
      lights.push(networkLight)
      indexLightKey(lamp.id, networkLight)
      if (modEntry) indexLightKey(modEntry.node.id, networkLight)
      else if (lamp.pole) indexLightKey(lamp.pole, networkLight)
      intensities.set(lamp.id, intensity)
      if (lamp.flicker && lamp.flickerPhase !== undefined) {
        const phase = flickerGroupPhase(flickerGroupOf(lamp.flickerPhase))
        animators.push((t) => source.update({ intensity: cut.has(lamp.id) ? 0 : intensity * flickerLevel(t, phase) }))
      }
    }
  }
  lightLamps()
  const setPoleVisible = (id: string, visible: boolean): void => {
    drawn.setPoleVisible(id, visible)
    pieces.lenses.forEach((lens, slot) => {
      if (lens.pole !== id) return
      lenses.setMatrixAt(slot, visible ? lensMatrices[slot]! : matrix.makeScale(0, 0, 0))
      lenses.instanceMatrix.needsUpdate = true
    })
  }
  root.add(...drawn.meshes, ...modular.meshes, ...wires.near, wires.far, lenses)
  const nearDistance = options.nearDistance ?? NEAR_DISTANCE
  return {
    root,
    lamps,
    lights,
    spans: wires.spans,
    drawCalls: () => ({ near: [...drawn.meshes, ...modular.meshes, ...wires.near, lenses].filter((mesh) => mesh.visible && (!(mesh instanceof THREE.InstancedMesh) || mesh.count > 0)).length, far: wires.far.visible ? 1 : 0 }),
    setFocus: (x, z) => wires.setFocus(x, z, nearDistance),
    animate(t) {
      for (const step of animators) step(t)
      if (flickering.length === 0) return
      for (const item of flickering) if (!cut.has(item.lamp)) lenses.setColorAt(item.index, color.set(item.lit).multiplyScalar(flickerLevel(t, item.phase)))
      lenses.instanceColor!.needsUpdate = true
    },
    setLampsPowered(ids, on) {
      for (const id of ids) {
        const lamp = lampById.get(id) ?? lampByPole.get(id) ?? (id.startsWith('light:') ? lampByPole.get(id.slice(6)) : undefined)
        if (on) {
          cut.delete(id)
          if (lamp) {
            cut.delete(lamp.id)
            if (lamp.pole) cut.delete(lamp.pole)
          }
        } else {
          cut.add(id)
          if (lamp) {
            cut.add(lamp.id)
            if (lamp.pole) cut.add(lamp.pole)
          }
        }
        const slotKey = lamp ? lamp.id : id
        const slots = on ? lensSlots.get(slotKey) : lensSlots.get(`${slotKey}:unlit`)
        for (const { slot, color: lens } of slots ?? []) lenses.setColorAt(slot, color.set(lens))
        const effectiveOn = lamp ? on && lamp.on : on
        const modId = modular.nodes.has(id)
          ? id
          : lamp && modular.nodes.has(lamp.pole)
            ? lamp.pole
            : id.startsWith('light:') && modular.nodes.has(id.slice(6))
              ? id.slice(6)
              : undefined
        if (modId) modular.setNodeLit(modId, effectiveOn)
        const matched = lightsByKey.get(id) ?? (lamp ? lightsByKey.get(lamp.id) : undefined)
        if (matched) {
          for (const entry of matched) {
            entry.source.update({ intensity: on ? (intensities.get(entry.lamp.id) ?? 0) : 0 })
          }
        }
      }
      if (lenses.instanceColor) lenses.instanceColor.needsUpdate = true
    },
    setNight(next) {
      if (next === isNight) return
      isNight = next
      lightLamps()
    },
    isLampLit(id) {
      const lamp = lampByPole.get(id) ?? lampById.get(id)
      return lamp !== undefined && lamp.on && !isCut(lamp)
    },
    poleDrawing(id) {
      const frame = frames.get(id)
      if (!frame) return undefined
      const lens = pieces.lenses.find((entry) => entry.pole === id)?.box
      return { x: frame.x, y: frame.y, z: frame.z, ry: frame.ry, spec: frame.spec, boxes: pieces.boxes.filter((box) => box.pole === id), cylinders: pieces.cylinders.filter((cylinder) => cylinder.pole === id), ...(lens ? { lens } : {}) }
    },
    hidePole(id) {
      modular.hideNode(id)
      setPoleVisible(id, false)
    },
    restorePole(id) {
      modular.restoreNode(id)
      setPoleVisible(id, true)
    },
    setSpanVisible: (id, visible) => wires.setSpanVisible(id, visible),
    setSignalAspect: (id, aspect) => modular.setSignalAspect(id, aspect),
    setCctvPowered(ids, on) {
      for (const id of ids) modular.setNodeLit(id, on)
    },
    dispose() {
      dropLights()
      root.parent?.remove(root)
      wires.dispose()
      drawn.dispose()
      modular.dispose()
      lenses.dispose()
      lenses.geometry.dispose()
      lensMaterial.dispose()
    },
  }
}
