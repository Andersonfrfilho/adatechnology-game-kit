/** What a particle that was stopped at a wall ends up with: where it is now and the wall's outward... or inward normal it pressed on, in world space. */
export interface ConfineResult {
  x: number
  y: number
  z: number
  /** Unit normal of the wall, pointing back to where the particle came from: the caller takes the velocity into it away. */
  nx: number
  ny: number
  nz: number
  /** Offset of the face the particle met (`n · p` of a point on it): the plane the face lies in. */
  d: number
}

/** One particle's step for {@link Confiner.confineMove}: from `(x0, y0, z0)` to `(x1, y1, z1)`, kept `pad` metres off the walls. */
export interface ConfineMove {
  x0: number
  y0: number
  z0: number
  x1: number
  y1: number
  z1: number
  pad: number
  /**
   * Inside a closed space: how far off its walls the particle is kept, metres (its own half size, so none of its body stands out through them). Negative: `pad`.
   * Outside a solid a soft puff comes up closer than its half size (`pad`); inside a car that much of it showed over the roof.
   */
  inner: number
  /**
   * The step meets the bodies the host moves about (a car: by its proxy) as well as the ground and what stands still. False for a particle that is small or
   * short-lived (`meetsBodies`): a spark, an ash flake or a thin chip goes through a car, whose few boxes it would only make slower to step. Unset: true.
   */
  bodies?: boolean
}

/** A particle that lives less than this (s) does not meet the bodies the host moves about (`ConfineMove.bodies`): the fire's tongues, the trail of a chip. */
export const BODIES_MIN_LIFE = 1
/** Nor one smaller than this (m) at its largest: ash, a thin chip. */
export const BODIES_MIN_SIZE = 0.06

/** Whether a particle that lives `life` seconds and is `size` metres at its largest meets the bodies the host moves about (`ConfineMove.bodies`). */
export const meetsBodies = (life: number, size: number): boolean => life >= BODIES_MIN_LIFE && size >= BODIES_MIN_SIZE

/**
 * The host's solid world as the air sees it (the walls, slabs and furniture of a destruction world): whether the straight step of `move` from
 * `(x0, y0, z0)` to `(x1, y1, z1)` goes into something solid. On a hit it fills `hit` with the point where the step meets the solid's surface and
 * that surface's unit normal pointing back to where the step came from, and answers `true`. A hole in the solid is no solid: the step goes through.
 * `pass` is not 0 while the world steps its particles (`Solids.pass`): every step of that one update carries the same number, and nothing the host owns moves between them.
 */
export type VfxSolidQuery = (move: Readonly<ConfineMove>, hit: ConfineResult, pass: number) => boolean

/** The largest pad a particle gets: a big puff still comes up to the car. */
export const MAX_PAD = 0.45
/** How far off a solid a stopped particle is put back, metres. */
const SKIN = 0.005

/** The solids of the hosts by id: smoke, dust and steam stop at them and slide along, and pass only where they are open. */
export class Solids {
  private readonly queries = new Map<string, VfxSolidQuery>()
  private list: VfxSolidQuery[] = []
  /** The number of the update that steps the particles now (0 outside one): the steps of one update are one pass for the host's solids, which may keep what they read of a body for it. */
  pass = 0
  // fractions from the start: the fields hold fractions, and a field that held a whole number first boxes each fraction written to it
  private readonly hit: ConfineResult = { x: 0.5, y: 0.5, z: 0.5, nx: 0.5, ny: 0.5, nz: 0.5, d: 0.5 }

  get empty(): boolean {
    return this.list.length === 0
  }

  /** Declares or (with `null`) ends the solids `id` answers for. */
  set(id: string, query: VfxSolidQuery | null): void {
    if (query) this.queries.set(id, query)
    else this.queries.delete(id)
    this.list = [...this.queries.values()]
  }

  clear(): void {
    this.queries.clear()
    this.list = []
  }

  /**
   * Stops a step that goes into a solid: `out` gets the nearest hit, put back the step's `pad` metres (at most `MAX_PAD`) off the surface (never behind where the step began) and
   * the surface's normal. Answers whether the step was stopped.
   */
  stop(move: Readonly<ConfineMove>, out: ConfineResult): boolean {
    const dx = move.x1 - move.x0
    const dy = move.y1 - move.y0
    const dz = move.z1 - move.z0
    // the square root of the sum, not `Math.hypot`: called per particle a frame, hypot boxes its arguments
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (!(length > 0)) return false
    let nearest = Infinity
    // indexed, not `for...of`: the loop calls the host's query, which is not inlined, and an iterator kept across that call is a new object each step
    const list = this.list
    for (let index = 0; index < list.length; index++) {
      if (!list[index]!(move, this.hit, this.pass)) continue
      const reached = ((this.hit.x - move.x0) * dx + (this.hit.y - move.y0) * dy + (this.hit.z - move.z0) * dz) / length
      if (reached >= nearest) continue
      nearest = reached
      out.x = this.hit.x
      out.y = this.hit.y
      out.z = this.hit.z
      out.nx = this.hit.nx
      out.ny = this.hit.ny
      out.nz = this.hit.nz
    }
    if (nearest === Infinity) return false
    const hitX = out.x
    const hitY = out.y
    const hitZ = out.z
    out.d = out.nx * hitX + out.ny * hitY + out.nz * hitZ
    // the pad is read from the step, not passed: a number passed to a call that is not inlined is boxed on the heap
    const back = Math.min(Math.min(Math.max(move.pad, 0), MAX_PAD) + SKIN, Math.max(nearest, 0))
    out.x -= (dx / length) * back
    out.y -= (dy / length) * back
    out.z -= (dz / length) * back
    // a step that began on the face ends on it: put it a skin off, or the next step starts in the face and meets nothing
    const off = (out.x - hitX) * out.nx + (out.y - hitY) * out.ny + (out.z - hitZ) * out.nz
    if (off < SKIN) {
      out.x += out.nx * (SKIN - off)
      out.y += out.ny * (SKIN - off)
      out.z += out.nz * (SKIN - off)
    }
    return true
  }
}
