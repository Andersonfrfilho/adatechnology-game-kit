import { approachOf } from './approach'
import type { ApproachRules } from './approach'
import { createCorpseLedger, skeleton } from '@adatechnology/game-characters'
import type { CorpseLedger } from '@adatechnology/game-characters'

import { restingCorpse } from './corpse-rest'
import { FALL_SIDE, fallSideOf, liesOf, rollOf } from './fall-side'
import { deathBlowOf, HIT_REACTION_DEFAULTS, flinchOf, hitFallSideOf, isJustHit, reactToHit } from './hit-reaction'
import type { HitReactionRules } from './hit-reaction'
import defaults from './data/defaults.json'
import { createDoors } from './doors'
import type { Doors } from './doors'
import { createNavGrid } from './grid'
import type { NavGrid } from './grid'
import { unit, SALT } from './identity'
import { createPhysics } from './physics/engine'
import { createLed } from './led'
import type { Led } from './led'
import { createSwarms } from './swarms'
import type { Swarms } from './swarms'
import { COLLAPSE_MARK, collapsePileColumns } from './physics/pile-column'
import type { PileColumn } from './physics/pile-column'
import { seatPhysics } from './physics/seat'
import { DETERMINISTIC_FLOW_CELLS, PRESSURE_DEFAULTS, resolvePhysics } from './physics/options'
import type { CrowdPhysicsOptions } from './physics/options'
import { createPhysicsStats } from './physics/context'
import type { PhysicsStats } from './physics/context'
import type { ThrownPool } from './physics/thrown'
import { BLINDED, EYELESS, eyeBitsOf, hitChestSide, hitLimb, rottedEyes, wearDown } from './limb-damage'
import { createRng } from './rng'
import { AGENT_FIELDS, createStore, TORN_SIZE } from './store'
import { createMovableContacts, shoveStep } from './movables'
import type { CrowdMovable, CrowdShove } from './movables'
import type { CrowdUpdateContext, CrowdView, PlayerCrowdLike } from './crowd-api'
import { CROWD_BODY } from './shots'
import type { CrowdStore } from './store'
import { BALANCE, FALL_CAUSE, HELD_UP, MISSING, STATE } from './types'
import type { Corpse, CrowdBlast, CrowdDamageResult, CrowdEventMap, CrowdEventName, CrowdHit, CrowdImpact, CrowdPack, CrowdTraits, CrowdTarget, CrowdType } from './types'

/** Seconds from committing the arm to contact (spec 033). Also the clock of the mannequin's reach. */
export const LIMB_WINDUP = 0.45

export type CrowdNumbers = typeof defaults.numbers
export type CrowdBand = { readonly max: number; readonly dt: number }
/** The game's numbers; `bands[3].max` is `Infinity` (JSON keeps it as null). */
export const CROWD_DEFAULTS: { readonly sources: Readonly<Record<string, string>>; readonly bands: readonly CrowdBand[]; readonly numbers: CrowdNumbers } = {
  sources: defaults.sources,
  bands: defaults.bands.map((band) => ({ max: band.max ?? Infinity, dt: band.dt })),
  numbers: defaults.numbers,
}

export type { Corpse } from './types'
export type { CrowdUpdateContext, CrowdView, PlayerCrowdLike } from './crowd-api'
/** A custom move: runs on every decision tick after the timed states and before the moves on the target; `true` means it took care of the movement. */
export type CrowdPlugin = {
  readonly id: string
  ability?(crowd: Crowd, i: number, context: { d: number; dx: number; dz: number; tdt: number; band: number; alive: boolean }): boolean
}

/** A migration: `count` agents every `every` s (the first after `numbers.migrationFirst`), born in the box at (x, z) and walking to `goal`. */
export type MigrationOptions = { readonly every: number; readonly count: number; readonly x: number; readonly z: number; readonly width: number; readonly depth: number; readonly goal: readonly [number, number] }
export type CrowdOptions = {
  readonly pack: CrowdPack
  readonly random?: () => number
  readonly seed?: number
  readonly capacity?: number
  readonly grid?: NavGrid
  readonly doors?: Doors
  /** Water at (x, z): the drowned swim, the charred lose health (the game's `POOL`). */
  readonly water?: (x: number, z: number) => boolean
  readonly numbers?: Partial<CrowdNumbers>
  readonly bands?: readonly CrowdBand[]
  /** Flow field: half window in cells (192). `cellsPerStep` is the budget in fixed units per step (default 20000, about 1 ms on a desktop): the same field at any frame rate and on any machine. `clock` is the legacy time budget, used only when passed without `cellsPerStep` and without `physics.deterministic` (`() => 0` finishes every field in one frame). */
  readonly flow?: { readonly radius?: number; readonly clock?: () => number; readonly cellsPerStep?: number }
  readonly plugins?: readonly CrowdPlugin[]
  readonly target?: CrowdTarget | null
  /** Contact, pressure, balance, mounds, thrown bodies and personality: all off by default, and then the horde is the game's, bit for bit. */
  readonly physics?: CrowdPhysicsOptions
  /** How the agents hunt the target (default: by their senses, the game's). */
  readonly hunt?: CrowdHunt
  /**
   * How a body takes a round (`CrowdHit.impact`; `shootCrowd` gives it): the jerk of the part hit, the stagger, the fall (these two with `physics.balance`; there they take the place of the
   * still stun of `hitStunDamage`). Default `HIT_REACTION_DEFAULTS`; `false`: only the damage, as the game's.
   */
  readonly hitReaction?: false | Partial<HitReactionRules>
}
/**
 * How the agents hunt the target. By default an agent chases only what it sees, hears or smells, and gives up after `loseAfter` s without it (the game's). `always`: every agent that is not
 * busy (a wanderer, a seeker of a sound) chases the target as long as it lives, wherever it is, and never loses it (a battle scene: the horde comes at the player). `minChaseSpeed` (m/s) is the
 * least chase speed of an agent at its spawn (a horde that runs); the stream of draws is the same with or without it. Both are options of a scene, design values with no source: the kit sets
 * neither (default off).
 */
