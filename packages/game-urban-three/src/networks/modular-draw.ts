import type * as THREE_NS from 'three'

import { shapeGeometries } from '@adatechnology/game-shapes-three'
import { DEFAULT_MODULAR_SUPPORTS, DEFAULT_POLES, isCastTube } from '@adatechnology/game-urban'
import type { ModularPrimitive, ModularSupportSpec } from '@adatechnology/game-urban'
import { slotsOfPole } from '@adatechnology/game-urban/networks'
import type { NetworkNode, NetworkNodeKind, UtilityNetworks } from '@adatechnology/game-urban/networks'

import type { Vec3 } from './catenary'
import { mastTubeGeometry } from './mast-tube'

type Three = typeof THREE_NS
type MaterialClass = 'lit' | 'standard'

export type ModularSignalAspect = 'red' | 'amber' | 'green' | 'off'

export type ModularPoleRegistry = { get(id: string): ModularSupportSpec }

export type ModularDrawOptions = {
  readonly networks: UtilityNetworks
  readonly modularPoles?: ModularPoleRegistry
  readonly isNight?: boolean
  readonly isDistributionSpec?: (specId: string) => boolean
}

export type ModularNodeSlot = {
  readonly mesh: THREE_NS.InstancedMesh
  readonly index: number
  readonly baseMatrix: THREE_NS.Matrix4
  readonly baseColor: number
}

export type ModularLensSlot = {
  readonly mesh: THREE_NS.InstancedMesh
  readonly index: number
  readonly partTag: string | undefined
  readonly litColor: number
}

export type ModularNodeEntry = {
  readonly node: NetworkNode
  readonly spec: ModularSupportSpec
}

export type DrawnModularNodes = {
  readonly meshes: readonly THREE_NS.InstancedMesh[]
  readonly nodes: ReadonlyMap<string, ModularNodeEntry>
  readonly nodeSlots: ReadonlyMap<string, readonly ModularNodeSlot[]>
  readonly lensSlots: ReadonlyMap<string, readonly ModularLensSlot[]>
  hideNode(nodeId: string): void
  restoreNode(nodeId: string): void
  setNodeLit(nodeId: string, lit: boolean): void
  setSignalAspect(nodeId: string, aspect: ModularSignalAspect): void
  dispose(): void
}

const MODULAR_NODE_KINDS: ReadonlySet<NetworkNodeKind> = new Set([
  'pole',
  'riser_pole',
  'transmission_tower',
  'rail_mast',
  'signal',
  'cctv',
])

const DEFAULT_MODULAR_MAP = new Map<string, ModularSupportSpec>(
  DEFAULT_MODULAR_SUPPORTS.map((spec) => [spec.id, spec]),
)

const UNLIT_LENS_COLOR = 0x2a2d32
const UNLIT_CCTV_COLOR = 0x0d0f12

const SIGNAL_TAGS: Readonly<Record<Exclude<ModularSignalAspect, 'off'>, string>> = {
  red: 'signal_red',
  amber: 'signal_amber',
  green: 'signal_green',
}

/** Transforms a local point on a modular pole/tower (`+x` road, `+y` up, `+z` line) into world space. */
export function worldAnchorOf(
  node: Pick<NetworkNode, 'at' | 'yaw'>,
  localPoint: readonly [number, number, number],
): Vec3 {
  const ry = node.yaw ?? 0
  const cos = Math.cos(ry)
  const sin = Math.sin(ry)
  return [
    node.at[0] + localPoint[0] * cos + localPoint[2] * sin,
    node.at[1] + localPoint[1],
    node.at[2] - localPoint[0] * sin + localPoint[2] * cos,
  ]
}

function defaultIsDistributionSpec(specId: string): boolean {
  const def = DEFAULT_POLES.find((pole) => pole.id === specId)
  return def !== undefined && slotsOfPole({ id: specId, shape: 'distribution', spec: def.spec }) !== undefined
}

function resolveModularSpec(
  specId: string,
  modularPoles?: ModularPoleRegistry,
): ModularSupportSpec | undefined {
  if (modularPoles) {
    try {
      const found = modularPoles.get(specId)
      if (found) return found
    } catch {
      // Fall back to default catalog when custom registry does not contain specId.
    }
  }
  return DEFAULT_MODULAR_MAP.get(specId)
}

function shapeKeyOf(part: ModularPrimitive): string {
  if (part.kind === 'box') {
    const [w, h, d] = part.size ?? [0.1, 0.1, 0.1]
    return `box:${w}:${h}:${d}`
  }
  const rt = part.radiusTop ?? 0.05
  const rb = part.radiusBottom ?? 0.05
  const h = part.height ?? 0.1
  const segs = part.segments ?? 10
  if (part.kind === 'cone') return `cone:${rb}:${h}:${segs}`
  if (isCastTube(part)) return `tube:${rt}:${rb}:${h}:${segs}:${part.thickness}`
  return `cyl:${rt}:${rb}:${h}:${segs}`
}

