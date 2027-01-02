import { unit } from './identity'

/**
 * A tower of bodies up a wall too high for one alone: each takes hold of the two under it, the next go up over them, and whoever gets high enough goes in at the top. What holds it is bodies: each
 * bears what stands on it, tires of it and gives way, and whoever had nothing else to hold comes down with it.
 *
 * It only knows places, weights and who holds whom, in the frame of the wall (`u` along it, `off` out of it, `y` up); the crowd says who comes, and takes back who falls and who got in.
 *
 * Design values, no source, unless a comment says otherwise.
 */
export type SwarmTowerNumbers = {
  /** Less than a body is broad and deep: they are pressed into one another, and turned for the room there is. Metres from a body to the next beside it, from a row to the one over it (feet on the shoulders of one that is bent over), and from a layer to the one before it. */
  readonly beside: number
  readonly rise: number
  readonly layer: number
  /** Metres from the wall to the middle of the layer against it. */
  readonly against: number
  /** Rows after which it is a body wider to each side, counted down from its top. */
  readonly widens: number
  /** Metres its foot reaches out of the wall for each metre it goes up: its side is a ramp, not a slab. Only its faces have bodies; behind them nobody sees. */
  readonly slope: number
  /** Metres a second over the others, the slowest and the fastest of them. */
  readonly pace: readonly [least: number, most: number]
  /** Metres one that climbs keeps from the one above it on the same way. */
  readonly apart: number
  /** Bodies one holds up before it tires, the weakest and the strongest; and the seconds to give way under one too many. */
  readonly bears: readonly [least: number, most: number]
  readonly tires: number
  /** Metres each is off its place at the most, whichever way, and radians it is turned to a side: no two hold the same way. */
  readonly strays: number
  readonly turns: number
  /** Share of what it carries that does not go on down: it lies on a ramp, against the wall or over the bulk of it. */
  readonly wall: number
  /** Seconds one is left hanging by its hands once what was under it goes, at least and at most; and the share of them that get hold of another beside it. */
  readonly hangs: readonly [least: number, most: number]
  readonly regrips: number
  /** Share of those on the way up that one that falls over them takes along, one at a time. */
  readonly drags: number
  /** Share of the rows at which one on the way up loses its footing and goes down. */
  readonly slips: number
  /** Share of those that pass against a hole of the wall that go for it. */
  readonly into: number
  /** Metres the top goes to and fro when nothing happens, and for each body that goes. */
  readonly sways: number
  readonly shakes: number
}
export const SWARM_TOWER_DEFAULTS: SwarmTowerNumbers = Object.freeze({
  beside: 0.4, rise: 0.72, layer: 0.6, against: 0.5, widens: 1.1, slope: 0.5, pace: [1.7, 2.9], apart: 0.5,
  bears: [4.5, 11], tires: 5, strays: 0.1, turns: 0.85, wall: 0.3, hangs: [0.12, 0.6], regrips: 0.3, drags: 0.2, slips: 0.025, into: 0.7, sways: 0.03, shakes: 0.05,
} as const)

export const SWARM_PHASE = { NONE: 0, CLIMBS: 1, HOLDS: 2, HANGS: 3 } as const
/** Why one left it: it let go under the others, had nothing under it, was pulled by one that fell, lost its footing, got in at the top or at a hole on the way, or was taken off it. */
export type SwarmLeave = 'gave_way' | 'unsupported' | 'dragged' | 'slipped' | 'top' | 'window' | 'taken'

/** Where a tower stands: a wall it goes up, (x, z) at the foot of it under what it goes for, (nx, nz) straight out of it, the floor and the sill. `half`: metres of the wall to each side of it. */
export type SwarmAnchor = { readonly x: number; readonly z: number; readonly nx: number; readonly nz: number; readonly y: number; readonly top: number; readonly half: number }

/** An opening of the wall on the way up, in its frame: metres along it from `anchor` and over its floor. */
export type SwarmHole = { readonly u0: number; readonly u1: number; readonly y0: number; readonly y1: number }

