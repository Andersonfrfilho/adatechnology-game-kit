import type * as THREE_NS from 'three'
import { settlementAt } from '@adatechnology/game-destruction'
import type { PartSettlement, Vec3 } from '@adatechnology/game-destruction'
import type { HostVis, MeshVis, PartVis } from './internal'
import type { Visuals } from './visual'

/** Seconds a settlement takes to show: the ground slumps into the hole over about a second, it does not jump. */
export const SETTLE_SECONDS = 1.2
/** Seconds between two redraws of a settling part (a merged house mesh is written again each time). */
const SETTLE_REDRAW = 0.1
/** Seconds the bend a released sag leaves takes to go (`release`): the board springs straight as it falls, it does not snap. */
export const STRAIGHTEN_SECONDS = 0.25

/**
 * What takes a part down: the ground under it (`PartVis.settled`) or the frame it is of giving on the feet it has left (`PartVis.sagged`). The two are drawn one over
 * the other: a wall on ground that went down whose shelf then sags keeps both.
 */
export type SettlementCause = 'settled' | 'sagged'

/** How far down (m) each point of a part is, in the frame of the object's root. */
type Drop = (at: Vec3) => number

interface Settling {
  pv: PartVis
  cause: SettlementCause
  root: THREE_NS.Object3D
  /** What is drawn when this one started, and where it goes: a settlement, or none (a sag released goes straight). */
  start: Drop
  target: PartSettlement | undefined
  seconds: number
  redraw: number
  /** Share of the way already drawn, 0..1, and seconds since it started. */
  shown: number
  elapsed: number
  lastDrawn: number
}

/** What a sag released leaves to its caller (`SettlementView.release`). */
export interface SagRelease {
  /** Where the parts, straight again, lie nearest to where they were drawn: a turn and a move in the frame of the root. */
  readonly lie: THREE_NS.Matrix4
  /** Draws the bend `lie` cannot follow, and lets it go over `STRAIGHTEN_SECONDS`: called once the straight parts were measured. */
  readonly bend: () => void
}

const dropOf = (line: PartSettlement | undefined, point: Vec3): number => (line ? settlementAt(line, point) : 0)
const sameLine = (a: PartSettlement | undefined, b: PartSettlement): boolean =>
  !!a && a.drop.length === b.drop.length && a.drop.every((v, k) => v === b.drop[k]) && a.from.every((v, k) => v === b.from[k]) && a.to.every((v, k) => v === b.to[k]) &&
  (a.turn?.length ?? 0) === (b.turn?.length ?? 0) && (a.turn ?? []).every((v, k) => v.every((w, c) => w === b.turn![k]![c]))

/**
 * Draws the settlement of the parts the ground went down under (`PartState.settlement`): each point of a part goes down by the drop at its place along
 * the settlement line (so a part that went down more at one end tilts), smoothly over `SETTLE_SECONDS`, its marks with it.
 */
export class SettlementView {
  private readonly moving = new Map<PartVis, Settling>()
  private readonly local: THREE_NS.Vector3
  private readonly inverse: THREE_NS.Matrix4
  private readonly down: THREE_NS.Vector3

  constructor(private readonly THREE: typeof THREE_NS, private readonly visuals: Visuals) {
    this.local = new THREE.Vector3()
    this.inverse = new THREE.Matrix4()
    this.down = new THREE.Vector3()
  }

  /** The parts of an object (`root` draws it in object space) and how far `cause` takes them down now: those that changed start going to it. */
  follow(root: THREE_NS.Object3D, parts: Iterable<readonly [PartVis, PartSettlement | undefined]>, cause: SettlementCause = 'settled'): void {
    for (const [pv, target] of parts) {
      const moving = this.moving.get(pv)
      if (!target || pv.gone !== 'none' || sameLine((moving?.cause === cause ? moving.target : undefined) ?? pv[cause], target)) continue
      // one going down by the other cause gets there first: each is drawn from what the part already shows
      this.finish(pv)
      const from = pv[cause]
      this.moving.set(pv, { pv, cause, root, start: (at) => dropOf(from, at), target, seconds: SETTLE_SECONDS, redraw: SETTLE_REDRAW, shown: 0, elapsed: 0, lastDrawn: -SETTLE_REDRAW })
    }
  }

  /**
   * Takes back what `cause` has drawn of the parts so far (or was drawing): the frame that gave is no more (its last foot broke, it fell). The parts are straight when this
   * returns, for the caller to measure; null when nothing was drawn. With `carried` the caller moves the piece by `lie`, or its boards would spring back up to where they
   * were built, and only what is bent goes over time; without it (a frame going over on its feet, whose legs did not lean) all of the sag does.
   */
  release(root: THREE_NS.Object3D, parts: readonly PartVis[], cause: SettlementCause, carried: boolean): SagRelease | null {
    const drops = new Map<PartVis, Drop>()
    for (const pv of parts) {
      const moving = this.moving.get(pv)
      const s = moving?.cause === cause ? moving : undefined
      const line = pv[cause]
      if (s) this.moving.delete(pv)
      delete pv[cause]
      if (s) drops.set(pv, (at) => s.start(at) + (dropOf(s.target, at) - s.start(at)) * s.shown)
      else if (line) drops.set(pv, (at) => dropOf(line, at))
    }
    if (drops.size === 0) return null
    for (const [pv, drop] of drops) this.sink(pv, root, cause, (at) => -drop(at))
    const { lie, plane } = carried ? this.lieOf(root, parts, drops) : { lie: new this.THREE.Matrix4(), plane: (): number => 0 }
    const bend = (): void => {
      for (const pv of carried ? parts : drops.keys()) {
        const drop = drops.get(pv)
        const start: Drop = (at) => (drop ? drop(at) : 0) - plane(at)
        // what else takes the part down gets there first, as in `follow`
        this.finish(pv)
        this.sink(pv, root, cause, start)
        this.moving.set(pv, { pv, cause, root, start, target: undefined, seconds: STRAIGHTEN_SECONDS, redraw: 0, shown: 0, elapsed: 0, lastDrawn: 0 })
      }
    }
    return { lie, bend }
  }

