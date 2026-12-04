import type { SpriteKindDef } from './kinds'
import { slideInto } from '../enclosures'
import { meetsBodies } from '../solids'
import type { ConfineMove, ConfineResult, Confiner } from '../enclosures'
import { PUFF_CUTS, createCut, cutFrom, lookForWalls } from '../pools/puff-cuts'
import type { CutPuff, PuffCut } from '../pools/puff-cuts'

/** A carried sprite stops this share of its size off a wall it is outside of. */
const PAD_OF_SIZE = 0.35
/** The step handed to the confiner, reused: eight numbers passed to a call are boxed on the heap, one object is not. */
const STEP: ConfineMove = { x0: 0.5, y0: 0.5, z0: 0.5, x1: 0.5, y1: 0.5, z1: 0.5, pad: 0.5, inner: 0.5, bodies: true }
/**
 * How far (m, across) a sprite goes before the ground under it is asked again: the host's `groundAt` takes and gives numbers across a call that is not inlined,
 * each boxed on the heap, and the dust of a blast is hundreds of sprites drifting a few millimetres a frame over ground that changes over metres.
 */
const GROUND_RESAMPLE = 0.1
/** A sprite's velocity as `slideInto` writes it, reused. */
const VELOCITY = { vx: 0.5, vy: 0.5, vz: 0.5 }
/**
 * How far a point sprite's drawn square reaches from its middle, in sizes, for the walls it is cut at: the renderer draws `size` times its point scale over the
 * lens, about 1.2 to 1.4 sizes across at the default scale (700) and a 60-75 degree lens, so half that from the middle; a whole size looks past the corners.
 */
const SPRITE_REACH = 1
/** The offset of the face a sprite with no wall is cut at (`SpriteKindPool.cutA`, `cutB`, `cutC`): so far below that no point of it is. */
export const NO_CUT = -1e9

/** One sprite as the walls' cut reads it (`lookForWalls`), written in place for each carried sprite: a class with fractional fields, so writing one never boxes a number. */
class SpriteCutView implements CutPuff {
  x = 0.5
  y = 0.5
  z = 0.5
  vx = 0.5
  vy = 0.5
  vz = 0.5
  t = 0.5
  size = 0.5
  bodies = true
  readonly reachOfSize = SPRITE_REACH
  readonly cuts: [PuffCut, PuffCut, PuffCut] = [createCut(), createCut(), createCut()]
}
const VIEW = new SpriteCutView()

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

function rgb(hex: number): readonly [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
}

/** Per-spawn overrides. */
export interface SpriteSpawnOptions {
  /** `0xRRGGBB`: replaces the kind's colour ramp. */
  color?: number
  /** Multiplier on the start size. */
  size?: number
  /** Multiplier on the life. */
  life?: number
  /** Multiplier on the peak alpha. */
  alpha?: number
  /** Non-zero: a `land` sprite (a drip) that reaches the ground calls the owner's `onLand` with this tag. */
  tag?: number
  /** Who hears the landing (see `VfxWorld.onLand`). */
  owner?: string
  /** The thing the sprite was made for (a world object's id): `VfxWorld.clearSource` takes its sprites away when that thing leaves. */
  source?: string
  /** Height the sprite stops or lands at, instead of the ground's under it (a splash on a table top). */
  floor?: number
  /** Multiplier on the kind's upward acceleration (slow steam). */
  rise?: number
}

/** The sources the pools of one system share: a name keeps its number until `SpriteKindSystem.clearSource` forgets it, and a number is never given twice. */
export interface SpriteSources {
  readonly ids: Map<string, number>
  next: number
}

export interface KindPoolHost {
  groundAt(x: number, z: number): number
  gravity: number
  land(owner: string, x: number, y: number, z: number, color: number, tag: number): void
  /** The closed spaces the carried kinds (`SpriteKindDef.carried`) go round. */
  confiner?: Confiner
}

/** The destruction renderer's old generator (mulberry32), so a seed gives the same sprites. */
export function spriteRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * One fixed-size ring of sprites of the game's kinds, in typed arrays a renderer draws as points: `position`, `color`, `alpha` and `size` are what it
 * reads, `drawCount` how many records from the start. Additive and normal blending are two instances.
 */