function geometryForPart(
  T: ReturnType<typeof shapeGeometries>,
  part: ModularPrimitive,
): THREE_NS.BufferGeometry {
  if (part.kind === 'box') {
    const [w, h, d] = part.size ?? [0.1, 0.1, 0.1]
    return new T.BoxGeometry(w, h, d)
  }
  const rt = part.radiusTop ?? 0.05
  const rb = part.radiusBottom ?? 0.05
  const h = part.height ?? 0.1
  const segs = part.segments ?? 10
  if (part.kind === 'cone') return new T.ConeGeometry(rb, h, segs)
  if (isCastTube(part)) return mastTubeGeometry(T, { radiusTop: rt, radiusBottom: rb, height: h, segments: segs, wall: part.thickness! })
  return new T.CylinderGeometry(rt, rb, h, segs)
}

function isSignalPartTag(tag: string | undefined): boolean {
  return tag === 'signal_red' || tag === 'signal_amber' || tag === 'signal_green'
}

function isLitMaterialPart(part: ModularPrimitive): boolean {
  return part.emissive === true || part.role === 'lens' || part.tag === 'lens_lit' || isSignalPartTag(part.tag)
}

function isTrackableLens(part: ModularPrimitive): boolean {
  return isLitMaterialPart(part) || part.tag === 'cctv_lens'
}

function initialPartColor(part: ModularPrimitive, isNight: boolean): number {
  if (isSignalPartTag(part.tag)) return part.tag === 'signal_green' ? part.color : UNLIT_LENS_COLOR
  if (isLitMaterialPart(part)) return isNight ? part.color : UNLIT_LENS_COLOR
  return part.color
}

type PendingItem = {
  readonly nodeId: string
  readonly part: ModularPrimitive
  readonly matrix: THREE_NS.Matrix4
  readonly color: number
}

type PendingGroup = {
  readonly shapeKey: string
  readonly materialClass: MaterialClass
  readonly samplePart: ModularPrimitive
  readonly items: PendingItem[]
}

/**
 * Draws all modular poles, transmission towers, rail catenary masts/portals, signals and CCTV poles via instanced meshes
 * grouped by primitive shape key and material class (`network:modular:*`), matching `buildModularPoleObject` 1:1.
 */