export type CrowdHunt = { readonly always?: boolean; readonly minChaseSpeed?: number }
export type Crowd = {
  readonly store: CrowdStore
  readonly pack: CrowdPack
  readonly grid: NavGrid
  readonly doors: Doors
  readonly corpses: CorpseLedger<Corpse>
  readonly numbers: CrowdNumbers
  readonly stats: { bands: [number, number, number, number]; slots: number; kills: number; heads: number; physics: PhysicsStats }
  /** Height of the bodies piled per grid cell. */
  readonly pile: Float32Array
  /** How high the top of the wall each agent goes up by its hands is over its feet, metres; 0: it goes up none (`traits.scales`). */
  readonly hauling: Float32Array
  /** The towers of bodies up a wall (`traits.swarms`): the host opens one where there is somebody to get to. */
  readonly swarms: Swarms
  /** Agents on another floor than the crowd's ground, along the way the host gives each. */
  readonly led: Led
  /** Millimetres of lying bodies per navigation cell, recomputed every fixed step (empty with `physics.mound` off). */
  readonly mound: Uint16Array
  /** The thrown bodies of a blast, simulated here and only drawn by the renderer (empty with `physics.thrown` off). */
  readonly thrown: ThrownPool
  /** A blast: queued, and resolved at the start of the next step in one pass over the agents. Without `physics` it only hurts, kills and stuns. */
  blast(blast: CrowdBlast): void
  /** Knocks agent `i` alone down at `velocity` m/s (no area): `BALANCE.FALLEN`, slides on the push, gets up; stunned without balance. */
  knockDown(i: number, velocity: { readonly x: number; readonly z: number }): void
  /** How many agents are steps of a pile now. */
  pileCount(): number
  readonly trail: { x: number; z: number; t: number }[]
  /** Global variant index of each type's variants (G 67079 `ZVAR_OF`). */
  readonly variantsOf: readonly (readonly number[])[]
  target: CrowdTarget | null
  /** The stream every draw takes (the behaviours share it, in the game's order). */
  readonly random: () => number
  /** Emits a `sound` event, as the crowd's own (for the behaviours). */
  sound(id: string, volume: number, x: number, y: number, z: number, distance: number): void
  /** Emits an `effect` event, as the crowd's own (for the behaviours). */
  effect(payload: CrowdEventMap['effect']): void
  typeIndex(id: string): number
  /** `born`: the infection age and the outfit it has, by their ids in the pack (default drawn by the pack's shares). */
  spawn(x: number, z: number, type?: number, born?: { readonly age?: string; readonly outfit?: string }): number
  remove(i: number): void
  update(dt: number, context?: CrowdUpdateContext): void
  dispose(): void
  emitNoise(x: number, z: number, radius: number): void
  damage(i: number, hit: CrowdHit): CrowdDamageResult
  kill(i: number, headshot?: boolean): void
  /** The blood trail of the target, for the trackers (G 67238 `trailUpdate`). */
  updateTrail(dt: number, target?: CrowdTarget | null): void
  /** Ages the corpses; over the cap (400) or past their life the oldest one `visible(x, z)` does not see sinks into the ground and goes; none in view is ever taken (no `visible`: none is in view). */
  updateCorpses(dt: number, visible?: (x: number, z: number) => boolean): void
  /** Keeps the count near `target` from the edge, removes the excess out of sight and sends a migration now and then (G 67158). */
  updatePopulation(dt: number, view: CrowdView, options?: { readonly target?: number; readonly migration?: MigrationOptions | null }): void
  /** Spawns one agent `minD` to `maxD` m from the target, out of the view (G 67141 `spawnAway`). */
  spawnAway(minD: number, maxD: number, view: CrowdView): number
  /** A blast at the base of a pile undoes it (G 67227 `pileBlast`). */
  pileBlast(x: number, z: number, radius: number): void
  /** The agent hunts something else than the target (a civilian): `game-crowd` civilians set it. */
  setHunt(hunt: ((i: number, tdt: number) => boolean) | null): void
  /** The chase speed of agent `i` now (the stalker's sprint, the drowned in water; G 67343 `zChaseSpeed`). */
  chaseSpeed(i: number): number
  /** The way agent `i` comes at something it hunts `d` metres off in the direction `(ux, uz)`: the direction it walks in and the share of its speed (`CrowdTraits.approach`). Scratch: read at once. */
  approach(i: number, ux: number, uz: number, d: number): Readonly<Float64Array>
  /** Agent `i` throws itself at what it hunts, if it has a mind to (`CrowdTraits.lunge`): `true` once it does, and the crowd moves it till it is over. */
  lunge(i: number, ux: number, uz: number, d: number, tdt: number): boolean
  /** The furniture the agents bump into and may shove (`CrowdMovable`): the host sets it when it changes, the agents stop at its faces. */
  setMovables(list: readonly CrowdMovable[]): void
  /** What the agents leaned on each movable in the last update, their forces added: the host moves the piece if the sum beats its friction. */
  readonly shoves: readonly CrowdShove[]
  /** The movable piece a body of `radius` at `(x, z)` stands in, or null: what walks round furniture without shoving it (civilians) asks this. */
  movableAt(x: number, z: number, radius: number): CrowdMovable | null
  /** The interface `game-player` uses to push, cut and be held by the agents. */
  asPlayerCrowd(): PlayerCrowdLike
  on<K extends CrowdEventName>(event: K, listener: (event: CrowdEventMap[K]) => void): () => void
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
// one shared empty set: the update loop reads the traits of every agent every frame
const NO_TRAITS: CrowdTraits = {}
const { FLINCH_SIZE } = skeleton
const TAU_APPROX = 6.2832
/** Round its prey (m) a body that fights by limbs goes round the ones before it: the gap it keeps to them (m) and the share of its speed it steps aside with. Design values, no source. */
const QUEUE_WITHIN = 5
const QUEUE_GAP = 0.15
/** A slow body bites and strikes what is within this angle of the way it faces (rad). */
const FACES_WITHIN = 0.6
const SIDE_STEP = 0.7
/** Metres of free ground one that comes round, or reels, wants before it off the straight way. */
const LOOKS_AHEAD = 1.1
/** Metres from middle to middle a lunge stops at: it does not go through whom it gets hold of. */
const LUNGE_STOPS = 0.5
/** Metres to the side of its way within which another body stops a lunge. */
const LUNGE_WIDE = 0.4
/** Metres a second from which on one that stops runs into a wall hard enough to go down. Design value. */
const SHATTERS = 2.5
/** One that charges. Metres from middle to middle at which it is on a body; the share of its speed it passes on to one it fells, and to itself on a wall, thrown back. Design values. */
const RAM = { reach: 0.62, passesOn: 0.55, bounces: -0.25, /** Seconds into its stop a body hit in full leaves it. */ spent: 0.34 } as const
const TURN = 6.28
/**
 * The crowd: a literal port of the team game's horde (`jogo.js` G 66714-67430). One struct of arrays, relevance bands R0-R3 with hysteresis, perception
 * by sight, hearing and smell, the sliced flow field, the spatial hash, separation, six attack slots, chain alerts, doors, piles against walls, the
 * abilities as type traits, corpses, the blood trail and the population. Every draw on `random` is in the game's order.
 */
export function createCrowd(options: CrowdOptions): Crowd {
  const random = options.random ?? createRng(options.seed ?? 1)
  const R = random
  const pack = options.pack
  const types: readonly CrowdType[] = pack.types
  const N: CrowdNumbers = { ...CROWD_DEFAULTS.numbers, ...options.numbers }
  const BANDS = options.bands ?? CROWD_DEFAULTS.bands
  const HYST = N.hysteresis
  const grid = options.grid ?? createNavGrid()
  const doors = options.doors ?? createDoors(grid, { random })
  const water = options.water ?? (() => false)
  const movables = createMovableContacts()
  let shoves: CrowdShove[] = []
  const plugins = options.plugins ?? []
  const clock = options.flow?.clock ?? (() => (typeof performance === 'undefined' ? Date.now() : performance.now()))
  const FLOW_R = options.flow?.radius ?? N.flowRadius
  const Z = createStore(options.capacity ?? N.capacity)
  const { occ, occH, cellOf, solidAt } = grid
  const HALF = grid.half
  const GC = grid.cell
  const FW = grid.n
  const physics = resolvePhysics(options.physics)
  const huntAlways = options.hunt?.always === true
  const hitRules: HitReactionRules | null = options.hitReaction === false ? null : { ...HIT_REACTION_DEFAULTS, ...options.hitReaction }
  const minChaseSpeed = options.hunt?.minChaseSpeed ?? 0
  const flowCells = options.flow?.cellsPerStep ?? (physics.deterministic || !options.flow?.clock ? DETERMINISTIC_FLOW_CELLS : undefined)
  const seed32 = (options.seed ?? 1) >>> 0
  let serial = 0
  const moundHeight = new Uint16Array(physics.mound ? FW * FW : 0)
  const moundOn = physics.mound !== null
  const balanceOn = physics.balance !== null
  const staggerSpeed = physics.pressure?.staggerSpeed ?? PRESSURE_DEFAULTS.staggerSpeed
  const separationMax = physics.contact?.separationMax ?? Infinity
  const RESERVED_SLOTS = 2
  const WALK_DOWN = 0.6
  // the attack pose by distance with hysteresis (in at 1.6 m, out at 2.2 m), squared: the renderer drew it, the simulation reads it
  const ATTACK_ENTER = 2.56
  /** Design values: the body `hitReaction.push` is given for, kg, and how long a blow stopped by a hit takes to be tried again, seconds. */
  const PUSH_MASS = 75
  const CHECKED_SECONDS = 0.65
  /** Design values: from how near a mouth bites (m), and the room left between two bodies pressed together. */
  const MOUTH_REACH = 0.4
  const MOUTH_ROOM = 0.12
  /** Nearer than this (m) the way to the target is looked along at every step. */
  const LOOKED_ALONG = 3
  const ATTACK_LEAVE = 4.84
  const HC = N.hashCell
  const HN = Math.floor(grid.size / HC)
  const hHead = new Int32Array(HN * HN).fill(-1)
  const hNext = new Int32Array(Z.capacity)
  /** Where each agent that is getting up will stand. */
  const standsX = new Float32Array(Z.capacity)
  const standsZ = new Float32Array(Z.capacity)
  const standsAt: [number, number] = [0, 0]
  const isGettingUp = (i: number): boolean => engine.active && balanceOn && Z.balance[i] === BALANCE.GETTING_UP
  const hashTouched = new Int32Array(Z.capacity)
  let hashTouchedN = 0
  const pile = new Float32Array(FW * FW)
  let pileN = 0
  const flow = {
    dir: new Int8Array(FW * FW * 2),
    back: new Int8Array(FW * FW * 2),
    dist: new Float32Array(FW * FW),
    q: new Int32Array((2 * FLOW_R + 1) ** 2 * 2),
    phase: 0,
    qh: 0,
    qt: 0,
    c: 0,
    t: 0,
    cell: -1,
    ms: 0,
    win: [0, 0, -1, -1],
    winB: [0, 0, -1, -1],
  }
  const catTable: number[] = []
  types.forEach((c, i) => {
    for (let k = 0; k < c.weight; k++) catTable.push(i)
  })
  const variantsOf: number[][] = []
  {
    let next = 0
    types.forEach((type) => {
      const list: number[] = []
      for (let v = 0; v < (type.variants ?? 1); v++) list.push(next++)
      variantsOf.push(list)
    })
  }
  const typeIndexById = new Map(types.map((type, index) => [type.id, index]))
  /** Each is heard for as long as the slowest band takes to think again: every one within reach hears it once, at its own turn. */
  const noises: { x: number; z: number; r: number; age: number }[] = []
  const NOISE_LASTS = Math.max(...BANDS.map(({ dt }) => dt))
  const stats: Crowd['stats'] = { bands: [0, 0, 0, 0], slots: 0, kills: 0, heads: 0, physics: createPhysicsStats() }
  const corpses = createCorpseLedger<Corpse>({ max: N.corpsesMax, seconds: N.corpseSeconds, sinkSeconds: N.corpseSinkSeconds })
  // the host's view of the ground (`updateCorpses`): a corpse in it is never taken away; one function made once, so a step allocates nothing
  let corpseView: ((x: number, z: number) => boolean) | null = null
  const corpseSeen = (corpse: Corpse): boolean => corpseView !== null && corpseView(corpse.x, corpse.z)
  const trail: { x: number; z: number; t: number }[] = []
  let trailLast = { x: 1e9, z: 1e9 }
  const killQ: number[] = []
  let groanBudget = 0
  let migrateT = N.migrationFirst
  let hunt: ((i: number, tdt: number) => boolean) | null = null
  let target: CrowdTarget | null = options.target ?? null
  let nightF = 0
  let viewYaw = 0
  const listeners = new Map<CrowdEventName, Set<(event: never) => void>>()
  const emit = <K extends CrowdEventName>(event: K, payload: CrowdEventMap[K]): void => {
    const set = listeners.get(event)
    if (set) for (const listener of set) (listener as (event: CrowdEventMap[K]) => void)(payload)
  }
  const emitNoise = (x: number, z: number, r: number): void => void noises.push({ x, z, r, age: 0 })
  doors.on('noise', (e) => emitNoise(e.x, e.z, e.radius))
  doors.on('sound', (e) => emit('sound', { ...e, distance: target ? Math.hypot(e.position[0] - target.state.x, e.position[2] - target.state.z) : 0 }))
  doors.on('effect', (e) => emit('effect', e))
  doors.on('broken', (e) => {
    const d = doors.list[e.door]!
    if (target && Math.hypot(d.x - target.state.x, d.z - target.state.z) < N.doorMessageDistance) emit('message', { id: 'door_broken', seconds: 2 })
  })
  const sound = (id: string, volume: number, x: number, y: number, z: number, d: number): void => emit('sound', { sound: id, volume, position: [x, y, z], distance: d })
  const pick = <T extends { p: number }>(list: readonly T[]): T => {
    const r = R()
    let acc = 0
    for (const it of list) {
      acc += it.p
      if (r < acc) return it
    }
    return list[0]!
  }
  const T = (i: number): CrowdType => types[Z.type[i]!]!
  const traits = (i: number): CrowdTraits => T(i).traits ?? NO_TRAITS

  // ----- spawn and removal -----
  const special = (i: number): void => {
    const tr = traits(i)
    Z.y[i] = 0
    Z.floor[i] = 0
    Z.floorLocked[i] = 0
    Z.heldUp[i] = 0
    Z.vy[i] = 0
    Z.abilityTimer[i] = 0
    Z.eaten[i] = 0
    hauling[i] = 0
    Z.stuck[i] = Z.over[i] = Z.lunge[i] = Z.charge[i] = Z.brake[i] = 0
    Z.stepCell[i] = -1
    Z.burn[i] = 0
    Z.hunts[i] = -1
    Z.named[i] = -1
    if (tr.color !== undefined && !tr.submerged) {
      Z.color[i] = tr.color
      if (tr.skin !== undefined) Z.skin[i] = tr.skin
    }
    if (tr.ambush && R() < tr.ambush.chance) {
      Z.state[i] = STATE.DORMANT
      Z.yaw[i] = R() * TURN
    }
    if (tr.submerged) {
      Z.state[i] = STATE.DORMANT
      Z.y[i] = tr.submerged.depth
      if (tr.color !== undefined) Z.color[i] = tr.color
    }
  }

  const spawn = (x: number, z: number, catForce = -1, born: { readonly age?: string; readonly outfit?: string } = {}): number => {
    if (Z.n >= Z.capacity) return -1
    const i = Z.n++
    const c = catForce >= 0 ? catForce : catTable[Math.floor(R() * catTable.length)]!
    const C = types[c]!
    // drawn even when it is told: the stream of a scene is the same either way
    const drawnAge = pack.ages.indexOf(pick(pack.ages))
    const toldAge = born.age === undefined ? -1 : pack.ages.findIndex(({ id }) => id === born.age)
    const ai = toldAge >= 0 ? toldAge : drawnAge
    const maxAge = C.traits?.maxAge
    const A = pack.ages[maxAge !== undefined ? Math.min(ai, maxAge) : ai]!
    const drawnOutfit = pack.outfits.indexOf(pick(pack.outfits))
    const toldOutfit = born.outfit === undefined ? -1 : pack.outfits.findIndex(({ id }) => id === born.outfit)
    const ri = toldOutfit >= 0 ? toldOutfit : drawnOutfit
    const RO = pack.outfits[ri]!
    Z.x[i] = x
    Z.z[i] = z
    Z.vx[i] = Z.vz[i] = 0
    Z.type[i] = c
    Z.age[i] = pack.ages.indexOf(A)
    Z.outfit[i] = ri
    const g = (R() + R() + R() - 1.5) * 0.09
    Z.height[i] = clamp(1 + g, 0.9, 1.1) * (C.scale || 1)
    const bb = R()
    Z.build[i] = (bb < 0.3 ? 0.85 + R() * 0.1 : bb < 0.8 ? 0.95 + R() * 0.13 : 1.08 + R() * 0.17) * (C.build || (C.scale ? 1.3 : 1))
    const heavy = bb >= 0.8
    const thin = bb < 0.3
    Z.chaseSpeed[i] = Math.max(C.traits?.limbCombat ? 0 : minChaseSpeed, C.speed.chase * A.speed * (thin ? 1.05 : heavy ? 0.9 : 1) * (0.92 + R() * 0.16))
    Z.wanderSpeed[i] = C.speed.wander * A.speed * (0.8 + R() * 0.4)
    Z.hpMax[i] = Z.hp[i] = C.health * A.health * (thin ? 0.9 : heavy ? 1.15 : 1)
    Z.headHp[i] = pack.segments.head
    Z.armHp[i * 2] = Z.armHp[i * 2 + 1] = pack.segments.arm
    Z.torn.fill(0, i * TORN_SIZE, (i + 1) * TORN_SIZE)
    Z.legHp[i * 2] = Z.legHp[i * 2 + 1] = pack.segments.leg
    Z.missing[i] = 0
    Z.helmet[i] = RO.helmet ? 1 : 0
    Z.crawl[i] = C.crawls ? 1 : 0
    Z.limp[i] = 0
    Z.state[i] = 0
    Z.stateTimer[i] = 0
    Z.lost[i] = 0
    Z.attackTimer[i] = R()
    Z.alertIn[i] = 0
    Z.cooldown[i] = 0
    {
      const vs = variantsOf[c]!
      Z.variant[i] = vs[Math.floor(R() * vs.length)]!
    }
    Z.yaw[i] = Z.renderYaw[i] = R() * TURN
    Z.renderSpeed[i] = 0
    Z.steering[i] = 0
    Z.pause[i] = 0
    Z.attackPose[i] = 0
    Z.strikeArm[i] = 2
    Z.grabArm[i] = 2
    Z.arms[i] = 0
    Z.phase[i] = R() * 10
    Z.band[i] = 3
    Z.next[i] = R() * 0.05
    Z.wx[i] = x
    Z.wz[i] = z
    Z.color[i] = RO.color || pack.palette[Math.floor(R() * pack.palette.length)]!
    Z.skin[i] = R()
    seatPhysics(Z, i, { seed: seed32, serial: serial++, baseMass: physics.contact?.baseMass ?? 70, personality: physics.personality })
    if (C.traits?.limbCombat) Z.missing[i] = C.traits.soundSeeker ? BLINDED : A.sight < 1 ? rottedEyes(unit(Z.identity[i]!, 0, SALT.EYES)) : 0
    special(i)
    emit('spawn', { agent: i, type: C.id })
    return i
  }

  /** Where the way over a wall left each that is on it, this step (x, z). */
  const overAt = new Float64Array(Z.capacity * 2)
  /** How high the top of the wall that each has in its hands is over its feet (m), and its cell; 0: none. */
  const hauling = new Float32Array(Z.capacity)
  const haulCell = new Int32Array(Z.capacity)
  /** Seconds since it reached for it. */
  const haulTime = new Float32Array(Z.capacity)
  const remove = (i: number): void => {
    swarms.forget(i)
    led.forget(i)
    if (Z.state[i] === STATE.PILE_STEP) {
      if (engine.active) releasePileStep(i)
      else stepRelease(i)
    }
    const j = --Z.n
    engine.remap(i, j)
    if (i === j) {
      emit('remove', { agent: i, moved: -1 })
      return
    }
    stepBase[i] = stepBase[j]!
    for (const k of AGENT_FIELDS) (Z[k] as { [index: number]: number })[i] = (Z[k] as { [index: number]: number })[j]!
    Z.armHp[i * 2] = Z.armHp[j * 2]!
    Z.armHp[i * 2 + 1] = Z.armHp[j * 2 + 1]!
    Z.legHp[i * 2] = Z.legHp[j * 2]!
    Z.legHp[i * 2 + 1] = Z.legHp[j * 2 + 1]!
    hauling[i] = hauling[j]!
    haulCell[i] = haulCell[j]!
    haulTime[i] = haulTime[j]!
    swarms.move(j, i)
    led.move(j, i)
    Z.heldUp[i] = Z.heldUp[j]!
    overAt.copyWithin(i * 2, j * 2, (j + 1) * 2)
    Z.torn.copyWithin(i * TORN_SIZE, j * TORN_SIZE, (j + 1) * TORN_SIZE)
    Z.flinch.copyWithin(i * FLINCH_SIZE, j * FLINCH_SIZE, (j + 1) * FLINCH_SIZE)
    if (target) {
      if (target.state.grabbedBy === j) target.state.grabbedBy = i
      else if (target.state.grabbedBy === i) target.state.grabbedBy = -1
    }
    emit('remove', { agent: i, moved: j })
  }

  // ----- the sliced flow field (no spike) -----
  const flowStart = (x: number, z: number): void => {
    const gx = clamp(Math.floor((x + HALF) / GC), 0, FW - 1)
    const gz = clamp(Math.floor((z + HALF) / GC), 0, FW - 1)
    const W = flow.winB
    W[0] = Math.max(0, gx - FLOW_R)
    W[1] = Math.max(0, gz - FLOW_R)
    W[2] = Math.min(FW - 1, gx + FLOW_R)
    W[3] = Math.min(FW - 1, gz + FLOW_R)
    for (let r = W[1]; r <= W[3]; r++) flow.dist.fill(1e9, r * FW + W[0], r * FW + W[2] + 1)
    const s = gz * FW + gx
    flow.dist[s] = 0
    flow.q[0] = s
    flow.qh = 0
    flow.qt = 1
    flow.phase = 1
    flow.c = 0
    flow.t = 0
  }
  const flowStep = (budget: number, cellsPerStep?: number): void => {
    if (!flow.phase) return
    const t0 = cellsPerStep === undefined ? clock() : 0
    let cellsLeft = cellsPerStep ?? Infinity
    const D = flow.dist
    const Q = flow.q
    const F = flow.back
    const W = flow.winB
    let n = 0
    while (flow.phase === 1) {
      if (flow.qh >= flow.qt) {
        flow.phase = 2
        break
      }
      if (--cellsLeft < 0) return
      const c = Q[flow.qh++]!
      const cx = c % FW
      const cz = (c / FW) | 0
      const dc = D[c]!
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue
          const nx = cx + dx
          const nz = cz + dz
          if (nx < W[0]! || nz < W[1]! || nx > W[2]! || nz > W[3]!) continue
          const k = nz * FW + nx
          if (occ[k] && occ[k]! < 3) continue
          if (dx && dz && ((occ[cz * FW + nx] && occ[cz * FW + nx]! < 3) || (occ[nz * FW + cx] && occ[nz * FW + cx]! < 3))) continue
          const nd = dc + (dx && dz ? 1.414 : 1)
          if (nd < D[k]! - 1e-3) {
            D[k] = nd
            if (flow.qt < Q.length) Q[flow.qt++] = k
          }
        }
      if (cellsPerStep === undefined && (++n & 2047) === 0 && clock() - t0 > budget) {
        flow.t += clock() - t0
        return
      }
    }
    const ww = W[2]! - W[0]! + 1
    while (flow.phase === 2) {
      if (--cellsLeft < 0) return
      const j = flow.c++
      if (j >= ww * (W[3]! - W[1]! + 1)) {
        const tmp = flow.dir
        flow.dir = F
        flow.back = tmp
        const tw = flow.win
        flow.win = W
        flow.winB = tw
        flow.phase = 0
        flow.ms = cellsPerStep === undefined ? flow.t + clock() - t0 : 0
        return
      }
      const cx = W[0]! + (j % ww)
      const cz = W[1]! + ((j / ww) | 0)
      const c = cz * FW + cx
      if (occ[c] && occ[c]! < 3) {
        F[c * 2] = F[c * 2 + 1] = 0
        continue
      }
      let best = D[c]!
      let bx = 0
      let bz = 0
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx
          const nz = cz + dz
          if (nx < W[0]! || nz < W[1]! || nx > W[2]! || nz > W[3]!) continue
          const d = D[nz * FW + nx]!
          if (d < best) {
            best = d
            bx = dx
            bz = dz
          }
        }
      F[c * 2] = bx
      F[c * 2 + 1] = bz
      if (cellsPerStep === undefined && (j & 8191) === 0 && clock() - t0 > budget) {
        flow.t += clock() - t0
        return
      }
    }
  }
  const losClear = grid.losClear
  const isBlinded = (i: number): boolean => (Z.missing[i]! & BLINDED) === BLINDED
  /** How it goes by its ears: by nature, or because its eyes are gone. */
  const seeksSound = (i: number, traits: CrowdTraits): CrowdTraits['soundSeeker'] => traits.soundSeeker ?? (isBlinded(i) ? EYELESS.seeks : undefined)

  // ----- piles against walls -----
  const groundAt = (c: number, _y: number): number => {
    if (c < 0) return 0
    const k = occ[c]
    if (k === 2 || (k === 1 && occH[c]! <= _y + 0.05)) return occH[c]!
    return moundOn ? pile[c]! + moundHeight[c]! / 1000 : pile[c]!
  }
  /** Whether cell `c` is a low wall the dead fall over. Its height is from the floor, not from the bodies that lie at its foot: nobody climbs it on their backs. */
  const isFoldable = (c: number, rule: CrowdTraits['foldsOver']): rule is NonNullable<CrowdTraits['foldsOver']> => rule !== undefined && occ[c] === 2 && occH[c]! >= rule.minHeight && occH[c]! <= rule.maxHeight
  /** How much higher (m) the next body may be for one that climbs them to haul itself onto it: waist high. */
  const HAULS = 1
  const blockedAt = (i: number, x: number, z: number): boolean => {
    const c = cellOf(x, z)
    if (c < 0) return true
    const k = occ[c]
    const y = Z.y[i]!
    if (k === 0 || k === 3) return (moundOn ? pile[c]! + moundHeight[c]! / 1000 : pile[c]!) > y + (T(i).traits?.scales ? HAULS : 0.5) && Z.state[i] !== STATE.AIRBORNE
    if (k === 2 && y + 0.5 >= occH[c]! && (y >= occH[c]! - 0.05 || !isFoldable(c, T(i).traits?.foldsOver))) return false
    if (Z.state[i] === STATE.AIRBORNE && occH[c]! <= y) return false
    return true
  }
  /** Where one stands that pushes another over a wall: behind it, from and to, and to its side (metres, middle to middle). Design values, no source: arms' length. */
  const PUSHES = { near: 0.2, within: 0.95, aside: 0.45 } as const
  /** Metres across: past this it is no wall but a platform. */
  const FOLD_THICKEST = 1.05
  /** Whether nothing but low walls agent `i` folds over stands between it and (x, z), one at least: it sees over them, and a dead body does not think of the way round. */
  const seesOverLowWall = (i: number, x: number, z: number, rule: NonNullable<CrowdTraits['foldsOver']>): boolean => {
    const [dx, dz] = [x - Z.x[i]!, z - Z.z[i]!]
    const steps = Math.ceil(Math.hypot(dx, dz) / (GC / 2))
    let isThere = false
    for (let k = 1; k < steps; k++) {
      const c = cellOf(Z.x[i]! + (dx * k) / steps, Z.z[i]! + (dz * k) / steps)
      if (c < 0) return false
      if (occ[c] === 0 || occ[c] === 3) continue
      if (occ[c] !== 2 || occH[c]! - Z.y[i]! > rule.maxHeight) return false
      isThere = true
    }
    return isThere
  }
  /** Whether others that walk press on the back of agent `i`, which goes along (ux, uz): within their reach of it, and behind it. */
  const isPushedOn = (i: number, ux: number, uz: number): boolean => {
    for (let k = 0; k < Z.n; k++) {
      if (k === i || Z.crawl[k] || Z.over[k]! > 0 || (engine.active && Z.balance[k] !== BALANCE.STANDING)) continue
      const [dx, dz] = [Z.x[k]! - Z.x[i]!, Z.z[k]! - Z.z[i]!]
      const behind = -(dx * ux + dz * uz)
      if (behind > PUSHES.near && behind < PUSHES.within && Math.abs(dx * uz - dz * ux) < PUSHES.aside && Z.dvx[k]! * ux + Z.dvz[k]! * uz > 0) return true
    }
    return false
  }
  /** Metres round where a body comes down over a low wall in which another one already lies, rises or is coming down: along the way it goes, and to its sides. */
  const LANDS_ON = { along: 0.95, aside: 0.5 } as const
  /**
   * One that runs into a low wall: how many of them go down in a heap instead of over their heads, the second of each way (`skeleton.OVER_WALL_WAYS`) at which the wall has them by the hips, up to how much later, and how
   * many times as fast they go through it, from and up to. Design values: two that hit it together are not to go over it as one.
   */
  const THROWN = { heaps: 0.25, from: [0.5, 0.3], later: 0.12, pace: 1.05, quicker: 0.35 } as const
  /** Seconds into the way over a low wall from which on it comes down. */
  const OVER_FALLS = 1
  /** Seconds into each way from which on most of it hangs on the other side of the wall: nothing holds it up there any longer. */
  const LEAVES_TOP = skeleton.OVER_WALL_WAYS.map(({ alongAt, seconds }) => {
    let at = 0
    while (at < seconds && alongAt(at) < 0.15) at += 0.02
    return at
  })
  /** Seconds a heedless one keeps to what it does about the way: straight, or round. */
  const KEEPS_TO = 6
  /** Whether agent `i` runs at its prey whatever is between them. */
  const isHeedless = (i: number, rules: NonNullable<CrowdTraits['heedless']>): boolean => !Z.limp[i] && !Z.crawl[i] && unit(Z.identity[i]!, Math.floor(moanClock / KEEPS_TO + ownShare(Z.identity[i]!)), SALT.HEEDLESS) < rules.share
  /** How high its feet are (m) from which on a body is on the others' backs. */
  const ON_BACKS = 0.3
  const isScalable = (c: number, rule: CrowdTraits['scales']): rule is NonNullable<CrowdTraits['scales']> => rule !== undefined && (occ[c] === 1 || occ[c] === 2) && occH[c]! <= rule.maxHeight
  /** Metres before the foot of a tower from which its wall is a way up. */
  const SWARM_FOOT = 1.5
  /** How high the feet of one on a tower are (m) from which on nobody on the ground runs into it. */
  const ALOFT = 1.2
  /** The speed (m/s) it gets there with, and the way there: written and read at once. */
  const SWARM_COMES = 1.5
  const footWay = new Float64Array(3)
  /** Agent `i` ran into `hitCell` at `speed` m/s, the way it was going along (ux, uz): over it, or onto its back. False: it is neither. */
  const runsInto = (i: number, hitCell: number, speed: number, ux: number, uz: number): boolean => {
    const tr = traits(i)
    if (!tr.heedless || speed < tr.heedless.speed || !engine.active || Z.balance[i] !== BALANCE.STANDING || Z.crawl[i]) return false
    if (occ[hitCell] !== 1 && occ[hitCell] !== 2) return false
    // on the backs of the others it climbs, it does not run
    if (tr.scales && Z.y[i]! > ON_BACKS) return false
    if (tr.swarms && swarms.isFoot(Z.x[i]!, Z.z[i]!, SWARM_FOOT)) return false
    sound('impact', 1, Z.x[i]!, 1.1, Z.z[i]!, target ? Math.hypot(Z.x[i]! - target.state.x, Z.z[i]! - target.state.z) : 0)
    if (tr.foldsOver && foldOver(i, hitCell, tr.foldsOver, true)) return true
    if (isScalable(hitCell, tr.scales) && unit(Z.identity[i]!, Math.floor(moanClock / KEEPS_TO), SALT.SCALES) < tr.scales.clings) return false
    engine.knockDown(i, ux * speed * RAM.bounces, uz * speed * RAM.bounces)
    return true
  }
  /** Seconds the dead lean on a low wall before their weight takes them over: the soonest, and how much later the last of them goes. */
  const LEANS_FOR = { least: 0.3, more: 1.9 } as const
  const leansFor = (i: number): number => LEANS_FOR.least + LEANS_FOR.more * ((Z.identity[i]! * 0.618034) % 1)
  /** Whether a body on the floor, or one on its way down to it, takes the place (x, z) agent `i` would fall on. */
  const isLandingTaken = (i: number, x: number, z: number, ux: number, uz: number): boolean => {
    for (let k = 0; k < Z.n; k++) {
      if (k === i) continue
      let [kx, kz] = [Z.x[k]!, Z.z[k]!]
      if (Z.over[k]! > 0) {
        const { to, aside } = skeleton.OVER_WALL_WAYS[Z.overWay[k]!]!
        const [vx, vz] = [Math.sin(Z.yaw[k]!), Math.cos(Z.yaw[k]!)]
        kx = Z.overX[k]! + vx * to + vz * aside
        kz = Z.overZ[k]! + vz * to - vx * aside
      } else if (!engine.active || (Z.balance[k] !== BALANCE.FALLEN && Z.balance[k] !== BALANCE.GETTING_UP)) continue
      const [dx, dz] = [kx - x, kz - z]
      if (Math.abs(dx * ux + dz * uz) < LANDS_ON.along && Math.abs(dx * uz - dz * ux) < LANDS_ON.aside) return true
    }
    return false
  }
  /** Agent `i`, stopped by `hitCell`, starts over it (true; also while it leans there, the floor on the other side taken) when it is a low wall with floor on the other side. */
  const foldOver = (i: number, hitCell: number, rule: NonNullable<CrowdTraits['foldsOver']>, isThrown = false, from = 0, isAsked = false): boolean => {
    if ((from === 0 && !isFoldable(hitCell, rule)) || Z.crawl[i] || (engine.active && Z.balance[i] !== BALANCE.STANDING)) return false
    // square to the wall: the axis it is walking along the most
    const dx = Z.dvx[i]!
    const dz = Z.dvz[i]!
    let [ux, uz] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)]
    if (from > 0) {
      // from up there it may be going along the wall: over it is where the wall is
      const own = cellOf(Z.x[i]!, Z.z[i]!)
      const [columns, rows] = [(hitCell % grid.n) - (own % grid.n), Math.floor(hitCell / grid.n) - Math.floor(own / grid.n)]
      if (columns === 0 || rows === 0) [ux, uz] = [Math.sign(columns), Math.sign(rows)]
    }
    let enter = -1
    let leave = -1
    for (let along = 0; along < FOLD_THICKEST + 0.6; along += 0.05) {
      const c = cellOf(Z.x[i]! + ux * along, Z.z[i]! + uz * along)
      if (c < 0) return false
      if (occ[c] === 2 || occ[c] === 5 || (from > 0 && occ[c] === 1)) {
        if (occH[c]! - from > rule.maxHeight) return false
        if (enter < 0) enter = along
      } else if (enter >= 0) {
        leave = along
        break
      }
    }
    if (enter < 0 || leave < 0 || leave - enter > FOLD_THICKEST) return false
    const middle = (enter + leave) / 2
    // its left is (uz, -ux) of the way it goes
    const way = isThrown ? (unit(Z.identity[i]!, 1, SALT.HEEDLESS) < THROWN.heaps ? 0 : 1) : isPushedOn(i, ux, uz) ? 1 : 0
    const { to, aside } = skeleton.OVER_WALL_WAYS[way]!
    const landsX = Z.x[i]! + ux * (middle + to) + uz * aside
    const landsZ = Z.z[i]! + uz * (middle + to) - ux * aside
    if (blockedAt(i, landsX, landsZ)) return false
    Z.overX[i] = Z.x[i]! + ux * middle
    Z.overZ[i] = Z.z[i]! + uz * middle
    if (isAsked) return true
    // (one that is thrown over falls on whoever is there)
    if (!isThrown && isLandingTaken(i, landsX, landsZ, ux, uz)) {
      // it goes the moment there is room
      Z.stuck[i] = leansFor(i)
      return true
    }
    // one that came at a run is at it already: it does not lean first
    Z.over[i] = isThrown ? THROWN.from[way]! + THROWN.later * unit(Z.identity[i]!, 2, SALT.HEEDLESS) : 1e-3
    Z.overHeight[i] = occH[hitCell]! - from
    overAt[i * 2] = Z.x[i]!
    overAt[i * 2 + 1] = Z.z[i]!
    Z.overWay[i] = way
    Z.yaw[i] = Math.atan2(ux, uz)
    Z.vx[i] = Z.vz[i] = Z.pushX[i] = Z.pushZ[i] = Z.dvx[i] = Z.dvz[i] = Z.steering[i] = Z.stuck[i] = 0
    return true
  }
  /** Metres a second at which those beside one that goes over a wall push it off its way at most: its way has the speed of the body, and a shove of a whole overlap in one frame would be seen as a leap. One that has the wall in its hands gives less. */
  const [SHOVED_OVER, SHOVED_HOLDING] = [2, 1]
  /** After the contact: who goes over a wall, or is at its top by its hands, is off its way by no more than a shove of this step. */
  const holdOver = (dt: number): void => {
    for (let i = 0; i < Z.n; i++) {
      if (!(Z.over[i]! > 0 || hauling[i]! > 0) || !traits(i).heedless) continue
      const [x, z] = [overAt[i * 2]!, overAt[i * 2 + 1]!]
      const off = Math.hypot(Z.x[i]! - x, Z.z[i]! - z)
      const most = (hauling[i]! > 0 ? SHOVED_HOLDING : SHOVED_OVER) * dt
      if (off <= most) continue
      Z.x[i] = x + ((Z.x[i]! - x) * most) / off
      Z.z[i] = z + ((Z.z[i]! - z) * most) / off
    }
  }
  /** One that runs at a low wall where others lie heaped goes up over them on all fours: the first of those ways (`skeleton.OVER_WALL_WAYS`, the other is the other arm first), how far off it begins (m), the pace the way is made at (m/s), how much quicker or slower it may be, and how near another that does the same may be to its sides and along. Seconds into it from which on it comes down on who lies there. How far from the wall they lie, and to either side of its way (m); the same for the ones that are down there (`wide`, `near`: this side of it, `far`: beyond). */
  const HEAPS = { way: 2, from: skeleton.UNDEAD_OVER_HEAP.from, pace: (skeleton.UNDEAD_OVER_HEAP.from + skeleton.UNDEAD_OVER_HEAP.to) / skeleton.UNDEAD_OVER_HEAP.seconds, most: [0.8, 1.4], aside: 0.4, along: 0.9, down: 0.55, lies: [0.3, 0.6, 0.9], beside: [-0.5, 0, 0.5], wide: 1.1, near: 0.8, far: 1.6 } as const
  /** How many are down, or going down over it, at the wall `enter` to `leave` metres before agent `i`. */
  const downAt = (i: number, ux: number, uz: number, enter: number, leave: number): number => {
    let down = 0
    for (let k = 0; k < Z.n; k++) {
      if (k === i || !((Z.over[k]! > 0 && Z.overWay[k]! < HEAPS.way) || Z.balance[k] === BALANCE.FALLEN || Z.balance[k] === BALANCE.GETTING_UP)) continue
      const [dx, dz] = [Z.x[k]! - Z.x[i]!, Z.z[k]! - Z.z[i]!]
      const ahead = dx * ux + dz * uz
      if (Math.abs(dx * uz - dz * ux) < HEAPS.wide && ahead > enter - HEAPS.near && ahead < leave + HEAPS.far) down++
    }
    return down
  }
  /** Agent `i` at a run, with a low wall before it at which the others lie heaped (`heaps`), to this side or beyond it: it runs up over them and on. */
  const runsOverHeap = (i: number, heaps: NonNullable<NonNullable<CrowdTraits['heedless']>['heaps']>, rule: NonNullable<CrowdTraits['foldsOver']>): boolean => {
    const [vx, vz] = [Z.vx[i]!, Z.vz[i]!]
    const speed = Math.hypot(vx, vz)
    if (speed < HEAPS.pace * 0.6 || Z.limp[i] || Z.crawl[i] || Z.y[i]! > ON_BACKS * 2 || (engine.active && Z.balance[i] !== BALANCE.STANDING)) return false
    // square to the wall, and going at it
    const [ux, uz] = Math.abs(vx) > Math.abs(vz) ? [Math.sign(vx), 0] : [0, Math.sign(vz)]
    if (vx * ux + vz * uz < speed * 0.85) return false
    const cellAt = (along: number): number => cellOf(Z.x[i]! + ux * along, Z.z[i]! + uz * along)
    const c = cellAt(HEAPS.from)
    if (c < 0 || !isFoldable(c, rule)) return false
    let [enter, leave] = [HEAPS.from, HEAPS.from]
    while (enter > 0 && isFoldable(cellAt(enter - 0.05), rule)) enter -= 0.05
    while (leave - enter <= FOLD_THICKEST && isFoldable(cellAt(leave + 0.05), rule)) leave += 0.05
    if (enter <= 0 || leave - enter > FOLD_THICKEST) return false
    let lies = 0
    for (const off of HEAPS.lies) for (const along of [enter - off, leave + off]) for (const aside of HEAPS.beside) lies = Math.max(lies, moundHeight[Math.max(0, cellOf(Z.x[i]! + ux * along + uz * aside, Z.z[i]! + uz * along - ux * aside))] ?? 0)
    if (lies < heaps.high * 1000 && downAt(i, ux, uz, enter, leave) < heaps.bodies) return false
    const middle = (enter + leave) / 2
    const way = HEAPS.way + (unit(Z.identity[i]!, 5, SALT.HEEDLESS) < 0.5 ? 0 : 1)
    const { to } = skeleton.OVER_WALL_WAYS[way]!
    for (let along = 0.3; along < middle + to; along += 0.3) {
      const on = cellAt(along)
      if (on < 0 || ((along < enter - 0.05 || along > leave + 0.05) && occ[on] !== 0)) return false
    }
    // not through another one that is in the air before it or beside it
    for (let k = 0; k < Z.n; k++) {
      if (k === i || Z.over[k] === 0) continue
      const [dx, dz] = [Z.x[k]! - Z.x[i]!, Z.z[k]! - Z.z[i]!]
      const ahead = dx * ux + dz * uz
      if (Math.abs(dx * uz - dz * ux) < HEAPS.aside && ahead > -0.3 && ahead < (Z.overWay[k]! >= HEAPS.way ? HEAPS.along : HEAPS.from)) return false
    }
    Z.overX[i] = Z.x[i]! + ux * middle
    Z.overZ[i] = Z.z[i]! + uz * middle
    Z.over[i] = 1e-3
    Z.overHeight[i] = occH[c]!
    Z.overWay[i] = way
    overAt[i * 2] = Z.x[i]!
    overAt[i * 2 + 1] = Z.z[i]!
    Z.yaw[i] = Math.atan2(ux, uz)
    Z.pushX[i] = Z.pushZ[i] = Z.steering[i] = Z.stuck[i] = 0
    return true
  }
  /** How fast agent `i` goes through its way over a wall, times the way's own. */
  const overPace = (i: number): number => {
    if (Z.overWay[i]! >= HEAPS.way) return Math.min(HEAPS.most[1], Math.max(HEAPS.most[0], Z.chaseSpeed[i]! / HEAPS.pace))
    return traits(i).heedless ? THROWN.pace + THROWN.quicker * unit(Z.identity[i]!, 3, SALT.HEEDLESS) : 1
  }
  /** Goes on over the wall: at the end it lies on the other side as any that fell, and gets up from there; or it runs on. */
  const stepOver = (i: number, dt: number): void => {
    const before = Z.over[i]!
    Z.over[i]! += dt * overPace(i)
    const way = skeleton.OVER_WALL_WAYS[Z.overWay[i]!]!
    const isOnFours = way.lies === 'feet'
    const seconds = Math.min(Z.over[i]!, way.seconds)
    const along = way.alongAt(seconds)
    const aside = way.asideAt(seconds)
    const [ux, uz] = [Math.sin(Z.yaw[i]!), Math.cos(Z.yaw[i]!)]
    // as far as the way goes, and what it was off it where it began goes out meanwhile, whatever the moment it began at
    const ease = 1 - Math.exp(-dt * 7)
    const wasAlong = way.alongAt(before)
    const wasAside = way.asideAt(before)
    const offX = Z.x[i]! - (Z.overX[i]! + ux * wasAlong + uz * wasAside)
    const offZ = Z.z[i]! - (Z.overZ[i]! + uz * wasAlong - ux * wasAside)
    Z.x[i] = Z.overX[i]! + ux * along + uz * aside + offX * (1 - ease)
    Z.z[i] = Z.overZ[i]! + uz * along - ux * aside + offZ * (1 - ease)
    overAt[i * 2] = Z.x[i]!
    overAt[i * 2 + 1] = Z.z[i]!
    // off the bodies it may have stood on: its way over is from the floor, and it ends on the ones that lie there
    const lies = moundOn && seconds > (isOnFours ? HEAPS.down : OVER_FALLS) ? moundHeight[cellOf(Z.x[i]!, Z.z[i]!)]! / 1000 : 0
    // from high up it drops all the way to them: once it falls (`vy` under 0) it does not brake near the floor
    if (Z.y[i]! > lies && (Z.y[i]! > lies + WALK_DOWN || Z.vy[i]! < 0)) {
      const since = seconds - LEAVES_TOP[Z.overWay[i]!]!
      if (since > 0) {
        const falls = -N.gravity * since
        const next = Z.y[i]! + falls * dt
        Z.y[i] = Math.max(lies, next)
        Z.vy[i] = next > lies ? falls : 0
      }
    } else {
      Z.y[i]! += (lies - Z.y[i]!) * ease
      Z.vy[i] = 0
    }
    Z.renderYaw[i]! += Math.atan2(Math.sin(Z.yaw[i]! - Z.renderYaw[i]!), Math.cos(Z.yaw[i]! - Z.renderYaw[i]!)) * ease
    Z.vx[i] = Z.vz[i] = Z.pushX[i] = Z.pushZ[i] = Z.renderSpeed[i] = 0
    if (Z.over[i]! < way.seconds) return
    Z.over[i] = 0
    if (isOnFours) {
      const runs = Z.chaseSpeed[i]!
      Z.vx[i] = Z.dvx[i] = ux * runs
      Z.vz[i] = Z.dvz[i] = uz * runs
      Z.renderSpeed[i] = runs
      return
    }
    // it lies the way it slumped
    Z.yaw[i] = Z.renderYaw[i] = Z.yaw[i]! + way.turn
    if (!engine.active || !balanceOn) return
    Z.balance[i] = BALANCE.FALLEN
    Z.balanceTimer[i] = 0
    Z.fallSide[i] = way.lies === 'back' ? FALL_SIDE.back : FALL_SIDE.front
    Z.landed[i] = 1
  }
  /** Agent `i` may throw itself at what is `d` metres off in the direction `(ux, uz)`: true once it does. */
  /** When each prey was last thrown at (the crowd's clock; -1: the target). */
  const thrownAt = new Map<number, number>()
  /**
   * Everybody by square metre, whatever their distance to the target: laid out at the first question of a step, not at all when nobody asks.
   * The hash of the separation will not do: it leaves out the ones far from the target, and the ones who only came near it in this step.
   */
  const cellHead = new Int32Array(HN * HN).fill(-1)
  const laid = new Int32Array(Z.capacity)
  let laidN = 0
  const cellNext = new Int32Array(Z.capacity)
  let areCellsLaid = false
  const cellAlong = (v: number): number => Math.min(HN - 1, Math.max(0, Math.floor(v + HALF)))
  const layCells = (): void => {
    for (let k = 0; k < laidN; k++) cellHead[laid[k]!] = -1
    laidN = 0
    for (let j = 0; j < Z.n; j++) {
      const cell = cellAlong(Z.z[j]!) * HN + cellAlong(Z.x[j]!)
      if (cellHead[cell] === -1) laid[laidN++] = cell
      cellNext[j] = cellHead[cell]!
      cellHead[cell] = j
    }
    areCellsLaid = true
  }
  /** Who is within `reach` metres of agent `i`, more or less, into `near`: how many. */
  const near = new Int32Array(Z.capacity)
  const nearTo = (i: number, reach: number): number => {
    if (!areCellsLaid) layCells()
    let count = 0
    // half a metre more: they have moved since the cells were laid
    const around = reach + 0.5
    const lastX = cellAlong(Z.x[i]! + around)
    const lastZ = cellAlong(Z.z[i]! + around)
    for (let qz = cellAlong(Z.z[i]! - around); qz <= lastZ; qz++)
      for (let qx = cellAlong(Z.x[i]! - around); qx <= lastX; qx++)
        for (let j = cellHead[qz * HN + qx]!; j !== -1; j = cellNext[j]!) if (j !== i && j < Z.n) near[count++] = j
    return count
  }
  /** Another of them stands between `i` and what is `d` metres on along (ux, uz). */
  const isBehindAnother = (i: number, ux: number, uz: number, d: number, isOwnKind = false): boolean => {
    for (let k = nearTo(i, d + LUNGE_WIDE) - 1; k >= 0; k--) {
      const j = near[k]!
      if (Z.floor[j] !== Z.floor[i] || (isOwnKind && Z.type[j] !== Z.type[i])) continue
      const [rx, rz] = [Z.x[j]! - Z.x[i]!, Z.z[j]! - Z.z[i]!]
      const on = rx * ux + rz * uz
      if (on > 0 && on < d && Math.abs(rx * uz - rz * ux) < LUNGE_WIDE) return true
    }
    return false
  }
  const tryLunge = (i: number, ux: number, uz: number, d: number, tdt: number): boolean => {
    const rules = traits(i).lunge
    if (!rules || Z.cooldown[i]! > 0 || d < rules.from || d > rules.to || Z.crawl[i] || Z.limp[i] || Z.balance[i] !== BALANCE.STANDING || !(usableArm(i, 0) || usableArm(i, 1))) return false
    // once a second it thinks of it, each at its own moment
    const at = moanClock + unit(Z.identity[i]!, 0, SALT.LUNGE)
    const second = Math.floor(at)
    if (second === Math.floor(at - tdt) || unit(Z.identity[i]!, second, SALT.LUNGE) >= rules.chance) return false
    if (!isTurnedTo(i, Z.x[i]! + ux * d, Z.z[i]! + uz * d) || waySide(i, ux, uz) !== 0 || !isWayClear(i, ux, uz, d)) return false
    // a horde takes turns: one at a time at each prey, and none through the one before it
    const prey = Z.hunts[i]!
    const last = thrownAt.get(prey)
    if ((last !== undefined && moanClock >= last && moanClock - last < rules.apart) || isBehindAnother(i, ux, uz, d)) return false
    thrownAt.set(prey, moanClock)
    Z.lunge[i] = 1e-3
    Z.cooldown[i] = rules.every[0] + (rules.every[1] - rules.every[0]) * unit(Z.identity[i]!, second, SALT.PACE)
    Z.yaw[i] = Math.atan2(ux, uz)
    Z.vx[i] = Z.vz[i] = 0
    // heard as it sinks: whoever knows them steps aside
    sound(voice(i), 1, Z.x[i]!, 1.6, Z.z[i]!, target ? Math.hypot(Z.x[i]! - target.state.x, Z.z[i]! - target.state.z) : 0)
    return true
  }
  /** On with it, `(dx, dz)` the way from its target: it takes what it comes up to in time (whoever hunts another looks for itself), and falls past the rest. */
  const stepLunge = (i: number, dt: number, d: number, alive: boolean): void => {
    const was = Z.lunge[i]!
    const now = (Z.lunge[i] = was + dt)
    if (Z.balance[i] !== BALANCE.STANDING || Z.state[i]! > STATE.CHASE || Z.crawl[i]) {
      Z.lunge[i] = 0
      return
    }
    const { goes, reaches, misses, seconds } = skeleton.UNDEAD_LUNGE
    const step = skeleton.undeadLungeAt(now) - skeleton.undeadLungeAt(was)
    // while it sinks it still turns after its prey; once off the floor it goes where it went
    if (now < goes && target && alive && Z.hunts[i]! < 0) Z.yaw[i] = Math.atan2(target.state.x - Z.x[i]!, target.state.z - Z.z[i]!)
    Z.renderYaw[i]! += Math.atan2(Math.sin(Z.yaw[i]! - Z.renderYaw[i]!), Math.cos(Z.yaw[i]! - Z.renderYaw[i]!)) * (1 - Math.exp(-dt * 9))
    const [x, z] = [Z.x[i]! + Math.sin(Z.yaw[i]!) * step, Z.z[i]! + Math.cos(Z.yaw[i]!) * step]
    const isAtBody = step > 0 && Z.hunts[i]! < 0 && target !== null && alive && Math.hypot(target.state.x - x, target.state.z - z) < LUNGE_STOPS
    if (!isAtBody && !blockedAt(i, x, z)) {
      Z.x[i] = x
      Z.z[i] = z
    }
    Z.vx[i] = Z.vz[i] = Z.dvx[i] = Z.dvz[i] = Z.renderSpeed[i] = 0
    if (Z.hunts[i]! < 0 && alive && target && now > reaches && now < misses && d < N.attackRange && target.state.grabbedBy < 0 && Math.abs(target.state.y - Z.y[i]!) < N.attackHeight) {
      // its hands are on them already: the blow of the next step is the hold
      Z.lunge[i] = 0
      Z.strikeArm[i] = usableArm(i, 1) ? 1 : 0
      Z.state[i] = STATE.SWING
      Z.stateTimer[i] = 0
      return
    }
    if (now >= seconds) Z.lunge[i] = 0
  }
  /** When one last charged at each prey. */
  const chargedAt = new Map<number, number>()
  const tryCharge = (i: number, ux: number, uz: number, d: number, tdt: number): boolean => {
    const rules = traits(i).charge
    if (!rules || Z.cooldown[i]! > 0 || d < rules.from || d > rules.to || Z.crawl[i] || Z.limp[i] || Z.balance[i] !== BALANCE.STANDING) return false
    // twice a second it thinks of it, each at its own moment: it covers the ground it may do it from in little more than one
    const at = moanClock * 2 + unit(Z.identity[i]!, 0, SALT.CHARGE)
    const beat = Math.floor(at)
    if (beat === Math.floor(at - tdt * 2) || unit(Z.identity[i]!, beat, SALT.CHARGE) >= rules.chance) return false
    if (!isTurnedTo(i, Z.x[i]! + ux * d, Z.z[i]! + uz * d) || !isWayClear(i, ux, uz, d)) return false
    const prey = Z.hunts[i]!
    const last = chargedAt.get(prey)
    if (last !== undefined && moanClock >= last && moanClock - last < rules.apart) return false
    // it does not mind who it runs over to get there, but for its own kind
    if (isBehindAnother(i, ux, uz, d, true)) return false
    chargedAt.set(prey, moanClock)
    Z.charge[i] = 1e-3
    Z.cooldown[i] = rules.every[0] + (rules.every[1] - rules.every[0]) * unit(Z.identity[i]!, beat, SALT.PACE)
    // heard as the shoulder goes down: whoever knows them steps aside
    sound(voice(i), 1.2, Z.x[i]!, 1.6, Z.z[i]!, target ? Math.hypot(Z.x[i]! - target.state.x, Z.z[i]! - target.state.z) : 0)
    return true
  }
  /** Down it goes, thrown `speed` the way it was going (back, under 0). */
  const fallsCharging = (i: number, speed: number): void => {
    Z.charge[i] = Z.brake[i] = 0
    engine.knockDown(i, Math.sin(Z.yaw[i]!) * speed, Math.cos(Z.yaw[i]!) * speed)
  }
  const stepCharge = (i: number, dt: number, alive: boolean): void => {
    const rules = traits(i).charge
    const was = Z.charge[i]!
    const now = (Z.charge[i] = was + dt)
    if (!rules || Z.balance[i] !== BALANCE.STANDING || Z.state[i]! > STATE.CHASE || Z.crawl[i] || Z.limp[i]) {
      Z.charge[i] = Z.brake[i] = 0
      return
    }
    const prey = target && alive && Z.hunts[i]! < 0 ? target : null
    if (now < rules.warns && prey) {
      const wants = Math.atan2(prey.state.x - Z.x[i]!, prey.state.z - Z.z[i]!) - Z.yaw[i]!
      Z.yaw[i]! += Math.atan2(Math.sin(wants), Math.cos(wants)) * (1 - Math.exp(-dt * 13))
    }
    Z.renderYaw[i]! += Math.atan2(Math.sin(Z.yaw[i]! - Z.renderYaw[i]!), Math.cos(Z.yaw[i]! - Z.renderYaw[i]!)) * (1 - Math.exp(-dt * 12))
    const speed = Math.hypot(Z.vx[i]!, Z.vz[i]!)
    const goes = speed + (rules.speed - speed) * (1 - Math.exp(-dt * 6))
    const [ux, uz] = [Math.sin(Z.yaw[i]!), Math.cos(Z.yaw[i]!)]
    const [x, z] = [Z.x[i]! + ux * goes * dt, Z.z[i]! + uz * goes * dt]
    if (isRammed(i, x, z)) {
      sound('impact', 1, Z.x[i]!, 1.2, Z.z[i]!, prey ? Math.hypot(Z.x[i]! - prey.state.x, Z.z[i]! - prey.state.z) : 0)
      return fallsCharging(i, goes * RAM.bounces)
    }
    Z.x[i] = x
    Z.z[i] = z
    Z.vx[i] = Z.dvx[i] = ux * goes
    Z.vz[i] = Z.dvz[i] = uz * goes
    Z.renderSpeed[i] = goes
    // the others in its way go down before it, and a second one takes it along
    for (let k = nearTo(i, RAM.reach) - 1; k >= 0; k--) {
      const j = near[k]!
      if (Z.floor[j] !== Z.floor[i] || (Z.balance[j] !== BALANCE.STANDING && Z.balance[j] !== BALANCE.STAGGERING) || Z.charge[j]! > 0) continue
      const [rx, rz] = [Z.x[j]! - x, Z.z[j]! - z]
      const on = rx * ux + rz * uz
      if (on <= 0 || on > RAM.reach || Math.abs(rx * uz - rz * ux) > rules.graze) continue
      engine.knockDown(j, ux * goes * RAM.passesOn, uz * goes * RAM.passesOn)
      sound('impact', 0.8, Z.x[j]!, 1.1, Z.z[j]!, prey ? Math.hypot(x - prey.state.x, z - prey.state.z) : 0)
      if (Z.brake[i]! < 0) return fallsCharging(i, goes * RAM.passesOn)
      // (one already down: under 0 it only counts)
      Z.brake[i] = -1
    }
    if (prey && Math.abs(prey.state.y - Z.y[i]!) < N.attackHeight) {
      const [rx, rz] = [prey.state.x - x, prey.state.z - z]
      const on = rx * ux + rz * uz
      const aside = Math.abs(rx * uz - rz * ux)
      if (on > 0 && on < RAM.reach && aside < rules.graze) {
        const isSquare = aside < rules.square
        if (prey.rammed) prey.rammed({ by: i, away: [ux, uz], speed: goes, isSquare })
        else if (isSquare) prey.knock(1)
        sound('impact', 1.2, prey.state.x, 1.1, prey.state.z, 0)
        Z.charge[i] = 0
        // what it ran into took most of its speed: it has only the end of its stop left
        Z.brake[i] = isSquare ? RAM.spent : 1e-3
        return
      }
      if (now > rules.warns && on < -RAM.reach / 2) return brakes(i)
    }
    if (now >= rules.lasts || (now > rules.warns && !prey)) brakes(i)
  }
  /** It stops against who it ran into, or goes on past their side: never inside them. */
  const keepOffTarget = (i: number): void => {
    if (N.targetBody <= 0 || !target || !target.state.alive || Math.abs(target.state.y - Z.y[i]!) >= N.attackHeight) return
    const ox = Z.x[i]! - target.state.x
    const oz = Z.z[i]! - target.state.z
    const keep = N.separation * Z.build[i]! + N.targetBody
    const off = Math.hypot(ox, oz)
    if (off >= keep) return
    const x = target.state.x + (off > 1e-6 ? ox / off : -Math.sin(Z.yaw[i]!)) * keep
    const z = target.state.z + (off > 1e-6 ? oz / off : -Math.cos(Z.yaw[i]!)) * keep
    if (blockedAt(i, x, z)) return
    Z.x[i] = x
    Z.z[i] = z
  }
  /** What stands in the way of one that runs it down: a wall, or a thing the others would push. */
  const isRammed = (i: number, x: number, z: number): boolean => blockedAt(i, x, z) || (movables.list.length > 0 && movables.at(x, z, Z.y[i]!, N.separation * Z.build[i]!) !== null)
  const brakes = (i: number): void => {
    Z.charge[i] = 0
    Z.brake[i] = 1e-3
  }
  /** Two steps to a stop, the way it was going: it does not turn nor see anybody until it is under itself again. */
  const stepBrake = (i: number, dt: number): void => {
    const was = Z.brake[i]!
    const now = (Z.brake[i] = was + dt)
    if (Z.balance[i] !== BALANCE.STANDING || Z.crawl[i]) {
      Z.brake[i] = 0
      return
    }
    const step = skeleton.undeadBrakeAt(now) - skeleton.undeadBrakeAt(was)
    const [ux, uz] = [Math.sin(Z.yaw[i]!), Math.cos(Z.yaw[i]!)]
    const [x, z] = [Z.x[i]! + ux * step, Z.z[i]! + uz * step]
    if (step > 0 && isRammed(i, x, z)) {
      // still fast, it goes down against what it runs into; all but stopped, it stands there
      if (step / dt > SHATTERS) return fallsCharging(i, (step / dt) * RAM.bounces)
    } else {
      Z.x[i] = x
      Z.z[i] = z
    }
    keepOffTarget(i)
    Z.vx[i] = Z.vz[i] = Z.dvx[i] = Z.dvz[i] = Z.renderSpeed[i] = 0
    if (now >= skeleton.UNDEAD_BRAKE.seconds) Z.brake[i] = 0
  }
  /** The cell of the wall, or of steps too high to haul itself onto, right before agent `i`, which wants to go along (wx, wz) and hardly does; -1: it goes, or there is neither. */
  const heldBefore = (i: number, wx: number, wz: number, rule: NonNullable<CrowdTraits['scales']>): number => {
    const wants = Math.hypot(wx, wz)
    if (wants < 0.5 || Z.renderSpeed[i]! > wants * HELD || Z.balance[i] !== BALANCE.STANDING) return -1
    // square to the wall, as the steps are
    const c = cellOf(Z.x[i]!, Z.z[i]!)
    const ahead = c + (Math.abs(wx) > Math.abs(wz) ? Math.sign(wx) : Math.sign(wz) * grid.n)
    return c >= 0 && occ[ahead] !== undefined && (isScalable(ahead, rule) || (occ[ahead] === 0 && pile[ahead]! > Z.y[i]! + HAULS)) ? ahead : -1
  }
  /** Of the speed it wants, what is left to one the others hold. */
  const HELD = 0.25
  /** How high a wall may be over its feet (m) for one that hauls itself up it to fall over, and how fast it gets there (m/s); the seconds its hands take to the top, and how far from the middle of the wall it hangs by them (m). */
  const { to: CHEST_OVER, pace: HAULS_UP, grips: GRIPS, before: HANGS } = skeleton.UNDEAD_HAUL
  /** Of that pace: what it sets off with and the seconds to all of it, what is left of it with its chest at the top and the metres before that in which it loses it. */
  const HEAVES = { off: 0.25, within: 0.1, left: 0.35, over: 0.12 } as const
  /** How readily it gets to where it hangs from (1/s), and how fast at most (m/s). */
  const [HANGS_BY, HANGS_PACE] = [14, 1.6]
  /** Radians a second at most that one caught side on turns to the wall it takes hold of: its arms go round with it. */
  const HANGS_TURNS = 5
  /** What it may go over from where its hands are: written at each try, read at once. */
  const fromHands = { minHeight: 0, maxHeight: 0 }
  /** Takes hold of the top of `hitCell`, when there is a way over it and down the other side; else it is as any wall to agent `i`. */
  const takesHold = (i: number, hitCell: number, rule: NonNullable<CrowdTraits['scales']>): boolean => {
    fromHands.maxHeight = rule.reach
    if (!foldOver(i, hitCell, fromHands, true, Z.y[i]!, true)) return false
    if (occH[hitCell]! - Z.y[i]! <= CHEST_OVER) return foldOver(i, hitCell, fromHands, true, Z.y[i]!)
    hauling[i] = occH[hitCell]! - Z.y[i]!
    haulCell[i] = hitCell
    haulTime[i] = Z.vy[i] = 0
    overAt[i * 2] = Z.x[i]!
    overAt[i * 2 + 1] = Z.z[i]!
    const own = cellOf(Z.x[i]!, Z.z[i]!)
    Z.yaw[i] = Math.atan2(Math.sign((hitCell % grid.n) - (own % grid.n)), Math.sign(Math.floor(hitCell / grid.n) - Math.floor(own / grid.n)))
    Z.stuck[i] = 0
    return true
  }
  /** Up by its hands, until it has its chest over the wall and its weight takes it over. What was the wall may go meanwhile, or somebody fell it: then it falls from there. */
  const stepHaul = (i: number, dt: number, rule: NonNullable<CrowdTraits['scales']>): boolean => {
    const cell = haulCell[i]!
    const top = occH[cell]! - Z.y[i]!
    if (!isScalable(cell, rule) || Z.state[i] !== STATE.CHASE || Z.crawl[i] || (engine.active && Z.balance[i] !== BALANCE.STANDING) || top <= 0) {
      hauling[i] = 0
      return false
    }
    Z.vx[i] = Z.vz[i] = Z.vy[i] = Z.pushX[i] = Z.pushZ[i] = Z.renderSpeed[i] = 0
    Z.dvx[i] = Math.sin(Z.yaw[i]!)
    Z.dvz[i] = Math.cos(Z.yaw[i]!)
    const turns = Math.atan2(Math.sin(Z.yaw[i]! - Z.renderYaw[i]!), Math.cos(Z.yaw[i]! - Z.renderYaw[i]!)) * (1 - Math.exp(-dt * 12))
    Z.renderYaw[i]! += Math.max(-HANGS_TURNS * dt, Math.min(HANGS_TURNS * dt, turns))
    if (top > CHEST_OVER) {
      // its hands first; then all its weight on them, and slower as its chest gets there
      haulTime[i]! += dt
      const pulls = haulTime[i]! - GRIPS
      const pace = pulls <= 0 ? 0 : HAULS_UP * Math.min(1, HEAVES.off + pulls / HEAVES.within) * Math.min(1, HEAVES.left + (top - CHEST_OVER) / HEAVES.over)
      Z.y[i]! += Math.min(pace * dt, top - CHEST_OVER)
      hauling[i] = occH[cell]! - Z.y[i]!
      // as far off the wall as its arms have it, wherever along the wall it is
      const [ux, uz] = [Z.dvx[i]!, Z.dvz[i]!]
      const off = ((Z.x[i]! - Z.overX[i]!) * ux + (Z.z[i]! - Z.overZ[i]!) * uz + HANGS) * (1 - Math.exp(-dt * HANGS_BY))
      const goes = Math.sign(off) * Math.min(Math.abs(off), HANGS_PACE * dt)
      Z.x[i]! -= ux * goes
      Z.z[i]! -= uz * goes
      overAt[i * 2] = Z.x[i]!
      overAt[i * 2 + 1] = Z.z[i]!
      return true
    }
    hauling[i] = 0
    fromHands.maxHeight = rule.reach
    return foldOver(i, cell, fromHands, true, Z.y[i]!)
  }
  /** Radians from the straight way out to each of the others tried, nearest first. */
  const ASIDE = [0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2] as const
  /** Metres a second it is pushed out by. */
  const ASIDE_PACE = 2
  /** Agent `i` against the prey at (px, pz) with a wall behind it, the straight way out being (ux, uz): out to the nearest side that is free, `keep` metres off, a step at a time. */
  const asideOfTarget = (i: number, px: number, pz: number, ux: number, uz: number, keep: number, dt: number): void => {
    for (const turn of ASIDE) {
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
      const dx = px + (ux * cos + uz * sin) * keep - Z.x[i]!
      const dz = pz + (uz * cos - ux * sin) * keep - Z.z[i]!
      if (blockedAt(i, Z.x[i]! + dx, Z.z[i]! + dz)) continue
      const share = Math.min(1, (ASIDE_PACE * dt) / Math.max(1e-6, Math.hypot(dx, dz)))
      if (blockedAt(i, Z.x[i]! + dx * share, Z.z[i]! + dz * share)) continue
      Z.x[i]! += dx * share
      Z.z[i]! += dz * share
      return
    }
  }
  /** How many cells to its sides one that climbs feels the others go up. */
  const FEELS = 3
  /** Which way along the wall before agent `i`, which goes along (tx, tz), the others stand higher than where it is and it still gets onto them: 1 or -1 along the axis it does not go by, 0 for neither. */
  const higherSide = (i: number, tx: number, tz: number): number => {
    const c = cellOf(Z.x[i]!, Z.z[i]!)
    if (c < 0) return 0
    const step = Math.abs(tx) > Math.abs(tz) ? grid.n : 1
    for (let k = 1; k <= FEELS; k++) {
      // each looks first to its own side
      const first = Z.identity[i]! % 2 === 0 ? 1 : -1
      for (const side of [first, -first]) {
        const to = c + side * k * step
        if (pile[to] !== undefined && occ[to] === 0 && pile[to]! > pile[c]! + 0.1 && pile[to]! <= Z.y[i]! + HAULS) return side
      }
    }
    return 0
  }
  /** How much higher (m) than the ones behind them those who climb may stand on one another against a wall: three of them. */
  const AGAINST_WALL = 1.5
  /** Whether the wall (or the steps) a step stands against is no longer there, or who it is after is no longer behind it. */
  const isPastStanding = (i: number, rule: NonNullable<CrowdTraits['scales']>): boolean => {
    const ahead = Z.stepCell[i]! + Z.stepDir[i]!
    if (!isScalable(ahead, rule) && !(pile[ahead]! > 0)) return true
    if (!target || Z.hunts[i]! >= 0) return false
    const isAlongZ = Math.abs(Z.stepDir[i]!) > 1
    return (isAlongZ ? target.state.z - Z.z[i]! : target.state.x - Z.x[i]!) * Math.sign(Z.stepDir[i]!) < 0
  }
  /** How high the feet of each step are to be: on the ones under it. */
  const stepBase = new Float32Array(Z.capacity)
  const tryStep = (i: number, hitCell: number): boolean => {
    if (pileN >= N.pileMax) return false
    const c = cellOf(Z.x[i]!, Z.z[i]!)
    if (c < 0 || occ[c] !== 0) return false
    const dir = hitCell - c
    const w = c + dir
    const back = c - dir
    const h = pile[c]! + N.pileStep
    if (h > N.pileTop) return false
    // held up by the wall itself, and by whoever is behind them
    const cap = occ[w] === 1 && isScalable(w, traits(i).scales) ? (back >= 0 ? pile[back]! : 0) + AGAINST_WALL : occ[w] === 2 ? (back >= 0 ? pile[back]! : 0) + 1.0 : pile[w]!
    if (h > cap + 1e-3) return false
    pile[c] = h
    pileN++
    Z.state[i] = STATE.PILE_STEP
    Z.stepCell[i] = c
    Z.stepDir[i] = dir
    Z.vx[i] = Z.vz[i] = 0
    // one that climbs gets there by itself (`frame`)
    stepBase[i] = h - N.pileStep
    if (!traits(i).scales) Z.y[i] = h - N.pileStep
    Z.stateTimer[i] = (6 + R() * 6) * (traits(i).scales ? 2 : 1)
    return true
  }
  function stepRelease(i: number): void {
    const c = Z.stepCell[i]!
    if (c >= 0) {
      pile[c] = Math.max(0, pile[c]! - N.pileStep)
      pileN = Math.max(0, pileN - 1)
      // the ones that stood on it come down by a body
      for (let k = 0; k < Z.n; k++) if (k !== i && Z.state[k] === STATE.PILE_STEP && Z.stepCell[k] === c && stepBase[k]! > stepBase[i]!) stepBase[k] = Math.max(0, stepBase[k]! - N.pileStep)
    }
    Z.stepCell[i] = -1
    Z.state[i] = STATE.CHASE
    Z.stuck[i] = 0
  }
  const pileBlast = (x: number, z: number, r: number): void => {
    for (let i = 0; i < Z.n; i++)
      if (Z.state[i] === STATE.PILE_STEP && (Z.x[i]! - x) ** 2 + (Z.z[i]! - z) ** 2 < r * r) {
        stepRelease(i)
        Z.state[i] = STATE.STUNNED
        Z.stateTimer[i] = 1.2
      }
  }

  // a pile step that falls, flies or dies takes the steps behind it in its column down with it (the pile is not a wall that stays up without them)
  const pileColumns: PileColumn[] = []
  const releasePileStep = (i: number): void => {
    if (Z.stepCell[i]! >= 0) pileColumns.push({ cell: Z.stepCell[i]!, dir: Z.stepDir[i]! })
    stepRelease(i)
  }
  // ----- towers up a wall -----
  const led = createLed(Z, physics.balance !== null)
  const swarms: Swarms = createSwarms({
    store: Z, hasBalance: physics.balance !== null, traits: (i) => traits(i),
    falls(i) {
      Z.state[i] = STATE.AIRBORNE
      Z.stateTimer[i] = COLLAPSE_MARK
      Z.stepCell[i] = -1
    },
    left: (i, why) => emit('swarm', { agent: i, why, identity: Z.identity[i]!, x: Z.x[i]!, y: Z.y[i]!, z: Z.z[i]! }),
  })
  // ----- alerts -----
  const voice = (i: number): string => traits(i).voice ?? 'groan'
  const groan = (i: number, d: number): void => {
    // chain alert: 8 m, 0.2-0.6 s per hop
    const r2 = N.alertRadius * N.alertRadius
    for (let j = 0; j < Z.n; j++) {
      if (Z.state[j] !== 0 || Z.alertIn[j]! > 0) continue
      const ex = Z.x[j]! - Z.x[i]!
      const ez = Z.z[j]! - Z.z[i]!
      if (ex * ex + ez * ez < r2) Z.alertIn[j] = N.alertDelay + R() * N.alertDelayRandom
    }
    emit('alert', { agent: i })
    if (d < N.voiceDistance && groanBudget <= 0) {
      sound(voice(i), 1, Z.x[i]!, Z.height[i]! * 1.6, Z.z[i]!, d)
      groanBudget = N.voiceEvery
    }
  }
  /** A number from 0 to 1 that is the agent's own: its voice draws nothing from the crowd's dice, which move it. */
  const ownShare = (identity: number): number => ((Math.imul(identity + 1, 0x9e3779b1) >>> 8) & 0xffff) / 0x10000
  let moanClock = 0
  /** Agent `i` moans when its own time comes round, whatever it is doing. One whose turn finds the others at it keeps quiet until the next. */
  const moan = (i: number, dt: number, d: number, [from, to]: NonNullable<CrowdTraits['moans']>): void => {
    if (d >= N.voiceDistance) return
    const own = ownShare(Z.identity[i]!)
    const every = from + (to - from) * own
    const at = moanClock / every + own * 7
    if (Math.floor(at) === Math.floor(at - dt / every) || groanBudget > 0) return
    sound(voice(i), 1, Z.x[i]!, Z.y[i]! + (Z.crawl[i] || Z.balance[i] === BALANCE.FALLEN ? 0.3 : Z.height[i]! * 1.6), Z.z[i]!, d)
    groanBudget = N.voiceEvery
  }
  const screamAt = (i: number, x: number, z: number): void => {
    const tr = traits(i).caller!
    sound('scream_hoarse', 1, x, 1.6, z, target ? Math.hypot(x - target.state.x, z - target.state.z) : 0)
    for (let j = 0; j < Z.n; j++) {
      const ex = Z.x[j]! - x
      const ez = Z.z[j]! - z
      if (ex * ex + ez * ez < tr.radius * tr.radius) {
        Z.state[j] = STATE.CHASE
        Z.lost[j] = 0
      }
    }
    if (target) target.state.screamBoost = tr.boost
    emit('message', { id: 'called', seconds: 3, type: T(i).id })
    emit('scream', { agent: i, x, z })
  }

  // ----- attack on the target -----
  const usableArm = (i: number, side: number): boolean =>
    Z.armHp[i * 2 + side]! > 0 && !(Z.missing[i]! & (side === 0 ? MISSING.ARM_L | MISSING.ARM_L_BROKEN : MISSING.ARM_R | MISSING.ARM_R_BROKEN))

  /** How near agent `i` has to be to do its target harm: an arm's length, or with no arm left as near as the two bodies stand, for its mouth. */
  const reachOf = (i: number): number =>
    !traits(i).limbCombat || usableArm(i, 0) || usableArm(i, 1) ? N.attackRange : Math.min(N.attackRange, Math.max(MOUTH_REACH, N.separation * Z.build[i]! + N.targetBody + MOUTH_ROOM))

  // a body between an attacker and its prey: a pack that fights by limbs cannot reach through it, so the one behind waits
  const isScreened = (i: number, d: number): boolean => {
    const ux = (target!.state.x - Z.x[i]!) / (d || 1)
    const uz = (target!.state.z - Z.z[i]!) / (d || 1)
    for (let k = nearTo(i, d) - 1; k >= 0; k--) {
      const j = near[k]!
      if (Z.state[j] === STATE.DORMANT || Z.crawl[j] || Z.balance[j] === BALANCE.FALLEN) continue
      const ex = Z.x[j]! - Z.x[i]!
      const ez = Z.z[j]! - Z.z[i]!
      const along = ex * ux + ez * uz
      if (along > 0.1 && along < d - 0.1 && Math.abs(ex * uz - ez * ux) < N.separation * Z.build[j]!) return true
    }
    return false
  }

  /**
   * The side (1 or -1, 0: the way is clear) agent `i` steps to because a body stands right before it on its way `(ux, uz)`: the one behind goes round, it does not walk on into the back of
   * the one that has stopped. Away from the middle of that body, and by its identity when that one is dead ahead.
   */
  const waySide = (i: number, ux: number, uz: number): number => {
    const room = 2 * (physics.contact?.radius ?? N.separation) + QUEUE_GAP
    let nearest = room
    let side = 0
    for (let k = nearTo(i, room) - 1; k >= 0; k--) {
      const j = near[k]!
      if (Z.state[j] === STATE.DORMANT || Z.crawl[j] || Z.balance[j] === BALANCE.FALLEN) continue
      const ex = Z.x[j]! - Z.x[i]!
      const ez = Z.z[j]! - Z.z[i]!
      const along = ex * ux + ez * uz
      const across = ex * uz - ez * ux
      if (along <= 0 || along >= nearest || Math.abs(across) > room / 2) continue
      nearest = along
      side = Math.abs(across) > 0.05 ? -Math.sign(across) : Z.identity[i]! % 2 === 0 ? 1 : -1
    }
    return side
  }

  /** Whether the way `(ux, uz)` of agent `i` runs into something close by: it is up against it, or behind the ones that are, and it presses on. */
  const isAtWall = (i: number, ux: number, uz: number): boolean => {
    for (let ahead = LOOKS_AHEAD; ahead <= 2 * LOOKS_AHEAD; ahead += LOOKS_AHEAD / 2) if (blockedAt(i, Z.x[i]! + ux * ahead, Z.z[i]! + uz * ahead)) return true
    return blockedAt(i, Z.x[i]! + (ux * LOOKS_AHEAD) / 2, Z.z[i]! + (uz * LOOKS_AHEAD) / 2)
  }
  /** Whether agent `i` could walk straight on to what is `d` metres off. */
  const isWayClear = (i: number, ux: number, uz: number, d: number): boolean => {
    for (let ahead = GC / 2; ahead < d; ahead += GC / 2) if (blockedAt(i, Z.x[i]! + ux * ahead, Z.z[i]! + uz * ahead)) return false
    return true
  }
  /** What `isWayClear` last said of each agent, whom it was said of and in which fifth of a second of its own: a long way is looked along again only then. */
  const clearWas = new Uint8Array(Z.capacity)
  const clearOf = new Uint32Array(Z.capacity)
  const clearAt = new Float64Array(Z.capacity).fill(-1)
  const isLongWayClear = (i: number, ux: number, uz: number, d: number): boolean => {
    if (d < LOOKED_ALONG) return isWayClear(i, ux, uz, d)
    const identity = Z.identity[i]!
    const at = Math.floor(moanClock * 5 + ownShare(identity))
    if (clearOf[i] !== identity || clearAt[i] !== at) {
      clearOf[i] = identity
      clearAt[i] = at
      clearWas[i] = isWayClear(i, ux, uz, d) ? 1 : 0
    }
    return clearWas[i] === 1
  }
  const way = new Float64Array(3)
  const own = new Float64Array(2)
  /**
   * The way agent `i` takes instead of the straight one `(ux, uz)` to what it hunts, `d` metres off, and the share of its speed: into `way`. As far off the straight way as there is ground to walk
   * on; with none that way it goes by `(roundX, roundZ)`, the one that goes round things.
   */
  const comeAt = (i: number, ux: number, uz: number, d: number, rules: ApproachRules, roundX = ux, roundZ = uz): void => {
    approachOf(Z.identity[i]!, moanClock, d, rules, own)
    way[0] = roundX
    way[1] = roundZ
    way[2] = own[1]!
    for (let share = 1; share >= 0; share -= 0.5) {
      const c = Math.cos(own[0]! * share)
      const s = Math.sin(own[0]! * share)
      const x = ux * c + uz * s
      const z = uz * c - ux * s
      if (blockedAt(i, Z.x[i]! + x * LOOKS_AHEAD, Z.z[i]! + z * LOOKS_AHEAD) || blockedAt(i, Z.x[i]! + x * LOOKS_AHEAD * 0.5, Z.z[i]! + z * LOOKS_AHEAD * 0.5)) continue
      way[0] = x
      way[1] = z
      return
    }
  }

  /** Whether agent `i` has `(x, z)` before it: one that turns slowly (`turnRate`) and has just got up with its back to it turns about first. */
  const isTurnedTo = (i: number, x: number, z: number): boolean => {
    if (traits(i).turnRate === undefined) return true
    const off = Math.atan2(x - Z.x[i]!, z - Z.z[i]!) - Z.renderYaw[i]!
    return Math.cos(off) > Math.cos(FACES_WITHIN)
  }

  const attack = (i: number, d: number, tdt: number): void => {
    Z.attackTimer[i]! -= tdt
    if (Z.attackTimer[i]! > 0 || !isTurnedTo(i, target!.state.x, target!.state.z)) return
    Z.attackTimer[i] = N.attackEvery / Z.aggression[i]!
    const C = T(i)
    const tr = C.traits ?? NO_TRAITS
    if (tr.limbCombat) {
      const left = usableArm(i, 0)
      const right = usableArm(i, 1)
      if (!left && !right && (Z.missing[i]! & MISSING.JAW) !== 0) return
      Z.strikeArm[i] = !left ? (right ? 1 : 2) : !right || Z.armHp[i * 2]! >= Z.armHp[i * 2 + 1]! ? 0 : 1
      Z.state[i] = STATE.SWING
      Z.stateTimer[i] = LIMB_WINDUP
      Z.attackTimer[i] = Math.max(0.65, Z.attackTimer[i]! - LIMB_WINDUP)
      return
    }
    if (tr.heavySwing && R() < tr.heavySwing.chance) {
      Z.state[i] = STATE.SWING
      Z.stateTimer[i] = tr.heavySwing.windUp
      return
    }
    const noJaw = Z.missing[i]! & 512
    const noArms = (Z.missing[i]! & 6) === 6
    const P = target!
    if (P.state.grabbedBy < 0 && !noArms && !Z.crawl[i] && R() < C.bite * (P.state.crouch ? N.crouchBite : 1) * Z.aggression[i]!) {
      P.grab(i, !!noJaw, !!tr.drownGrab && water(P.state.x, P.state.z))
      Z.state[i] = STATE.GRAB
    } else {
      P.hurt(C.damage * (Z.crawl[i] ? N.crawlDamage : 1), i)
      if (tr.burns && Z.abilityTimer[i]! >= 0) P.state.burnTimer = tr.burns.seconds
    }
    void d
  }

  // ----- damage (G 67010 zDamage) -----
  const effect = (payload: CrowdEventMap['effect']): void => emit('effect', payload)
  const blood = (x: number, y: number, z: number, age: number, amount: number, died: boolean, agent: number, direction?: CrowdImpact['direction']): void => effect({ effect: 'blood', point: [x, y, z], age, amount, died, agent, ...(direction ? { direction: [...direction] } : {}) })
  /** `draw` is the source of the jaw draw (and of the corpse seed of a death); a death waits for the end of the step when `deferDeath` is on. */
  const damageWith = (i: number, hit: CrowdHit, draw: () => number, deferDeath = false): CrowdDamageResult => {
    const C = T(i)
    const A = pack.ages[Z.age[i]!]!
    const RO = pack.outfits[Z.outfit[i]!]!
    const cal = hit.caliber ?? null
    const proj = !!cal
    const dano = hit.amount
    const dist = hit.distance
    const corte = hit.cut ?? 0
    const regiao = hit.region
    const impact = hit.impact
    const limbCombat = C.traits?.limbCombat === true
    // the body takes the blow whatever stops the round (a helmet)
    const reaction = impact && hitRules ? reactToHit({ store: Z, agent: i, region: regiao, impact, type: C, radius: CROWD_BODY.radius, step: engine.ctx.step, rules: hitRules, riseSeconds: physics.balance?.getUpSeconds ?? 1 }) : null
    const push = C.hitReaction?.push ?? 0
    if (impact && push > 0 && engine.active) {
      const speed = (push * impact.strength * PUSH_MASS) / (Z.mass[i]! || PUSH_MASS)
      Z.pushX[i]! += impact.direction[0] * speed
      Z.pushZ[i]! += impact.direction[2] * speed
    }
    let morreu = false
    let headshot = false
    /** An arm hurt down to `points`: what its hand was doing ends. */
    const loosenHand = (side: number, points: number): void => {
      if (Z.armHp[i * 2 + side]! <= 0 && Z.state[i] === STATE.SWING && Z.strikeArm[i] === side) {
        // A hand cut during its reach cancels that attempt; the next one can select the other hand.
        Z.state[i] = STATE.CHASE
        Z.attackTimer[i] = Math.max(Z.attackTimer[i]!, 0.65)
      }
      // (it bites with the arm that holds: the blow it was at and the hold end by themselves)
      if (Z.armHp[i * 2 + side]! <= points && target?.state.grabbedBy === i && Z.grabArm[i] === side) {
        target.release()
        Z.grabArm[i] = 2
        if (Z.state[i] === STATE.GRAB) Z.state[i] = STATE.CHASE
      }
    }
    if (regiao === 0) {
      if (proj && Z.helmet[i] && cal!.class === 'pistol') {
        Z.helmet[i] = 0
        effect({ effect: 'spark', point: [Z.x[i]!, Z.height[i]! * 1.75, Z.z[i]!], agent: i })
        sound('impact', 1, Z.x[i]!, Z.height[i]! * 1.75, Z.z[i]!, dist)
        return { died: false }
      }
      // something blunt has to break the skull, blow after blow; a bare hand or a foot never does
      const blunt = limbCombat && !proj && corte === 0 ? hit.limb : undefined
      const legacyFatal = blunt ? blunt.breaks > 0 && dano >= Z.headHp[i]! : proj ? (cal!.skull === 1 || dist <= cal!.skull) && dano >= N.skullMinDamage : dano * 3 >= Z.headHp[i]!
      // a round through the skull kills; a blow has to break it
      const mata = limbCombat && hit.fatalHit !== undefined ? hit.fatalHit && (proj || legacyFatal) : legacyFatal
      if (mata) {
        morreu = true
        headshot = true
        if (dano > N.skullTakeDamage || (cal && N.skullTakeWithin[cal.id as keyof typeof N.skullTakeWithin] !== undefined && dist < N.skullTakeWithin[cal.id as keyof typeof N.skullTakeWithin]!)) Z.missing[i]! |= 1
      } else if (limbCombat && hit.eyes && hit.fatalHit === false) {
        // across the face: the eyes go and the skull holds
        Z.hp[i]! -= dano
      } else {
        Z.hp[i]! -= dano * 3
        Z.headHp[i]! -= dano
        if (blunt && blunt.breaks === 0) Z.headHp[i] = Math.max(1, Z.headHp[i]!)
        if (dano > N.jawDamage && draw() < N.jawChance) Z.missing[i]! |= 512
      }
      if (limbCombat && hit.eyes) Z.missing[i] = (Z.missing[i]! | eyeBitsOf(hit.eyes)) >>> 0
    } else if (regiao === 1) {
      let m = C.multipliers.torso
      if (RO.vest && proj) m *= cal!.class === 'pistol' ? RO.vest.pistol : RO.vest.rifle
      Z.hp[i]! -= dano * m
      if (limbCombat && (proj || corte >= 0.5) && dano * m >= N.hitStunDamage) Z.missing[i]! |= MISSING.OPEN_CHEST
      const piece = hit.segment ?? 0
      if (limbCombat && hit.limb && hitChestSide(Z, i, piece, hit.limb, A.limb * (RO.vest && proj ? (cal!.class === 'pistol' ? RO.vest.pistol : RO.vest.rifle) : 1))) {
        effect({ effect: 'limb', point: impact ? [...impact.point] : [Z.x[i]!, Z.height[i]! * 1.25, Z.z[i]!], agent: i, region: piece === 1 ? 2 : 3, severed: true })
        engine.balance?.requestFall(i, FALL_CAUSE.SHOT, 1)
        loosenHand(piece - 1, 0)
      }
    } else {
      const perna = regiao >= 4
      const lado = regiao & 1
      const mm = (perna ? C.multipliers.legs : C.multipliers.arms) * A.limb * (RO.limb || 1)
      const segArr = perna ? Z.legHp : Z.armHp
      const k = i * 2 + (perna ? lado : regiao === 3 ? 1 : 0)
      const wasDisabled = segArr[k]! <= 0
      const byLimb = limbCombat ? hit.limb : undefined
      const became = byLimb ? hitLimb(Z, i, regiao, hit.segment ?? 0, byLimb, A.limb * (RO.limb || 1)) : null
      if (!byLimb) segArr[k]! -= dano * mm
      Z.hp[i]! -= dano * mm * 0.5
      const max = perna ? pack.segments.leg : pack.segments.arm
      if (perna && segArr[k]! <= max * 0.5) Z.limp[i] = 1
      // the first leg lost takes it down; asked before it is marked as a crawler, who has nowhere to fall
      if (limbCombat && perna && !wasDisabled && segArr[k]! <= 0) engine.balance?.requestFall(i, FALL_CAUSE.SHOT, 1)
      if (byLimb) {
        if (became && perna) Z.crawl[i] = 1
        if (became) effect({ effect: 'limb', point: impact ? [...impact.point] : [Z.x[i]!, Z.height[i]! * (perna ? [0.5, 0.25, 0.06] : [1.2, 1, 0.8])[hit.segment ?? 0]!, Z.z[i]!], agent: i, region: regiao, severed: became === 'off' })
      } else if (!wasDisabled && segArr[k]! <= 0) {
        const arranca = corte >= 0.5 || dano * mm > max * 0.9
        if (perna) {
          Z.crawl[i] = 1
          if (arranca) Z.missing[i]! |= lado ? 16 : 8
          else Z.missing[i]! |= lado ? 256 : 128
        } else if (arranca) Z.missing[i]! |= regiao === 3 ? 4 : 2
        else Z.missing[i]! |= regiao === 3 ? 64 : 32
        effect({ effect: 'limb', point: [Z.x[i]!, Z.height[i]! * (perna ? 0.5 : 1.2), Z.z[i]!], agent: i, region: regiao, severed: arranca })
      }
      if (limbCombat) {
        if (perna && segArr[k]! <= 0) {
          // The lost support is permanent even when the leg remains attached.
          Z.crawl[i] = 1
          if (target?.state.grabbedBy === i) {
            target.release()
            Z.grabArm[i] = 2
          }
          if (Z.state[i] === STATE.GRAB || Z.state[i] === STATE.SWING) Z.state[i] = STATE.CHASE
          Z.attackTimer[i] = Math.max(Z.attackTimer[i]!, 0.65)
        } else if (!perna) loosenHand(lado, max * 0.5)
      }
    }
    if (limbCombat) {
      wearDown(Z, i, 0, true)
      if (regiao === 0 && Z.headHp[i]! <= 0) morreu = headshot = true
    } else if (Z.hp[i]! <= 0) morreu = true
    // a round that is known bleeds where it went in; a hit that only has a region, at that region's height
    if (impact) blood(impact.point[0], impact.point[1], impact.point[2], Z.age[i]!, regiao === 0 ? 120 : 30, morreu, i, impact.direction)
    else blood(Z.x[i]!, regiao === 0 ? Z.height[i]! * 1.65 : regiao === 1 ? Z.height[i]! * 1.2 : Z.height[i]! * 0.7, Z.z[i]!, Z.age[i]!, regiao === 0 ? 120 : 30, morreu, i)
    if (morreu) {
      if (impact && hitRules) engine.balance?.diesOf(i, deathBlowOf(Z, i, impact, C, hitRules))
      if (deferDeath) deferKill(i)
      else kill(i, headshot, draw)
      return { died: morreu, headshot }
    }
    const st = Z.state[i]
    const isBusy = st === STATE.GRAB || st === STATE.PILE_STEP || st === STATE.AIRBORNE
    const isHeavy = dano >= N.hitStunDamage && !C.hitReaction?.numb
    if (reaction?.kind === 'check') {
      if (st === STATE.SWING) {
        Z.state[i] = STATE.CHASE
        Z.attackTimer[i] = Math.max(Z.attackTimer[i]!, CHECKED_SECONDS)
      }
    } else if (!isBusy && reaction && reaction.kind !== 'none' && engine.balance?.stagger(i)) {
      // it staggers instead of standing stunned: a heavy hit stops it again (`isRecoiling`), and either way what it was at is lost
      if (isHeavy) Z.balanceTimer[i] = 0
      if (Z.state[i] === STATE.CALLING || Z.state[i] === STATE.SWING) Z.state[i] = STATE.CHASE
      if (reaction.kind === 'fall') engine.balance.requestFall(i, FALL_CAUSE.SHOT, reaction.score)
    } else if (isHeavy && !isBusy) {
      Z.state[i] = STATE.STUNNED
      Z.stateTimer[i] = C.traits?.hitStun ?? N.hitStun
    }
    const st2 = Z.state[i]
    if (st2 === 0 || st2 === STATE.DORMANT || st2 === STATE.EATING || st2 === STATE.SEEKING_SOUND) {
      Z.state[i] = STATE.CHASE
      Z.lost[i] = 0
      const sub = C.traits?.submerged
      if (sub) Z.y[i] = Math.max(Z.y[i]!, sub.surface)
    }
    return { died: morreu }
  }
  /** A body that a round has just made stagger: for as long as a stun lasts it neither goes on nor strikes nor calls. */
  const isRecoiling = (i: number): boolean => Z.balance[i] === BALANCE.STAGGERING && Z.hitLeft[i]! > 0 && Z.balanceTimer[i]! < (T(i).traits?.hitStun ?? N.hitStun)
  const damage = (i: number, hit: CrowdHit): CrowdDamageResult => damageWith(i, hit, R)
  function kill(i: number, headshot = false, draw: () => number = R): void {
    stats.kills++
    if (headshot) stats.heads++
    const tr = traits(i)
    if (tr.burst) burstAt(i, Z.x[i]!, Z.z[i]!)
    const C = T(i)
    emit('kill', { agent: i, type: C.id, headshot, x: Z.x[i]!, z: Z.z[i]! })
    if (Z.balance[i] !== BALANCE.THROWN) corpseAdd(i, draw)
    if (target && target.state.grabbedBy === i) target.release()
    remove(i)
  }
  const burstAt = (i: number, x: number, z: number): void => {
    const b = traits(i).burst!
    effect({ effect: 'cloud', point: [x, 0, z], radius: 4, color: b.cloudColor, amount: 8 })
    effect({ effect: 'blood', point: [x, 1.0, z], amount: 1500, died: true, color: b.bloodColor })
    if (target) {
      const d = Math.hypot(x - target.state.x, z - target.state.z)
      if (d < b.radius) {
        target.state.blind = b.blind
        target.state.scentTimer = b.scent
        emit('message', { id: 'burst_hit', seconds: 2.5, type: T(i).id })
        emitNoise(target.state.x, target.state.z, b.noiseNear)
      }
    }
    emitNoise(x, z, b.noise)
  }

  // ----- corpses -----
  const corpseOf = (i: number, seed: number): Corpse => {
    const vx = Z.vx[i]! + Z.pushX[i]!
    const vz = Z.vz[i]! + Z.pushZ[i]!
    const balance = Z.balance[i]!
    // a body in the air turns as a whole: its jerk is over when it lands
    const flinch = balance === BALANCE.THROWN ? undefined : flinchOf(Z, i)
    const isDown = balance === BALANCE.FALLEN || balance === BALANCE.GETTING_UP || balance === BALANCE.THROWN
    return {
      x: Z.x[i]!,
      z: Z.z[i]!,
      yaw: Z.renderYaw[i]!,
      height: Z.height[i]!,
      build: Z.build[i]!,
      named: Z.named[i]!,
      missing: Z.missing[i]!,
      color: Z.color[i]!,
      variant: Z.variant[i]!,
      skin: Z.skin[i]!,
      seed,
      vx,
      vz,
      identity: Z.identity[i]!,
      type: Z.type[i]!,
      infectionAge: Z.age[i]!,
      outfit: Z.outfit[i]!,
      helmet: Z.helmet[i] === 1,
      side: isDown ? Z.fallSide[i]! : isJustHit(Z, i) ? hitFallSideOf(Z, i, vx, vz) : fallSideOf(vx, vz, Z.renderYaw[i]!, Z.identity[i]!),
      balance: balance === BALANCE.FALLEN && Z.landed[i] ? BALANCE.THROWN : balance,
      balanceSeconds: Z.balanceTimer[i]!,
      ...(flinch ? { flinch } : {}),
      ...(Z.rolling[i] ? rolledOut(i) : {}),
    }
  }
  /** Where and how the roll agent `i` dies on leaves its body: its way was clear when it began. */
  const rolledOut = (i: number): Partial<Corpse> => {
    const way = rollOf(Z.rolling[i]!, Z.fallSide[i]!)
    const from = Z.balanceTimer[i]!
    const left = (way.alongAt(way.seconds) - way.alongAt(from)) * way.ahead
    const spin = Z.yaw[i]! - Z.renderYaw[i]!
    return {
      x: Z.x[i]! + Math.sin(Z.yaw[i]!) * left, z: Z.z[i]! + Math.cos(Z.yaw[i]!) * left, yaw: Z.yaw[i]! + way.turn, vx: 0, vz: 0, balance: BALANCE.THROWN,
      side: liesOf(way), roll: { rolling: Z.rolling[i]!, side: Z.fallSide[i]!, from, spin: Math.atan2(Math.sin(spin), Math.cos(spin)) },
    }
  }
  const corpseAdd = (i: number, draw: () => number = R): void => void corpses.add(restingCorpse(corpseOf(i, draw() * 10), grid.blocked))

  // ----- abilities (G 67265 zAbility). true: it took care of the movement -----
  const ability = (i: number, d: number, dx: number, dz: number, tdt: number, b: number, alive: boolean): boolean => {
    const C = T(i)
    const tr = C.traits ?? NO_TRAITS
    const st = Z.state[i]
    const P = target
    // dormant: the stalker wakes under 3 m or with the target's back turned within 10 m; the drowned rises at 5 m
    if (st === STATE.DORMANT) {
      Z.vx[i] = Z.vz[i] = 0
      if (!alive || b > 1) return true
      if (tr.submerged) {
        if (d < tr.submerged.wake) {
          Z.state[i] = STATE.CHASE
          groan(i, d)
          sound('step', 2, Z.x[i]!, 0, Z.z[i]!, d)
        }
        return true
      }
      const am = tr.ambush
      const wake = am?.wake ?? N.dormantWake
      const behind = am?.wakeBehind ?? N.dormantWakeBehind
      const fx = -Math.sin(viewYaw)
      const fz = -Math.cos(viewYaw)
      const costas = (dx * fx + dz * fz) / (d || 1) < (am?.behindCos ?? -0.3)
      if (d < wake || (costas && d < behind)) {
        Z.state[i] = STATE.CHASE
        Z.abilityTimer[i] = am?.sprintSeconds ?? 3
        Z.lost[i] = 0
        sound('runner_groan', 1, Z.x[i]!, 1.6, Z.z[i]!, d)
      }
      return true
    }
    if (st === STATE.AIRBORNE || st === STATE.PILE_STEP) return true
    if (st === STATE.SWELLING) {
      Z.vx[i] = Z.vz[i] = 0
      return true
    }
    if (st === STATE.SWING) {
      Z.vx[i] = Z.vz[i] = 0
      Z.stateTimer[i]! -= tdt
      if (Z.stateTimer[i]! <= 0) {
        Z.state[i] = STATE.CHASE
        if (tr.limbCombat && alive && P && d < N.attackRange && Math.abs(P.state.y - Z.y[i]!) < N.attackHeight && losClear(Z.x[i]!, Z.z[i]!, P.state.x, P.state.z)) {
          const side = Z.strikeArm[i]!
          const hasArm = side < 2 && usableArm(i, side)
          const handCanGrab = hasArm && Z.armHp[i * 2 + side]! > pack.segments.arm * 0.5
          const noJaw = (Z.missing[i]! & MISSING.JAW) !== 0
          if (!hasArm && (noJaw || d > reachOf(i))) return true
          if (P.state.grabbedBy < 0 && handCanGrab && !Z.crawl[i] && R() < C.bite * (P.state.crouch ? N.crouchBite : 1) * Z.aggression[i]!) {
            P.grab(i, noJaw)
            Z.grabArm[i] = side
            Z.state[i] = STATE.GRAB
          } else {
            P.hurt(C.damage * (Z.crawl[i] ? N.crawlDamage : 1), i)
          }
          sound('impact', 1, Z.x[i]!, Z.height[i]!, Z.z[i]!, d)
        } else if (tr.heavySwing) {
          const hs = tr.heavySwing
          Z.attackTimer[i] = 2
          sound('impact', 1.4, Z.x[i]!, 1, Z.z[i]!, d)
          if (d < hs.range && alive && P) {
            P.hurt(C.damage, i)
            P.knock(hs.knock)
            emit('message', { id: 'swing_knock', seconds: 1.5, type: C.id })
          }
        }
      }
      return true
    }
    if (st === STATE.EATING) {
      const ec = tr.eatsCorpses!
      Z.vx[i] = Z.vz[i] = 0
      Z.stateTimer[i]! -= tdt
      if (alive && d < ec.defend) {
        Z.state[i] = STATE.CHASE
        Z.lost[i] = 0
        groan(i, d)
        return false
      } // defends the food
      if (Z.stateTimer[i]! <= 0) {
        let best = -1
        let bd = ec.grabRange
        const list = corpses.entries
        for (let k = 0; k < list.length; k++) {
          const e = Math.hypot(list[k]!.data.x - Z.x[i]!, list[k]!.data.z - Z.z[i]!)
          if (e < bd) {
            bd = e
            best = k
          }
        }
        if (best >= 0) {
          corpses.remove(best)
          Z.hp[i]! += ec.health
          Z.hpMax[i]! += ec.health
          Z.height[i]! *= ec.grow
          Z.build[i]! *= ec.grow
          Z.eaten[i]!++
        }
        Z.state[i] = 0
        Z.abilityTimer[i] = ec.rest
      }
      return true
    }
    if (st === STATE.SEEKING_SOUND) {
      const ss = seeksSound(i, tr) ?? { arrive: 1, loseChase: 3, hitRadius2: 1.1 }
      if (alive && d < (tr.soundSeeker ? 2.5 : EYELESS.smells)) {
        Z.state[i] = STATE.CHASE
        return false
      }
      const wx = Z.wx[i]! - Z.x[i]!
      const wz = Z.wz[i]! - Z.z[i]!
      const wl = Math.hypot(wx, wz)
      if (wl < ss.arrive) {
        Z.state[i] = 0
        return false
      }
      Z.vx[i] = (wx / wl) * Z.chaseSpeed[i]!
      Z.vz[i] = (wz / wl) * Z.chaseSpeed[i]!
      Z.yaw[i] = Math.atan2(wx, wz)
      // hits whatever it meets on the way, other agents too
      if (b === 0) {
        Z.attackTimer[i]! -= tdt
        if (Z.attackTimer[i]! <= 0) {
          const hx = Math.floor(Z.x[i]! + HALF)
          const hz = Math.floor(Z.z[i]! + HALF)
          if (hx >= 0 && hz >= 0 && hx < HN && hz < HN)
            for (let j = hHead[hz * HN + hx]!; j !== -1; j = hNext[j]!) {
              if (j !== i && (Z.x[j]! - Z.x[i]!) ** 2 + (Z.z[j]! - Z.z[i]!) ** 2 < ss.hitRadius2) {
                Z.attackTimer[i] = N.attackEvery
                hurtOther(j, C.damage)
                break
              }
            }
        }
      }
      return true
    }
    // custom moves (none in the game): after the timed states, before the moves on the target, with or without a target
    for (const plugin of plugins) if (plugin.ability?.(crowd, i, { d, dx, dz, tdt, band: b, alive })) return true
    if (!alive) return false
    if (Z.hunts[i]! >= 0 && st <= 1 && hunt) return hunt(i, tdt)
    if (tr.lunge && st === STATE.CHASE && b === 0 && P && P.state.grabbedBy < 0 && Math.abs(P.state.y - Z.y[i]!) < N.attackHeight && tryLunge(i, -dx / (d || 1), -dz / (d || 1), d, tdt)) return true
    if (tr.charge && st === STATE.CHASE && b === 0 && P && P.state.grabbedBy < 0 && Math.abs(P.state.y - Z.y[i]!) < N.attackHeight && tryCharge(i, -dx / (d || 1), -dz / (d || 1), d, tdt)) return true
    // the blind one does not follow the target across the map: it only goes where it heard
    const seeks = seeksSound(i, tr)
    if (seeks && st === STATE.CHASE && d > seeks.loseChase) {
      Z.state[i] = STATE.SEEKING_SOUND
      Z.wx[i] = P!.state.x
      Z.wz[i] = P!.state.z
      return false
    }
    // pounce up to 6 m, 5 s cooldown
    const po = tr.pounce
    if (po && st === STATE.CHASE && Z.cooldown[i]! <= 0 && d > po.min && d < po.max && b === 0 && losClear(Z.x[i]!, Z.z[i]!, P!.state.x, P!.state.z)) {
      const sp = Math.min(po.speedCap, d / po.time)
      Z.state[i] = STATE.AIRBORNE
      Z.vy[i] = P!.state.y > po.highAbove ? po.liftHigh : po.lift
      Z.vx[i] = (-dx / d) * sp
      Z.vz[i] = (-dz / d) * sp
      Z.yaw[i] = Math.atan2(-dx, -dz)
      Z.cooldown[i] = po.cooldown
      Z.abilityTimer[i] = 1
      sound('runner_groan', 1, Z.x[i]!, 1.6, Z.z[i]!, d)
      return true
    }
    // the bloater swells 0.5 s and bursts when close
    if (tr.burst && st === STATE.CHASE && d < tr.burst.range) {
      Z.state[i] = STATE.SWELLING
      Z.stateTimer[i] = tr.burst.swell
      sound('flesh', 1.2, Z.x[i]!, 1, Z.z[i]!, d)
      return true
    }
    // the devourer looks for corpses (up to 3)
    const ec = tr.eatsCorpses
    if (ec && st === 0 && Z.eaten[i]! < ec.max && Z.abilityTimer[i]! <= 0 && corpses.count) {
      let best = -1
      let bd = ec.search
      const list = corpses.entries
      for (let k = 0; k < list.length; k++) {
        const e = Math.hypot(list[k]!.data.x - Z.x[i]!, list[k]!.data.z - Z.z[i]!)
        if (e < bd) {
          bd = e
          best = k
        }
      }
      if (best >= 0) {
        if (bd < ec.reach) {
          Z.state[i] = STATE.EATING
          Z.stateTimer[i] = ec.seconds
          Z.vx[i] = Z.vz[i] = 0
          return true
        }
        const cp = list[best]!.data
        const ex = cp.x - Z.x[i]!
        const ez = cp.z - Z.z[i]!
        const sp = Z.wanderSpeed[i]! * ec.approach
        Z.vx[i] = (ex / bd) * sp
        Z.vz[i] = (ez / bd) * sp
        Z.yaw[i] = Math.atan2(ex, ez)
        Z.wx[i] = cp.x
        Z.wz[i] = cp.z
        return true
      } else Z.abilityTimer[i] = ec.retry
    }
    // the tracker follows the blood trail and leads up to 8 of its kind
    const tk = tr.tracker
    if (tk && st === 0 && trail.length) {
      let best: { x: number; z: number } | null = null
      for (let k = trail.length - 1; k >= 0; k--) {
        const p = trail[k]!
        if ((p.x - Z.x[i]!) ** 2 + (p.z - Z.z[i]!) ** 2 < tk.range * tk.range) {
          best = p
          break
        }
      }
      if (best) {
        Z.wx[i] = best.x
        Z.wz[i] = best.z
        let led = 0
        const leads = typeIndexById.get(tk.leads) ?? -1
        for (let j = 0; j < Z.n && led < tk.max; j++)
          if (Z.type[j] === leads && Z.state[j] === 0 && (Z.x[j]! - Z.x[i]!) ** 2 + (Z.z[j]! - Z.z[i]!) ** 2 < tk.leadRadius * tk.leadRadius) {
            Z.wx[j] = Z.x[i]!
            Z.wz[j] = Z.z[i]!
            led++
          }
      }
    }
    return false
  }
  const chaseSpeed = (i: number): number => {
    const tr = traits(i)
    if (tr.ambush) return Z.abilityTimer[i]! > 0 ? tr.ambush.sprint : tr.ambush.slow
    if (tr.submerged && water(Z.x[i]!, Z.z[i]!)) return tr.submerged.swim
    return Z.chaseSpeed[i]!
  }
  /** The shared stream with the physics off (the game's order); a counter-based draw of the agent with it on. */
  const physicsDraw = (i: number, salt: number): (() => number) => (engine.active ? () => unit(Z.identity[i]!, engine.ctx.step, salt) : R)
  const hurtOther = (j: number, amount: number): void => {
    const isDead = wearDown(Z, j, amount, traits(j).limbCombat === true)
    blood(Z.x[j]!, Z.height[j]! * 1.2, Z.z[j]!, Z.age[j]!, 30, false, j)
    if (isDead) deferKill(j)
  }
  const deferKill = (j: number): void => {
    if (!killQ.includes(j)) killQ.push(j)
  }
  const killQFlush = (): void => {
    if (!killQ.length) return
    killQ.sort((a, b) => b - a)
    for (const j of killQ) if (j < Z.n) kill(j, false, physicsDraw(j, SALT.CORPSE))
    killQ.length = 0
  }

  // ----- per frame: height (pile, wall, jump), timed states (G 67377 zFrame) -----
  const frame = (i: number, dt: number, d: number, alive: boolean): void => {
    const st = Z.state[i]
    const tr = traits(i)
    if (st === STATE.PILE_STEP) {
      // a step: lets go when the target is gone
      Z.stateTimer[i]! -= dt
      if (tr.scales && isPastStanding(i, tr.scales)) {
        stepRelease(i)
        return
      }
      if (tr.scales) Z.y[i]! += clamp(stepBase[i]! - Z.y[i]!, -N.climbSpeed * 2 * dt, N.climbSpeed * dt)
      if (!alive || d > N.pileReleaseDistance || Z.stateTimer[i]! <= 0) stepRelease(i)
      return
    }
    if (st === STATE.SWELLING) {
      Z.stateTimer[i]! -= dt
      if (Z.stateTimer[i]! <= 0) deferKill(i)
      return
    }
    if (tr.ambush && Z.abilityTimer[i]! > 0) Z.abilityTimer[i]! -= dt
    if (tr.eatsCorpses && Z.abilityTimer[i]! > 0 && st === 0) Z.abilityTimer[i]! -= dt
    if (tr.waterWeak && Z.abilityTimer[i] === 0 && water(Z.x[i]!, Z.z[i]!)) {
      Z.abilityTimer[i] = -1
      Z.hp[i]! *= tr.waterWeak.keep
      effect({ effect: 'cloud', point: [Z.x[i]!, 0, Z.z[i]!], radius: 1.5, color: tr.waterWeak.cloud, amount: 3, agent: i })
    }
    if (engine.active && (Z.balance[i] === BALANCE.FALLEN || Z.balance[i] === BALANCE.GETTING_UP)) return
    const c = cellOf(Z.x[i]!, Z.z[i]!)
    const gy = Math.max(groundAt(c, Z.y[i]!), led.floor[i]!)
    if (st === STATE.DORMANT || Z.floorLocked[i]) return
    if (hauling[i]! > 0 || swarms.phase[i]! > 0) return
    if (engine.active && st !== STATE.AIRBORNE && Z.vy[i] === 0 && Z.y[i]! > gy + 0.02 && Z.y[i]! - gy <= WALK_DOWN) {
      // down a step of a mound is a walk, not a fall: only a drop above this height (a base that goes) is a fall
      Z.y[i] = Math.max(gy, Z.y[i]! - N.climbSpeed * dt)
      return
    }
    if (st === STATE.AIRBORNE || Z.y[i]! > gy + 0.02 || Z.vy[i]! > 0) {
      Z.vy[i]! -= N.gravity * dt
      Z.y[i]! += Z.vy[i]! * dt
      if (Z.y[i]! <= gy) {
        const fall = -Z.vy[i]!
        Z.y[i] = gy
        Z.vy[i] = 0
        const collapsed = st === STATE.AIRBORNE && Z.stateTimer[i] === COLLAPSE_MARK
        if (collapsed) Z.stateTimer[i] = 0
        if (engine.active && balanceOn && (st !== STATE.AIRBORNE || collapsed)) engine.balance!.landed(i, (fall * fall) / (2 * N.gravity))
        if (st === STATE.AIRBORNE) {
          Z.state[i] = STATE.CHASE
          if (tr.pounce && alive && d < tr.pounce.landRange && target) {
            target.knock(tr.pounce.knock)
            target.hurt(T(i).damage, i)
            emit('message', { id: 'pounce_knock', seconds: 1.5, type: T(i).id })
          }
        } else if (fall > N.fallStun && Z.state[i]! <= 1) {
          Z.state[i] = STATE.STUNNED
          Z.stateTimer[i] = 0.9
        }
      }
    } else if (gy > Z.y[i]!) Z.y[i] = Math.min(gy, Z.y[i]! + N.climbSpeed * dt)
  }

  // ----- the horde update (G 66835 hordeUpdate) -----
  const update = (dt: number, context: CrowdUpdateContext = {}): void => {
    if (context.target !== undefined) target = context.target
    groanBudget -= dt
    moanClock += dt
    nightF = context.nightFactor ?? 0
    const P = target
    const px = P ? P.state.x : (context.flowTarget?.[0] ?? 0)
    const pz = P ? P.state.z : (context.flowTarget?.[1] ?? 0)
    const alive = !!P && P.state.alive && !P.state.turned
    viewYaw = context.viewYaw ?? (P ? P.state.yaw - Math.PI : 0)
    const bandX = context.bandCentre?.[0] ?? px
    const bandZ = context.bandCentre?.[1] ?? pz
    engine.beginStep(dt, { x: bandX, z: bandZ })
    const fx0 = context.flowTarget?.[0] ?? px
    const fz0 = context.flowTarget?.[1] ?? pz
    const pc = cellOf(fx0, fz0)
    if (flow.cell < 0) {
      flowStart(fx0, fz0)
      flowStep(1e9)
      flow.cell = pc
    } else if (pc !== flow.cell && !flow.phase) {
      flowStart(fx0, fz0)
      flow.cell = pc
    }
    flowStep(N.flowBudgetMs, flowCells)
    areCellsLaid = false
    swarms.step(dt)
    // spatial hash for R0
    if (engine.active) {
      for (let k = 0; k < hashTouchedN; k++) hHead[hashTouched[k]!] = -1
      hashTouchedN = 0
    } else hHead.fill(-1)
    for (let i = 0; i < Z.n; i++) {
      if (Z.band[i] !== 0 || (engine.active && Z.balance[i] === BALANCE.THROWN)) continue
      // one that is getting up already takes the room it will stand in: whoever is there steps aside while it rises
      const isRising = isGettingUp(i)
      if (isRising) {
        standsAt[0] = Z.x[i]!
        standsAt[1] = Z.z[i]!
        engine.balance!.risesTo(i, standsAt)
        standsX[i] = standsAt[0]
        standsZ[i] = standsAt[1]
      }
      const hx = Math.floor((isRising ? standsX[i]! : Z.x[i]!) + HALF)
      const hz = Math.floor((isRising ? standsZ[i]! : Z.z[i]!) + HALF)
      if (hx < 0 || hz < 0 || hx >= HN || hz >= HN) continue
      const h = hz * HN + hx
      if (engine.active && hHead[h] === -1) hashTouched[hashTouchedN++] = h
      hNext[i] = hHead[h]!
      hHead[h] = i
    }
    const B = stats.bands
    B[0] = B[1] = B[2] = B[3] = 0
    let slots = 0
    const F = flow.dir
    for (let i = 0; i < Z.n; i++) {
      const dx = Z.x[i]! - px
      const dz = Z.z[i]! - pz
      const d = Math.sqrt(dx * dx + dz * dz)
      const bandD = context.bandCentre ? Math.hypot(Z.x[i]! - bandX, Z.z[i]! - bandZ) : d
      let b = Z.band[i]!
      while (b > 0 && bandD < BANDS[b - 1]!.max - HYST) b--
      while (b < 3 && bandD > BANDS[b]!.max + HYST) b++
      Z.band[i] = b
      if (Z.hitLeft[i]! > 0) Z.hitLeft[i] = Math.max(0, Z.hitLeft[i]! - dt)
      B[b as 0 | 1 | 2 | 3]++
      const moans = traits(i).moans
      if (moans) moan(i, dt, d, moans)
      if (swarms.hold(i) || led.step(i, dt)) continue
      if (engine.active && Z.balance[i] === BALANCE.THROWN) {
        Z.over[i] = 0
        continue
      }
      if (Z.lunge[i]! > 0) {
        stepLunge(i, dt, d, !!P && P.state.alive)
        continue
      }
      if (Z.charge[i]! > 0) {
        stepCharge(i, dt, !!P && P.state.alive)
        continue
      }
      if (Z.brake[i]! > 0) {
        stepBrake(i, dt)
        continue
      }
      if (Z.over[i]! > 0) {
        // nothing it is hit with stops it half way over: it would be left inside the wall
        if (engine.active) Z.balance[i] = BALANCE.STANDING
        stepOver(i, dt)
        continue
      }
      if (hauling[i]! > 0 && stepHaul(i, dt, traits(i).scales!)) continue
      const grounded = engine.active && balanceOn && (Z.balance[i] === BALANCE.FALLEN || Z.balance[i] === BALANCE.GETTING_UP)
      const C = T(i)
      const tr = C.traits ?? NO_TRAITS
      if (Z.state[i] === STATE.STUNNED) {
        Z.stateTimer[i]! -= dt
        if (Z.stateTimer[i]! <= 0) Z.state[i] = STATE.CHASE
        Z.vx[i]! *= 0.9
        Z.vz[i]! *= 0.9
      }
      if (Z.state[i] === STATE.CALLING) {
        Z.stateTimer[i]! -= dt
        Z.vx[i] = Z.vz[i] = 0
        if (Z.stateTimer[i]! <= 0) {
          Z.state[i] = STATE.CHASE
          screamAt(i, Z.x[i]!, Z.z[i]!)
          Z.cooldown[i] = tr.caller!.cooldown
        }
      }
      Z.cooldown[i]! -= dt
      // the battle's hunt: whoever is not busy chases the target while it lives (`CrowdHunt.always`)
      if (huntAlways && alive && !isBlinded(i) && (Z.state[i] === STATE.WANDER || Z.state[i] === STATE.SEEKING_SOUND)) {
        Z.state[i] = STATE.CHASE
        Z.lost[i] = 0
      }
      if (Z.alertIn[i]! > 0) {
        Z.alertIn[i]! -= dt
        if (Z.alertIn[i]! <= 0 && Z.state[i] === 0 && !seeksSound(i, tr)) {
          Z.state[i] = STATE.CHASE
          Z.lost[i] = 0
        }
      }
      if (!grounded) Z.next[i]! -= dt
      else {
        Z.vx[i] = Z.vz[i] = Z.dvx[i] = Z.dvz[i] = Z.aimX[i] = Z.aimZ[i] = 0
        Z.steering[i] = 0
      }
      if (Z.next[i]! <= 0 && !grounded) {
        const tdt = BANDS[b]!.dt
        Z.next[i]! += tdt
        // perception (R0 and R1 only)
        if (alive && b <= 1 && Z.state[i]! <= 1) {
          let sees = false
          const A = pack.ages[Z.age[i]!]!
          const vis = C.perception.sight * (1 - N.nightSight * nightF) * (P!.state.crouch ? N.crouchSight : 1) * A.sight
          const blinded = isBlinded(i)
          if (d < vis && !blinded) {
            const fx = Math.sin(Z.yaw[i]!)
            const fz = Math.cos(Z.yaw[i]!)
            const cone = (-dx * fx - dz * fz) / (d || 1)
            // what is on the side of an eye it lost it has to turn to
            const lostThere = Z.missing[i]! & BLINDED && Z.missing[i]! & (dz * fx - dx * fz > 0 ? MISSING.EYE_L : MISSING.EYE_R)
            if ((cone > (lostThere ? EYELESS.oneEyedCone : N.sightCone) || d < (lostThere ? EYELESS.smells : N.sightNear)) && (Z.floor[i] === P!.state.floor || d < 5) && (Z.floor[i] || P!.state.floor || losClear(Z.x[i]!, Z.z[i]!, px, pz))) sees = true
          }
          const smell = blinded ? Math.min(EYELESS.smells, C.perception.smell || EYELESS.smells) : C.perception.smell
          if (smell && d < smell * (!blinded && (P!.state.bleeding || P!.state.scentTimer > 0) ? 2 : 1)) sees = true // smell
          if (sees) {
            if (Z.state[i] === 0) groan(i, d)
            Z.state[i] = STATE.CHASE
            Z.lost[i] = 0
          } else if (Z.state[i] === STATE.CHASE && !huntAlways) {
            Z.lost[i]! += tdt
            if (Z.lost[i]! > N.loseAfter) {
              Z.state[i] = 0
              Z.wx[i] = px
              Z.wz[i] = pz
            }
          }
        }
        for (let k = 0; k < noises.length && (Z.state[i] === 0 || Z.state[i] === STATE.SEEKING_SOUND); k++) {
          const Nz = noises[k]!
          // the game this crowd replays heard only at the very step of the noise: its packs keep it
          if (Nz.age > 0 && (!tr.limbCombat || Nz.age >= tdt)) continue
          const hear = Nz.r * (C.perception.hearing / N.hearingBase) * pack.ages[Z.age[i]!]!.hearing
          if ((Z.x[i]! - Nz.x) ** 2 + (Z.z[i]! - Nz.z) ** 2 < hear * hear) {
            if (seeksSound(i, tr)) {
              Z.state[i] = STATE.SEEKING_SOUND
              Z.wx[i] = Nz.x
              Z.wz[i] = Nz.z
              break
            } // straight to the source
            Z.state[i] = STATE.CHASE
            Z.lost[i] = N.heardLost
            groan(i, d)
          }
        }
        // the caller winds up 1.5 s and calls the crowd within 150 m
        if (tr.caller && Z.state[i] === STATE.CHASE && d < tr.caller.range && Z.cooldown[i]! <= 0 && !isRecoiling(i)) {
          Z.state[i] = STATE.CALLING
          Z.stateTimer[i] = tr.caller.windUp
        }
        Z.steering[i] = 0
        Z.aimX[i] = Z.aimZ[i] = 0
        if (!ability(i, d, dx, dz, tdt, b, alive)) {
          // where it wants to go
          let tx = 0
          let tz = 0
          let sp = 0
          if (Z.state[i] === STATE.CHASE || Z.state[i] === STATE.GRAB) {
            const c = cellOf(Z.x[i]!, Z.z[i]!)
            const sameL = !P || Z.floor[i] === P.state.floor
            if (d < N.directRange && alive && sameL) {
              tx = -dx / (d || 1)
              tz = -dz / (d || 1)
            } else if (c >= 0 && b === 0 && d < N.pyramidRange && sameL && flow.dist[c]! < 1e8 && flow.dist[c]! * GC > d * 2 + 6 && losClear(Z.x[i]!, Z.z[i]!, px, pz)) {
              tx = -dx / d
              tz = -dz / d
            } // the path goes round: straight against the wall (pyramid)
            else if (tr.foldsOver && b === 0 && d < N.pyramidRange && sameL && seesOverLowWall(i, px, pz, tr.foldsOver)) {
              tx = -dx / d
              tz = -dz / d
            }
            // (with no way round at all it does not stand there and wait)
            else if (tr.heedless && b === 0 && sameL && ((d < N.pyramidRange && isHeedless(i, tr.heedless)) || (tr.scales && c >= 0 && flow.dist[c]! >= 1e8))) {
              tx = -dx / d
              tz = -dz / d
            }
            else if (c >= 0) {
              const W = flow.win
              const cx = c % FW
              const cz = (c / FW) | 0
              if (cx >= W[0]! && cx <= W[2]! && cz >= W[1]! && cz <= W[3]!) {
                tx = F[c * 2]!
                tz = F[c * 2 + 1]!
              } else {
                tx = -dx
                tz = -dz
              } // outside the window: straight at the target
              const l = Math.hypot(tx, tz) || 1
              tx /= l
              tz /= l
            }
            if (tr.caller && Z.cooldown[i]! > tr.caller.fleeAbove && d < tr.caller.fleeRange && alive) {
              tx = dx / (d || 1)
              tz = dz / (d || 1)
            } // runs from the fight after calling
            sp = chaseSpeed(i) * (P && P.state.screamBoost > 0 ? N.screamSpeed : 1)
            if (!alive) sp = Z.wanderSpeed[i]!
            else if (tr.approach && Z.state[i] === STATE.CHASE && !isAtWall(i, tx, tz)) {
              // the field only knows eight ways and brings whoever leaves it back onto the same line: with the ground clear to them, it is off the real way to them that each strays
              const isClear = alive && sameL && isLongWayClear(i, -dx / (d || 1), -dz / (d || 1), d)
              if (isClear) comeAt(i, -dx / (d || 1), -dz / (d || 1), d, tr.approach, tx, tz)
              else {
                // round things it keeps to the way that leads round them, at its own pace
                approachOf(Z.identity[i]!, moanClock, d, tr.approach, own)
                way[0] = tx
                way[1] = tz
                way[2] = own[1]!
              }
              tx = way[0]!
              tz = way[1]!
              sp *= way[2]!
            }
            const reach = reachOf(i)
            if (tr.limbCombat && alive && d < QUEUE_WITHIN && d >= reach) {
              const side = waySide(i, tx, tz)
              if (side !== 0) {
                const ahead = tx
                tx = tz * side
                tz = -ahead * side
                sp *= SIDE_STEP
              }
            }
            if (d < reach && alive && Math.abs(P!.state.y - Z.y[i]!) < N.attackHeight) {
              sp = 0
              if (!isRecoiling(i) && !(tr.limbCombat && isScreened(i, d)) && slots < N.attackSlots - (Z.aggression[i]! < 1 ? RESERVED_SLOTS : 0)) {
                slots++
                attack(i, d, tdt)
              }
            }
          } else if (Z.state[i] === 0) {
            const wx = Z.wx[i]! - Z.x[i]!
            const wz = Z.wz[i]! - Z.z[i]!
            const wl = Math.hypot(wx, wz)
            if (wl < 1 || R() < 0.01 * tdt * 60) {
              Z.wx[i] = clamp(Z.x[i]! + (R() - 0.5) * N.wanderSpan, -HALF + 2, HALF - 2)
              Z.wz[i] = clamp(Z.z[i]! + (R() - 0.5) * N.wanderSpan, -HALF + 2, HALF - 2)
            } else {
              tx = wx / wl
              tz = wz / wl
              Z.pause[i]! -= tdt
              if (Z.pause[i]! < -4 - R() * 6) Z.pause[i] = 1 + R() * 2.5
              sp = Z.pause[i]! > 0 ? 0 : Z.wanderSpeed[i]!
            } // pauses of 1 to 3.5 s between walks
          }
          // somebody is up there: to the foot of the tower the others make, unless there is prey on its own floor by it
          const isDrawn = tr.swarms === true && swarms.list.length > 0 && Z.state[i] === STATE.CHASE && !(alive && d < N.directRange && Math.abs(P!.state.y - Z.y[i]!) < N.attackHeight) && swarms.wayTo(i, footWay)
          if (isDrawn) {
            tx = footWay[0]!
            tz = footWay[1]!
            sp = Math.min(chaseSpeed(i), SWARM_COMES + footWay[2]! * 1.5)
          }
          // stopped at the foot of the wall it goes where the others are higher
          if (!isDrawn && tr.scales && b === 0 && Z.state[i] === STATE.CHASE && Z.stuck[i]! > 0) {
            const side = higherSide(i, tx, tz)
            if (side !== 0) [tx, tz] = Math.abs(tx) > Math.abs(tz) ? [tx * 0.3, side] : [side, tz * 0.3]
          }
          // on the others' backs on all fours
          if (tr.scales && Z.y[i]! > ON_BACKS) sp = Math.min(sp, tr.scales.speed)
          const arrives = tr.arrives
          if (arrives && Z.state[i] === STATE.CHASE && d < arrives.from) sp = Math.min(sp, arrives.speed + (sp - arrives.speed) * clamp((d - arrives.to) / (arrives.from - arrives.to), 0, 1))
          if (Z.crawl[i]) sp = Math.min(sp, N.crawlSpeed)
          else if (Z.limp[i]) sp = Math.min(sp * N.limpSpeed, tr.limpMax ?? Infinity)
          if (Z.balance[i] === BALANCE.STAGGERING) sp = isRecoiling(i) ? 0 : sp * staggerSpeed
          // separation from the neighbours
          let sx = 0
          let sz = 0
          if (b === 0) {
            const hx = Math.floor(Z.x[i]! + HALF)
            const hz = Math.floor(Z.z[i]! + HALF)
            for (let oz = -1; oz <= 1; oz++)
              for (let ox = -1; ox <= 1; ox++) {
                const qx = hx + ox
                const qz = hz + oz
                if (qx < 0 || qz < 0 || qx >= HN || qz >= HN) continue
                for (let j = hHead[qz * HN + qx]!; j !== -1; j = hNext[j]!) {
                  if (j === i || Z.state[j] === STATE.PILE_STEP || (tr.scales && Math.abs(Z.y[j]! - Z.y[i]!) > ON_BACKS) || Z.state[j] === STATE.DORMANT || (balanceOn && Z.balance[j] === BALANCE.FALLEN)) continue
                  const isRising = isGettingUp(j)
                  const ex = Z.x[i]! - (isRising ? standsX[j]! : Z.x[j]!)
                  const ez = Z.z[i]! - (isRising ? standsZ[j]! : Z.z[j]!)
                  const e2 = ex * ex + ez * ez
                  const rr = N.separation * (Z.build[i]! + Z.build[j]!)
                  if (e2 < rr * rr * 1.6 && e2 > 1e-6) {
                    const e = Math.sqrt(e2)
                    const w = (rr * 1.26 - e) / e
                    sx += ex * w
                    sz += ez * w
                  }
                }
              }
          }
          if (Z.state[i]! <= 2) {
            if (separationMax !== Infinity) {
              const push = Math.hypot(sx, sz) * N.separationPush
              if (push > separationMax) {
                sx *= separationMax / push
                sz *= separationMax / push
              }
            }
            if (engine.active && sp > 0.05) {
              Z.aimX[i] = tx
              Z.aimZ[i] = tz
            }
            const slow = engine.densitySlowdown(i, b)
            Z.dvx[i] = (tx * sp + sx * N.separationPush) * slow
            Z.dvz[i] = (tz * sp + sz * N.separationPush) * slow
            Z.steering[i] = 1
            if (sp > 0.05) Z.yaw[i] = Math.atan2(tx, tz)
            else if (d < 3 && alive) Z.yaw[i] = Math.atan2(-dx, -dz)
          }
        }
      }
      // integrates every frame (the wanted speed arrives in ~0.15 s, no jerk)
      if (Z.steering[i] && Z.state[i]! <= 2) {
        const k = 1 - Math.exp(-dt * (b === 0 ? 9 : 5))
        Z.vx[i]! += (Z.dvx[i]! - Z.vx[i]!) * k
        Z.vz[i]! += (Z.dvz[i]! - Z.vz[i]!) * k
      }
      const nx = Z.x[i]! + (Z.vx[i]! + Z.pushX[i]!) * dt
      const nz = Z.z[i]! + (Z.vz[i]! + Z.pushZ[i]!) * dt
      const walkX = Z.dvx[i]!
      const walkZ = Z.dvz[i]!
      let hitCell = -1
      const cameX = Z.vx[i]!
      const cameZ = Z.vz[i]!
      const shove = movables.list.length > 0 && Z.state[i] !== STATE.AIRBORNE && movables.at(nx, nz, Z.y[i]!, N.separation * Z.build[i]!) ? shoveStep(movables, { agent: i, x: Z.x[i]!, z: Z.z[i]!, nx, nz, y: Z.y[i]!, radius: N.separation * Z.build[i]!, walkX, walkZ, forceN: N.shoveForce * Z.build[i]!, blocked: (x, z) => blockedAt(i, x, z) }) : null
      Z.shoveX[i] = shove?.leanX ?? 0
      Z.shoveZ[i] = shove?.leanZ ?? 0
      if (shove) {
        Z.x[i] = shove.x
        Z.z[i] = shove.z
        Z.vx[i] = Z.vz[i] = Z.pushX[i] = Z.pushZ[i] = 0
      } else {
        if (!blockedAt(i, nx, Z.z[i]!)) Z.x[i] = nx
        else {
          if (Z.state[i] !== STATE.AIRBORNE) Z.vx[i] = Z.pushX[i] = 0
          hitCell = cellOf(nx, Z.z[i]!)
        }
        if (!blockedAt(i, Z.x[i]!, nz)) Z.z[i] = nz
        else {
          if (Z.state[i] !== STATE.AIRBORNE) Z.vz[i] = Z.pushZ[i] = 0
          hitCell = cellOf(Z.x[i]!, nz)
        }
      }
      if (hitCell < 0 && tr.heedless?.heaps && tr.foldsOver && b === 0 && Z.state[i] === STATE.CHASE && runsOverHeap(i, tr.heedless.heaps, tr.foldsOver)) continue
      // head on, by how much of its speed the wall took
      if (hitCell >= 0 && tr.heedless && Z.state[i] === STATE.CHASE && b === 0) {
        const [tookX, tookZ] = [cameX - Z.vx[i]!, cameZ - Z.vz[i]!]
        const took = Math.hypot(tookX, tookZ)
        if (runsInto(i, hitCell, took, tookX / (took || 1), tookZ / (took || 1))) continue
      }
      // held by the bodies before it, not by the wall they are against
      if (hitCell < 0 && tr.scales && b === 0 && Z.state[i] === STATE.CHASE) hitCell = heldBefore(i, walkX, walkZ, tr.scales)
      if (hitCell >= 0 && Z.state[i] === STATE.CHASE && b === 0) {
        // runners and leapers jump a low obstacle (car, yard wall)
        const vl = tr.vaultsLow
        if (vl && occ[hitCell] !== 5 && occH[hitCell]! <= vl.maxHeight && occH[hitCell]! > Z.y[i]! + vl.minRise) {
          Z.state[i] = STATE.AIRBORNE
          Z.vy[i] = Math.sqrt(2 * N.gravity * (occH[hitCell]! - Z.y[i]! + vl.clearance))
          const s2 = Z.chaseSpeed[i]! * vl.speedFactor
          Z.vx[i] = Math.sin(Z.yaw[i]!) * s2
          Z.vz[i] = Math.cos(Z.yaw[i]!) * s2
        } else if (tr.scales && isScalable(hitCell, tr.scales) && Z.y[i]! > ON_BACKS && occH[hitCell]! - Z.y[i]! <= tr.scales.reach && takesHold(i, hitCell, tr.scales)) {
          continue
        } else if (occ[hitCell] === 2 || isScalable(hitCell, tr.scales) || (occ[hitCell] === 0 && pile[hitCell]! > 0)) {
          // stuck on the wall or the pile: becomes a step of the pyramid
          Z.stuck[i]! += engine.active && balanceOn ? dt * (1 + engine.pressureRatio(i)) : dt
          if (Z.stuck[i]! > (tr.foldsOver ? leansFor(i) : 0.35 + 0.5 * Z.skin[i]!)) {
            Z.stuck[i] = 0
            if (!tr.foldsOver || (!foldOver(i, hitCell, tr.foldsOver, tr.heedless !== undefined) && !isFoldable(hitCell, tr.foldsOver))) {
              if (!tr.scales || (Z.balance[i] === BALANCE.STANDING && higherSide(i, walkX, walkZ) === 0)) tryStep(i, hitCell)
            }
          }
        }
      } else if (Z.stuck[i]! > 0) Z.stuck[i]! -= dt
      // the target's body (`targetBody`, its radius; 0, the game's horde, lets the agents through it): an agent on its level never stands inside it (pressed against it, the load passes
      // through the pressure, `playerPressure`)
      if (N.targetBody > 0 && P && P.state.alive && P.state.grabbedBy !== i && Z.state[i] !== STATE.AIRBORNE && Math.abs(P.state.y - Z.y[i]!) < N.attackHeight) {
        const ox = Z.x[i]! - P.state.x
        const oz = Z.z[i]! - P.state.z
        const keep = N.separation * Z.build[i]! + N.targetBody
        const o2 = ox * ox + oz * oz
        if (o2 < keep * keep) {
          const o = Math.sqrt(o2)
          const ux = o > 1e-6 ? ox / o : -Math.sin(Z.yaw[i]!)
          const uz = o > 1e-6 ? oz / o : -Math.cos(Z.yaw[i]!)
          const bx = P.state.x + ux * keep
          const bz = P.state.z + uz * keep
          if (!blockedAt(i, bx, bz)) {
            Z.x[i] = bx
            Z.z[i] = bz
          } else asideOfTarget(i, P.state.x, P.state.z, ux, uz, keep, dt)
        }
      }
      // a closed door in the way: hits it (10 per blow every 1.5 s; brute x3)
      if (hitCell >= 0 && Z.state[i] === STATE.CHASE && doors.at(hitCell) >= 0) {
        Z.attackTimer[i]! -= dt
        if (Z.attackTimer[i]! <= 0) {
          Z.attackTimer[i] = N.attackEvery
          doors.hit(doors.at(hitCell), N.doorDamage * (tr.doorDamage ?? 1))
        }
      }
      frame(i, dt, d, alive)
      const spd = Math.hypot(Z.vx[i]!, Z.vz[i]!)
      Z.renderSpeed[i]! += (spd - Z.renderSpeed[i]!) * Math.min(1, dt * 6)
      // arms: up when it perceives someone; down against a wall so the hand does not go through
      if (Z.band[i]! <= 1) {
        const s = Z.state[i]
        let goal = s === STATE.CHASE || s === STATE.GRAB || s === STATE.PILE_STEP || Z.shoveX[i] !== 0 || Z.shoveZ[i] !== 0 ? 1 : 0
        if (goal && solidAt(Z.x[i]! + Math.sin(Z.renderYaw[i]!) * 0.62, Z.z[i]! + Math.cos(Z.renderYaw[i]!) * 0.62, 1.0)) goal = 0.1
        Z.arms[i]! += (goal - Z.arms[i]!) * Math.min(1, dt * (goal > Z.arms[i]! ? 3 : 5))
      }
      Z.phase[i]! += dt * (Z.renderSpeed[i]! < 0.05 ? 0.15 : N.cadenceBase + N.cadencePerSpeed * Z.renderSpeed[i]!) * Z.cadenceFactor[i]!
      if (physics.deterministic) {
        const attacking = Z.state[i] === STATE.CHASE && alive
        const windup = alive && Z.state[i] === STATE.SWING && traits(i).limbCombat
        Z.attackPose[i] = (attacking || windup) && (Z.x[i]! - P!.state.x) ** 2 + (Z.z[i]! - P!.state.z) ** 2 < (Z.attackPose[i] ? ATTACK_LEAVE : ATTACK_ENTER) ? 1 : 0
      }
      // walking without attacking: the body points where it goes
      if (spd > 0.35 && Z.state[i]! <= 1 && !Z.attackPose[i]) Z.yaw[i] = Math.atan2(Z.vx[i]!, Z.vz[i]!)
      let dy = Z.yaw[i]! - Z.renderYaw[i]!
      dy -= Math.round(dy / TAU_APPROX) * TAU_APPROX
      let turned = dy * Math.min(1, dt * (Z.state[i] === STATE.AIRBORNE ? 20 : 9))
      const { turnRate } = traits(i)
      // a slow body that lies does not turn about on the floor towards what it was after
      if (turnRate !== undefined) turned = balanceOn && (Z.balance[i] === BALANCE.FALLEN || Z.balance[i] === BALANCE.GETTING_UP) ? 0 : Math.max(-turnRate * dt, Math.min(turnRate * dt, turned))
      Z.renderYaw[i]! += turned
    }
    engine.endStep()
    holdOver(dt)
    // (the contact moved those on a tower too, and the ones at its foot aside)
    for (let i = 0; i < Z.n; i++) {
      if (led.has(i)) {
        led.hold(i)
        Z.heldUp[i] = HELD_UP.ALOFT
        continue
      }
      if (swarms.list.length > 0 && !swarms.hold(i)) swarms.join(i)
      Z.heldUp[i] = swarms.phase[i] === 0 ? HELD_UP.NONE : Z.y[i]! > ALOFT ? HELD_UP.ALOFT : HELD_UP.FOOT
    }
    shoves = movables.flush()
    if (pileColumns.length) collapsePileColumns(Z, pileColumns, FW * FW, stepRelease)
    killQFlush()
    for (let k = noises.length - 1; k >= 0; k--) if ((noises[k]!.age += dt) >= NOISE_LASTS) noises.splice(k, 1)
    stats.slots = slots
  }

  // ----- trail, corpses, population -----
  const updateTrail = (dt: number, who: CrowdTarget | null = target): void => {
    for (const p of trail) p.t += dt
    while (trail.length && trail[0]!.t > N.trailSeconds) trail.shift()
    if (!who) return
    const s = who.state
    if ((s.bleeding || s.scentTimer > 0) && s.alive && Math.hypot(s.x - trailLast.x, s.z - trailLast.z) > N.trailStep) {
      trail.push({ x: s.x, z: s.z, t: 0 })
      trailLast = { x: s.x, z: s.z }
      if (trail.length > N.trailMax) trail.shift()
    }
  }
  const spawnAway = (minD: number, maxD: number, view: CrowdView): number => {
    const ox = target ? target.state.x : view.x
    const oz = target ? target.state.z : view.z
    for (let t = 0; t < 30; t++) {
      const a = R() * TURN
      const r = minD + Math.sqrt(R()) * (maxD - minD) // denser away from home
      const x = ox + Math.cos(a) * r
      const z = oz + Math.sin(a) * r
      // never born in front of the camera inside the fog
      const vx = x - view.x
      const vz = z - view.z
      const vd = Math.hypot(vx, vz)
      if (vd < view.far && vx * -Math.sin(view.yaw) + vz * -Math.cos(view.yaw) > vd * 0.5) continue
      if (Math.abs(x) < HALF - 3 && Math.abs(z) < HALF - 3 && !grid.blocked(x, z)) return spawn(x, z)
    }
    return -1
  }
  const updatePopulation = (dt: number, view: CrowdView, opts: { readonly target?: number; readonly migration?: MigrationOptions | null } = {}): void => {
    const popTarget = opts.target ?? N.population
    let k = 0
    while (Z.n < popTarget && k++ < 20) spawnAway(N.refillMin, N.refillMax, view)
    // the excess fades away slowly, only far and out of sight
    if (Z.n > popTarget + 120)
      for (let t = 0, rm = 0; t < 40 && rm < 4; t++) {
        const i = Math.floor(R() * Z.n)
        if (Z.band[i]! < 2 || Z.named[i]! >= 0 || (target && i === target.state.grabbedBy)) continue
        const vx = Z.x[i]! - view.x
        const vz = Z.z[i]! - view.z
        const vd = Math.hypot(vx, vz)
        if (vd < view.far && vx * -Math.sin(view.yaw) + vz * -Math.cos(view.yaw) > -vd * 0.35) continue
        remove(i)
        rm++
      }
    const mg = opts.migration === undefined ? null : opts.migration
    if (!mg) return
    migrateT -= dt
    if (migrateT <= 0) {
      migrateT = mg.every
      let m = 0
      for (let q = 0; q < mg.count && Z.n < Z.capacity; q++) {
        const i = spawn(mg.x + (R() - 0.5) * mg.width, mg.z + R() * mg.depth)
        if (i >= 0) {
          Z.wx[i] = mg.goal[0]
          Z.wz[i] = mg.goal[1]
          m++
        }
      }
      if (m) emit('message', { id: 'migration', seconds: 4 })
    }
  }

  const engine = createPhysics(
    {
      store: Z,
      grid,
      doors,
      gravity: N.gravity,
      attackEvery: N.attackEvery,
      types,
      moundHeight,
      corpsesMax: N.corpsesMax,
      typeOf: T,
      target: () => target,
      emit,
      damage: (i, hit, draw) => damageWith(i, hit, draw, true),
      deferKill,
      releasePileStep,
      corpseOf,
      corpseList: () => corpses.entries,
      addCorpse: (corpse) => void corpses.add(corpse),
      groundAt,
      pileBlast,
    },
    physics,
    stats.physics,
  )

  const crowd: Crowd = {
    store: Z,
    pack,
    grid,
    doors,
    corpses,
    numbers: N,
    stats,
    pile,
    hauling,
    swarms,
    led,
    mound: moundHeight,
    thrown: engine.thrown,
    blast: (blast) => engine.blasts.enqueue(blast),
    knockDown: (i, velocity) => engine.knockDown(i, velocity.x, velocity.z),
    pileCount: () => pileN,
    trail,
    variantsOf,
    get target() {
      return target
    },
    set target(next) {
      target = next
    },
    random,
    sound,
    effect,
    typeIndex: (id) => typeIndexById.get(id) ?? -1,
    spawn: (x, z, type = -1, born) => spawn(x, z, type, born),
    remove,
    update,
    dispose: () => engine.dispose(),
    emitNoise,
    damage,
    kill: (i, headshot = false) => kill(i, headshot),
    updateTrail,
    updateCorpses: (dt, visible) => {
      corpseView = visible ?? null
      corpses.update(dt, corpseSeen)
    },
    updatePopulation,
    spawnAway,
    pileBlast,
    setHunt(next) {
      hunt = next
    },
    chaseSpeed,
    lunge: tryLunge,
    approach(i, ux, uz, d) {
      const rules = traits(i).approach
      if (rules) comeAt(i, ux, uz, d, rules)
      else {
        way[0] = ux
        way[1] = uz
        way[2] = 1
      }
      return way
    },
    setMovables: (list) => movables.set(list),
    movableAt: (x, z, radius) => movables.list[movables.at(x, z, 0, radius)?.index ?? -1] ?? null,
    get shoves() {
      return shoves
    },
    asPlayerCrowd: () => ({
      count: () => Z.n,
      active: (i) => Z.band[i] === 0,
      x: (i) => Z.x[i]!,
      z: (i) => Z.z[i]!,
      y: (i) => Z.y[i]!,
      floor: (i) => Z.floor[i]!,
      chasing: (i) => Z.state[i] === STATE.CHASE,
      down: (i) => Z.crawl[i] !== 0 || Z.state[i] === STATE.STUNNED,
      panicWeight: (i) => traits(i).panicWeight ?? 1,
      hold(i, x, z, k, lookX, lookZ) {
        Z.x[i]! += (x - Z.x[i]!) * k
        Z.z[i]! += (z - Z.z[i]!) * k
        Z.vx[i] = Z.vz[i] = Z.dvx[i] = Z.dvz[i] = 0
        Z.yaw[i] = Math.atan2(lookX - Z.x[i]!, lookZ - Z.z[i]!)
      },
      stun(i, seconds, vx, vz) {
        Z.state[i] = STATE.STUNNED
        Z.stateTimer[i] = seconds
        Z.vx[i] = vx
        Z.vz[i] = vz
      },
      chase(i, cooldown) {
        Z.state[i] = STATE.CHASE
        Z.attackTimer[i] = cooldown
      },
      damage: (i, hit) => void damage(i, { region: hit.region as CrowdHit['region'], amount: hit.amount, distance: hit.distance, cut: hit.cut, caliber: null }),
    }),
    on(event, listener) {
      let set = listeners.get(event)
      if (!set) listeners.set(event, (set = new Set()))
      set.add(listener as (event: never) => void)
      return () => void set.delete(listener as (event: never) => void)
    },
  }
  return crowd
}
