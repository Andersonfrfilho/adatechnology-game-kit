import type { DebrisRest } from '../rest-pose'
import type { Confiner } from '../enclosures'
import { PROFILES } from '../budget'
import type { RandomStream } from '../random'
import { createScreenState, resetScreenState, updateScreen } from '../screen'
import type { ScreenState, VfxProfile } from '../types'
import type { Carrier } from './carrier'
import { DebrisPool } from './debris'
import { DecalPool } from './decals'
import { RainField } from './rain'
import { MeshPool } from './meshes'
import type { MeshParticle, Quaternion } from './meshes'
import { SpritePool } from './sprites'
import { StreakPool } from './streaks'
import type { DebrisObstacle, DebrisSpawn, DecalOptions, EffectRigidDebris, MeshSpawn, SpriteSpawn, SpriteSystem, Vec3Tuple, WorkshopContext, WorkshopTrace } from './types'
import { FlashLightPool, WaveRingPool } from './waves'

const QUALITY_MULTIPLIERS = [1, 0.5, 0.2] as const
const FIRE_FLICKER_SWAY = 0.25
const FIRE_FLICKER_JITTER = 0.08
const LENS_FADE = 0.16
/** A decal whose normal is this close to straight up is a mark on the floor. */
const FLOOR_NORMAL_Y = 0.9

/** Water or blood on the camera lens: a soft blob that fades and runs down (W351-352). */
export interface LensBlob {
  x: number
  y: number
  radius: number
  color: string
  alpha: number
  fall: number
}

/** The page's `P0` (W347, W1277): what an effect asks of the post-process for this frame only; it is emptied before every frame's tick. */
export interface PostProcess {
  desat?: number
  tunnel?: number
  blur?: number
  cold?: number
  chroma?: number
  hue?: number
  red?: number
  tintAlpha?: number
  tintColor?: string
}

/**
 * Where an effect is put when it is played at a point instead of on the Workshop's set: what the recipe wrote at `anchor` lands at `origin`, turned
 * about the vertical axis by `yaw`. Positions are moved and turned, directions and velocities only turned. With an `orientation` (a unit quaternion) the turn is
 * that one, pitch and roll included, and `yaw` is not used.
 */
export interface Placement {
  readonly origin: Vec3Tuple
  readonly anchor: Vec3Tuple
  readonly yaw: number
  readonly orientation?: Quaternion
  /** The live pose the effect rides on while it lives (`origin` and `orientation` move with it): its grouped pieces and its lights follow it. */
  readonly carrier?: Carrier
}

/** The vector turned by the unit quaternion (three.js's `applyQuaternion`). */
function rotate(q: Quaternion, v: Vec3Tuple): Vec3Tuple {
  const [qx, qy, qz, qw] = q
  const ix = qw * v[0] + qy * v[2] - qz * v[1]
  const iy = qw * v[1] + qz * v[0] - qx * v[2]
  const iz = qw * v[2] + qx * v[1] - qy * v[0]
  const iw = -qx * v[0] - qy * v[1] - qz * v[2]
  return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx]
}

export interface WorkshopOptions {
  readonly random: RandomStream
  readonly profile?: VfxProfile
  readonly groundAt?: (x: number, z: number) => number
  readonly trace?: WorkshopTrace
  /** The closed spaces the smoke and dust sprites go round (`VfxWorld.enclose`). */
  readonly confiner?: Confiner
  /** How the debris pieces come to rest. Default `face`; `labQuarterTurn` only to compare against the recording of the Workshop page. */
  readonly debrisRest?: DebrisRest
}

/** The default ground of the Workshop scene: a raised kerb 12 cm high between z -4.5 and -2.9 (W29). */
export function workshopGround(x: number, z: number): number {
  return z < -2.9 && z > -4.5 && Math.abs(x) < 13 ? 0.12 : 0
}

