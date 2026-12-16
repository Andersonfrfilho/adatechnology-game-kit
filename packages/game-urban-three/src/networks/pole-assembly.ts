import type * as THREE_NS from 'three'

import { markKitOrigin } from '@adatechnology/game-contracts'
import type { PoleAssemblySpec } from '@adatechnology/game-contracts'
import { shapeGeometries } from '@adatechnology/game-shapes-three'
import { castInStretches, isCastTube, toPoleAssemblySpec } from '@adatechnology/game-urban'

import { mastTubeGeometry, mastTubeSolids } from './mast-tube'
import type { ModularPrimitive, ModularSupportSpec } from '@adatechnology/game-urban'

type Three = typeof THREE_NS

export type SignalAspect = 'red' | 'amber' | 'green'

export type BuildModularPoleOptions = {
  readonly poleId?: string
  readonly x?: number
  readonly y?: number
  readonly z?: number
  readonly ry?: number
  readonly lit?: boolean
  readonly signalAspect?: SignalAspect
}

export type BuiltModularPole = {
  readonly root: THREE_NS.Group
  readonly assembly: PoleAssemblySpec
  readonly meshes: ReadonlyMap<string, THREE_NS.Mesh>
  readonly lenses: ReadonlyMap<string, THREE_NS.Mesh>
  /** Lights or darkens the lamp's lens. */
  setLit(on: boolean): void
  dispose(): void
}

const UNLIT_LENS_COLOR = 0x2a2d32
const SIGNAL_TAGS: Readonly<Record<SignalAspect, string>> = {
  red: 'signal_red',
  amber: 'signal_amber',
  green: 'signal_green',
}

function geometryOf(T: ReturnType<typeof shapeGeometries>, part: ModularPrimitive): THREE_NS.BufferGeometry {
  if (part.kind === 'box') {
    const [w, h, d] = part.size ?? [0.1, 0.1, 0.1]
    return new T.BoxGeometry(w, h, d)
  }
  const rt = part.radiusTop ?? 0.05
  const rb = part.radiusBottom ?? 0.05
  const h = part.height ?? 0.1
  const segs = part.segments ?? 10
  if (part.kind === 'cone') return new T.ConeGeometry(rb, h, segs)
  // a spun concrete pole is a tube, its bore open: drawn so, and collided by its wall (`solidFor`)
  if (isCastTube(part)) return mastTubeGeometry(T, { radiusTop: rt, radiusBottom: rb, height: h, segments: segs, wall: part.thickness! })
  return new T.CylinderGeometry(rt, rb, h, segs)
}

function solidFor(part: ModularPrimitive) {
  if (part.kind === 'box') {
    const [w, h, d] = part.size ?? [0.1, 0.1, 0.1]
    return [{ center: [0, 0, 0] as const, half: [w / 2, h / 2, d / 2] as const }]
  }
  if (isCastTube(part)) {
    return mastTubeSolids({ radiusTop: part.radiusTop ?? 0.05, radiusBottom: part.radiusBottom ?? 0.05, height: part.height ?? 0.1, segments: part.segments ?? 10, wall: part.thickness! })
  }
  const r = Math.max(part.radiusTop ?? 0.05, part.radiusBottom ?? 0.05)
  const h = part.height ?? 0.1
  return [{ center: [0, 0, 0] as const, half: [r, h / 2, r] as const, kind: 'cylinder' as const }]
}

function isPartLit(part: ModularPrimitive, lit: boolean, aspect: SignalAspect): boolean {
  if (!lit) return false
  if (part.tag === 'signal_red' || part.tag === 'signal_amber' || part.tag === 'signal_green') {
    return part.tag === SIGNAL_TAGS[aspect]
  }
  return part.emissive === true || part.tag === 'lens_lit'
}

/**
 * Single canonical constructor (§17) for any `ModularSupportSpec`: produces the `THREE.Group` with `markKitOrigin`,
 * exact `userData.solids` (§12), `userData.destructionPart` / `destructionMaterial`, and the matching `PoleAssemblySpec`.
 */
export function buildModularPoleObject(THREE: Three, spec: ModularSupportSpec, options: BuildModularPoleOptions = {}): BuiltModularPole {
  const T = shapeGeometries(THREE)
  const poleId = options.poleId ?? spec.id
  const lit = options.lit ?? true
  const aspect = options.signalAspect ?? 'green'
  const assembly = toPoleAssemblySpec(spec, poleId)
  const root = markKitOrigin(new THREE.Group(), { owner: 'game-urban-three', kind: 'modular-pole', id: spec.id })
  root.name = `pole:${poleId}`
  root.position.set(options.x ?? 0, options.y ?? 0, options.z ?? 0)
  root.rotation.y = options.ry ?? 0

  const meshes = new Map<string, THREE_NS.Mesh>()
  const lamps: Array<{ readonly mesh: THREE_NS.Mesh; readonly on: THREE_NS.Material; readonly off: THREE_NS.Material }> = []
  const lenses = new Map<string, THREE_NS.Mesh>()
  const owned: Array<{ dispose(): void }> = []

  // drawn as it is cast: a concrete mast in its stretches, each one the mesh of its part of the world (`castInStretches`)
  for (const part of castInStretches(spec.parts)) {
    const geometry = geometryOf(T, part)
    const activeLens = isPartLit(part, lit, aspect)
    const isSignalOrLens = part.role === 'lens' || part.tag === 'lens_lit' || part.tag?.startsWith('signal_')
    const material = activeLens
      ? new THREE.MeshBasicMaterial({ color: part.color })
      : new THREE.MeshStandardMaterial({
          color: isSignalOrLens ? UNLIT_LENS_COLOR : part.color,
          roughness: part.material === 'steel' || part.material === 'aluminium' ? 0.45 : 0.85,
          metalness: part.material === 'steel' || part.material === 'aluminium' || part.material === 'copper' ? 0.55 : 0.05,
        })
    owned.push(geometry, material)

    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = part.id
    mesh.position.set(part.center[0], part.center[1], part.center[2])
    if (part.rotation) mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2])
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.userData.destructionPart = part.id
    mesh.userData.destructionMaterial = part.material
    mesh.userData.solids = solidFor(part)
    root.add(mesh)
    meshes.set(part.id, mesh)
    if (isSignalOrLens) lenses.set(part.id, mesh)
    if (part.emissive === true || part.tag === 'lens_lit') {
      const other = activeLens ? new THREE.MeshStandardMaterial({ color: UNLIT_LENS_COLOR, roughness: 0.85 }) : new THREE.MeshBasicMaterial({ color: part.color })
      owned.push(other)
      lamps.push(activeLens ? { mesh, on: material, off: other } : { mesh, on: other, off: material })
    }
  }

  root.userData.poleAssemblySpec = assembly

  return {
    root,
    assembly,
    meshes,
    lenses,
    setLit(on) {
      for (const entry of lamps) entry.mesh.material = on ? entry.on : entry.off
    },
    dispose() {
      root.parent?.remove(root)
      for (const item of owned.splice(0)) item.dispose()
    },
  }
}
