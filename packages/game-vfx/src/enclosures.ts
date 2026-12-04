import { lehmer } from './random'
import { MAX_PAD, Solids } from './solids'
import type { ConfineMove, ConfineResult, VfxSolidQuery } from './solids'
import type { RandomStream } from './random'
import type { Vec3Like } from './types'

export type { ConfineMove, ConfineResult } from './solids'

/** A box in the frame of a {@link VfxEnclosure}: offset from its centre along its axes, half size, and how much gets through (absent: open). */
export interface VfxEnclosureBox {
  readonly center: Vec3Like
  readonly halfSize: Vec3Like
  /** Share per second of what presses on it that gets through (a bullet hole). Absent: open, everything passes. */
  readonly rate?: number
}

/**
 * A closed space the smoke, dust and steam do not cross (a car cabin, a closed room): a turned box whose walls let them through only at `openings`
 * and seep at `leak` elsewhere. The same shape as `Enclosure` of `@adatechnology/game-contracts`.
 */
export interface VfxEnclosure {
  readonly center: Vec3Like
  readonly halfSize: Vec3Like
  /** Unit quaternion `[x, y, z, w]` (default not turned). */
  readonly orientation?: readonly [number, number, number, number]
  readonly openings?: readonly VfxEnclosureBox[]
  /** Share per second of what presses on a closed wall that seeps through (default 0: sealed). */
  readonly leak?: number
  /**
   * The roof when it is not flat: its height over the box's centre (metres, at most `halfSize[1]`) at equal steps along the box's own x, from
   * `-halfSize[0]` to `+halfSize[0]`, a straight line between two samples (a car's roof coming down to the windshield and the rear glass, a hood coming
   * down to its nose). What is in the box over it is outside the space.
   */
  readonly ceiling?: readonly number[]
}


/** Stops what the air carries at the walls of the closed spaces. `confine` answers `true` and fills `out` when a step was stopped. */
export interface Confiner {
  /** No space is declared: callers skip the work. */
  readonly empty: boolean
  /**
   * The step of one particle from `(x0, y0, z0)` to `(x1, y1, z1)` over `dt` seconds. `pad` (metres) keeps an outside particle that far off the
   * walls (a puff is a ball, not a point: its middle stops before its edge goes through the glass). `inner` (metres, default `pad`) keeps one held
   * inside that far off them: half its size, and none of it shows through the roof.
   */
  confine(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, pad: number, dt: number, inner?: number): boolean
  /** `confine` with the step in an object the caller reuses: eight numbers passed to a call are boxed on the heap, one object is not. `move` is only read during the call: it is not kept. */
  confineMove(move: ConfineMove, dt: number): boolean
  readonly out: ConfineResult
}


/** The last pass number given: one counter for every world, so two effects worlds sharing a host's solids never give it the same number. */
let lastPass = 0

interface Space {
  readonly cx: number
  readonly cy: number
  readonly cz: number
  readonly hx: number
  readonly hy: number
  readonly hz: number
  /** Rows of the rotation, local = R^T * (p - c), world = R * local. */
  readonly r: Float64Array
  readonly radius: number
  readonly openings: readonly VfxEnclosureBox[]
  readonly leak: number
  /** Heights of the roof over the centre along local x, or null: flat at `hy`. */
  readonly ceiling: Float64Array | null
}

/** The roof of `s` over the local `x`: its `ceiling` between the two samples around it, or the box's top. */
function ceilingAt(s: Space, x: number): number {
  const c = s.ceiling
  if (!c) return s.hy
  const t = Math.min(1, Math.max(0, (x + s.hx) / (2 * s.hx))) * (c.length - 1)
  const i = Math.min(c.length - 2, Math.floor(t))
  return c[i]! + (c[i + 1]! - c[i]!) * (t - i)
}

/** How far inside a wall a stopped particle is put back, metres. */
const SKIN = 0.005

function rotation(q: readonly [number, number, number, number] | undefined): Float64Array {
  const [x, y, z, w] = q ?? [0, 0, 0, 1]
  const n = Math.hypot(x, y, z, w) || 1
  const qx = x / n
  const qy = y / n
  const qz = z / n
  const qw = w / n
  return new Float64Array([
    1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw),
    2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw),
    2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy),
  ])
}