/**
 * Everything the Workshop's recipes spawn into and the loop that ages it (W168-371, W1285-1287): sprites, streaks, debris, decals, rings, lights, the
 * screen state and the lens blobs, plus the quality level that thins what a recipe asks for and the accumulators that turn a rate into spawns.
 */
export class WorkshopEngine {
  readonly context: WorkshopContext
  readonly add: SpritePool
  readonly normal: SpritePool
  readonly streaks: StreakPool
  readonly debris: DebrisPool
  readonly decals: DecalPool
  readonly rings = new WaveRingPool()
  readonly lights: FlashLightPool
  readonly rain = new RainField(this)
  readonly meshes = new MeshPool()
  readonly screen: ScreenState = createScreenState()
  readonly lens: LensBlob[] = []
  post: PostProcess = {}
  /** Set by whoever runs an effect for the time it runs; `undefined` leaves every number as the recipe wrote it. */
  placement: Placement | undefined
  private readonly accumulators = new Map<string, number>()

  constructor(options: WorkshopOptions) {
    const profile = options.profile ?? PROFILES.high
    this.context = { random: options.random, debrisRest: options.debrisRest ?? 'face', groundAt: options.groundAt ?? workshopGround, quality: { level: 0, mult: 1 }, trace: options.trace, ...(options.confiner ? { confiner: options.confiner } : {}) }
    this.add = new SpritePool(profile.sprites.add, this.context)
    this.normal = new SpritePool(profile.sprites.normal, this.context, true)
    this.streaks = new StreakPool(profile.streaks, this.context)
    this.debris = new DebrisPool(this.context)
    this.decals = new DecalPool(this.context)
    this.lights = new FlashLightPool(this.context)
  }

  /**
   * Turns on the touch of the debris pieces (a game's world; the Workshop page's recording has none): they pile on the pieces at rest under them, and the
   * upright bodies `obstacles` answers (the player, asked once a frame while a piece moves) stop them and push them. `null` turns it off.
   */
  setDebrisContacts(obstacles: (() => readonly DebrisObstacle[]) | null): void {
    if (obstacles) this.context.debrisContacts = { obstacles }
    else delete this.context.debrisContacts
  }

  get random(): RandomStream {
    return this.context.random
  }

  get quality(): number {
    return this.context.quality.level
  }

  setQuality(level: number): void {
    this.context.quality.level = level
    this.context.quality.mult = QUALITY_MULTIPLIERS[level] ?? 1
  }

  /** `n` (W340): a count thinned by the quality level, never to zero when something was asked. */
  scaled(count: number): number {
    return Math.max(count > 0 ? 1 : 0, Math.round(count * this.context.quality.mult))
  }

  /** A point of the recipe's space in the world (`undefined` placement: as is). */
  place(point: Vec3Tuple): Vec3Tuple {
    const placement = this.placement
    if (!placement) return point
    const { anchor, origin, yaw, orientation } = placement
    if (orientation) {
      const turned = rotate(orientation, [point[0] - anchor[0], point[1] - anchor[1], point[2] - anchor[2]])
      return [origin[0] + turned[0], origin[1] + turned[1], origin[2] + turned[2]]
    }
    const x = point[0] - anchor[0]
    const z = point[2] - anchor[2]
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    return [origin[0] + cos * x + sin * z, origin[1] + point[1] - anchor[1], origin[2] - sin * x + cos * z]
  }

  /** A point of the recipe's space from the anchor, turned by the placement's yaw when it has no orientation (the carrier turns the rest). */
  private local(point: Vec3Tuple): Vec3Tuple {
    const placement = this.placement
    if (!placement) return point
    const offset: Vec3Tuple = [point[0] - placement.anchor[0], point[1] - placement.anchor[1], point[2] - placement.anchor[2]]
    if (placement.carrier?.orientation) return offset
    const turned = this.place(point)
    return [turned[0] - placement.origin[0], turned[1] - placement.origin[1], turned[2] - placement.origin[2]]
  }