export function drawModularNodes(THREE: Three, options: ModularDrawOptions): DrawnModularNodes {
  const T = shapeGeometries(THREE)
  const isNight = options.isNight ?? false
  const isDist = options.isDistributionSpec ?? defaultIsDistributionSpec

  const nodes = new Map<string, ModularNodeEntry>()
  const groups = new Map<string, PendingGroup>()

  const up = new THREE.Vector3(0, 1, 0)
  const unitScale = new THREE.Vector3(1, 1, 1)
  const zeroScale = new THREE.Vector3(0, 0, 0)
  const tmpPos = new THREE.Vector3()
  const tmpQuat = new THREE.Quaternion()
  const tmpScale = new THREE.Vector3()
  const tmpEuler = new THREE.Euler()
  const nodeMatrix = new THREE.Matrix4()
  const localMatrix = new THREE.Matrix4()
  const hiddenMatrix = new THREE.Matrix4()
  const tmpColor = new THREE.Color()

  for (const node of options.networks.nodes) {
    if (!MODULAR_NODE_KINDS.has(node.kind)) continue
    const specId =
      node.spec ?? (node.kind === 'pole' ? 'concrete_distribution' : node.kind === 'riser_pole' ? 'riser_pole' : undefined)
    if (!specId) continue
    if (node.kind === 'pole' && isDist(specId)) continue

    const spec = resolveModularSpec(specId, options.modularPoles)
    if (!spec) continue
    nodes.set(node.id, { node, spec })

    nodeMatrix.compose(
      tmpPos.set(node.at[0], node.at[1], node.at[2]),
      tmpQuat.setFromAxisAngle(up, node.yaw ?? 0),
      unitScale,
    )

    for (const part of spec.parts) {
      const rx = part.rotation?.[0] ?? 0
      const ry = part.rotation?.[1] ?? 0
      const rz = part.rotation?.[2] ?? 0
      localMatrix.compose(
        tmpPos.set(part.center[0], part.center[1], part.center[2]),
        tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz)),
        unitScale,
      )
      const worldMatrix = new THREE.Matrix4().multiplyMatrices(nodeMatrix, localMatrix)
      const shapeKey = shapeKeyOf(part)
      const materialClass: MaterialClass = isLitMaterialPart(part) ? 'lit' : 'standard'
      const groupKey = `${shapeKey}:${materialClass}`
      let group = groups.get(groupKey)
      if (!group) {
        group = { shapeKey, materialClass, samplePart: part, items: [] }
        groups.set(groupKey, group)
      }
      group.items.push({
        nodeId: node.id,
        part,
        matrix: worldMatrix,
        color: initialPartColor(part, isNight),
      })
    }
  }

  const owned: Array<{ dispose(): void }> = []
  const meshes: THREE_NS.InstancedMesh[] = []
  const nodeSlots = new Map<string, ModularNodeSlot[]>()
  const lensSlots = new Map<string, ModularLensSlot[]>()

  for (const [groupKey, group] of groups) {
    const geometry = geometryForPart(T, group.samplePart)
    const material =
      group.materialClass === 'lit'
        ? new THREE.MeshBasicMaterial({ color: 0xffffff })
        : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.2 })
    owned.push(geometry, material)

    const mesh = new THREE.InstancedMesh(geometry, material, group.items.length)
    mesh.name = `network:modular:${groupKey}`
    mesh.castShadow = group.materialClass === 'standard'
    mesh.receiveShadow = group.materialClass === 'standard'

    for (let index = 0; index < group.items.length; index++) {
      const item = group.items[index]!
      mesh.setMatrixAt(index, item.matrix)
      mesh.setColorAt(index, tmpColor.setHex(item.color))

      const slots = nodeSlots.get(item.nodeId) ?? []
      slots.push({ mesh, index, baseMatrix: item.matrix, baseColor: item.color })
      nodeSlots.set(item.nodeId, slots)

      if (isTrackableLens(item.part)) {
        const lenses = lensSlots.get(item.nodeId) ?? []
        lenses.push({
          mesh,
          index,
          partTag: item.part.tag ?? (item.part.role === 'lens' || item.part.emissive ? 'lens_lit' : undefined),
          litColor: item.part.color,
        })
        lensSlots.set(item.nodeId, lenses)
      }
    }

    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    meshes.push(mesh)
  }

  return {
    meshes,
    nodes,
    nodeSlots,
    lensSlots,
    hideNode(nodeId) {
      const slots = nodeSlots.get(nodeId)
      if (!slots) return
      const dirty = new Set<THREE_NS.InstancedMesh>()
      for (const slot of slots) {
        slot.baseMatrix.decompose(tmpPos, tmpQuat, tmpScale)
        hiddenMatrix.compose(tmpPos, tmpQuat, zeroScale)
        slot.mesh.setMatrixAt(slot.index, hiddenMatrix)
        dirty.add(slot.mesh)
      }
      for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true
    },
    restoreNode(nodeId) {
      const slots = nodeSlots.get(nodeId)
      if (!slots) return
      const dirty = new Set<THREE_NS.InstancedMesh>()
      for (const slot of slots) {
        slot.mesh.setMatrixAt(slot.index, slot.baseMatrix)
        dirty.add(slot.mesh)
      }
      for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true
    },
    setNodeLit(nodeId, lit) {
      const slots = lensSlots.get(nodeId)
      if (!slots) return
      const dirty = new Set<THREE_NS.InstancedMesh>()
      for (const slot of slots) {
        if (slot.partTag === 'cctv_lens') {
          slot.mesh.setColorAt(slot.index, tmpColor.setHex(lit ? slot.litColor : UNLIT_CCTV_COLOR))
        } else if (isSignalPartTag(slot.partTag)) {
          const active = lit && slot.partTag === SIGNAL_TAGS.green
          slot.mesh.setColorAt(slot.index, tmpColor.setHex(active ? slot.litColor : UNLIT_LENS_COLOR))
        } else {
          slot.mesh.setColorAt(slot.index, tmpColor.setHex(lit ? slot.litColor : UNLIT_LENS_COLOR))
        }
        dirty.add(slot.mesh)
      }
      for (const mesh of dirty) {
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
    setSignalAspect(nodeId, aspect) {
      const slots = lensSlots.get(nodeId)
      if (!slots) return
      const activeTag = aspect === 'off' ? undefined : SIGNAL_TAGS[aspect]
      const dirty = new Set<THREE_NS.InstancedMesh>()
      for (const slot of slots) {
        if (!isSignalPartTag(slot.partTag)) continue
        const on = activeTag !== undefined && slot.partTag === activeTag
        slot.mesh.setColorAt(slot.index, tmpColor.setHex(on ? slot.litColor : UNLIT_LENS_COLOR))
        dirty.add(slot.mesh)
      }
      for (const mesh of dirty) {
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose()
      for (const item of owned.splice(0)) item.dispose()
    },
  }
}
