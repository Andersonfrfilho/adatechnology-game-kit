import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-destruction'

/** A bar of a cage, in world space. */
export interface RebarBar {
  readonly center: Vec3
  readonly rotation: [number, number, number, number]
  readonly length: number
}

/** A lump of concrete a bar still grips (`expose` lumps), in world space: its middle, its size in its own axes and its turn. */
export interface RebarLump {
  readonly center: Vec3
  readonly size: Vec3
  readonly rotation: readonly [number, number, number, number]
}

/**
 * Bare rebar of reinforced parts: one instanced cylinder mesh per part, replaced whenever the part exposes more (or less) of its cage, and one instanced box mesh of the
 * lumps of concrete its bars still grip, which goes where the cage goes.
 */
export class RebarCages {
  private readonly cages = new Map<string, THREE_NS.InstancedMesh>()
  private readonly lumps = new Map<string, THREE_NS.InstancedMesh>()
  private readonly box: THREE_NS.BoxGeometry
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
    this.box = new THREE.BoxGeometry(1, 1, 1)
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
  set(key: string, bars: ReadonlyArray<readonly [Vec3, Vec3]>, holder?: THREE_NS.Object3D, lumps: readonly RebarLump[] = [], look?: THREE_NS.Material): void {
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
    const held = new this.THREE.InstancedMesh(this.box, look, lumps.length)
    lumps.forEach((lump, i) => {
      this.mid.set(lump.center[0], lump.center[1], lump.center[2])
      this.q.set(lump.rotation[0], lump.rotation[1], lump.rotation[2], lump.rotation[3])
      this.m.compose(this.mid, this.q, this.scale.set(lump.size[0], lump.size[1], lump.size[2])).premultiply(toParent)
      held.setMatrixAt(i, this.m)
    })
    held.instanceMatrix.needsUpdate = true
    held.castShadow = true
    held.name = 'rebar-lumps'
    parent.add(held)
    this.lumps.set(key, held)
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
    holder.attach(held)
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

  /** Takes the lumps on the cage of `key` away (with `take`, before it) and gives them where they are in the world now: centre, turn and size. */
  takeLumps(key: string): RebarLump[] {
    const held = this.lumps.get(key)
    if (!held) return []
    held.updateWorldMatrix(true, false)
    const out: RebarLump[] = []
    for (let i = 0; i < held.count; i++) {
      held.getMatrixAt(i, this.m)
      this.m.premultiply(held.matrixWorld).decompose(this.mid, this.q, this.scale)
      out.push({ center: [this.mid.x, this.mid.y, this.mid.z], rotation: [this.q.x, this.q.y, this.q.z, this.q.w], size: [this.scale.x, this.scale.y, this.scale.z] })
    }
    held.removeFromParent()
    held.dispose()
    this.lumps.delete(key)
    return out
  }

  /** Meshes of the lumps of concrete drawn on the cages (tests). */
  lumpMeshes(): THREE_NS.InstancedMesh[] {
    return [...this.lumps.values()]
  }

  /** Radius of the bars drawn, metres. */
  get barRadius(): number {
    return this.radius
  }

  remove(key: string): void {
    const held = this.lumps.get(key)
    if (held) {
      held.removeFromParent()
      held.dispose()
      this.lumps.delete(key)
    }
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
    this.box.dispose()
    this.material.dispose()
  }
}