  /** A direction or velocity of the recipe's space in the world. */
  turn(vector: Vec3Tuple): Vec3Tuple {
    const placement = this.placement
    if (!placement) return vector
    if (placement.orientation) return rotate(placement.orientation, vector)
    const cos = Math.cos(placement.yaw)
    const sin = Math.sin(placement.yaw)
    return [cos * vector[0] + sin * vector[2], vector[1], -sin * vector[0] + cos * vector[2]]
  }

  private placed<T extends { readonly p: Vec3Tuple; readonly dir?: Vec3Tuple; readonly v?: Vec3Tuple }>(options: T): T {
    if (!this.placement) return options
    return { ...options, p: this.place(options.p), ...(options.dir ? { dir: this.turn(options.dir) } : {}), ...(options.v ? { v: this.turn(options.v) } : {}) }
  }

  spawn(system: SpriteSystem, recipe: SpriteSpawn): void {
    const options = this.placed(recipe)
    this.context.trace?.(system, [options])
    if (system === 'add') this.add.spawn(options)
    else if (system === 'normal') this.normal.spawn(options)
    else this.streaks.spawn(options)
  }

  burst(system: SpriteSystem, count: number, options: SpriteSpawn): void {
    const total = this.scaled(count)
    for (let spawned = 0; spawned < total; spawned++) this.spawn(system, options)
  }

  /** `emit` (W343-345): `rate` per second, thinned by the quality, carried over between frames under `key`. `options` is read again for every particle. */
  emit(key: string, system: SpriteSystem, rate: number, dt: number, options: () => SpriteSpawn): void {
    let carried = (this.accumulators.get(key) ?? 0) + rate * this.context.quality.mult * dt
    while (carried >= 1) {
      carried -= 1
      this.spawn(system, options())
    }
    this.accumulators.set(key, carried)
  }

  /** A solid particle (a cone, a sphere): the group sits at `p` turned by the placement, `v` is turned with it and `wv` is not. */
  mesh(recipe: MeshSpawn): MeshParticle {
    const placement = this.placement
    const options: MeshSpawn = placement ? { ...recipe, p: this.place(recipe.p), ...(recipe.v ? { v: this.turn(recipe.v) } : {}) } : recipe
    this.context.trace?.('mesh', [options])
    // a piece of a group (`at`, `roll`) is turned with the placement; a free one (smoke, a flame) keeps its own turn in the world
    const grouped = recipe.at !== undefined || recipe.roll !== undefined
    const carried = placement?.carrier && grouped ? { carrier: placement.carrier, local: this.local(recipe.p) } : undefined
    return this.meshes.spawn(options, placement && grouped ? (placement.orientation ?? ([0, Math.sin(placement.yaw / 2), 0, Math.cos(placement.yaw / 2)] as const)) : undefined, carried)
  }

  debrisPiece(recipe: DebrisSpawn): void {
    const options = this.placed(recipe)
    if (this.context.trace) {
      // what the kit adds for a host's bodies (mass, material) was never on the page: the trace stays the page's call
      const { mass: _mass, material: _material, ...pageCall } = options
      this.context.trace('debris', [pageCall])
    }
    this.debris.spawn(options)
  }

  /**
   * Lends the host's rigid bodies to the big debris pieces (`EffectRigidDebris`): a piece with a `mass` or `material` of its own, or as long as
   * `RIGID_MIN_SIDE`, is moved by a body from then on. `null` takes them back (the pieces already moved by one keep it until they go).
   */
  setRigidDebris(port: EffectRigidDebris | null): void {
    if (port) this.context.rigidDebris = port
    else delete this.context.rigidDebris
  }

