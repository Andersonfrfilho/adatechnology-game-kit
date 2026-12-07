import type { Rgb } from '../color'
import { SMOKE_COLORS } from '../constants'
import { slideInto } from '../enclosures'
import { meetsBodies } from '../solids'
import type { ConfineMove, Confiner } from '../enclosures'
import { OrderedPool } from '../pool'
import { clearCuts, createCut, cutFrom, lookForWalls } from './puff-cuts'
import type { PuffCut } from './puff-cuts'
import type { RandomStream } from '../random'

/** The ring a mushroom cloud's puffs travel on (L722-735). */
export interface Ring {
  x: number
  z: number
  y0: number
  rise: number
  rk: number
  R0: number
  R1: number
  r: number
  roll: number
  t: number
  life: number
}

/**
 * Fire, smoke, dust, blood and gas (L193-238). `kind`: 0 fire that turns into smoke, 1 dust, 2 blood, 3 gas or white powder smoke, 4 bile.
 * The last block is what the renderer reads after `update`.
 */
export interface Puff {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  s0: number
  s1: number
  sg: number
  gk: number
  life: number
  t: number
  h0: number
  hl: number
  drag: number
  buoy: number
  grav: number
  kind: number
  seed: number
  wind: number
  color: Rgb
  ring: Ring | null
  ph: number
  th: number
  rng: RandomStream
  age: number
  heat: number
  size: number
  /** The thing it was made for (a burning part's object): `VfxWorld.clearSource` takes it away when that thing leaves. */
  source: string | undefined
  /**
   * The faces of the walls (host solids, closed spaces) within the puff's reach, up to two (a wall and the skirting in front of it): the drawn ball is cut at
   * them, so smoke against a wall flattens on it instead of growing through to its other side. See `puff-cuts.ts`.
   */
  readonly cuts: readonly [PuffCut, PuffCut, PuffCut]
  /** It meets the bodies the host moves about (`ConfineMove.bodies`): not when it is short-lived or small (`meetsBodies` of its life and largest size). */
  bodies: boolean
  /** Drawn soft and see-through (the flames and smoke of a lasting fire), never as the Lab's solid faceted ball (a blast's fireball and smoke). */
  soft: boolean
}

export type PuffInit = Partial<Omit<Puff, 'seed' | 'age' | 'heat' | 'size' | 't' | 'rng' | 'cuts' | 'bodies'>>

const FLOOR_FRACTION = 0.4
const FLOOR_BOUNCE = -0.2
const ARRIVAL_FRAME = 30
const ARRIVAL_BASE = 0.3
const GROWTH_CAP_SECONDS = 3.5
/** Puffs of these kinds are carried by the air (smoke, dust, gas); blood and bile fall. */
const CARRIED_KINDS: readonly boolean[] = [true, true, false, true, false]
/** A puff outside a closed space stops this share of its size off the wall. */
export const PAD_OF_SIZE = 0.35
/** The step `updatePuffs` hands the confiner, reused for every puff. */
const MOVE: ConfineMove = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, pad: 0, inner: 0, bodies: true }

export function createPuffPool(capacity: number): OrderedPool<Puff> {
  const placeholder: RandomStream = { next: () => 0, between: (min) => min, direction: (out) => out, state: 0 }
  return new OrderedPool<Puff>(capacity, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.2, s1: 1, sg: 0.1, gk: 6, life: 3, t: 0, h0: 0, hl: 0.4, drag: 3, buoy: 0.5, grav: 0, kind: 0, seed: 0, wind: 1,
    color: SMOKE_COLORS.grey, ring: null, ph: 0, th: 0, rng: placeholder, age: 0, heat: 0, size: 0, source: undefined,
    cuts: [createCut(), createCut(), createCut()], bodies: true, soft: false,
  }))
}

/** `puff()` of the Lab: draws `seed` first, always, even when the caller gives one (L196), and drops the oldest puff when the pool is full. */
export function spawnPuff(pool: OrderedPool<Puff>, random: RandomStream, init: PuffInit): Puff {
  const puff = pool.acquire()
  puff.x = init.x ?? 0
  puff.y = init.y ?? 0
  puff.z = init.z ?? 0
  puff.vx = init.vx ?? 0
  puff.vy = init.vy ?? 0
  puff.vz = init.vz ?? 0
  puff.s0 = init.s0 ?? 0.2
  puff.s1 = init.s1 ?? 1
  puff.sg = init.sg ?? 0.1
  puff.gk = init.gk ?? 6
  puff.life = init.life ?? 3
  puff.t = 0
  puff.h0 = init.h0 ?? 0
  puff.hl = init.hl ?? 0.4
  puff.drag = init.drag ?? 3
  puff.buoy = init.buoy ?? 0.5
  puff.grav = init.grav ?? 0
  puff.kind = init.kind ?? 0
  puff.seed = random.next()
  puff.wind = init.wind ?? 1
  puff.color = init.color ?? SMOKE_COLORS.grey
  puff.ring = init.ring ?? null
  puff.ph = init.ph ?? 0
  puff.th = init.th ?? 0
  puff.rng = random
  puff.age = 0
  puff.heat = 0
  puff.size = 0
  puff.source = init.source
  puff.soft = init.soft ?? false
  puff.bodies = meetsBodies(puff.life, Math.max(puff.s0, puff.s1))
  clearCuts(puff)
  return puff
}

