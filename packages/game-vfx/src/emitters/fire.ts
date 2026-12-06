import type { Rgb } from '../color'
import { SMOKE_COLORS } from '../constants'
import type { VfxCore } from '../core'
import { OrderedPool } from '../pool'
import type { PuffInit } from '../pools/puffs'
import type { RandomStream } from '../random'
import { addPuff, addSpark } from '../spawn'
import type { FireBody, Follow } from '../types'
import { lerp } from '../vector'

/** A lingering fire (L424-442): it grows, gives flames that cool into smoke, and fades out. */
export interface Fire {
  x: number
  y: number
  z: number
  r: number
  /** Height of what burns (m): the flames leave the whole of it, from `y` to `y + h`, and the smoke rises off its top. 0 is a flat fire (a pool, a patch of ground). */
  h: number
  r0: number
  grow: number
  life: number
  t: number
  rate: number
  acc: number
  smoke: number
  smokeAcc: number
  /** Scales the size of the smoke puffs (1 is the Lab's): a small fire gives a thin plume. */
  smokeScale: number
  /** How hot the smoke is born, 0 (cold, grey) to 1 (glowing); the Lab's smoke is born warm. */
  smokeHeat: number
  fade: number
  follow: Follow | FireBody | null
  fx: number
  fy: number
  fz: number
  color: Rgb
  rng: RandomStream
  handle: number
  /** The thing that burns (`FireOptions.source`): the fire and what it gave off go with `VfxWorld.clearSource`. */
  source: string | undefined
}

export type FireInit = Partial<Pick<Fire, 'x' | 'y' | 'z' | 'r' | 'h' | 'grow' | 'life' | 'rate' | 'smoke' | 'smokeScale' | 'smokeHeat' | 'follow' | 'fx' | 'fy' | 'fz' | 'color' | 'source'>> & { startRadius?: number }

export function createFirePool(capacity: number, placeholder: RandomStream): OrderedPool<Fire> {
  return new OrderedPool<Fire>(capacity, () => ({
    x: 0, y: 0, z: 0, r: 0.6, h: 0, r0: 0.6, grow: 0, life: 6, t: 0, rate: 22, acc: 0, smoke: 0.6, smokeAcc: 0, smokeScale: 1, smokeHeat: 0.25, fade: 1, follow: null, fx: 0, fy: 0, fz: 0, color: SMOKE_COLORS.black,
    rng: placeholder, handle: 0, source: undefined,
  }))
}

export function spawnFire(pool: OrderedPool<Fire>, random: RandomStream, init: FireInit, handle: number): Fire {
  const fire = pool.acquire()
  fire.x = init.x ?? 0
  fire.y = init.y ?? 0
  fire.z = init.z ?? 0
  fire.r = init.r ?? 0.6
  fire.h = init.h ?? 0
  fire.r0 = init.startRadius ?? fire.r
  fire.grow = init.grow ?? 0
  fire.life = init.life ?? 6
  fire.t = 0
  fire.rate = init.rate ?? 22
  fire.acc = 0
  fire.smoke = init.smoke ?? 0.6
  fire.smokeAcc = 0
  fire.smokeScale = init.smokeScale ?? 1
  fire.smokeHeat = init.smokeHeat ?? 0.25
  fire.fade = 1
  fire.follow = init.follow ?? null
  fire.fx = init.fx ?? 0
  fire.fy = init.fy ?? 0
  fire.fz = init.fz ?? 0
  fire.color = init.color ?? SMOKE_COLORS.black
  fire.rng = random
  fire.handle = handle
  fire.source = init.source
  return fire
}

export function addFire(core: VfxCore, random: RandomStream, init: FireInit, handle: number): Fire {
  const fire = spawnFire(core.fires, random, init, handle)
  core.trace?.fire?.(fire)
  return fire
}

/** Flames and smoke grow with the height that burns: a burning bookcase gives off far more than a burning plank lying flat. Per metre of height. */
const FLAMES_PER_HEIGHT = 1.5
const SMOKE_PER_HEIGHT = 2
/** Where a fire's smoke is born above its top: a fixed rise plus a share of its radius (a smoke-only fire is placed by subtracting both). */
export const SMOKE_RISE_ABOVE_FIRE = 0.6
export const SMOKE_RISE_PER_RADIUS = 0.3

function positionOf(follow: Follow | FireBody): { x: number; y: number; z: number } {
  return 'position' in follow ? follow.position : follow
}

/** Where in the height of a tall fire a flame is born; a flat fire draws nothing from its stream, so its flames stay those of the Lab's recording. */
const heightOf = (fire: Fire): number => (fire.h > 0 ? fire.rng.next() * fire.h : 0)

const isBody = (follow: Follow | FireBody): follow is FireBody => 'radius' in follow && 'height' in follow

