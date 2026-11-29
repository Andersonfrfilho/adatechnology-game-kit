import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-destruction'

/** Metres of a bar drawn either side of a plastic hinge: the stretch the cut bared, where the bars bend. */
const BENT_REACH = 0.06

/** The bars across one plastic hinge: their feet fixed in the world, their heads in the frame of the piece that leans on them. */
interface Bent {
  readonly holder: THREE_NS.Object3D
  readonly feet: readonly THREE_NS.Vector3[]
  readonly heads: readonly THREE_NS.Vector3[]
  readonly mesh: THREE_NS.InstancedMesh
  shown: number
}

/**
 * The bars of a cut reinforced member bending across its plastic hinge (`yield` event) as what stood above leans on them: each bar is drawn as two straight lengths, from its
 * foot (fixed, in the stub) to the hinge's height and from there to its head, which goes with the leaning piece; the bars cut through are no longer drawn.
 */
export class HingeBars {
  private readonly bent = new Map<object, Bent>()
  private readonly geometry: THREE_NS.CylinderGeometry
  private readonly material: THREE_NS.MeshStandardMaterial
  private readonly up: THREE_NS.Vector3
  private readonly dir: THREE_NS.Vector3
  private readonly mid: THREE_NS.Vector3
  private readonly head: THREE_NS.Vector3
  private readonly kink: THREE_NS.Vector3
  private readonly q: THREE_NS.Quaternion
  private readonly scale: THREE_NS.Vector3
  private readonly m: THREE_NS.Matrix4

  constructor(
    private readonly THREE: typeof THREE_NS,
    private readonly scene: THREE_NS.Scene,
    radius: number,
  ) {
    this.geometry = new THREE.CylinderGeometry(radius, radius, 1, 6)
    this.material = new THREE.MeshStandardMaterial({ color: 0x74665c, roughness: 0.55, metalness: 0.6 })
    this.up = new THREE.Vector3(0, 1, 0)
    this.dir = new THREE.Vector3()
    this.mid = new THREE.Vector3()
    this.head = new THREE.Vector3()
    this.kink = new THREE.Vector3()
    this.q = new THREE.Quaternion()
    this.scale = new THREE.Vector3()
    this.m = new THREE.Matrix4()
  }

  /** Bars drawn bending now, over every hinge (tests). */
  get count(): number {
    let n = 0
    for (const b of this.bent.values()) n += b.shown
    return n
  }

  /**
   * The bars bared at a cut (`bars`, world segments of the cut part's cage) that cross the hinge's height (`hinge`) bend there from now on: `key` is the piece that leans
   * on them and `holder` its drawing, whose frame their heads follow.
   */
  add(key: object, holder: THREE_NS.Object3D, bars: ReadonlyArray<readonly [Vec3, Vec3]>, hinge: Vec3): void {
    this.remove(key)
    const crossing = bars.filter(([a, b]) => Math.min(a[1], b[1]) <= hinge[1] + BENT_REACH && Math.max(a[1], b[1]) >= hinge[1] - BENT_REACH && Math.abs(a[1] - b[1]) > Math.hypot(a[0] - b[0], a[2] - b[2]))
    if (crossing.length === 0) return
    holder.updateWorldMatrix(true, false)
    const feet = crossing.map(([a]) => new this.THREE.Vector3(a[0], hinge[1] - BENT_REACH, a[2]))
    const heads = crossing.map(([a]) => holder.worldToLocal(new this.THREE.Vector3(a[0], hinge[1] + BENT_REACH, a[2])))
    const mesh = new this.THREE.InstancedMesh(this.geometry, this.material, crossing.length * 2)
    mesh.name = 'hinge-bars'
    mesh.castShadow = true
    mesh.frustumCulled = false
    this.scene.add(mesh)
    const bent: Bent = { holder, feet, heads, mesh, shown: crossing.length }
    this.bent.set(key, bent)
    this.draw(bent)
  }

  /** `share` of the bars across the hinge still hold (the moment left over the moment at the cut): the ones cut through are no longer drawn. */
  holding(key: object, share: number): void {
    const b = this.bent.get(key)
    if (!b) return
    b.shown = Math.max(0, Math.min(b.feet.length, Math.round(b.feet.length * share)))
    this.draw(b)
  }

  /** Every bent bar follows the piece that leans on it. */
  update(): void {
    for (const b of this.bent.values()) this.draw(b)
  }

  remove(key: object): void {
    const b = this.bent.get(key)
    if (!b) return
    b.mesh.removeFromParent()
    b.mesh.dispose()
    this.bent.delete(key)
  }

  dispose(): void {
    for (const key of [...this.bent.keys()]) this.remove(key)
    this.geometry.dispose()
    this.material.dispose()
  }

  private draw(b: Bent): void {
    b.holder.updateWorldMatrix(true, false)
    b.mesh.count = b.shown * 2
    for (let i = 0; i < b.shown; i++) {
      const foot = b.feet[i]!
      this.head.copy(b.heads[i]!).applyMatrix4(b.holder.matrixWorld)
      // the bar bends at the middle of its bared length: up from its foot, then over to where its head went with the piece
      this.kink.set(foot.x, (foot.y + this.head.y) / 2, foot.z)
      this.segment(b.mesh, i * 2, foot, this.kink)
      this.segment(b.mesh, i * 2 + 1, this.kink, this.head)
    }
    b.mesh.instanceMatrix.needsUpdate = true
  }

  private segment(mesh: THREE_NS.InstancedMesh, index: number, a: THREE_NS.Vector3, c: THREE_NS.Vector3): void {
    this.dir.subVectors(c, a)
    const length = this.dir.length()
    this.mid.addVectors(a, c).multiplyScalar(0.5)
    this.q.setFromUnitVectors(this.up, length > 1e-9 ? this.dir.divideScalar(length) : this.up)
    this.m.compose(this.mid, this.q, this.scale.set(1, Math.max(length, 1e-4), 1))
    mesh.setMatrixAt(index, this.m)
  }
}
