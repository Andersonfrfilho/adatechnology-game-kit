import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-destruction'
import type { LumpCast } from '@adatechnology/game-contracts'

import { hashString } from './math'
import { lumpFaces, lumpTriangles } from './rebar-lump'

/** A bar of a cage, in world space. */
export interface RebarBar {
  readonly center: Vec3
  readonly rotation: [number, number, number, number]
  readonly length: number
}

/**
 * A lump of concrete a bar still grips (`expose` lumps), in world space: its middle, its size in its own axes and its turn; `block` the block of the part it is known by
 * and `bar` the piece of bar it grips (world space), which its broken faces are drawn round (`lumpFaces`).
 */
export interface RebarLump {
  readonly center: Vec3
  readonly size: Vec3
  readonly rotation: readonly [number, number, number, number]
  readonly block?: number
  readonly bar?: readonly [Vec3, Vec3]
  /** The faces of the lump that are the member's own, as cast (`LumpCast`, the lump's frame): the rest of it is cracks. */
  readonly cast?: LumpCast
  /**
   * The broken solid of the lump as triangles (flat positions, metres, in its own frame round `center`), given back by `takeLumps`: the lump that comes down with its
   * cage is drawn with the faces it had on the bar, never built again another way (CLAUDE.md §17).
   */
  readonly solid?: readonly number[]
}

/** How the lumps of a part are drawn: the part's concrete (`material`) and the largest grain of its aggregate (`MaterialDef.aggregate`), metres, that roughens their faces. */
export interface LumpLook {
  readonly material: THREE_NS.Material
  readonly grain: number
}

/** The lumps of one cage: one mesh of their broken solids, and where each lump's frame is in the mesh (to give them back where they are, `takeLumps`). */
interface HeldLumps {
  readonly mesh: THREE_NS.Mesh
  readonly frames: ReadonlyArray<{ readonly matrix: THREE_NS.Matrix4; readonly size: Vec3; readonly solid: readonly number[] }>
}

/**
 * Bare rebar of reinforced parts: one instanced cylinder mesh per part, replaced whenever the part exposes more (or less) of its cage, and one mesh of the lumps of
 * concrete its bars still grip, each a broken piece round its bar (`lumpFaces`), which goes where the cage goes.
 */
export class RebarCages {
  private readonly cages = new Map<string, THREE_NS.InstancedMesh>()
  private readonly lumps = new Map<string, HeldLumps>()
  private readonly geometry: THREE_NS.CylinderGeometry
  private readonly material: THREE_NS.MeshStandardMaterial
  private readonly up: THREE_NS.Vector3
  private readonly dir: THREE_NS.Vector3
  private readonly mid: THREE_NS.Vector3
  private readonly q: THREE_NS.Quaternion
  private readonly scale: THREE_NS.Vector3
  private readonly m: THREE_NS.Matrix4

  constructor(
    private readonly THREE: typeof THREE_NS,
    private readonly scene: THREE_NS.Scene,
    private readonly radius = 0.004,
  ) {
    this.geometry = new THREE.CylinderGeometry(radius, radius, 1, 6)
    this.material = new THREE.MeshStandardMaterial({ color: 0x74665c, roughness: 0.55, metalness: 0.6 })
    this.up = new THREE.Vector3(0, 1, 0)
    this.dir = new THREE.Vector3()
    this.mid = new THREE.Vector3()
    this.q = new THREE.Quaternion()
    this.scale = new THREE.Vector3()
    this.m = new THREE.Matrix4()
  }

  /** Bars drawn now, over every part. */
  get count(): number {
    let n = 0
    for (const mesh of this.cages.values()) n += mesh.count
    return n
  }

  /** Meshes of the live cages (tests and picking). */
  meshes(): THREE_NS.InstancedMesh[] {
    return [...this.cages.values()]
  }