function ageOrKeep(puff: Puff, dt: number): boolean {
  puff.t += dt
  return puff.t < puff.life
}

function moveOnRing(puff: Puff, ring: Ring, wind: { x: number; z: number }): void {
  const ringTime = ring.t
  const centerY = ring.y0 + ring.rise * (1 - Math.exp(-ringTime * ring.rk))
  const majorRadius = ring.R0 + (ring.R1 - ring.R0) * (1 - Math.exp(-ringTime * 1.6))
  const theta = puff.th + ringTime * ring.roll
  const minorRadius = ring.r * (0.8 + 0.4 * Math.min(1, ringTime))
  const radius = majorRadius + minorRadius * Math.cos(theta)
  puff.x = ring.x + Math.cos(puff.ph) * radius + wind.x * ringTime * 0.6
  puff.z = ring.z + Math.sin(puff.ph) * radius + wind.z * ringTime * 0.6
  puff.y = centerY + minorRadius * Math.sin(theta)
}

/**
 * Moves a free puff over `dt`, with its `age` and `heat` of this step (written on it before the call): numbers worked out in the caller and passed to a
 * call it does not inline are boxed on the heap, one per puff per frame; fields read here are not.
 */
function moveFree(puff: Puff, dt: number, wind: { x: number; z: number }): void {
  const age = puff.age
  const heat = puff.heat
  const damping = Math.exp(-puff.drag * dt)
  puff.vx *= damping
  puff.vy *= damping
  puff.vz *= damping
  puff.vy += (puff.buoy * (heat > 0 ? 1.6 : 1) - puff.grav) * dt
  puff.x += (puff.vx + wind.x * puff.wind * age) * dt
  puff.y += puff.vy * dt
  puff.z += (puff.vz + wind.z * puff.wind * age) * dt
  if (puff.y < puff.s0 * FLOOR_FRACTION) {
    puff.y = puff.s0 * FLOOR_FRACTION
    if (puff.vy < 0) puff.vy *= FLOOR_BOUNCE
  }
}

function confine(confiner: Confiner, puff: Puff, dt: number): boolean {
  MOVE.x1 = puff.x
  MOVE.y1 = puff.y
  MOVE.z1 = puff.z
  MOVE.pad = puff.size * PAD_OF_SIZE
  MOVE.inner = puff.size * 0.5
  MOVE.bodies = puff.bodies
  return confiner.confineMove(MOVE, dt)
}

/** `updatePuffs` (L205-238): ages, removes what ended, then moves the rest with the wind (or along their mushroom ring) and derives what the shader reads. */
export function updatePuffs(pool: OrderedPool<Puff>, dt: number, wind: { x: number; z: number }, confiner?: Confiner): void {
  pool.compact(ageOrKeep, dt)
  const confining = confiner !== undefined && !confiner.empty
  for (const puff of pool.items) {
    puff.age = puff.t / puff.life
    puff.heat = puff.h0 > 0 ? puff.h0 * Math.pow(Math.max(0, 1 - puff.t / puff.hl), 1.25) : 0
    MOVE.x0 = puff.x
    MOVE.y0 = puff.y
    MOVE.z0 = puff.z
    if (puff.ring) moveOnRing(puff, puff.ring, wind)
    else moveFree(puff, dt, wind)
    // the smoke, dust and gas go round a closed space (a shut car) and in only through its openings
    const carried = confining && CARRIED_KINDS[puff.kind]
    if (carried && confine(confiner, puff, dt)) {
      const out = confiner.out
      puff.x = out.x
      puff.y = out.y
      puff.z = out.z
      slideInto(out, puff)
      // the wall it just met is one to cut it at: the step found it
      cutFrom(puff, out)
    }
    const size = puff.s0 + (puff.s1 - puff.s0) * (1 - Math.exp(-puff.t * puff.gk)) + puff.sg * Math.min(puff.t, GROWTH_CAP_SECONDS)
    puff.size = size * Math.min(1, puff.t * ARRIVAL_FRAME + ARRIVAL_BASE)
    // a ball of smoke grows: its middle stays off the walls, and its edge is cut at the face of one within reach
    if (carried) lookForWalls(confiner, puff)
    else clearCuts(puff)
  }
}