/**
 * The closed spaces of a world by id, and the solids its hosts declare (`solid`). Each step of a carried particle that would cross a wall is tested: through an opening it passes (a hole only at
 * its rate), through a closed wall only at the leak; otherwise it stays on its side, put back on the wall and sliding along it.
 */
export class Enclosures implements Confiner {
  private readonly spaces = new Map<string, Space>()
  private list: Space[] = []
  private readonly random: RandomStream
  readonly out: ConfineResult = { x: 0.5, y: 0.5, z: 0.5, nx: 0.5, ny: 0.5, nz: 0.5, d: 0.5 }
  private readonly l0 = new Float64Array(3)
  private readonly l1 = new Float64Array(3)
  private readonly q = new Float64Array(3)
  /** Of the step being tested, per local axis: the walls (`wallLo`, `wallHi`) and how far a particle held inside may go (`lo`, `hi`). */
  private readonly wallLo = new Float64Array(3)
  private readonly wallHi = new Float64Array(3)
  private readonly lo = new Float64Array(3)
  private readonly hi = new Float64Array(3)
  /** The last `through` passed by a plain opening (no rate), not by a gap's or the leak's chance. */
  private plain = false
  private readonly h = new Float64Array(3)
  private readonly move: ConfineMove = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, pad: 0, inner: -1, bodies: true }
  private readonly solids = new Solids()

  constructor(seed = 0x51ed) {
    this.random = lehmer(seed)
  }

  get empty(): boolean {
    return this.list.length === 0 && this.solids.empty
  }

  /** Declares or (with `null`) ends the host solids `id` answers for (a destruction world's walls): what is carried stops at them and passes only their holes. */
  solid(id: string, query: VfxSolidQuery | null): void {
    this.solids.set(id, query)
  }

  /** The particles' update begins: the steps of it are one pass for the host's solids (see `VfxSolidQuery`). Numbers are never reused, across worlds too. */
  beginPass(): void {
    this.solids.pass = ++lastPass
  }

  /** The update ended: a step asked outside one is a pass of its own. */
  endPass(): void {
    this.solids.pass = 0
  }

  get size(): number {
    return this.list.length
  }

  /** Declares, moves or (with `null`) ends the space `id`. */
  set(id: string, enclosure: VfxEnclosure | null): void {
    if (!enclosure) {
      if (this.spaces.delete(id)) this.list = [...this.spaces.values()]
      return
    }
    const [hx, hy, hz] = enclosure.halfSize
    const space: Space = {
      cx: enclosure.center[0], cy: enclosure.center[1], cz: enclosure.center[2],
      hx: Math.abs(hx), hy: Math.abs(hy), hz: Math.abs(hz),
      r: rotation(enclosure.orientation),
      radius: Math.hypot(hx, hy, hz),
      openings: enclosure.openings ?? [],
      leak: Math.max(0, enclosure.leak ?? 0),
      // a roof no higher than the box, and never under its floor
      ceiling: enclosure.ceiling && enclosure.ceiling.length >= 2 && Math.abs(hx) > 0 ? Float64Array.from(enclosure.ceiling, (y) => Math.min(Math.abs(hy), Math.max(-Math.abs(hy), y))) : null,
    }
    const old = this.spaces.get(id)
    this.spaces.set(id, space)
    const at = old ? this.list.indexOf(old) : -1
    if (at >= 0) this.list[at] = space
    else this.list.push(space)
  }

  get(id: string): VfxEnclosure | undefined {
    const s = this.spaces.get(id)
    if (!s) return undefined
    return { center: [s.cx, s.cy, s.cz], halfSize: [s.hx, s.hy, s.hz], openings: s.openings, leak: s.leak, ...(s.ceiling ? { ceiling: [...s.ceiling] } : {}) }
  }

  ids(): string[] {
    return [...this.spaces.keys()]
  }

  clear(): void {
    this.spaces.clear()
    this.list = []
  }

  /** Whether a point is inside any space (on the inside of its walls). */
  inside(x: number, y: number, z: number): boolean {
    for (const s of this.list) {
      this.toLocal(s, x, y, z, this.l0)
      if (Math.abs(this.l0[0]!) <= s.hx && this.l0[1]! >= -s.hy && this.l0[1]! <= ceilingAt(s, this.l0[0]!) && Math.abs(this.l0[2]!) <= s.hz) return true
    }
    return false
  }

  private toLocal(s: Space, x: number, y: number, z: number, out: Float64Array): void {
    const dx = x - s.cx
    const dy = y - s.cy
    const dz = z - s.cz
    const r = s.r
    out[0] = r[0]! * dx + r[3]! * dy + r[6]! * dz
    out[1] = r[1]! * dx + r[4]! * dy + r[7]! * dz
    out[2] = r[2]! * dx + r[5]! * dy + r[8]! * dz
  }

  /** Passes at `rate` per second. */
  private chance(rate: number, dt: number): boolean {
    // a probe (dt 0) never passes and draws nothing: it does not move the stream the steps of the particles draw from
    return rate > 0 && dt > 0 && this.random.next() < 1 - Math.exp(-rate * dt)
  }

  /** The opening the wall point `q` (local) is in lets it through now. */
  private through(s: Space, q: Float64Array, dt: number): boolean {
    this.plain = false
    for (const o of s.openings) {
      if (Math.abs(q[0]! - o.center[0]) > o.halfSize[0] || Math.abs(q[1]! - o.center[1]) > o.halfSize[1] || Math.abs(q[2]! - o.center[2]) > o.halfSize[2]) continue
      if (o.rate === undefined) {
        this.plain = true
        return true
      }
      if (this.chance(o.rate, dt)) return true
    }
    return this.chance(s.leak, dt)
  }

  confine(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, pad: number, dt: number, inner = -1): boolean {
    const move = this.move
    move.x0 = x0
    move.y0 = y0
    move.z0 = z0
    move.x1 = x1
    move.y1 = y1
    move.z1 = z1
    move.pad = pad
    move.inner = inner
    return this.confineMove(move, dt)
  }

  confineMove(move: ConfineMove, dt: number): boolean {
    if (this.confineSpaces(move, dt)) return true
    return !this.solids.empty && this.solids.stop(move, this.out)
  }

  private confineSpaces(move: ConfineMove, dt: number): boolean {
    const list = this.list
    if (list.length === 0) return false
    const { x0, y0, z0, x1, y1, z1 } = move
    const p = Math.min(Math.max(0, move.pad), MAX_PAD)
    const inner = move.inner < 0 ? p : move.inner
    const l0 = this.l0
    const l1 = this.l1
    const q = this.q
    for (const s of list) {
      const reach = s.radius + p + 0.05
      const dx = x1 - s.cx
      const dy = y1 - s.cy
      const dz = z1 - s.cz
      if (dx * dx + dy * dy + dz * dz > reach * reach) {
        const ex = x0 - s.cx
        const ey = y0 - s.cy
        const ez = z0 - s.cz
        if (ex * ex + ey * ey + ez * ez > reach * reach) continue
      }
      this.toLocal(s, x0, y0, z0, l0)
      this.toLocal(s, x1, y1, z1, l1)
      const h = this.h
      h[0] = s.hx
      h[1] = s.hy
      h[2] = s.hz
      // the roof over where it was and over where it goes: the box's top, or the roof's own line (`ceiling`)
      const top0 = ceilingAt(s, l0[0]!)
      const top = ceilingAt(s, l1[0]!)
      const in0 = Math.abs(l0[0]!) <= s.hx && l0[1]! >= -s.hy && l0[1]! <= top0 && Math.abs(l0[2]!) <= s.hz
      let axis = 0
      let sign = 1
      let outward = false
      /** Where the wall it stopped at is, along `axis` from the centre. */
      let face = 0
      if (in0) {
        // inside, a particle stays its own pad off the closed walls (a quarter of the room at most, in a space smaller than it): held by its middle at
        // the wall itself, half of a flame or a puff stood out through the roof of a car
        const { wallLo, wallHi, lo, hi } = this
        let pressing = false
        for (let a = 0; a < 3; a++) {
          wallLo[a] = -h[a]!
          wallHi[a] = a === 1 ? top : h[a]!
          const off = Math.min(inner, (wallHi[a]! - wallLo[a]!) * 0.25)
          lo[a] = wallLo[a]! + off
          hi[a] = wallHi[a]! - off
          if (l1[a]! > hi[a]! || l1[a]! < lo[a]!) pressing = true
        }
        if (!pressing) continue
        // the point of the wall it presses on: on the wall on the axes it presses, where it is on the others
        let worst = -Infinity
        let gated = false
        for (let a = 0; a < 3; a++) {
          const over = Math.max(l1[a]! - hi[a]!, lo[a]! - l1[a]!)
          q[a] = over > 0 ? (l1[a]! < lo[a]! ? wallLo[a]! : wallHi[a]!) : l1[a]!
          if (over > worst) {
            worst = over
            axis = a
          }
        }
        sign = l1[axis]! < lo[axis]! ? -1 : 1
        face = sign > 0 ? wallHi[axis]! : -wallLo[axis]!
        if (this.through(s, q, dt)) {
          // a plain opening (an open door, a hood standing open) lets it go on its way
          if (this.plain) continue
          // let through a gap or a leak: it is on the other side of that wall now (it is not asked again on every step of the way across its pad)
          gated = true
          l1[axis] = sign * (face + SKIN)
        } else {
          // held: back inside, its pad off every wall it pressed on (a corner presses two at once)
          for (let a = 0; a < 3; a++) l1[a] = Math.min(Math.min(hi[a]!, wallHi[a]! - SKIN), Math.max(Math.max(lo[a]!, wallLo[a]! + SKIN), l1[a]!))
          sign = -sign
        }
        outward = gated
      } else {
        // a particle that starts within the pad (a puff born at the door) is only held at the wall itself
        const padded0 = Math.abs(l0[0]!) <= s.hx + p && l0[1]! >= -s.hy - p && l0[1]! <= top0 + p && Math.abs(l0[2]!) <= s.hz + p
        const bound = padded0 ? 0 : p
        if (!(Math.abs(l1[0]!) <= s.hx + bound && l1[1]! >= -s.hy - bound && l1[1]! <= top + bound && Math.abs(l1[2]!) <= s.hz + bound)) continue
        q[0] = Math.min(h[0]!, Math.max(-h[0]!, l1[0]!))
        q[1] = Math.min(top, Math.max(-h[1]!, l1[1]!))
        q[2] = Math.min(h[2]!, Math.max(-h[2]!, l1[2]!))
        if (this.through(s, q, dt)) continue
        // entering through a closed wall: back onto the outside of the wall it came from (over the roof's line, that is the roof)
        let worst = -Infinity
        for (let a = 0; a < 3; a++) {
          const over = a === 1 ? Math.max(l0[1]! - (top0 + bound), -l0[1]! - (h[1]! + bound)) : Math.abs(l0[a]!) - (h[a]! + bound)
          if (over > worst) {
            worst = over
            axis = a
          }
        }
        sign = axis === 1 ? (l0[1]! - top0 >= -l0[1]! - h[1]! ? 1 : -1) : l0[axis]! < 0 ? -1 : 1
        face = axis === 1 && sign > 0 ? top : h[axis]!
        l1[axis] = sign * (face + bound + SKIN)
      }
      const r = s.r
      const out = this.out
      out.x = s.cx + r[0]! * l1[0]! + r[1]! * l1[1]! + r[2]! * l1[2]!
      out.y = s.cy + r[3]! * l1[0]! + r[4]! * l1[1]! + r[5]! * l1[2]!
      out.z = s.cz + r[6]! * l1[0]! + r[7]! * l1[1]! + r[8]! * l1[2]!
      // the column `axis` of R is that local axis in world space
      out.nx = r[axis]! * sign
      out.ny = r[3 + axis]! * sign
      out.nz = r[6 + axis]! * sign
      // the face is the box's side on that axis: inside, the normal points in (the face is behind it); outside, out (the face is in front)
      out.d = out.nx * s.cx + out.ny * s.cy + out.nz * s.cz + (in0 && !outward ? -face : face)
      return true
    }
    return false
  }
}

/** {@link slideAlong} written back into the particle's own velocity, nothing allocated. */
export function slideInto(out: ConfineResult, velocity: { vx: number; vy: number; vz: number }): void {
  const into = velocity.vx * out.nx + velocity.vy * out.ny + velocity.vz * out.nz
  if (into >= 0) return
  velocity.vx -= into * out.nx
  velocity.vy -= into * out.ny
  velocity.vz -= into * out.nz
}

/** Takes the part of a velocity that runs into the wall away (what is left slides along it). */
export function slideAlong(out: ConfineResult, vx: number, vy: number, vz: number): [number, number, number] {
  const into = vx * out.nx + vy * out.ny + vz * out.nz
  if (into >= 0) return [vx, vy, vz]
  return [vx - into * out.nx, vy - into * out.ny, vz - into * out.nz]
}
