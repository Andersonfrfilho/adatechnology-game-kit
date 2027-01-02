import type { PieceBody } from './internal'
import { STEADY_SECONDS } from './internal'

/**
 * A piece on the ground that stays in place for `CALM_SECONDS` is at rest, whatever the engine's contacts say: a heavy slab on two light pillows rocks a millimetre for good
 * (§12: all that breaks settles). In place: its centre within the least of `CALM_MOVE` and `CALM_SHARE` of its thinnest half side, and every point of its box as far as that
 * (so the turn allowed shrinks with its reach), of where it began to stay.
 */
const CALM_MOVE = 0.02
const CALM_SHARE = 0.5
const CALM_TURN = 0.03
const CALM_SECONDS = 2
/** How far (m) beyond its reach a piece is taken to touch another. */
const CALM_NEIGHBOUR = 0.05

type Point = { readonly x: number; readonly y: number; readonly z: number }

/** What the piece system lends to `CalmSleep`: a piece's centre (one point it rewrites), whether something holds it up, whether it lies on a slope it would slide down, and the pieces around a cell. */
export interface CalmHost {
  centre(b: PieceBody): Point
  rests(b: PieceBody): boolean
  steep(b: PieceBody): boolean
  /** The surfaces whose cell holds `(x, z)`; the cells are `cell` m wide. */
  surfaces(x: number, z: number): ReadonlyArray<{ readonly body: PieceBody; readonly c: readonly number[]; readonly r: number }>
  readonly cell: number
}

/** The normal of the terrain at `(x, z)` (its slope by finite differences of `ground`), written into `out`. */
export function terrainNormal(ground: (x: number, z: number) => number, x: number, z: number, out: [number, number, number]): [number, number, number] {
  const d = 0.25
  const sx = (ground(x + d, z) - ground(x - d, z)) / (2 * d)
  const sz = (ground(x, z + d) - ground(x, z - d)) / (2 * d)
  const k = 1 / Math.sqrt(sx * sx + 1 + sz * sz)
  out[0] = -sx * k
  out[1] = k
  out[2] = -sz * k
  return out
}

/**
 * The pieces to put to sleep now (`step`): each that has stayed in place for `CALM_SECONDS` with something under it (`rests`) and not on a slope it would slide down (`steep`),
 * and with every piece awake around it calm too. The engine wakes a sleeper that touches an awake body at every step, so they sleep together (a pool's chip still sliding kept
 * waking the wall it lay against, and the shock moved the rest). Not one asleep, held, debris, hanging on a hinge, tipping, starting to fall (`gaining`), off the ground, or
 * one the kit is still balancing.
 */
export class CalmSleep {
  private readonly ready: PieceBody[] = []
  private readonly marked = new Set<PieceBody>()
  private readonly around: PieceBody[] = []
  private readonly out: PieceBody[] = []
  private last = 0

  /** The pieces to put to sleep at `time` (s, the system's clock). */
  step(list: readonly PieceBody[], time: number, host: CalmHost): readonly PieceBody[] {
    const dt = time - this.last
    this.last = time
    this.ready.length = 0
    this.out.length = 0
    this.marked.clear()
    if (!(dt > 0)) return this.out
    for (const b of list) {
      if (b.sleeping || b.held || b.debris || b.hinge || b.tipping || b.gaining || !b.onGround || (b.balancing && (b.steady?.seconds ?? 0) < STEADY_SECONDS)) {
        b.calm = 0
        continue
      }
      if (this.stays(b, host.centre(b), dt) && host.rests(b) && !host.steep(b)) {
        this.ready.push(b)
        this.marked.add(b)
      }
    }
    for (const b of this.ready) {
      this.near(b, host)
      if (this.around.every((o) => o === b || o.sleeping || o.debris || this.marked.has(o))) this.out.push(b)
    }
    return this.out
  }

  /** Counts `dt` more of calm for `b` (its centre `c`) and says whether it has stayed in place for `CALM_SECONDS`. */
  private stays(b: PieceBody, c: Point, dt: number): boolean {
    const [hx, hy, hz] = b.halfExtents
    const move = Math.min(CALM_MOVE, CALM_SHARE * Math.min(hx, hy, hz))
    const turn = Math.min(CALM_TURN, move / Math.sqrt(hx * hx + hy * hy + hz * hz))
    const q = b.root.quaternion
    const at = b.calmAt
    if (!at || Math.abs(at.quaternion[0] * q.x + at.quaternion[1] * q.y + at.quaternion[2] * q.z + at.quaternion[3] * q.w) < Math.cos(turn / 2) || Math.abs(c.x - at.center[0]) > move || Math.abs(c.y - at.center[1]) > move || Math.abs(c.z - at.center[2]) > move) {
      const to = at ?? (b.calmAt = { center: [0, 0, 0], quaternion: [0, 0, 0, 1] })
      to.center[0] = c.x
      to.center[1] = c.y
      to.center[2] = c.z
      to.quaternion[0] = q.x
      to.quaternion[1] = q.y
      to.quaternion[2] = q.z
      to.quaternion[3] = q.w
      b.calm = 0
      return false
    }
    b.calm += dt
    return b.calm >= CALM_SECONDS
  }

  /** The pieces whose surfaces lie within `CALM_NEIGHBOUR` of `b`'s reach, into `around`. */
  private near(b: PieceBody, host: CalmHost): void {
    this.around.length = 0
    const c = host.centre(b)
    const [x, z] = [c.x, c.z]
    const reach = Math.sqrt(b.halfExtents[0] ** 2 + b.halfExtents[1] ** 2 + b.halfExtents[2] ** 2) + CALM_NEIGHBOUR
    for (let gx = Math.floor((x - reach) / host.cell); gx <= Math.floor((x + reach) / host.cell); gx++) {
      for (let gz = Math.floor((z - reach) / host.cell); gz <= Math.floor((z + reach) / host.cell); gz++) {
        for (const s of host.surfaces((gx + 0.5) * host.cell, (gz + 0.5) * host.cell)) {
          if (Math.abs(x - s.c[0]!) <= s.r + reach && Math.abs(z - s.c[2]!) <= s.r + reach && !this.around.includes(s.body)) this.around.push(s.body)
        }
      }
    }
  }
}
