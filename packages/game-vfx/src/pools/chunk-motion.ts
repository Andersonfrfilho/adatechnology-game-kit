import type { VfxCore } from '../core'
import type { Chunk } from './chunks'
import { addBloodSplat } from '../marks'
import { SMOKE_COLORS } from '../constants'
import { addPuff, addSpark } from '../spawn'
import { halfHeightOf, layOnFace, snapToQuarterTurn, worldHalfExtents } from '../rest-pose'

const RESTITUTION = -0.32
const GROUND_FRICTION = 0.5
const REST_SPEED = 0.6
const REST_SLIDE = 0.5
const TRAIL_SECONDS = 1.8
const TRAIL_STEP = 0.025
/** Share of its half height a chunk sits above the ground: the Lab seats it a little into the dirt (its floor was 0.45 of the height). */
const SEAT = 0.9
/** The Lab's floor of a chunk, share of its height whatever its pose (`labQuarterTurn` only; written as the Lab wrote it, bit for bit). */
const LAB_FLOOR = 0.45

const OWN = { x: 0, y: 0, z: 0 }
const OTHER = { x: 0, y: 0, z: 0 }

/**
 * The height a chunk that has just stopped sits at: on the ground, or on the top of the resting chunks under it (a pile), so two chunks never lie inside
 * each other in the same plane. Asked once per chunk, when it stops.
 */
function restingHeight(core: VfxCore, chunk: Chunk, halfHeight: number): number {
  let height = halfHeight * SEAT + core.groundAt(chunk.x, chunk.z)
  worldHalfExtents(chunk, OWN)
  for (const other of core.chunks.items) {
    if (other === chunk || !other.rest || other.restRule !== 'face') continue
    worldHalfExtents(other, OTHER)
    if (Math.abs(other.x - chunk.x) >= OWN.x + OTHER.x || Math.abs(other.z - chunk.z) >= OWN.z + OTHER.z) continue
    height = Math.max(height, other.y + OTHER.y + halfHeight)
  }
  return height
}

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
    if (chunk.restRule === 'labQuarterTurn') snapToQuarterTurn(chunk, Math.PI / 2)
    else chunk.y = restingHeight(core, chunk, layOnFace(chunk))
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

/** `updateChunks` (L383-398): gravity, spin, a bounce that kills speed, a rest pose on the face nearest the ground (`layOnFace`), and the ember trail of a hot piece. */
export function updateChunks(core: VfxCore, dt: number): void {
  for (const chunk of core.chunks.items) {
    chunk.t += dt
    if (chunk.rest) continue
    chunk.vy -= core.gravity * dt
    chunk.x += chunk.vx * dt
    chunk.y += chunk.vy * dt
    chunk.z += chunk.vz * dt
    chunk.rx += chunk.ax * dt
    chunk.ry += chunk.ay * dt
    chunk.rz += chunk.az * dt
    const floor = (chunk.restRule === 'labQuarterTurn' ? chunk.sy * LAB_FLOOR : halfHeightOf(chunk) * SEAT) + core.groundAt(chunk.x, chunk.z)
    if (chunk.y < floor) bounce(core, chunk, floor)
    if (chunk.hot && chunk.t < TRAIL_SECONDS && core.layers.smoke) leaveTrail(core, chunk, dt)
  }
}