  /**
   * The turn (about the middle of the parts' corners) and move of the frame of `root` that bring the corners nearest, in least squares, to where their `drops` drew them, and
   * the plane that turn lays level boards along. A turn moves a corner aside by its height from the middle, which no drop did: a board leans as it was drawn, a tall frame hardly.
   */
  private lieOf(root: THREE_NS.Object3D, parts: readonly PartVis[], drops: ReadonlyMap<PartVis, Drop>): { lie: THREE_NS.Matrix4; plane: Drop } {
    const { THREE } = this
    root.updateWorldMatrix(true, false)
    const inverse = root.matrixWorld.clone().invert()
    const box = new THREE.Box3()
    const corners: Array<{ at: THREE_NS.Vector3; drop: number }> = []
    for (const pv of parts) {
      for (const mv of pv.meshes) {
        if (!this.visuals.shown(mv) || this.visuals.localBox(mv, box).isEmpty()) continue
        mv.mesh.updateWorldMatrix(true, false)
        for (let i = 0; i < 8; i++) {
          const at = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(mv.mesh.matrixWorld).applyMatrix4(inverse)
          corners.push({ at, drop: drops.get(pv)?.([at.x, at.y, at.z]) ?? 0 })
        }
      }
    }
    const count = Math.max(1, corners.length)
    const middle = corners.reduce((sum, { at }) => sum.add(at), new THREE.Vector3()).divideScalar(count)
    const mean = corners.reduce((sum, { drop }) => sum + drop, 0) / count
    let xx = 0, xz = 0, zz = 0, xd = 0, zd = 0
    for (const { at, drop } of corners) {
      const x = at.x - middle.x, y = at.y - middle.y, z = at.z - middle.z, d = drop - mean
      xx += x * x + y * y; xz += x * z; zz += z * z + y * y; xd += x * d; zd += z * d
    }
    const det = xx * zz - xz * xz
    const alongX = det > 0 ? (xd * zz - zd * xz) / det : 0
    const alongZ = det > 0 ? (zd * xx - xd * xz) / det : 0
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(alongX, 1, alongZ).normalize())
    const move = middle.clone().sub(middle.clone().applyQuaternion(turn))
    move.y -= mean
    return { lie: new THREE.Matrix4().compose(move, turn, new THREE.Vector3(1, 1, 1)), plane: ([x, , z]) => mean + alongX * (x - middle.x) + alongZ * (z - middle.z) }
  }

  /** Whether `pv` is still going down (`finish` would draw the rest of it on its meshes). */
  settling(pv: PartVis): boolean {
    return this.moving.has(pv)
  }

  get count(): number {
    return this.moving.size
  }

  update(dt: number): void {
    for (const s of this.moving.values()) {
      s.elapsed += dt
      const done = s.elapsed >= s.seconds
      if (!done && s.elapsed - s.lastDrawn < s.redraw) continue
      s.lastDrawn = s.elapsed
      const t = Math.min(1, s.elapsed / s.seconds)
      this.draw(s, t * t * (3 - 2 * t))
      if (done) {
        s.pv[s.cause] = s.target
        this.moving.delete(s.pv)
      }
    }
  }

  /** Draws the rest of a part's settlement at once (it is about to be split off or put back). */
  finish(pv: PartVis): void {
    const s = this.moving.get(pv)
    if (!s) return
    this.draw(s, 1)
    pv[s.cause] = s.target
    this.moving.delete(pv)
  }

  /** Forget a part without drawing (it was put back as it was). */
  forget(pv: PartVis): void {
    this.moving.delete(pv)
  }

  clear(): void {
    this.moving.clear()
  }

  private draw(s: Settling, shown: number): void {
    const share = shown - s.shown
    if (share <= 0) return
    s.shown = shown
    this.sink(s.pv, s.root, s.cause, (at) => (dropOf(s.target, at) - s.start(at)) * share)
  }

  /** Moves the meshes and marks of `pv` down by `drop` of each point in the frame of `root`: the ground takes a part down the world's vertical, its frame down the piece's own. */
  private sink(pv: PartVis, root: THREE_NS.Object3D, cause: SettlementCause, drop: Drop): void {
    root.updateWorldMatrix(true, false)
    this.inverse.copy(root.matrixWorld).invert()
    const down = cause === 'sagged' ? this.down.set(0, -1, 0).transformDirection(root.matrixWorld) : undefined
    const dropAt = (world: THREE_NS.Vector3): number => {
      const p = this.local.copy(world).applyMatrix4(this.inverse)
      return drop([p.x, p.y, p.z])
    }
    // the meshes the part shares with others are written once each
    const writes = new Map<HostVis | MeshVis, MeshVis>()
    for (const mv of pv.meshes) if (this.visuals.sink(mv, dropAt, false, down)) writes.set(mv.host ?? mv, mv)
    for (const mv of writes.values()) this.visuals.commit(mv)
  }
}
