/**
 * Scripted flight of an aircraft through a scene, without three.js and without a game: a path through waypoints (a smooth curve, sampled by arc length),
 * a speed profile (a plane keeps its speed; a helicopter accelerates, brakes to a hover and leaves), and the attitude that follows from it: a plane banks
 * into its turns and pitches with its climb, a helicopter leans into its acceleration and rolls into its turns, and a hovering helicopter drifts and bobs
 * gently. A scripted aircraft is not a driven body: it has no ground footprint and no navigation cell, the host just draws the pose it samples.
 *
 * Frame of the pose, the one of `game-vehicles-three` groups: front on +z, up on +y, right on -x. `yaw` is the heading of the nose (0 looks along +z,
 * growing towards +x), `pitch` is positive nose up, `roll` is positive banking to the right (right side down). Every number is an option and the whole
 * flight is a pure function of the options and the seed: the same seed gives the same flight, sampled at any time in any order.
 */

export type AircraftKind = 'plane' | 'helicopter'

export interface FlightWaypoint {
  x: number
  /** Altitude, metres above the ground the aircraft's reference sits on. */
  y: number
  z: number
  /** Seconds the aircraft hovers here before it goes on (a helicopter's stop; a plane has no use for it). */
  hold?: number
}

export interface FlightPose {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  /** Ground speed along the path, m/s (0 while hovering). */
  speed: number
  /** Rotor or propeller speed as a share of its nominal speed (0 to 1.15). */
  rotor: number
  /** The aircraft is stopped over a waypoint that holds. */
  hovering: boolean
  /** The flight is over: the pose stays at the last waypoint. */
  done: boolean
}

export interface FlightPathOptions {
  kind: AircraftKind
  /** At least two waypoints; the first and the last are the entry and the exit. */
  waypoints: readonly FlightWaypoint[]
  /** Cruise speed, m/s. Default 70 for a plane, 35 for a helicopter. */
  speed?: number
  /** Acceleration and braking, m/s2 (a helicopter's; a plane keeps its speed). Default 3. */
  accel?: number
  /** Greatest bank, radians. Default 0.6 for a plane, 0.4 for a helicopter. */
  maxBank?: number
  /** Greatest pitch, radians. Default 0.5 for a plane, 0.3 for a helicopter. */
  maxPitch?: number
  /** Seed of the hover drift. Default 0. */
  seed?: number | string
  /** Hover drift: metres of sway and bob. Default 0.4 horizontally, 0.3 vertically. */
  drift?: { sway: number; bob: number }
}

export interface FlightPath {
  readonly kind: AircraftKind
  readonly waypoints: readonly FlightWaypoint[]
  /** Seconds from the entry to the exit. */
  readonly duration: number
  /** Metres along the path. */
  readonly length: number
  /** The pose at `t` seconds (clamped to the flight). Writes into `out` (a new pose when omitted) and returns it: no allocation per call. */
  sample(t: number, out?: FlightPose): FlightPose
}

export interface FlyByOptions {
  kind: AircraftKind
  /** The scene as a rectangle on the ground, metres. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  seed?: number | string
  /** Cruise altitude, metres. Default 120 for a plane, 45 for a helicopter. */
  altitude?: number
  /** Altitude at the entry and at the exit, for a take-off from or a landing beyond the edge. Default the cruise altitude. */
  startAltitude?: number
  endAltitude?: number
  /** Seconds a helicopter hovers over the scene before it leaves. Default 0 (it crosses without stopping). */
  hover?: number
  /** How far beyond the scene the aircraft enters and leaves, metres. Default 80. */
  offscreen?: number
  /** Side sway of a plane's course as a share of the entry distance. Default 0.12 (a helicopter 0). */
  weave?: number
  speed?: number
  accel?: number
  maxBank?: number
  maxPitch?: number
}

export interface FlyBy {
  readonly path: FlightPath
  /** The pose at the current time. */
  readonly pose: Readonly<FlightPose>
  /** The pose one step earlier, for interpolating between fixed steps. */
  readonly previous: Readonly<FlightPose>
  readonly time: number
  readonly done: boolean
  /** Advances the flight by one fixed step, `dt` seconds, and returns the new pose. */
  step(dt: number): Readonly<FlightPose>
  /** Back to the entry. */
  reset(): void
}