/** The numbers of one flame and of one puff of smoke, filled in place for every puff a fire gives off: a burning fire makes nothing per frame (`spawnPuff` copies them). */
const FLAME: PuffInit = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.1, s1: 0, sg: -0.08, life: 0, h0: 0, hl: 0, drag: 1.5, buoy: 3.2, color: SMOKE_COLORS.black, kind: 0, wind: 0.4, source: undefined }
const SMOKE: PuffInit = { x: 0, y: 0, z: 0, vy: 0, s0: 0, s1: 0, sg: 0, life: 0, h0: 0, hl: 0, drag: 0.6, buoy: 0.55, color: SMOKE_COLORS.black, kind: 0, source: undefined }

function emitFlames(core: VfxCore, fire: Fire, radius: number, dt: number): void {
  const random = fire.rng
  fire.acc += dt * fire.rate * (0.5 + radius * 0.9) * (1 + fire.h * FLAMES_PER_HEIGHT) * fire.fade * core.clock.lod
  while (fire.acc >= 1) {
    fire.acc -= 1
    const angle = random.next() * Math.PI * 2
    const distance = Math.sqrt(random.next()) * radius
    // drawn in the order the Lab wrote the flame's numbers, so the stream gives each the same number it did
    FLAME.x = fire.x + Math.cos(angle) * distance
    FLAME.y = fire.y + 0.05 + heightOf(fire)
    FLAME.z = fire.z + Math.sin(angle) * distance
    FLAME.vx = random.between(-0.2, 0.2)
    FLAME.vy = random.between(0.6, 1.4)
    FLAME.vz = random.between(-0.2, 0.2)
    FLAME.s1 = random.between(0.28, 0.46) * (0.8 + Math.min(radius, 3) * 0.22)
    FLAME.life = random.between(0.45, 0.85)
    FLAME.h0 = random.between(1, 1.25)
    FLAME.hl = random.between(0.35, 0.6)
    FLAME.color = fire.color
    FLAME.source = fire.source
    addPuff(core, random, FLAME)
  }
}

function emitSmoke(core: VfxCore, fire: Fire, radius: number, dt: number): void {
  const random = fire.rng
  fire.smokeAcc += dt * fire.smoke * (1 + radius * 0.8) * (1 + fire.h * SMOKE_PER_HEIGHT) * fire.fade * core.clock.lod
  while (fire.smokeAcc >= 1 && core.layers.smoke) {
    fire.smokeAcc -= 1
    SMOKE.x = fire.x + random.between(-radius, radius) * 0.5
    SMOKE.y = fire.y + fire.h + SMOKE_RISE_ABOVE_FIRE + radius * SMOKE_RISE_PER_RADIUS
    SMOKE.z = fire.z + random.between(-radius, radius) * 0.5
    SMOKE.vy = random.between(0.8, 1.5)
    SMOKE.s0 = 0.25 * fire.smokeScale
    SMOKE.s1 = (0.6 + Math.min(radius, 2) * 0.3) * fire.smokeScale
    SMOKE.sg = 0.3 * fire.smokeScale
    SMOKE.life = random.between(4, 6.5)
    SMOKE.h0 = fire.smokeHeat
    SMOKE.hl = fire.smokeHeat
    SMOKE.color = fire.color
    SMOKE.source = fire.source
    addPuff(core, random, SMOKE)
  }
}

function emitEmber(core: VfxCore, fire: Fire, radius: number, dt: number): void {
  const random = fire.rng
  if (fire.rate <= 0 || !(random.next() < dt * 6 * fire.fade && core.layers.shrapnel)) return
  addSpark(core, {
    x: fire.x + random.between(-radius, radius) * 0.6, y: fire.y + 0.4 + heightOf(fire), z: fire.z + random.between(-radius, radius) * 0.6,
    vx: random.between(-0.4, 0.4), vy: random.between(1.5, 3.2), vz: random.between(-0.4, 0.4),
    life: random.between(0.8, 1.6), w: 0.025, st: 0.02, kind: 4, g: -0.6, drag: 1.2, source: fire.source,
  })
}

/** `updateFires` (L430-442), walking the list backwards like the Lab. */
export function updateFires(core: VfxCore, dt: number): void {
  const pool = core.fires
  for (let index = pool.items.length - 1; index >= 0; index--) {
    const fire = pool.items[index]!
    fire.t += dt
    if (fire.follow) {
      const point = positionOf(fire.follow)
      fire.x = point.x + fire.fx
      fire.y = point.y + fire.fy
      fire.z = point.z + fire.fz
      if (isBody(fire.follow)) {
        fire.r = fire.follow.radius
        fire.h = fire.follow.height
      }
    }
    const radius = fire.grow ? lerp(fire.r0, fire.r, Math.min(1, fire.t / fire.grow)) : fire.r
    fire.fade = fire.t < fire.life - 1.5 ? Math.min(1, fire.t * 3) : Math.max(0, (fire.life - fire.t) / 1.5)
    if (fire.t >= fire.life) {
      pool.removeAt(index)
      continue
    }
    if (!core.layers.fire) continue
    emitFlames(core, fire, radius, dt)
    emitSmoke(core, fire, radius, dt)
    emitEmber(core, fire, radius, dt)
  }
}