export type SwarmTowerOptions = {
  /** The windows they may fall into as they go up. */
  readonly holes?: readonly SwarmHole[]
  /** As `wayIn`, for hole `hole`. Left out: it may. */
  readonly through?: (i: number, hole: number) => boolean
  readonly capacity: number
  readonly anchor: SwarmAnchor
  /** How many there are to make it of: with few of them it is slender, and comes down the sooner. Left out: as many as it takes. */
  readonly bodies?: number
  readonly numbers?: Partial<SwarmTowerNumbers>
  /** Whether agent `i`, at the sill, may go in: asked each step, and it stays there while not (a pane it has to break first). Left out: it may. */
  readonly wayIn?: (i: number) => boolean
  /** Agent `i` left it; where it was and how fast it goes, in the world. Read at once. */
  readonly onLeave: (i: number, why: SwarmLeave, at: SwarmPlace) => void
}
/** In the world; `vx, vy, vz` m/s; `carries`: bodies on it; `turn`: radians it is turned from facing the wall. */
export type SwarmPlace = { turn: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; carries: number }

export type SwarmTower = {
  readonly anchor: SwarmAnchor
  readonly rows: number
  /** How many hold, and how many of the places it is to have. */
  readonly held: number
  readonly places: number
  /** Metres of it to each side of its middle, at its foot. */
  readonly half: number
  /** Agent `i`, known as `identity`, at (x, y, z), on the floor or on who lies there, gets on; false: it is too far from its foot, or there is no way up now. */
  join(i: number, identity: number, x: number, y: number, z: number): boolean
  phaseOf(i: number): number
  /** Where agent `i` is, in the world. */
  placeOf(i: number, out: SwarmPlace): SwarmPlace
  /** The two agents under agent `i` that it holds to, -1 where there is none (the wall or the floor). */
  gripsOf(i: number, out: Int32Array): void
  /** Takes agent `i` off it: shot, dead, pulled down. */
  take(i: number): void
  /** The store moved agent `from` to `to`. */
  move(from: number, to: number): void
  step(dt: number): void
  clear(): void
}

const SALT = { PACE: 701, BEARS: 702, HANGS: 703, REGRIPS: 704, PLACE: 705, DRAGS: 706, STRAYS: 707, TURNS: 708, SLIPS: 709, INTO: 710 } as const
/** Share of a second its swing keeps, and how stiff it is (1/s²). */
const [SWING_KEEPS, SWING_STIFF] = [0.25, 30]
/** Metres out of the bodies under it that one that climbs over them is. */
const OVER = 0.32
/** Metres from its foot from which one gets on. */
const STARTS = 0.6
/** Radians a second one turns to how it holds. */
const TURNS_BY = 2.2
/** Metres one may be from where it goes to be there. */
const THERE = 0.02

