import type { Vec3 } from '@adatechnology/game-contracts'

/**
 * A round that flies an arc (an arrow, a crossbow bolt, `Shot.flies`): it leaves the bow at its speed along the aim, gravity bends it down and the calibre's drag slows it, and it strikes
 * where its path first meets something the host's `probe` finds. Engine-agnostic: the host steps it each frame and draws the arrow along `direction` at `position`.
 */

/** The rules of an arc: gravity (m/s²), the longest it flies before it is dropped (s), and the longest single step (s, a fast arrow does not jump through a thin board). */
export interface ArrowFlightRules {
  readonly gravity: number
  readonly maxSeconds: number
  readonly maxStep: number
}

export const ARROW_FLIGHT_DEFAULTS: ArrowFlightRules = { gravity: 9.81, maxSeconds: 8, maxStep: 1 / 240 }

/** What the host's probe finds on a straight piece of the path, from `from` to `to`: the point and how far along that piece it is (m). */
export interface ArrowProbeHit {
  readonly point: Vec3
  readonly distance: number
}

export type ArrowProbe = (from: Vec3, to: Vec3) => ArrowProbeHit | null

/** Where an arrow struck: the point, its direction of travel there, the speed it struck with and the length of path it flew. */
export interface ArrowStrike {
  readonly point: Vec3
  readonly direction: Vec3
  readonly speed: number
  readonly travelled: number
}

/** The arrow's launch: where it leaves the string, the unit direction of the aim, the speed (m/s) and the calibre's share of speed lost per 100 m (`CaliberDef.dragPer100m`). */
export interface ArrowLaunch {
  readonly origin: Vec3
  readonly direction: Vec3
  readonly speed: number
  readonly dragPer100m?: number
}

export class ArrowFlight {
  readonly position: Vec3
  readonly velocity: Vec3
  /** Unit direction of travel (along the shaft). */
  readonly direction: Vec3
  travelled = 0
  age = 0
  /** Set once the arrow struck something or flew past `maxSeconds`. */
  done = false
  private readonly drag: number

  constructor(launch: ArrowLaunch, private readonly rules: ArrowFlightRules = ARROW_FLIGHT_DEFAULTS) {
    this.position = [launch.origin[0], launch.origin[1], launch.origin[2]]
    this.velocity = [launch.direction[0] * launch.speed, launch.direction[1] * launch.speed, launch.direction[2] * launch.speed]
    this.direction = [launch.direction[0], launch.direction[1], launch.direction[2]]
    // the share of speed lost per metre flown
    this.drag = -Math.log(Math.max(1e-6, 1 - (launch.dragPer100m ?? 0))) / 100
  }

  /** Flies `seconds` on; answers where it struck in that time, or null while it is still in the air. */
  step(seconds: number, probe: ArrowProbe): ArrowStrike | null {
    if (this.done) return null
    let left = seconds
    while (left > 0 && !this.done) {
      const dt = Math.min(left, this.rules.maxStep)
      left -= dt
      const strike = this.advance(dt, probe)
      if (strike) return strike
    }
    return null
  }

  private advance(dt: number, probe: ArrowProbe): ArrowStrike | null {
    const [x, y, z] = this.position
    const speed = Math.hypot(this.velocity[0], this.velocity[1], this.velocity[2])
    const slow = Math.exp(-this.drag * speed * dt)
    this.velocity[0] *= slow
    this.velocity[2] *= slow
    this.velocity[1] = this.velocity[1] * slow - this.rules.gravity * dt
    const to: Vec3 = [x + this.velocity[0] * dt, y + this.velocity[1] * dt, z + this.velocity[2] * dt]
    const now = Math.hypot(this.velocity[0], this.velocity[1], this.velocity[2])
    if (now > 0) this.setDirection(this.velocity[0] / now, this.velocity[1] / now, this.velocity[2] / now)
    const hit = probe(this.position, to)
    this.age += dt
    if (hit) {
      this.position[0] = hit.point[0]
      this.position[1] = hit.point[1]
      this.position[2] = hit.point[2]
      this.travelled += hit.distance
      this.done = true
      return { point: [hit.point[0], hit.point[1], hit.point[2]], direction: [this.direction[0], this.direction[1], this.direction[2]], speed: now, travelled: this.travelled }
    }
    this.travelled += now * dt
    this.position[0] = to[0]
    this.position[1] = to[1]
    this.position[2] = to[2]
    if (this.age >= this.rules.maxSeconds) this.done = true
    return null
  }

  private setDirection(x: number, y: number, z: number): void {
    this.direction[0] = x
    this.direction[1] = y
    this.direction[2] = z
  }
}