export class SpriteKindPool {
  live = 0
  /** Records from the start the renderer draws (the highest live index + 1). */
  drawCount = 0
  readonly position: Float32Array
  readonly color: Float32Array
  readonly alpha: Float32Array
  readonly size: Float32Array
  /**
   * The faces of the walls each carried sprite (smoke, steam, dust) is cut at, three of them (`PUFF_CUTS`: a corner), four numbers a sprite in each: unit normal towards the sprite and offset
   * (`n · point`), `(0, 0, 0, NO_CUT)` for none. The renderer drops the part of the drawn square behind a face: a puff against a wall flattens on it and
   * shows nothing on the wall's other side, as a puff's ball does (`Puff.cuts`).
   */
  readonly cutA: Float32Array
  readonly cutB: Float32Array
  readonly cutC: Float32Array
  private next = 0
  private high = 0
  private readonly velocity: Float32Array
  private readonly age: Float32Array
  private readonly life: Float32Array
  private readonly size0: Float32Array
  /** 1 when the sprite meets the bodies the host moves about (`meetsBodies` of its life and largest size), set when it is born. */
  private readonly bodies: Uint8Array
  private readonly alive: Uint8Array
  private readonly kind: Uint8Array
  private readonly seed: Float32Array
  private readonly alphaMul: Float32Array
  private readonly tag: Int32Array
  private readonly owner: Int32Array
  private readonly source: Int32Array
  private readonly colorHex: Int32Array
  private readonly rgbStart: Float32Array
  private readonly rgbEnd: Float32Array
  private readonly bounced: Uint8Array
  private readonly floor: Float32Array
  private readonly riseMul: Float32Array
  /** The ground under each sprite as last asked (`GROUND_RESAMPLE`): x and z where it was asked, and its height. NaN x: not asked yet. */
  private readonly ground: Float32Array

