import type { Rgb } from '../color'
import { OrderedPool } from '../pool'
import type { RandomStream } from '../random'
import { spinForTipSpeed } from '../rest-pose'
import type { DebrisRest } from '../rest-pose'
import type { Glow } from './glows'

/** Debris with embers (L366-400). The last block is what the renderer reads: the colour already blended towards the glow of a hot piece. */
export interface Chunk {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  rx: number
  ry: number
  rz: number
  ax: number
  ay: number
  az: number
  sx: number
  sy: number
  sz: number
  color: Rgb
  plate: boolean
  hot: boolean
  rest: boolean
  blood: boolean
  splat: boolean
  t: number
  trail: number
  glow: Glow | null
  rng: RandomStream
  outColor: [number, number, number]
  /** The thing it was made for: `VfxWorld.clearSource` takes it away when that thing leaves. */
  source: string | undefined
  /** How it comes to rest (`VfxOptions.debrisRest`). */
  restRule: DebrisRest
}

export type ChunkInit = Partial<Pick<Chunk, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'sx' | 'sy' | 'sz' | 'color' | 'plate' | 'hot' | 'blood' | 'restRule'>>

/** Side of a chunk the caller gives no size (m). */
const DEFAULT_SIDE = 0.2
/** Speed of a chunk's tips when it is thrown (m/s): what the Lab's ±12 rad/s gave its default 20 cm chunk. */
export const CHUNK_TIP_SPEED = 2.08
/** The Lab's spin of every chunk (rad/s, any size), for `labQuarterTurn` only. */
const LAB_SPIN = 12

const DEFAULT_COLOR: Rgb = [0x55 / 255, 0x55 / 255, 0x55 / 255]

/** A glow that follows a chunk keeps the spot the chunk had when the chunk leaves the pool, as the Lab's does (the object stays where it was). */
function freezeFollowingGlow(chunk: Chunk): void {
  const glow = chunk.glow
  chunk.glow = null
  if (!glow || glow.follow !== chunk) return
  glow.x = chunk.x + glow.fx
  glow.y = chunk.y + glow.fy
  glow.z = chunk.z + glow.fz
  glow.fx = glow.fy = glow.fz = 0
  glow.follow = null
}

export function createChunkPool(capacity: number, placeholder: RandomStream): OrderedPool<Chunk> {
  return new OrderedPool<Chunk>(
    capacity,
    () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, ax: 0, ay: 0, az: 0, sx: DEFAULT_SIDE, sy: DEFAULT_SIDE, sz: DEFAULT_SIDE, color: DEFAULT_COLOR, plate: false, hot: false, rest: false,
      blood: false, splat: false, t: 0, trail: 0, glow: null, rng: placeholder, outColor: [0, 0, 0], source: undefined, restRule: 'face',
    }),
    freezeFollowingGlow,
  )
}

function firstResting(chunks: readonly Chunk[]): number {
  const index = chunks.findIndex((chunk) => chunk.rest)
  return index >= 0 ? index : 0
}

/** `chunk()` (L368-376). Draws rotation and spin first (six numbers, always; the spin is scaled to the size), then lets the caller add what it wants; a full pool drops a resting piece, else the oldest. */
export function spawnChunk(pool: OrderedPool<Chunk>, random: RandomStream, init: ChunkInit): Chunk {
  const chunk = pool.acquire(firstResting)
  chunk.x = init.x ?? 0
  chunk.y = init.y ?? 0
  chunk.z = init.z ?? 0
  chunk.vx = init.vx ?? 0
  chunk.vy = init.vy ?? 0
  chunk.vz = init.vz ?? 0
  chunk.rx = random.next() * 6
  chunk.ry = random.next() * 6
  chunk.rz = random.next() * 6
  chunk.sx = init.sx ?? DEFAULT_SIDE
  chunk.sy = init.sy ?? DEFAULT_SIDE
  chunk.sz = init.sz ?? DEFAULT_SIDE
  chunk.restRule = init.restRule ?? 'face'
  if (chunk.restRule === 'labQuarterTurn') {
    chunk.ax = random.between(-LAB_SPIN, LAB_SPIN)
    chunk.ay = random.between(-LAB_SPIN, LAB_SPIN)
    chunk.az = random.between(-LAB_SPIN, LAB_SPIN)
  } else {
    // the tips move at the same speed whatever the size: a big slab turns slower than a pebble
    const spin = spinForTipSpeed(CHUNK_TIP_SPEED, [chunk.sx, chunk.sy, chunk.sz])
    chunk.ax = random.between(-1, 1) * spin
    chunk.ay = random.between(-1, 1) * spin
    chunk.az = random.between(-1, 1) * spin
  }
  chunk.color = init.color ?? DEFAULT_COLOR
  chunk.plate = init.plate ?? false
  chunk.hot = init.hot ?? false
  chunk.rest = false
  chunk.blood = init.blood ?? false
  chunk.splat = false
  chunk.t = 0
  chunk.trail = 0
  chunk.glow = null
  chunk.rng = random
  return chunk
}

export const HOT_COLOR: Rgb = [1, 0.42, 0.1]
export const HOT_SECONDS = 1.6
const HOT_BLEND = 0.85

/** `_hotCol` (L399-400): the colour of a hot piece, blended towards the glow while it is young. */
export function colorOfChunk(chunk: Chunk): readonly [number, number, number] {
  if (!chunk.hot || chunk.t >= HOT_SECONDS) {
    chunk.outColor[0] = chunk.color[0]
    chunk.outColor[1] = chunk.color[1]
    chunk.outColor[2] = chunk.color[2]
    return chunk.outColor
  }
  const amount = Math.max(0, 1 - chunk.t / HOT_SECONDS) * HOT_BLEND
  chunk.outColor[0] = chunk.color[0] + (HOT_COLOR[0] - chunk.color[0]) * amount
  chunk.outColor[1] = chunk.color[1] + (HOT_COLOR[1] - chunk.color[1]) * amount
  chunk.outColor[2] = chunk.color[2] + (HOT_COLOR[2] - chunk.color[2]) * amount
  return chunk.outColor
}
