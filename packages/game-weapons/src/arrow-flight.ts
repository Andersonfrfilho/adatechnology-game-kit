import type { Vec3 } from '@adatechnology/game-contracts'

/**
 * A round that flies an arc (an arrow, a crossbow bolt, `Shot.flies`): it leaves the bow at its speed along the aim, gravity bends it down and the calibre's drag slows it, and it strikes
 * where its path first meets something the host's `probe` finds or goes into the ground (`ArrowWorld.groundAt`). Its flight ends there or where it leaves the world (`ArrowWorld.bounds`),
 * never on a clock: an arrow shot up flies until it comes down. Engine-agnostic: the host steps it each frame and draws the arrow along `direction` at `position`.
 */

/** The rules of an arc: gravity (m/s²) and the longest single step (s, a fast arrow does not jump through a thin board). */
export interface ArrowFlightRules {
  readonly gravity: number
  readonly maxStep: number
}

export const ARROW_FLIGHT_DEFAULTS: ArrowFlightRules = { gravity: 9.81, maxStep: 1 / 240 }

/**
 * The world an arrow flies in: the box it is dropped past (`min`, `max`; an infinite `max[1]` lets it climb as high as it goes) and the height of the ground under a point, where it
 * goes in wherever the host's probe has nothing (past the end of the ground's own solid, say).
 */
export interface ArrowWorld {
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 }
  readonly groundAt?: ((x: number, z: number) => number) | undefined
}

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
  /** Set once the arrow struck something, went into the ground or left the world. */
  done = false
  private readonly drag: number
  private readonly next: [number, number, number] = [0, 0, 0]

  constructor(launch: ArrowLaunch, private readonly rules: ArrowFlightRules = ARROW_FLIGHT_DEFAULTS) {
    this.position = [launch.origin[0], launch.origin[1], launch.origin[2]]
    this.velocity = [launch.direction[0] * launch.speed, launch.direction[1] * launch.speed, launch.direction[2] * launch.speed]
    this.direction = [launch.direction[0], launch.direction[1], launch.direction[2]]
    // the share of speed lost per metre flown
    this.drag = -Math.log(Math.max(1e-6, 1 - (launch.dragPer100m ?? 0))) / 100
  }

  /** Flies `seconds` on in `world`; answers where it struck (something the probe found, or the ground) in that time, or null while it is still in the air or once it left the world. */
  step(seconds: number, probe: ArrowProbe, world: ArrowWorld): ArrowStrike | null {
    if (this.done) return null
    let left = seconds
    while (left > 0 && !this.done) {
      const dt = Math.min(left, this.rules.maxStep)
      left -= dt
      const strike = this.advance(dt, probe, world)
      if (strike) return strike
    }
    return null
  }

  private advance(dt: number, probe: ArrowProbe, world: ArrowWorld): ArrowStrike | null {
    const [x, y, z] = this.position
    const speed = Math.hypot(this.velocity[0], this.velocity[1], this.velocity[2])
    const slow = Math.exp(-this.drag * speed * dt)
    this.velocity[0] *= slow
    this.velocity[2] *= slow
    this.velocity[1] = this.velocity[1] * slow - this.rules.gravity * dt
    const to = this.next
    to[0] = x + this.velocity[0] * dt
    to[1] = y + this.velocity[1] * dt
    to[2] = z + this.velocity[2] * dt
    const now = Math.hypot(this.velocity[0], this.velocity[1], this.velocity[2])
    if (now > 0) this.setDirection(this.velocity[0] / now, this.velocity[1] / now, this.velocity[2] / now)
    const hit = probe(this.position, to)
    this.age += dt
    if (hit) return this.strike(hit.point[0], hit.point[1], hit.point[2], hit.distance, now)
    // the ground where the probe has none: it goes in where the step crosses it
    const ground = world.groundAt
    const below = ground ? to[1] - ground(to[0], to[2]) : 1
    if (ground && below <= 0) {
      const above = y - ground(x, z)
      // one that starts under it (let go from a hole in it) comes up onto it where it is
      if (above <= 0) return this.strike(x, y - above, z, 0, now)
      const k = above / (above - below)
      return this.strike(x + (to[0] - x) * k, y + (to[1] - y) * k, z + (to[2] - z) * k, now * dt * k, now)
    }
    this.travelled += now * dt
    this.position[0] = to[0]
    this.position[1] = to[1]
    this.position[2] = to[2]
    const { min, max } = world.bounds
    if (to[0] < min[0] || to[0] > max[0] || to[1] < min[1] || to[1] > max[1] || to[2] < min[2] || to[2] > max[2]) this.done = true
    return null
  }

  private strike(x: number, y: number, z: number, distance: number, speed: number): ArrowStrike {
    this.position[0] = x
    this.position[1] = y
    this.position[2] = z
    this.travelled += distance
    this.done = true
    return { point: [x, y, z], direction: [this.direction[0], this.direction[1], this.direction[2]], speed, travelled: this.travelled }
  }

  private setDirection(x: number, y: number, z: number): void {
    this.direction[0] = x
    this.direction[1] = y
    this.direction[2] = z
  }
}
