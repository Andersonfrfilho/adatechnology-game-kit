import type { MaterialTrickle, Vec3 } from '@adatechnology/game-destruction'
import type { VfxWorld } from '@adatechnology/game-vfx'

/** Spots crumbling at once, and particles they may let fall in one frame between them all (the rest wait): the room's particle budget stays where it was. */
export const TRICKLE_LIMITS = { spots: 12, perFrame: 6 } as const
/** Metres within which a new damaged spot joins one already crumbling instead of starting its own. */
const TRICKLE_GAP = 0.12
/** Metres the crumbs start out from the surface, and the speed (m/s) they leave it at before they fall. */
const TRICKLE_OUT = 0.01
const TRICKLE_SPEED = 0.15
const DOWN: Vec3 = [0, -1, 0]

interface Spot {
  readonly home: string
  readonly point: Vec3
  readonly normal: Vec3
  /** Metres around `point` the crumbs come from (the edge of the hole, the rim of the chip). */
  readonly spread: number
  readonly trickle: MaterialTrickle
  readonly life: number
  age: number
  /** Particles owed to each stream, carried between frames. */
  readonly owed: number[]
}

/** Where a crumbling spot is and what it is made of (`Trickles.add`). */
export interface TrickleSpot {
  readonly home: string
  readonly point: Vec3
  readonly normal: Vec3
  readonly spread: number
  readonly trickle: MaterialTrickle
}

/**
 * Crumbs, grit, flakes and sawdust that keep falling for a few seconds from some of the spots a part was damaged at, as the material says
 * (`MaterialDef.trickle`). Each spot lets fewer fall as it ages and stops at the end of its life; there are at most `spots` at once and `perFrame` particles
 * a frame between them all.
 */
export class Trickles {
  private readonly spots: Spot[] = []

  constructor(
    private readonly vfx: VfxWorld,
    private readonly rng: () => number,
    private readonly limits: { readonly spots: number; readonly perFrame: number } = TRICKLE_LIMITS,
  ) {}

  get count(): number {
    return this.spots.length
  }

  /** Starts a spot crumbling, by the material's chance; false when it does not, joins a spot already crumbling there, or there is no room. */
  add(spot: TrickleSpot): boolean {
    const { trickle } = spot
    if (trickle.streams.length === 0 || this.rng() >= trickle.chance) return false
    if (this.spots.length >= this.limits.spots) return false
    for (const s of this.spots) {
      if (s.home === spot.home && Math.hypot(s.point[0] - spot.point[0], s.point[1] - spot.point[1], s.point[2] - spot.point[2]) < TRICKLE_GAP + spot.spread) return false
    }
    const [shortest, longest] = trickle.seconds
    this.spots.push({ ...spot, life: shortest + (longest - shortest) * this.rng(), age: 0, owed: trickle.streams.map(() => 0) })
    return true
  }

  /** Forgets the spots of an object (it was repaired or taken away). */
  drop(home: string): void {
    for (let i = this.spots.length - 1; i >= 0; i--) if (this.spots[i].home === home) this.spots.splice(i, 1)
  }

  clear(): void {
    this.spots.length = 0
  }

  update(dt: number): void {
    let budget = this.limits.perFrame
    for (let i = this.spots.length - 1; i >= 0; i--) {
      const spot = this.spots[i]
      spot.age += dt
      if (spot.age >= spot.life) {
        this.spots.splice(i, 1)
        continue
      }
      // it crumbles most right after the hit and less and less, to nothing at the end of its life
      const left = 1 - spot.age / spot.life
      spot.trickle.streams.forEach((stream, k) => {
        spot.owed[k] += stream.perSecond * left * dt
        while (spot.owed[k] >= 1 && budget > 0) {
          spot.owed[k] -= 1
          budget--
          this.vfx.burst(stream.debris, this.edgePoint(spot), DOWN, 1, TRICKLE_SPEED, { color: stream.color, ...(stream.size !== undefined ? { size: stream.size } : {}) })
        }
        // what the frame had no room for is not carried on: a crumbling spot never bursts out later
        spot.owed[k] = Math.min(spot.owed[k], 1)
      })
    }
  }

  /** A point on the damaged edge: around the spot in the surface's plane, a little out of it. */
  private edgePoint(spot: Spot): Vec3 {
    const [nx, ny, nz] = spot.normal
    // two directions in the surface's plane
    const ax = Math.abs(nx) < 0.9 ? [1, 0, 0] : [0, 1, 0]
    const ux = ny * ax[2] - nz * ax[1], uy = nz * ax[0] - nx * ax[2], uz = nx * ax[1] - ny * ax[0]
    const ul = Math.hypot(ux, uy, uz) || 1
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux
    const angle = this.rng() * Math.PI * 2
    const r = spot.spread * (0.7 + 0.3 * this.rng())
    const cu = (Math.cos(angle) * r) / ul, cv = (Math.sin(angle) * r) / ul
    return [
      spot.point[0] + ux * cu + vx * cv + nx * TRICKLE_OUT,
      spot.point[1] + uy * cu + vy * cv + ny * TRICKLE_OUT,
      spot.point[2] + uz * cu + vz * cv + nz * TRICKLE_OUT,
    ]
  }
}