  constructor(
    readonly capacity: number,
    private readonly defs: readonly SpriteKindDef[],
    private readonly owners: string[],
    private readonly sources: SpriteSources = { ids: new Map(), next: 0 },
  ) {
    const n = Math.max(1, capacity)
    this.position = new Float32Array(n * 3)
    this.color = new Float32Array(n * 3)
    this.alpha = new Float32Array(n)
    this.size = new Float32Array(n)
    this.cutA = new Float32Array(n * 4)
    this.cutB = new Float32Array(n * 4)
    this.cutC = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) this.uncut(i)
    this.velocity = new Float32Array(n * 3)
    this.age = new Float32Array(n)
    this.life = new Float32Array(n)
    this.size0 = new Float32Array(n)
    this.bodies = new Uint8Array(n)
    this.alive = new Uint8Array(n)
    this.kind = new Uint8Array(n)
    this.seed = new Float32Array(n)
    this.alphaMul = new Float32Array(n)
    this.tag = new Int32Array(n)
    this.owner = new Int32Array(n)
    this.source = new Int32Array(n)
    this.colorHex = new Int32Array(n)
    this.rgbStart = new Float32Array(n * 3)
    this.rgbEnd = new Float32Array(n * 3)
    this.bounced = new Uint8Array(n)
    this.floor = new Float32Array(n)
    this.riseMul = new Float32Array(n)
    this.ground = new Float32Array(n * 3)
  }

  spawn(kind: number, p: readonly number[], v: readonly number[], random: () => number, options?: SpriteSpawnOptions): void {
    if (this.capacity <= 0) return
    const def = this.defs[kind]!
    const i = this.next
    this.next = (this.next + 1) % this.capacity
    if (this.alive[i]) this.live--
    this.alive[i] = 1
    this.live++
    if (i + 1 > this.high) this.high = i + 1
    this.kind[i] = kind
    this.position.set(p, i * 3)
    this.velocity.set(v, i * 3)
    this.age[i] = 0
    this.life[i] = lerp(def.life[0], def.life[1], random()) * (options?.life ?? 1)
    this.size0[i] = lerp(def.size[0], def.size[1], random()) * (options?.size ?? 1)
    this.bodies[i] = meetsBodies(this.life[i]!, this.size0[i]! * Math.max(1, def.grow)) ? 1 : 0
    this.seed[i] = random()
    this.alphaMul[i] = options?.alpha ?? 1
    this.tag[i] = options?.tag ?? 0
    this.owner[i] = options?.owner === undefined ? -1 : this.ownerIndex(options.owner)
    this.source[i] = options?.source === undefined ? -1 : this.sourceIndex(options.source)
    this.colorHex[i] = options?.color ?? -1
    this.rgbStart.set(rgb(options?.color ?? def.c0), i * 3)
    this.rgbEnd.set(rgb(options?.color ?? def.c1), i * 3)
    this.bounced[i] = 0
    this.floor[i] = options?.floor ?? Number.NaN
    this.riseMul[i] = options?.rise ?? 1
    this.ground[i * 3] = Number.NaN
    this.size[i] = this.size0[i]!
    this.alpha[i] = 0
    this.uncut(i)
  }

  /** Sprite `i` cut at no wall. */
  private uncut(i: number): void {
    // written out, not over a list of the two: a list made each call is garbage a frame
    this.cutA.fill(0, i * 4, i * 4 + 3)
    this.cutA[i * 4 + 3] = NO_CUT
    this.cutB.fill(0, i * 4, i * 4 + 3)
    this.cutB[i * 4 + 3] = NO_CUT
    this.cutC.fill(0, i * 4, i * 4 + 3)
    this.cutC[i * 4 + 3] = NO_CUT
  }

  /**
   * Looks for the walls carried sprite `i` reaches (as a puff's ball does: `lookForWalls`), `met` the face its step was just stopped at, and keeps them in `cuts`.
   * The sprite's faces go into the reused `VIEW` and come back out: no object a sprite.
   */
  private cutAtWalls(i: number, confiner: Confiner, met: ConfineResult | null): void {
    const o = i * 4
    const i3 = i * 3
    VIEW.x = this.position[i3]!
    VIEW.y = this.position[i3 + 1]!
    VIEW.z = this.position[i3 + 2]!
    VIEW.vx = this.velocity[i3]!
    VIEW.vy = this.velocity[i3 + 1]!
    VIEW.vz = this.velocity[i3 + 2]!
    VIEW.t = this.age[i]!
    VIEW.size = this.size[i]!
    VIEW.bodies = this.bodies[i] === 1
    for (let k = 0; k < PUFF_CUTS; k++) {
      const cut = VIEW.cuts[k]!
      const faces = k === 0 ? this.cutA : k === 1 ? this.cutB : this.cutC
      cut.on = faces[o + 3] !== NO_CUT
      cut.nx = faces[o]!
      cut.ny = faces[o + 1]!
      cut.nz = faces[o + 2]!
      cut.d = faces[o + 3]!
    }
    if (met) cutFrom(VIEW, met)
    lookForWalls(confiner, VIEW)
    for (let k = 0; k < PUFF_CUTS; k++) {
      const cut = VIEW.cuts[k]!
      const faces = k === 0 ? this.cutA : k === 1 ? this.cutB : this.cutC
      faces[o] = cut.on ? cut.nx : 0
      faces[o + 1] = cut.on ? cut.ny : 0
      faces[o + 2] = cut.on ? cut.nz : 0
      faces[o + 3] = cut.on ? cut.d : NO_CUT
    }
  }

  private ownerIndex(name: string): number {
    let index = this.owners.indexOf(name)
    if (index < 0) index = this.owners.push(name) - 1
    return index
  }

  private sourceIndex(name: string): number {
    let index = this.sources.ids.get(name)
    if (index === undefined) {
      index = this.sources.next++
      this.sources.ids.set(name, index)
    }
    return index
  }

  /** Kills the live sprites made for `source`; returns how many went. */
  clearSource(source: string): number {
    const index = this.sources.ids.get(source)
    if (index === undefined) return 0
    let killed = 0
    for (let i = 0; i < this.high; i++) {
      if (!this.alive[i] || this.source[i] !== index) continue
      this.kill(i)
      killed++
    }
    return killed
  }

  private kill(i: number): void {
    if (!this.alive[i]) return
    this.alive[i] = 0
    this.live--
    this.alpha[i] = 0
    this.size[i] = 0
  }

  clear(): void {
    this.alive.fill(0)
    this.alpha.fill(0)
    this.size.fill(0)
    this.live = 0
    this.high = 0
    this.next = 0
    this.drawCount = 0
  }

  /** Shoves the live sprites within `radius` of a point away from it (a blast). */
  push(cx: number, cy: number, cz: number, radius: number, speed: number): void {
    for (let i = 0; i < this.high; i++) {
      if (!this.alive[i]) continue
      const dx = this.position[i * 3]! - cx
      const dy = this.position[i * 3 + 1]! - cy
      const dz = this.position[i * 3 + 2]! - cz
      const d = Math.hypot(dx, dy, dz)
      if (d > radius || d < 1e-4) continue
      const f = (1 - d / radius) * speed
      this.velocity[i * 3]! += (dx / d) * f
      this.velocity[i * 3 + 1]! += (dy / d) * f
      this.velocity[i * 3 + 2]! += (dz / d) * f
    }
  }

  update(dt: number, host: KindPoolHost): void {
    let top = 0
    for (let i = 0; i < this.high; i++) {
      if (!this.alive[i]) continue
      const def = this.defs[this.kind[i]!]!
      const age = (this.age[i]! + dt)
      this.age[i] = age
      const life = this.life[i]!
      if (age >= life) {
        this.kill(i)
        continue
      }
      const t = age / life
      const i3 = i * 3
      let vx = this.velocity[i3]!
      let vy = this.velocity[i3 + 1]!
      let vz = this.velocity[i3 + 2]!
      vy += (def.rise * this.riseMul[i]! - def.gravity * host.gravity) * dt
      if (def.flutter) {
        const phase = age * 7 + this.seed[i]! * 40
        vx += Math.sin(phase) * def.flutter * dt
        vz += Math.cos(phase * 1.3) * def.flutter * dt
      }
      if (def.drag > 0) {
        const k = Math.exp(-def.drag * dt)
        vx *= k
        vy *= k
        vz *= k
      }
      let x = this.position[i3]! + vx * dt
      let y = this.position[i3 + 1]! + vy * dt
      let z = this.position[i3 + 2]! + vz * dt
      const confiner = host.confiner
      const confining = def.carried && confiner !== undefined && !confiner.empty
      let met = false
      if (confining) {
        STEP.x0 = this.position[i3]!
        STEP.y0 = this.position[i3 + 1]!
        STEP.z0 = this.position[i3 + 2]!
        STEP.x1 = x
        STEP.y1 = y
        STEP.z1 = z
        STEP.pad = this.size0[i]! * (1 + (def.grow - 1) * t) * PAD_OF_SIZE
        STEP.inner = STEP.pad * (0.5 / PAD_OF_SIZE)
        STEP.bodies = this.bodies[i] === 1
        if (confiner.confineMove(STEP, dt)) {
          met = true
          const out = confiner.out
          x = out.x
          y = out.y
          z = out.z
          VELOCITY.vx = vx
          VELOCITY.vy = vy
          VELOCITY.vz = vz
          slideInto(out, VELOCITY)
          vx = VELOCITY.vx
          vy = VELOCITY.vy
          vz = VELOCITY.vz
        }
      }
      if (def.ground !== 'none') {
        const own = this.floor[i]!
        // the ground under it as last asked, asked again only once it went `GROUND_RESAMPLE` from there (written here, not in a method: numbers given back are boxed)
        const ground = this.ground
        if (Number.isNaN(own) && !(Math.abs(x - ground[i3]!) < GROUND_RESAMPLE && Math.abs(z - ground[i3 + 1]!) < GROUND_RESAMPLE)) {
          ground[i3] = x
          ground[i3 + 1] = z
          ground[i3 + 2] = host.groundAt(x, z)
        }
        const gy = Number.isNaN(own) ? ground[i3 + 2]! + 0.005 : own
        if (y < gy) {
          if (def.ground === 'land') {
            const tag = this.tag[i]!
            const owner = this.owner[i]!
            if (tag !== 0 && owner >= 0) host.land(this.owners[owner]!, x, gy, z, this.colorHex[i]! >= 0 ? this.colorHex[i]! : def.c0, tag)
            this.kill(i)
            continue
          }
          y = gy
          if (def.ground === 'bounce' && !this.bounced[i]) {
            this.bounced[i] = 1
            vy = Math.abs(vy) * 0.35
            vx *= 0.6
            vz *= 0.6
          } else {
            vx = vy = vz = 0
          }
        }
      }
      this.velocity[i3] = vx
      this.velocity[i3 + 1] = vy
      this.velocity[i3 + 2] = vz
      this.position[i3] = x
      this.position[i3 + 1] = y
      this.position[i3 + 2] = z
      this.size[i] = this.size0[i]! * lerp(1, def.grow, t)
      // a puff grows: its middle stays off the walls, and its square is cut at the face of one within reach (the confiner's `out` still holds the face it met)
      if (confining) this.cutAtWalls(i, confiner, met ? confiner.out : null)
      else if (def.carried && (this.cutA[i * 4 + 3] !== NO_CUT || this.cutB[i * 4 + 3] !== NO_CUT || this.cutC[i * 4 + 3] !== NO_CUT)) this.uncut(i)
      this.color[i3] = lerp(this.rgbStart[i3]!, this.rgbEnd[i3]!, t)
      this.color[i3 + 1] = lerp(this.rgbStart[i3 + 1]!, this.rgbEnd[i3 + 1]!, t)
      this.color[i3 + 2] = lerp(this.rgbStart[i3 + 2]!, this.rgbEnd[i3 + 2]!, t)
      let envelope = t < def.fadeIn ? t / def.fadeIn : 1 - (t - def.fadeIn) / (1 - def.fadeIn)
      if (def.flicker) envelope *= 1 - def.flicker * (0.5 + 0.5 * Math.sin(age * 38 + this.seed[i]! * 50))
      this.alpha[i] = clamp(envelope, 0, 1) * def.alpha * this.alphaMul[i]!
      top = i + 1
    }
    this.high = top
    this.drawCount = top
  }
}

export { rgb as hexToUnitRgb }