const GRAVITY = 9.81
const DEFAULTS = {
  plane: { speed: 70, accel: 3, maxBank: 0.6, maxPitch: 0.5, altitude: 120 },
  helicopter: { speed: 35, accel: 3, maxBank: 0.4, maxPitch: 0.3, altitude: 45 },
} as const
/** Dense samples of the curve between two waypoints. */
const CURVE_STEPS = 24
/** Distance each side of a point over which the heading and the slope are measured, metres. */
const LOOK = 4
/** Spacing of the turn-rate table, metres, and the seconds of flight over which the bank is eased. */
const TURN_CELL = 2
const BANK_LAG = 0.75
/** Speed under which a helicopter counts as hovering for the drift, m/s. */
const HOVER_SPEED = 3

function seedOf(seed: number | string | undefined): number {
  if (typeof seed === 'number') return seed >>> 0
  let h = 2166136261
  for (const ch of String(seed ?? 0)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

/** mulberry32: small, fast, the same sequence for the same seed everywhere. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) % 1e9) / 1e9
  }
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
const smooth = (v: number): number => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}
const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

interface Segment {
  t0: number
  dur: number
  s0: number
  v0: number
  acc: number
}

/** A path through the waypoints (Catmull-Rom curve, sampled by arc length) flown with the speed profile of its kind. */
export function createFlightPath(options: FlightPathOptions): FlightPath {
  const { kind, waypoints } = options
  if (waypoints.length < 2) throw new RangeError('a flight needs at least two waypoints')
  for (const w of waypoints) if (![w.x, w.y, w.z].every(Number.isFinite) || (w.hold !== undefined && !(w.hold >= 0))) throw new RangeError('a waypoint needs finite coordinates and a hold of zero or more')
  const d = DEFAULTS[kind]
  const speed = options.speed ?? d.speed
  const accel = options.accel ?? d.accel
  const maxBank = options.maxBank ?? d.maxBank
  const maxPitch = options.maxPitch ?? d.maxPitch
  if (!(speed > 0) || !(accel > 0)) throw new RangeError('speed and accel must be above zero')
  const drift = options.drift ?? { sway: 0.4, bob: 0.3 }
  const rand = rng(seedOf(options.seed))
  const phases = Array.from({ length: 6 }, () => rand() * Math.PI * 2)

  // dense curve: Catmull-Rom through the waypoints, the ends doubled
  const n = waypoints.length
  const count = (n - 1) * CURVE_STEPS + 1
  const px = new Float64Array(count)
  const py = new Float64Array(count)
  const pz = new Float64Array(count)
  const cum = new Float64Array(count)
  const at = (i: number): FlightWaypoint => waypoints[clamp(i, 0, n - 1)]!
  const knot: number[] = [0]
  for (let seg = 0; seg < n - 1; seg++) {
    const p0 = at(seg - 1), p1 = at(seg), p2 = at(seg + 1), p3 = at(seg + 2)
    for (let k = 0; k < CURVE_STEPS; k++) {
      const u = k / CURVE_STEPS
      const u2 = u * u, u3 = u2 * u
      const i = seg * CURVE_STEPS + k
      const cr = (a: number, b: number, c: number, e: number): number => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u2 + (3 * b - a - 3 * c + e) * u3)
      px[i] = cr(p0.x, p1.x, p2.x, p3.x)
      py[i] = cr(p0.y, p1.y, p2.y, p3.y)
      pz[i] = cr(p0.z, p1.z, p2.z, p3.z)
    }
  }
  const last = waypoints[n - 1]!
  px[count - 1] = last.x
  py[count - 1] = last.y
  pz[count - 1] = last.z
  for (let i = 1; i < count; i++) {
    cum[i] = cum[i - 1]! + Math.hypot(px[i]! - px[i - 1]!, py[i]! - py[i - 1]!, pz[i]! - pz[i - 1]!)
    if (i % CURVE_STEPS === 0) knot.push(cum[i]!)
  }
  const length = cum[count - 1]!
  if (!(length > 0)) throw new RangeError('the waypoints are all the same point')

  // speed profile: stops at the holds, the entry and the exit at cruise speed
  const stops: { s: number; hold: number }[] = [{ s: 0, hold: 0 }]
  waypoints.forEach((w, i) => {
    if (i > 0 && i < n - 1 && (w.hold ?? 0) > 0) stops.push({ s: knot[i]!, hold: w.hold! })
  })
  stops.push({ s: length, hold: 0 })
  const segments: Segment[] = []
  const holds: { t0: number; t1: number }[] = []
  let time = 0
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!, b = stops[i + 1]!
    const dist = b.s - a.s
    // the entry and the exit are at cruise speed unless the leg is too short to brake to the next stop (or to get up to speed)
    const wantEnd = i === stops.length - 2 ? speed : 0
    const v0 = i === 0 ? Math.min(speed, Math.sqrt(wantEnd * wantEnd + 2 * accel * dist)) : 0
    const v1 = Math.min(wantEnd, Math.sqrt(v0 * v0 + 2 * accel * dist))
    const accDist = (speed * speed - v0 * v0) / (2 * accel)
    const decDist = (speed * speed - v1 * v1) / (2 * accel)
    const phasesOf: [number, number, number][] = [] // [duration, start speed, acceleration]
    if (accDist + decDist <= dist) {
      if (v0 < speed) phasesOf.push([(speed - v0) / accel, v0, accel])
      phasesOf.push([(dist - accDist - decDist) / speed, speed, 0])
      if (v1 < speed) phasesOf.push([(speed - v1) / accel, speed, -accel])
    } else {
      const peak = Math.sqrt((2 * accel * dist + v0 * v0 + v1 * v1) / 2)
      if (peak > v0) phasesOf.push([(peak - v0) / accel, v0, accel])
      if (peak > v1) phasesOf.push([(peak - v1) / accel, peak, -accel])
    }
    let s = a.s
    for (const [dur, sv, acc] of phasesOf) {
      if (dur <= 0) continue
      segments.push({ t0: time, dur, s0: s, v0: sv, acc })
      s += sv * dur + 0.5 * acc * dur * dur
      time += dur
    }
    if (b.hold > 0) {
      holds.push({ t0: time, t1: time + b.hold })
      segments.push({ t0: time, dur: b.hold, s0: b.s, v0: 0, acc: 0 })
      time += b.hold
    }
  }
  const duration = time

  // position on the dense curve at arc length s (written to the scratch point)
  const pt = { x: 0, y: 0, z: 0 }
  const place = (s: number): void => {
    const q = clamp(s, 0, length)
    let lo = 0, hi = count - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (cum[mid]! <= q) lo = mid
      else hi = mid
    }
    const span = cum[hi]! - cum[lo]!
    const f = span > 0 ? (q - cum[lo]!) / span : 0
    pt.x = px[lo]! + (px[hi]! - px[lo]!) * f
    pt.y = py[lo]! + (py[hi]! - py[lo]!) * f
    pt.z = pz[lo]! + (pz[hi]! - pz[lo]!) * f
  }
  const headingAt = (s: number): number => {
    place(s - LOOK)
    const x0 = pt.x, z0 = pt.z
    place(s + LOOK)
    return Math.atan2(pt.x - x0, pt.z - z0)
  }

  // The heading along the path, smoothed once here. The Catmull-Rom curve is only C1, so its curvature jumps at every waypoint, and a bank computed
  // from it would jump too. Two box filters over the distance flown in `BANK_LAG` seconds make the heading smooth enough that its derivative, the turn
  // the bank follows, eases in and out like a real one. The yaw posted is this same heading, so the bank always leans to the side the nose turns to.
  const cells = Math.ceil(length / TURN_CELL) + 1
  let heads = new Float64Array(cells)
  for (let k = 0; k < cells; k++) {
    // within LOOK of an end the heading window would fall off the path: use the nearest full one
    const h = headingAt(clamp(k * TURN_CELL, LOOK, Math.max(LOOK, length - LOOK)))
    heads[k] = k === 0 ? h : heads[k - 1]! + wrap(h - heads[k - 1]!)
  }
  const half = Math.max(1, Math.round((speed * BANK_LAG) / TURN_CELL / 2))
  for (let pass = 0; pass < 2; pass++) {
    const prefix = new Float64Array(cells + 1)
    for (let k = 0; k < cells; k++) prefix[k + 1] = prefix[k]! + heads[k]!
    const next = new Float64Array(cells)
    for (let k = 0; k < cells; k++) {
      // the window shrinks at the ends so the filter does not pull in what is past them
      const w = Math.min(half, k, cells - 1 - k)
      next[k] = (prefix[k + w + 1]! - prefix[k - w]!) / (2 * w + 1)
    }
    heads = next
  }
  const headAt = (s: number): number => {
    const f = clamp(s, 0, length) / TURN_CELL
    const k = Math.min(cells - 2, Math.floor(f))
    return heads[k]! + (heads[k + 1]! - heads[k]!) * (f - k)
  }
  // rad per metre: the slope of the smoothed heading at each cell, interpolated between cells so the bank has no steps
  const turns = new Float64Array(cells)
  for (let k = 0; k < cells; k++) turns[k] = (heads[Math.min(cells - 1, k + 1)]! - heads[Math.max(0, k - 1)]!) / ((Math.min(cells - 1, k + 1) - Math.max(0, k - 1)) * TURN_CELL)
  const turnAt = (s: number): number => {
    const f = clamp(s, 0, length) / TURN_CELL
    const k = Math.min(cells - 2, Math.floor(f))
    return turns[k]! + (turns[k + 1]! - turns[k]!) * (f - k)
  }

  return {
    kind,
    waypoints,
    duration,
    length,
    sample(t, out = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, rotor: 1, hovering: false, done: false }) {
      const tt = clamp(t, 0, duration)
      let seg = segments[segments.length - 1]!
      for (let i = 0; i < segments.length; i++) {
        const c = segments[i]!
        if (tt < c.t0 + c.dur) {
          seg = c
          break
        }
      }
      const tau = clamp(tt - seg.t0, 0, seg.dur)
      const s = seg.s0 + seg.v0 * tau + 0.5 * seg.acc * tau * tau
      const v = Math.max(0, seg.v0 + seg.acc * tau)
      const acc = tt >= duration ? 0 : seg.acc
      place(s)
      const x = pt.x, y = pt.y, z = pt.z
      const yaw = headAt(s)
      const turn = turnAt(s)
      place(s - LOOK)
      const yBack = pt.y, xBack = pt.x, zBack = pt.z
      place(s + LOOK)
      const slope = (pt.y - yBack) / Math.max(1e-6, Math.hypot(pt.x - xBack, pt.z - zBack))
      let pitch: number
      let roll = clamp(Math.atan((-turn * v * v) / GRAVITY), -maxBank, maxBank)
      let dx = 0, dy = 0, dz = 0, yawDrift = 0
      if (kind === 'plane') {
        pitch = clamp(Math.atan(slope), -maxPitch, maxPitch)
      } else {
        // the helicopter leans its nose down to accelerate and up to brake; a climb adds a little
        pitch = clamp(-Math.atan(acc / GRAVITY) * 0.8 + Math.atan(slope) * 0.3, -maxPitch, maxPitch)
        const still = 1 - smooth(v / HOVER_SPEED)
        if (still > 0) {
          const w = tt * Math.PI * 2
          dx = still * drift.sway * Math.sin(w * 0.17 + phases[0]!)
          dz = still * drift.sway * Math.sin(w * 0.13 + phases[1]!)
          dy = still * drift.bob * Math.sin(w * 0.25 + phases[2]!)
          roll += still * 0.02 * Math.sin(w * 0.31 + phases[3]!)
          pitch += still * 0.015 * Math.sin(w * 0.23 + phases[4]!)
          yawDrift = still * 0.04 * Math.sin(w * 0.07 + phases[5]!)
        }
      }
      pitch = clamp(pitch, -maxPitch, maxPitch)
      roll = clamp(roll, -maxBank, maxBank)
      out.x = x + dx
      out.y = y + dy
      out.z = z + dz
      out.yaw = yaw + yawDrift
      out.pitch = pitch
      out.roll = roll
      out.speed = v
      out.rotor = 0.85 + 0.15 * clamp(v / speed, 0, 1)
      out.hovering = false
      for (let i = 0; i < holds.length; i++) if (tt >= holds[i]!.t0 && tt < holds[i]!.t1) out.hovering = true
      out.done = t >= duration
      return out
    },
  }
}

