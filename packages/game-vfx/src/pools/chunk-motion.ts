import type { VfxCore } from '../core'
import type { Chunk } from './chunks'
import { addBloodSplat } from '../marks'
import { SMOKE_COLORS } from '../constants'
import { addPuff, addSpark } from '../spawn'
import type { ConfineMove, ConfineResult } from '../solids'

const RESTITUTION = -0.32
const GROUND_FRICTION = 0.5
const REST_SPEED = 0.6
const REST_SLIDE = 0.5
const TRAIL_SECONDS = 1.8
const TRAIL_STEP = 0.025
const QUARTER_TURN = Math.PI / 2
/** A face whose normal points up more than this is a top the piece lands on (a table, a slab), not a wall it glances off. */
const TOP_FACING = 0.7
/** The step a chunk hands the confiner, reused (fractions from the start: a field that held a whole number first boxes each fraction written to it). */
const MOVE: ConfineMove = { x0: 0.5, y0: 0.5, z0: 0.5, x1: 0.5, y1: 0.5, z1: 0.5, pad: 0.5, inner: -0.5 }

function bounce(core: VfxCore, chunk: Chunk, floor: number): void {
  chunk.y = floor
  if (chunk.blood && !chunk.splat && core.layers.mark) {
    chunk.splat = true
    addBloodSplat(core.marks, core.ground, chunk.rng, { x: chunk.x, z: chunk.z, radius: chunk.rng.between(0.06, 0.13) })
  }
  chunk.vy *= RESTITUTION
  chunk.vx *= GROUND_FRICTION
  chunk.vz *= GROUND_FRICTION
  chunk.ax *= GROUND_FRICTION
  chunk.ay *= GROUND_FRICTION
  chunk.az *= GROUND_FRICTION
  if (Math.abs(chunk.vy) < REST_SPEED && Math.hypot(chunk.vx, chunk.vz) < REST_SLIDE) {
    chunk.rest = true
    chunk.rx = Math.round(chunk.rx / QUARTER_TURN) * QUARTER_TURN
    chunk.rz = Math.round(chunk.rz / QUARTER_TURN) * QUARTER_TURN
  }
}

/**
 * A piece thrown into a solid (a wall, the side of a table) is stopped at its face and bounces off it as off the ground: the part of its speed into the face
 * comes back by the same restitution, what runs along the face keeps the ground's friction. On a top it lands and may come to rest there.
 */
/** How far a chunk's middle stays off a face: half its size, as on the ground. */
export const chunkPad = (chunk: Chunk): number => Math.max(chunk.sx, chunk.sy, chunk.sz) * 0.45

export function hitFace(chunk: Chunk, out: ConfineResult): void {
  chunk.x = out.x
  chunk.y = out.y
  chunk.z = out.z
  const into = chunk.vx * out.nx + chunk.vy * out.ny + chunk.vz * out.nz
  if (into >= 0) return
  const tx = chunk.vx - into * out.nx
  const ty = chunk.vy - into * out.ny
  const tz = chunk.vz - into * out.nz
  const back = into * RESTITUTION
  chunk.vx = tx * GROUND_FRICTION + back * out.nx
  chunk.vy = ty * GROUND_FRICTION + back * out.ny
  chunk.vz = tz * GROUND_FRICTION + back * out.nz
  chunk.ax *= GROUND_FRICTION
  chunk.ay *= GROUND_FRICTION
  chunk.az *= GROUND_FRICTION
  if (out.ny > TOP_FACING && Math.abs(back) < REST_SPEED && Math.sqrt(tx * tx + tz * tz) * GROUND_FRICTION < REST_SLIDE) {
    chunk.rest = true
    chunk.rx = Math.round(chunk.rx / QUARTER_TURN) * QUARTER_TURN
    chunk.rz = Math.round(chunk.rz / QUARTER_TURN) * QUARTER_TURN
  }
}

function leaveTrail(core: VfxCore, chunk: Chunk, dt: number): void {
  chunk.trail -= dt
  if (chunk.trail > 0) return
  chunk.trail = TRAIL_STEP
  const random = chunk.rng
  addSpark(core, {
    x: chunk.x, y: chunk.y, z: chunk.z, vx: chunk.vx * 0.15, vy: chunk.vy * 0.15, vz: chunk.vz * 0.15,
    life: random.between(0.25, 0.45), w: 0.05 + chunk.sx * 0.2, st: 0.05, kind: 0, g: 0, drag: 1, source: chunk.source,
  })
  if (random.next() < 0.25) {
    addPuff(core, random, { x: chunk.x, y: chunk.y, z: chunk.z, s0: 0.04, s1: 0.14 + chunk.sx * 0.3, sg: 0.15, life: random.between(1, 1.6), drag: 2, buoy: 0.6, color: SMOKE_COLORS.grey, kind: 0, source: chunk.source })
  }
}

/**
 * `updateChunks` (L383-398): gravity, spin, a bounce that kills speed, a rest pose on a quarter turn, and the ember trail of a hot piece. A piece goes no
 * further than the solids the host declared (`VfxWorld.solid`, closed spaces): a wall stops it, and only a hole in it lets it through, as with the smoke.
 */
export function updateChunks(core: VfxCore, dt: number): void {
  const confiner = core.confiner
  const confining = !confiner.empty
  const chunks = core.chunks.items
  for (let index = 0; index < chunks.length; index++) {
    const chunk = chunks[index]!
    chunk.t += dt
    if (chunk.rest) continue
    MOVE.x0 = chunk.x
    MOVE.y0 = chunk.y
    MOVE.z0 = chunk.z
    chunk.vy -= core.gravity * dt
    chunk.x += chunk.vx * dt
    chunk.y += chunk.vy * dt
    chunk.z += chunk.vz * dt
    chunk.rx += chunk.ax * dt
    chunk.ry += chunk.ay * dt
    chunk.rz += chunk.az * dt
    if (confining) {
      MOVE.x1 = chunk.x
      MOVE.y1 = chunk.y
      MOVE.z1 = chunk.z
      // its middle stops half its size off the face, as on the ground
      MOVE.pad = chunkPad(chunk)
      if (confiner.confineMove(MOVE, dt)) hitFace(chunk, confiner.out)
    }
    const floor = chunk.sy * 0.45 + core.groundAt(chunk.x, chunk.z)
    if (chunk.y < floor) bounce(core, chunk, floor)
    if (chunk.hot && chunk.t < TRAIL_SECONDS && core.layers.smoke) leaveTrail(core, chunk, dt)
  }
}