  /**
   * Draw `bars` (world space) as the cage of `key`; an empty list removes it. The cage is a child of `holder` (the drawing of the part's object, the scene
   * by default), so it goes where the part goes: a beam that comes down takes its bare bars with it.
   */
  // `lumps` (with the `look` of the part's concrete): the blocks its bars still grip, drawn with them
  set(key: string, bars: ReadonlyArray<readonly [Vec3, Vec3]>, holder?: THREE_NS.Object3D, lumps: readonly RebarLump[] = [], look?: LumpLook): void {
    this.remove(key)
    if (bars.length === 0) return
    const parent = holder ?? this.scene
    parent.updateWorldMatrix(true, false)
    const toParent = new this.THREE.Matrix4().copy(parent.matrixWorld).invert()
    const mesh = new this.THREE.InstancedMesh(this.geometry, this.material, bars.length)
    bars.forEach(([a, b], i) => {
      this.dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      const length = this.dir.length()
      this.mid.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
      this.q.setFromUnitVectors(this.up, length > 1e-9 ? this.dir.divideScalar(length) : this.up)
      this.m.compose(this.mid, this.q, this.scale.set(1, Math.max(length, 1e-4), 1)).premultiply(toParent)
      mesh.setMatrixAt(i, this.m)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.castShadow = true
    mesh.name = 'rebar-cage'
    parent.add(mesh)
    this.cages.set(key, mesh)
    if (lumps.length === 0 || !look) return
    // the part the lumps are of (`object|part`): a lump keeps its faces when its part goes over to an object of its own
    const part = key.slice(key.indexOf('|') + 1)
    const positions: number[] = []
    const frames: Array<{ matrix: THREE_NS.Matrix4; size: Vec3; solid: number[] }> = []
    const p = new this.THREE.Vector3()
    lumps.forEach((lump, i) => {
      this.mid.set(lump.center[0], lump.center[1], lump.center[2])
      this.q.set(lump.rotation[0], lump.rotation[1], lump.rotation[2], lump.rotation[3])
      const frame = new this.THREE.Matrix4().compose(this.mid, this.q, this.scale.set(1, 1, 1))
      const toLump = frame.clone().invert()
      const bar = lump.bar?.map((end) => p.set(end[0], end[1], end[2]).applyMatrix4(toLump).toArray() as Vec3) as [Vec3, Vec3] | undefined
      const solid = lumpTriangles(lumpFaces(lump.size, bar, this.radius, hashString(`${part}|lump|${lump.block ?? i}`), look.grain, lump.cast))
      frame.premultiply(toParent)
      for (let v = 0; v < solid.length; v += 3) positions.push(...p.set(solid[v]!, solid[v + 1]!, solid[v + 2]!).applyMatrix4(frame).toArray())
      frames.push({ matrix: frame, size: [...lump.size], solid })
    })
    const geometry = new this.THREE.BufferGeometry()
    geometry.setAttribute('position', new this.THREE.Float32BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    const held = new this.THREE.Mesh(geometry, look.material)
    held.castShadow = true
    held.name = 'rebar-lumps'
    parent.add(held)
    this.lumps.set(key, { mesh: held, frames })
  }

  /** The cage of `from` now belongs to `to` (a part that left its object for one of its own) and hangs from `holder`, where it is in the world now. */
  move(from: string, to: string, holder: THREE_NS.Object3D): void {
    const mesh = this.cages.get(from)
    if (!mesh) return
    const held = this.lumps.get(from)
    this.cages.delete(from)
    this.lumps.delete(from)
    this.remove(to)
    holder.attach(mesh)
    this.cages.set(to, mesh)
    if (!held) return
    holder.attach(held.mesh)
    this.lumps.set(to, held)
  }

  /** Takes the cage of `key` away and gives its bars, where they are in the world now: centre, turn (the bar along its y) and length. */
  take(key: string): RebarBar[] {
    const mesh = this.cages.get(key)
    if (!mesh) return []
    mesh.updateWorldMatrix(true, false)
    const bars: RebarBar[] = []
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, this.m)
      this.m.premultiply(mesh.matrixWorld).decompose(this.mid, this.q, this.scale)
      bars.push({ center: [this.mid.x, this.mid.y, this.mid.z], rotation: [this.q.x, this.q.y, this.q.z, this.q.w], length: this.scale.y })
    }
    this.remove(key)
    return bars
  }

  /** Takes the lumps on the cage of `key` away (with `take`, before it) and gives them where they are in the world now: centre, turn and size, and the solid each was drawn with. */
  takeLumps(key: string): RebarLump[] {
    const held = this.lumps.get(key)
    if (!held) return []
    held.mesh.updateWorldMatrix(true, false)
    const out: RebarLump[] = held.frames.map(({ matrix, size, solid }) => {
      this.m.copy(matrix).premultiply(held.mesh.matrixWorld).decompose(this.mid, this.q, this.scale)
      const scale: Vec3 = [this.scale.x, this.scale.y, this.scale.z]
      return {
        center: [this.mid.x, this.mid.y, this.mid.z], rotation: [this.q.x, this.q.y, this.q.z, this.q.w], size: [size[0] * scale[0], size[1] * scale[1], size[2] * scale[2]],
        solid: solid.map((x, n) => x * scale[n % 3]!),
      }
    })
    this.dropLumps(key)
    return out
  }

  /** Meshes of the lumps of concrete drawn on the cages (tests). */
  lumpMeshes(): THREE_NS.Mesh[] {
    return [...this.lumps.values()].map((held) => held.mesh)
  }

  /**
   * The lumps of `key` leave the scene for good (CLAUDE.md §8). `dispose()` of their geometry and not `discardObject3D`: the only resource of their own is the geometry of
   * their solids; the material is the part's concrete from the fragments' cache (`FragmentSystem.materialFor`), which the cache keeps for the next lump or fragment.
   */
  private dropLumps(key: string): void {
    const held = this.lumps.get(key)
    if (!held) return
    held.mesh.removeFromParent()
    held.mesh.geometry.dispose()
    this.lumps.delete(key)
  }

  /** Radius of the bars drawn, metres. */
  get barRadius(): number {
    return this.radius
  }

  remove(key: string): void {
    this.dropLumps(key)
    const mesh = this.cages.get(key)
    if (!mesh) return
    mesh.removeFromParent()
    mesh.dispose()
    this.cages.delete(key)
  }

  /** Remove the cages of every part of `object` (keys are `object|part`). */
  removeObject(object: string): void {
    for (const key of [...this.cages.keys()]) if (key.startsWith(`${object}|`)) this.remove(key)
  }

  clear(): void {
    for (const key of [...this.cages.keys()]) this.remove(key)
  }

  dispose(): void {
    this.clear()
    this.geometry.dispose()
    this.material.dispose()
  }
}
