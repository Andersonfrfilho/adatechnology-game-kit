/**
 * Bodies that lie on one another. The crowd knows a height by the square of its floor, the same for all who lie there; here each lies on the ones that were down before it, from the moment it falls, and whoever walks over
 * them walks on the top one. Nothing is allocated from one frame to the next.
 */

/** Side of a square of the heap, metres, and how many there are to fall into (a power of two: two far apart may share one, which the key tells). */
const SIDE = 0.2
const BUCKETS = 4096
/** Along a body from its middle to either end, and across it, metres: where it is looked at, and how thick it is there. Design values, about a grown body on its back. */
const ALONG = [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8] as const
const ACROSS = [-0.1, 0.1] as const
const thicknessAt = (along: number): number => (Math.abs(along) < 0.5 ? 0.21 : 0.13)
/** What bears it: its trunk. Its head and its limbs hang from there, this much a metre at the most. */
const BEARS = 0.25
export const HEAP_DROOP = 0.4
/** Metres a second at most up onto the bodies under one, and down off them: its trunk and each part of it. */
export const HEAP_UP = 1.6
export const HEAP_DOWN = 2.6
/** The height past which nobody lies any higher, metres. */
const HIGHEST = 1.7

export type BodyHeap = {
  /** Starts a frame: nobody lies. */
  begin(): void
  /** Body `id` lies at (x, z), its length along `yaw`. */
  lie(id: number, x: number, z: number, yaw: number): void
  /** Lays them all, in the order in which they went down. */
  stack(): void
  /** How high body `id` lies over the floor, by its trunk; 0 for one that does not. */
  baseOf(id: number): number
  /** The height of the ones under body `id` at (x, z): it goes from one square to the next by degrees, and is nowhere under what its square has. */
  under(id: number, x: number, z: number): number
  /** The height of everybody who lies at (x, z). */
  top(x: number, z: number): number
}

export const createBodyHeap = (capacity: number): BodyHeap => {
  const [ids, xs, zs, yaws, turns, bases] = [new Float64Array(capacity), new Float64Array(capacity), new Float64Array(capacity), new Float64Array(capacity), new Float64Array(capacity), new Float64Array(capacity)]
  const order = new Int32Array(capacity)
  const room = capacity * ALONG.length * ACROSS.length
  const [keys, turnAt, tops, next] = [new Int32Array(room), new Float64Array(room), new Float32Array(room), new Int32Array(room)]
  const head = new Int32Array(BUCKETS).fill(-1)
  /** When each went down, by who it is, and the frame it was last seen lying in. */
  const since = new Map<number, { turn: number; frame: number; slot: number }>()
  let [count, stamps, clock, frame] = [0, 0, 0, 0]
  const keyAt = (column: number, row: number): number => (column << 16) | (row & 0xffff)
  const keyOf = (x: number, z: number): number => keyAt(Math.round(x / SIDE), Math.round(z / SIDE))
  const bucketOf = (key: number): number => (Math.imul(key, 0x9e3779b1) >>> 16) & (BUCKETS - 1)
  const heightIn = (turn: number, key: number): number => {
    let high = 0
    for (let n = head[bucketOf(key)]!; n >= 0; n = next[n]!) if (keys[n] === key && turnAt[n]! < turn && tops[n]! > high) high = tops[n]!
    return high
  }
  const heightBefore = (turn: number, x: number, z: number): number => heightIn(turn, keyOf(x, z))
  /** `heightBefore` with no step at the edge of a square: the ones beside it count for more the nearer the point is to them, all of it on the edge. */
  const heightRound = (turn: number, x: number, z: number): number => {
    const u = x / SIDE
    const v = z / SIDE
    const column = Math.round(u)
    const row = Math.round(v)
    const across = 2 * Math.abs(u - column)
    const along = 2 * Math.abs(v - row)
    const beside = u < column ? column - 1 : column + 1
    const beyond = v < row ? row - 1 : row + 1
    return Math.max(heightIn(turn, keyAt(column, row)), across * heightIn(turn, keyAt(beside, row)), along * heightIn(turn, keyAt(column, beyond)), across * along * heightIn(turn, keyAt(beside, beyond)))
  }
  return {
    begin() {
      for (let n = 0; n < stamps; n++) head[bucketOf(keys[n]!)] = -1
      if (++frame % 600 === 0) for (const [id, seen] of since) if (frame - seen.frame > 2) since.delete(id)
      count = stamps = 0
    },
    lie(id, x, z, yaw) {
      if (count >= capacity) return
      let known = since.get(id)
      if (!known) since.set(id, (known = { turn: ++clock, frame, slot: 0 }))
      // it was up in between: it goes down anew, on the ones who lie there now
      else if (frame - known.frame > 1) known.turn = ++clock
      known.frame = frame
      known.slot = count
      ids[count] = id
      xs[count] = x
      zs[count] = z
      yaws[count] = yaw
      turns[count] = known.turn
      order[count] = count++
    },
    stack() {
      // as good as in order from one frame to the next
      for (let k = 1; k < count; k++) {
        const body = order[k]!
        let at = k
        for (; at > 0 && turns[order[at - 1]!]! > turns[body]!; at--) order[at] = order[at - 1]!
        order[at] = body
      }
      for (let k = 0; k < count; k++) {
        const body = order[k]!
        const s = Math.sin(yaws[body]!)
        const c = Math.cos(yaws[body]!)
        const turn = turns[body]!
        let base = 0
        for (const along of ALONG) if (Math.abs(along) <= BEARS) for (const across of ACROSS) base = Math.max(base, heightBefore(turn, xs[body]! + s * along + c * across, zs[body]! + c * along - s * across))
        bases[body] = base = Math.min(HIGHEST, base)
        for (const along of ALONG) for (const across of ACROSS) {
          const x = xs[body]! + s * along + c * across
          const z = zs[body]! + c * along - s * across
          const hangs = HEAP_DROOP * Math.abs(along)
          const lies = Math.min(base + hangs, Math.max(base - hangs, heightBefore(turn, x, z)))
          const key = keyOf(x, z)
          keys[stamps] = key
          turnAt[stamps] = turn
          tops[stamps] = Math.max(0, lies) + thicknessAt(along)
          next[stamps] = head[bucketOf(key)]!
          head[bucketOf(key)] = stamps++
        }
      }
    },
    baseOf(id) {
      const known = since.get(id)
      return known && known.frame === frame ? bases[known.slot]! : 0
    },
    under(id, x, z) {
      const known = since.get(id)
      return known && known.frame === frame ? heightRound(known.turn, x, z) : 0
    },
    top: (x, z) => heightBefore(Infinity, x, z),
  }
}