/**
 * A flight across a scene: the aircraft enters from beyond one edge, passes over the scene and leaves beyond the other, by seed. A plane weaves a little
 * (so it banks) and may climb from or descend to a different altitude at the edges; a helicopter may stop over the scene for `hover` seconds. The flight
 * advances by fixed steps (`step`) and keeps the pose before, for interpolation.
 */
export function createFlyBy(options: FlyByOptions): FlyBy {
  const { kind, bounds } = options
  if (!(bounds.maxX > bounds.minX) || !(bounds.maxZ > bounds.minZ)) throw new RangeError('the bounds of the scene must have an area')
  const d = DEFAULTS[kind]
  const altitude = options.altitude ?? d.altitude
  const rand = rng(seedOf(options.seed) ^ 0x9e3779b9)
  const cx = (bounds.minX + bounds.maxX) / 2
  const cz = (bounds.minZ + bounds.maxZ) / 2
  const hx = (bounds.maxX - bounds.minX) / 2
  const hz = (bounds.maxZ - bounds.minZ) / 2
  const reach = Math.hypot(hx, hz) + (options.offscreen ?? 80)
  const inAngle = rand() * Math.PI * 2
  const entry = { x: cx + Math.sin(inAngle) * reach, z: cz + Math.cos(inAngle) * reach }
  // over the scene: a point inside the middle half of it
  const over = { x: cx + (rand() - 0.5) * hx, z: cz + (rand() - 0.5) * hz }
  // the aircraft leaves straight on through that point: a bend at cruise speed needs a turn radius of v2 / (g tan(bank)), far wider than a scene, so
  // the crossing is a straight line and the sway below is the only turning (and it is sized to what the bank allows)
  const lead = Math.hypot(over.x - entry.x, over.z - entry.z) || 1
  const run = reach + 2 * Math.hypot(hx, hz)
  const exit = { x: over.x + ((over.x - entry.x) / lead) * run, z: over.z + ((over.z - entry.z) / lead) * run }
  const cruise = options.speed ?? d.speed
  // sway of amplitude A over a leg of length L has a peak curvature A (2 pi / L)^2: keep it under 60% of what the greatest bank turns at this speed
  const feasible = ((0.6 * GRAVITY * Math.tan(options.maxBank ?? d.maxBank)) / (cruise * cruise)) * (lead / (2 * Math.PI)) ** 2
  const weave = Math.min((options.weave ?? (kind === 'plane' ? 0.12 : 0)) * reach, feasible)
  const side = rand() < 0.5 ? -1 : 1
  const waypoints: FlightWaypoint[] = [{ x: entry.x, y: options.startAltitude ?? altitude, z: entry.z }]
  const across = (a: { x: number; z: number }, b: { x: number; z: number }, sign: number): FlightWaypoint => {
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    return { x: mx - ((b.z - a.z) / len) * weave * sign, y: altitude, z: mz + ((b.x - a.x) / len) * weave * sign }
  }
  if (weave > 0) waypoints.push(across(entry, over, side))
  waypoints.push({ x: over.x, y: altitude, z: over.z, ...(kind === 'helicopter' && (options.hover ?? 0) > 0 ? { hold: options.hover } : {}) })
  if (weave > 0) waypoints.push(across(over, exit, -side))
  waypoints.push({ x: exit.x, y: options.endAltitude ?? altitude, z: exit.z })
  return flyAlong(createFlightPath({ kind, waypoints, seed: options.seed, speed: options.speed, accel: options.accel, maxBank: options.maxBank, maxPitch: options.maxPitch }))
}

/**
 * A flight along a path the host wrote (`createFlightPath`: its own waypoints, a helicopter's holds over the scene), stepped like a fly-by: what `createAircraftFlight` of
 * `game-vehicles-three` flies. `createFlyBy` is this along the path it makes up from the scene's bounds.
 */
export function flyAlong(path: FlightPath): FlyBy {
  const pose = path.sample(0)
  const previous = path.sample(0)
  let time = 0
  return {
    path,
    pose,
    previous,
    get time() {
      return time
    },
    get done() {
      return pose.done
    },
    step(dt) {
      Object.assign(previous, pose)
      time += dt
      return path.sample(time, pose)
    },
    reset() {
      time = 0
      path.sample(0, pose)
      Object.assign(previous, pose)
    },
  }
}