export const createSwarmTower = ({ capacity, anchor, bodies = Infinity, numbers, holes = [], wayIn, through, onLeave }: SwarmTowerOptions): SwarmTower => {
  const N: SwarmTowerNumbers = { ...SWARM_TOWER_DEFAULTS, ...numbers }
  /** The row whose hands are at the sill is the last. */
  const rows = Math.max(1, Math.ceil((anchor.top - anchor.y - REACH) / N.rise) + 1)
  let slender = 1
  /** Rows from its top, more of them the nearer the floor: an even slope whose foot spreads a little more, as a heap does. */
  const spreadOf = (row: number): number => (rows - 1 - row) * (FLARES + (2 * (1 - FLARES) * (rows - 1 - row)) / rows)
  const sideOf = (row: number): number => Math.min(CREST + Math.floor(spreadOf(row) / (N.widens * slender)), Math.floor(anchor.half / N.beside))
  let slope = N.slope
  const depthOf = (row: number): number => 1 + Math.round(((rows - 1 - row) * N.rise * slope) / N.layer)
  const isBetween = (row: number): boolean => row % 2 === 1 && sideOf(row) > 0
  const lastOf = (row: number): number => sideOf(row) - (isBetween(row) ? 1 : 0)
  /** Laid as bricks are: each over the two under it. */
  const uOf = (row: number, column: number): number => (column + (isBetween(row) ? 0.5 : 0)) * N.beside
  /** Whether a body there is seen: at a side, on the front or on a step of the ramp. The rest of it has none. */
  const isFace = (row: number, column: number, layer: number): boolean =>
    column === -sideOf(row) || column === lastOf(row) || row === rows - 1 || layer >= depthOf(row + 1) - 1 || Math.abs(uOf(row, column)) > sideOf(row + 1) * N.beside
  const takes = (): number => {
    let count = 0
    for (let row = 0; row < rows; row++) for (let layer = 0; layer < depthOf(row); layer++) for (let column = -sideOf(row); column <= lastOf(row); column++) if (isFace(row, column, layer)) count++
    return count
  }
  while (slender > STOUTEST && takes() < bodies * SPARES * 0.9) slender -= 0.02
  while (slender < SLENDEREST && takes() > bodies * SPARES) slender += 0.02
  // (too few even for that: it is steeper, down to a skin on the wall)
  while (slope > 0 && takes() > bodies * ALL_BUT) slope = Math.max(0, slope - 0.02)
  const [side, depth] = [sideOf(0), depthOf(0)]
  const wide = 2 * side + 1
  const size = rows * wide * depth
  const indexOf = (row: number, column: number, layer: number): number => (row * wide + column + side) * depth + layer
  const rowOf = (place: number): number => Math.floor(place / (wide * depth))
  const columnOf = (place: number): number => (Math.floor(place / depth) % wide) - side
  const layerOf = (place: number): number => place % depth
  const offOf = (layer: number): number => N.against + layer * N.layer

  const places: number[] = []
  for (let row = 0; row < rows; row++) for (let layer = 0; layer < depthOf(row); layer++) for (let column = -sideOf(row); column <= lastOf(row); column++) if (isFace(row, column, layer)) places.push(indexOf(row, column, layer))
  /** The places under each, -1 where there is none: the two nearest of the row below that reach as far out of the wall as it, or farther: it lies on the ramp they make. */
  const under = new Int32Array(size * 2).fill(-1)
  for (const place of places) {
    const [row, column, layer] = [rowOf(place), columnOf(place), layerOf(place)]
    if (row === 0) continue
    const u = uOf(row, column)
    const farOf = (q: number): number => ((uOf(row - 1, columnOf(q)) - u) / N.beside) ** 2 + (layerOf(q) - layer) ** 2
    const below = places.filter((q) => rowOf(q) === row - 1 && layerOf(q) >= layer && Math.abs(uOf(row - 1, columnOf(q)) - u) < N.beside * 1.6)
    below.sort((a, b) => farOf(a) - farOf(b)).slice(0, 2).forEach((q, n) => (under[place * 2 + n] = q))
  }

  /** Who holds each place, and who is on its way to it. */
  const holder = new Int32Array(size).fill(-1)
  const bound = new Int32Array(size).fill(-1)
  const phase = new Uint8Array(capacity)
  const place = new Int32Array(capacity).fill(-1)
  const known = new Int32Array(capacity)
  const at = new Float64Array(capacity * 3)
  const was = new Float64Array(capacity * 3)
  const strain = new Float32Array(capacity)
  const carries = new Float32Array(capacity)
  const timer = new Float32Array(capacity)
  const turn = new Float32Array(capacity)
  /** The step each was last taken on by: who leaves has the last of the list take its place in it. */
  const stepped = new Uint32Array(capacity)
  const on: number[] = []
  let steps = 0
  let [held, swing, swingSpeed, clock, lastStep] = [0, 0, 0, 0, 1 / 60]
  const leaving: SwarmPlace = { turn: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carries: 0 }

  const isHeld = (p: number): boolean => p >= 0 && holder[p]! >= 0 && phase[holder[p]!] === SWARM_PHASE.HOLDS
  const hasUnder = (p: number): boolean => p < wide * depth || isHeld(under[p * 2]!) || isHeld(under[p * 2 + 1]!)
  /** As `hasUnder`, or somebody is on the way there: the next sets off behind it, not once it holds. */
  const isComingUnder = (p: number): boolean => hasUnder(p) || [under[p * 2]!, under[p * 2 + 1]!].some((q) => q >= 0 && bound[q]! >= 0)
  /** How deep the bodies are at `row` near `u`: layers of them. */
  const layersAt = (row: number, u: number): number => {
    let layers = 0
    for (let c = -sideOf(row); c <= lastOf(row); c++) if (Math.abs(uOf(row, c) - u) < N.beside * 0.75) for (let layer = depthOf(row) - 1; layer >= layers; layer--) if (isHeld(indexOf(row, c, layer))) layers = layer + 1
    return layers
  }
  /** Where the next goes: from the floor up and from the middle out, so it grows as high as it grows wide; each has its own mind about the side, and goes for what is near it. */
  const freePlace = (identity: number, u: number): number => {
    let [best, least] = [-1, Infinity]
    for (const p of places) {
      if (holder[p]! >= 0 || bound[p]! >= 0 || !isComingUnder(p)) continue
      const height = rowOf(p) + Math.abs(columnOf(p)) * N.widens * 0.5
      const score = height + Math.abs(uOf(rowOf(p), columnOf(p)) - u) * 0.6 + unit(identity, p, SALT.PLACE) * 1.2
      if (score < least) [best, least] = [p, score]
    }
    return best
  }
  const swayAt = (y: number): number => {
    const share = Math.max(0, y) / Math.max(0.1, rows * N.rise)
    return (swing + Math.sin(clock * 1.7) * N.sways) * share * share
  }
  const toWorld = (i: number, out: SwarmPlace): SwarmPlace => {
    const [u, y, off] = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!]
    const su = u + swayAt(y)
    out.x = anchor.x + anchor.nx * off + anchor.nz * su
    out.z = anchor.z + anchor.nz * off - anchor.nx * su
    out.y = anchor.y + y
    const [du, dy, doff] = [(u - was[i * 3]!) / lastStep, (y - was[i * 3 + 1]!) / lastStep, (off - was[i * 3 + 2]!) / lastStep]
    out.vx = anchor.nx * doff + anchor.nz * du
    out.vz = anchor.nz * doff - anchor.nx * du
    out.vy = dy
    out.carries = carries[i]!
    out.turn = turn[i]!
    return out
  }
  const forget = (i: number): void => {
    const p = place[i]!
    if (p >= 0) {
      if (holder[p] === i) {
        holder[p] = -1
        held--
      }
      if (bound[p] === i) bound[p] = -1
    }
    place[i] = -1
    phase[i] = SWARM_PHASE.NONE
    const k = on.indexOf(i)
    on[k] = on[on.length - 1]!
    on.length--
  }
  const leave = (i: number, why: SwarmLeave): void => {
    toWorld(i, leaving)
    const wasHolding = phase[i] !== SWARM_PHASE.CLIMBS
    forget(i)
    if (wasHolding && why !== 'top') swingSpeed += (unit(known[i]!, 0, SALT.HANGS) < 0.5 ? -1 : 1) * N.shakes * 6
    const [u, y] = [at[i * 3]!, at[i * 3 + 1]!]
    onLeave(i, why, leaving)
    if (why === 'top' || why === 'window' || why === 'taken' || y < N.rise) return
    // it goes down over whoever is on the way up under it, and takes some along
    for (let k = on.length - 1; k >= 0; k--) {
      const j = on[k]
      if (j === undefined || phase[j] !== SWARM_PHASE.CLIMBS || at[j * 3 + 1]! >= y || at[j * 3 + 1]! < N.rise || Math.abs(at[j * 3]! - u) > N.beside * 0.8) continue
      if (unit(known[j]!, known[i]!, SALT.DRAGS) < N.drags) return leave(j, 'dragged')
    }
  }
  const draw = (range: readonly [number, number], identity: number, n: number, salt: number): number => range[0] + (range[1] - range[0]) * unit(identity, n, salt)

  /** How far agent `i` holds from the middle of place `p`, along `axis`. */
  const strayOf = (i: number, p: number, axis: number): number => (unit(known[i]!, p * 3 + axis, SALT.STRAYS) * 2 - 1) * N.strays
  const turnTo = (i: number, to: number, dt: number): void => {
    turn[i]! += Math.max(-TURNS_BY * dt, Math.min(TURNS_BY * dt, to - turn[i]!))
  }
  /** What each carries: from the top down, half to each of the two under it, all of it to one that is alone; who goes over them weighs on the one it is on. */
  const weigh = (): void => {
    for (const i of on) carries[i] = 0
    for (const i of on) {
      if (phase[i] !== SWARM_PHASE.CLIMBS || at[i * 3 + 1]! < N.rise * 0.5) continue
      const row = Math.min(rows - 1, Math.round(at[i * 3 + 1]! / N.rise) - 1)
      let [near, least] = [-1, N.beside]
      for (let c = -sideOf(row); c <= lastOf(row); c++) {
        const far = Math.abs(uOf(row, c) - at[i * 3]!)
        if (far >= least) continue
        for (let layer = depthOf(row) - 1; layer >= 0; layer--) if (isHeld(indexOf(row, c, layer))) { [near, least] = [holder[indexOf(row, c, layer)]!, far]; break }
      }
      if (near >= 0) carries[near]! += 1
    }
    for (let p = size - 1; p >= wide * depth; p--) {
      const i = holder[p]!
      if (i < 0 || phase[i] !== SWARM_PHASE.HOLDS) continue
      const goesDown = (1 + carries[i]!) * (1 - N.wall)
      const [a, b] = [under[p * 2]!, under[p * 2 + 1]!]
      const [hasA, hasB] = [isHeld(a), isHeld(b)]
      if (hasA) carries[holder[a]!]! += hasB ? goesDown / 2 : goesDown
      if (hasB) carries[holder[b]!]! += hasA ? goesDown / 2 : goesDown
    }
  }

  const towards = (i: number, u: number, y: number, off: number, by: number): number => {
    const [du, dy, doff] = [u - at[i * 3]!, y - at[i * 3 + 1]!, off - at[i * 3 + 2]!]
    const far = Math.hypot(du, dy, doff)
    const share = far <= by ? 1 : by / far
    at[i * 3]! += du * share
    at[i * 3 + 1]! += dy * share
    at[i * 3 + 2]! += doff * share
    return far * (1 - share)
  }
  const isWayTaken = (i: number): boolean => {
    for (const k of on) {
      if (k === i || phase[k] !== SWARM_PHASE.CLIMBS) continue
      const up = at[k * 3 + 1]! - at[i * 3 + 1]!
      // the one above goes first; of two as high, the one that was known first
      if (up < 0 || (up === 0 && known[k]! > known[i]!)) continue
      if (Math.hypot(up, at[k * 3]! - at[i * 3]!, at[k * 3 + 2]! - at[i * 3 + 2]!) < N.apart) return true
    }
    return false
  }
  /** The hole agent `i` is against, -1: none. Only from by the wall. */
  const holeAt = (i: number): number => {
    const [u, y, off] = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!]
    if (off > N.against + N.layer * 1.5) return -1
    return holes.findIndex((hole) => u > hole.u0 && u < hole.u1 && y > hole.y0 - 0.5 && y < hole.y1 - 0.5)
  }
  /** Agent `i`, on its way up, goes in at a hole beside it, if it is one to and the way is open. Who holds stays: the rest stand on it. */
  const goesIn = (i: number): boolean => {
    const hole = holeAt(i)
    if (hole < 0 || unit(known[i]!, hole, SALT.INTO) >= N.into || through?.(i, hole) === false) return false
    leave(i, 'window')
    return true
  }
  const climb = (i: number, dt: number): void => {
    if (goesIn(i)) return
    const y = at[i * 3 + 1]!
    const row = Math.floor(y / N.rise + 1e-6)
    const isBeside = (p: number): boolean => Math.abs(uOf(rowOf(p), columnOf(p)) - at[i * 3]!) < N.beside * 1.5
    // (on the ones of the row under it, or of the one it is passing)
    if (row > 0 && layersAt(Math.min(rows - 1, row - 1), at[i * 3]!) + layersAt(Math.min(rows - 1, row), at[i * 3]!) === 0) {
      const to = place[i]!
      if (!(to >= 0 && rowOf(to) <= row && hasUnder(to))) return leave(i, 'unsupported')
      if (!isBeside(to)) {
        // nobody under it where it is, and its place is over there: down and along, never standing in the air
        const down = draw(N.pace, known[i]!, 0, SALT.PACE) * dt
        towards(i, uOf(rowOf(to), columnOf(to)), Math.max(0, y - down), at[i * 3 + 2]!, down * 1.4)
        return
      }
    }
    if (place[i]! < 0 || !isComingUnder(place[i]!)) {
      if (place[i]! >= 0) bound[place[i]!] = -1
      place[i] = freePlace(known[i]!, at[i * 3]!)
      if (place[i]! >= 0) bound[place[i]!] = i
    }
    // the first to get there is the one the next stands on, whoever was to be it
    for (let p = place[i]!, n = 0; p >= 0 && !hasUnder(p) && n < rows; p = place[i]!, n++) {
      const q = bound[under[p * 2]!] !== undefined && bound[under[p * 2]!]! >= 0 ? under[p * 2]! : under[p * 2 + 1]!
      const k = bound[q]!
      if (at[k * 3 + 1]! > y) break
      ;[place[i], place[k]] = [q, p]
      ;[bound[q], bound[p]] = [i, k]
    }
    if (isWayTaken(i)) return
    const by = draw(N.pace, known[i]!, 0, SALT.PACE) * dt
    const p = place[i]!
    // nowhere left to hold: up to the top and in
    const goal = p >= 0 ? rowOf(p) : rows
    const u = p >= 0 ? uOf(goal, columnOf(p)) + strayOf(i, p, 0) : 0
    const high = p >= 0 && goal > 0 ? goal * N.rise + strayOf(i, p, 1) : goal * N.rise
    // to a side as it goes, then to the other
    turnTo(i, Math.sin(y * 4 + known[i]! % 7) * N.turns * 0.5, dt)
    if (y >= high - THERE) {
      if (p < 0) return wayIn?.(i) === false ? undefined : leave(i, 'top')
      if (p >= 0 && !hasUnder(p)) return
      if (towards(i, u, high, offOf(layerOf(p)) + Math.abs(strayOf(i, p, 2)), by) > THERE) return
      bound[p] = -1
      holder[p] = i
      held++
      phase[i] = SWARM_PHASE.HOLDS
      strain[i] = 0
      return
    }
    // over whoever holds the row it is at: out past them, then up, closing in on its side as it goes
    const own = Math.min(rows - 1, row)
    const over = N.against + Math.max(layersAt(own, at[i * 3]!), layersAt(Math.min(rows - 1, own + 1), at[i * 3]!)) * N.layer - N.layer + OVER
    const out = Math.max(N.against, over)
    // no higher than the others hold: it waits on the last of them for the one before it
    const isHigher = (to: number): boolean => Math.floor(to / N.rise + 1e-6) <= row || layersAt(Math.min(rows - 1, row), at[i * 3]!) + layersAt(Math.min(rows - 1, row + 1), at[i * 3]!) > 0 || (p >= 0 && goal <= row + 1 && hasUnder(p) && isBeside(p))
    const climbs = at[i * 3 + 2]! < out - 0.12 || !isHigher(y + by) ? y : Math.min(high, y + by)
    const share = Math.min(1, by / Math.max(0.05, high - y + 0.05))
    // with nobody to go up on where it is, it goes along the foot of them to where there is
    towards(i, at[i * 3]! + (u - at[i * 3]!) * (climbs > y || row > 0 ? share * 1.6 : 1), climbs, out, by)
    const reached = Math.floor(at[i * 3 + 1]! / N.rise + 1e-6)
    if (reached > row && reached >= 2 && unit(known[i]!, reached, SALT.SLIPS) < N.slips) leave(i, 'slipped')
  }

  return {
    anchor, rows, places: places.length, half: side * N.beside,
    get held() { return held },
    join(i, identity, x, y, z) {
      if (phase[i] !== SWARM_PHASE.NONE) return false
      const u = (x - anchor.x) * anchor.nz - (z - anchor.z) * anchor.nx
      const off = (x - anchor.x) * anchor.nx + (z - anchor.z) * anchor.nz
      if (off < 0 || Math.abs(u) > side * N.beside + STARTS || off > N.against + Math.max(0, layersAt(0, u) - 1) * N.layer + N.layer + OVER + STARTS) return false
      const p = freePlace(identity, u)
      // with every place taken it is a way up, as long as its top holds
      if (p < 0 && held < places.length) return false
      for (const k of on) if (phase[k] === SWARM_PHASE.CLIMBS && at[k * 3 + 1]! < N.apart && Math.hypot(at[k * 3]! - u, at[k * 3 + 2]! - off) < N.apart) return false
      on.push(i)
      phase[i] = SWARM_PHASE.CLIMBS
      known[i] = identity
      place[i] = p
      if (p >= 0) bound[p] = i
      at[i * 3] = was[i * 3] = u
      at[i * 3 + 1] = was[i * 3 + 1] = y - anchor.y
      at[i * 3 + 2] = was[i * 3 + 2] = off
      strain[i] = carries[i] = timer[i] = turn[i] = 0
      return true
    },
    phaseOf: (i) => phase[i]!,
    placeOf: toWorld,
    gripsOf(i, out) {
      const p = place[i]!
      for (let k = 0; k < 2; k++) {
        const to = p >= 0 && phase[i] !== SWARM_PHASE.CLIMBS ? under[p * 2 + k]! : -1
        out[k] = isHeld(to) ? holder[to]! : -1
      }
    },
    take(i) {
      if (phase[i] !== SWARM_PHASE.NONE) leave(i, 'taken')
    },
    move(from, to) {
      if (from === to) return
      phase[to] = phase[from]!
      phase[from] = SWARM_PHASE.NONE
      if (phase[to] === SWARM_PHASE.NONE) return
      on[on.indexOf(from)] = to
      const p = (place[to] = place[from]!)
      place[from] = -1
      if (p >= 0 && holder[p] === from) holder[p] = to
      if (p >= 0 && bound[p] === from) bound[p] = to
      known[to] = known[from]!
      strain[to] = strain[from]!
      carries[to] = carries[from]!
      timer[to] = timer[from]!
      turn[to] = turn[from]!
      stepped[to] = stepped[from]!
      at.copyWithin(to * 3, from * 3, from * 3 + 3)
      was.copyWithin(to * 3, from * 3, from * 3 + 3)
    },
    step(dt) {
      if (on.length === 0 || dt <= 0) return
      clock += dt
      steps++
      lastStep = dt
      swingSpeed = (swingSpeed - swing * SWING_STIFF * dt) * Math.pow(SWING_KEEPS, dt)
      swing += swingSpeed * dt
      for (const i of on) for (let c = 0; c < 3; c++) was[i * 3 + c] = at[i * 3 + c]!
      weigh()
      for (let k = on.length - 1; k >= 0; k--) {
        const i = on[k]
        // (one that fell may have taken others with it)
        if (i === undefined || stepped[i] === steps) continue
        stepped[i] = steps
        if (phase[i] === SWARM_PHASE.CLIMBS) climb(i, dt)
        else if (phase[i] === SWARM_PHASE.HOLDS) {
          turnTo(i, (unit(known[i]!, place[i]!, SALT.TURNS) * 2 - 1) * N.turns, dt)
          if (!hasUnder(place[i]!)) {
            phase[i] = SWARM_PHASE.HANGS
            timer[i] = draw(N.hangs, known[i]!, place[i]!, SALT.HANGS)
            continue
          }
          const tooMany = carries[i]! - draw(N.bears, known[i]!, 0, SALT.BEARS)
          strain[i] = Math.max(0, strain[i]! + (tooMany > 0 ? tooMany / N.tires : -0.25) * dt)
          if (strain[i]! > 1) leave(i, 'gave_way')
        } else {
          // by its hands, its feet with nothing under them: it sinks as its grip goes
          if (hasUnder(place[i]!)) {
            phase[i] = SWARM_PHASE.HOLDS
            continue
          }
          timer[i]! -= dt
          at[i * 3 + 1]! -= 0.25 * dt
          if (timer[i]! > 0) continue
          const p = place[i]!
          const beside = [p - depth, p + depth].find((q) => q >= 0 && q < size && rowOf(q) === rowOf(p) && isHeld(q))
          if (beside !== undefined && unit(known[i]!, p, SALT.REGRIPS) < N.regrips) {
            // it gets hold of the one beside it, which may not bear the two of them
            timer[i] = draw(N.hangs, known[i]!, p + 1, SALT.HANGS) * 3
            strain[holder[beside]!]! += 0.6
            continue
          }
          leave(i, 'unsupported')
        }
      }
    },
    clear() {
      for (const i of on) {
        place[i] = -1
        phase[i] = SWARM_PHASE.NONE
      }
      on.length = 0
      holder.fill(-1)
      bound.fill(-1)
      held = swing = swingSpeed = 0
    },
  }
}
/** How many times as slender as its numbers it may be at least (a low one of many is a heap) and at most, and the share of the bodies it is made of: the rest go up it. */
const [STOUTEST, SLENDEREST, SPARES] = [0.4, 4, 0.8]
/** Share of the bodies the faces of its ramp may take before it is made steeper. */
const ALL_BUT = 0.92
/** Bodies to each side of the middle that even its top has: never a post one body wide. */
const CREST = 1
/** How much as wide as an even slope it is by its top; the foot has the rest. Near an even one: seen from before it, it is a pyramid, not a post on a heap. */
const FLARES = 0.7
/** How high over its feet (m) the sill may be for one at the top of it to get in: what it gets its chest over (`traits.scales.reach`). */
const REACH = 1.5