  decal(recipe: readonly [number, number, number, number, number, DecalOptions?]): void {
    let args = recipe
    if (this.placement) {
      const [x, y, z] = this.place([recipe[0], recipe[1], recipe[2]])
      const options = recipe[5]
      const normal = options?.n ? this.turn(options.n) : undefined
      // a mark on the floor of the recipe (a pool, a scorch) lies on the ground under it, not at the height of the point it was played at (a hole in a tank)
      const onFloor = !normal || normal[1] > FLOOR_NORMAL_Y
      args = [x, onFloor ? this.context.groundAt(x, z) : y, z, recipe[3], recipe[4], normal ? { ...options, n: normal } : options]
    }
    this.context.trace?.('decal', args)
    this.decals.add(args[0], args[1], args[2], args[3], args[4], args[5])
  }

  ring(recipe: readonly [Vec3Tuple, number, number, number, number, Vec3Tuple?, number?]): void {
    const args = this.placement ? ([this.place(recipe[0]), recipe[1], recipe[2], recipe[3], recipe[4], recipe[5] && this.turn(recipe[5]), recipe[6]] as const) : recipe
    this.context.trace?.('ring', args)
    this.rings.add(args[0], args[1], args[2], args[3], args[4], args[5], args[6])
  }

  /** `steady` (a seventh number): the light holds its intensity for its duration and goes out, where the Workshop's fades with the square of its age. */
  flash(recipe: readonly [Vec3Tuple, number, number, number, number?, (boolean | 'boom')?, boolean?]): void {
    const placement = this.placement
    const args = placement ? ([this.place(recipe[0]), recipe[1], recipe[2], recipe[3], recipe[4], recipe[5], recipe[6]] as const) : recipe
    this.context.trace?.('flash', args.slice(0, 6))
    const light = this.lights.flash(args[0], args[1], args[2], args[3], args[4], args[5], args[6])
    if (light && placement?.carrier) light.carried = { carrier: placement.carrier, local: this.local(recipe[0]) }
  }

  /** `fireLight` (W400): sways with the clock and flickers with one draw. */
  fireLight(slot: 0 | 1, recipe: Vec3Tuple, intensity: number, time: number): void {
    const light = this.lights.fire[slot]!
    const point = this.place(recipe)
    light.x = point[0]
    light.y = point[1]
    light.z = point[2]
    light.intensity = intensity * (0.75 + FIRE_FLICKER_SWAY * Math.sin(time * 23) * Math.sin(time * 7.3) + this.random.between(-FIRE_FLICKER_JITTER, FIRE_FLICKER_JITTER))
  }

  lensBlob(x: number, y: number, radius: number, color: string, alpha: number): void {
    this.lens.push({ x, y, radius, color, alpha, fall: this.random.between(2, 8) })
  }

  /** The order of the page's loop (W1285-1287): the sprites, streaks, debris, decals, rings and lights, then the screen and its lens. */
  update(dt: number): void {
    const leaveDecal = (x: number, y: number, z: number, size: number, color: number, options: DecalOptions): void => {
      this.decal([x, y, z, size, color, options])
    }
    this.add.update(dt, leaveDecal)
    this.normal.update(dt, leaveDecal)
    this.streaks.update(dt)
    this.debris.update(dt)
    this.decals.update(dt)
    this.rings.update(dt)
    this.meshes.update(dt)
    this.lights.update(dt)
    updateScreen(this.screen, dt)
    for (let index = this.lens.length - 1; index >= 0; index--) {
      const blob = this.lens[index]!
      blob.alpha -= dt * LENS_FADE
      blob.y += blob.fall * dt
      if (blob.alpha <= 0) this.lens.splice(index, 1)
    }
  }

  clear(): void {
    this.add.clear()
    this.normal.clear()
    this.streaks.clear()
    this.debris.clear()
    this.decals.clear()
    this.rings.clear()
    this.meshes.clear()
    this.lights.clear()
    this.rain.clear()
    this.accumulators.clear()
    resetScreenState(this.screen)
    this.lens.length = 0
    this.post = {}
  }
}
