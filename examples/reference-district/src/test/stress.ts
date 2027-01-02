import type { Vec3 } from '@adatechnology/game-destruction'
import { createArsenal } from '@adatechnology/game-weapons'
import type { Arsenal, WeaponState } from '@adatechnology/game-weapons'
import type { PlanPoint } from '@adatechnology/game-urban'

import type { CameraChoice, District, DistrictOptions } from '../game/options'
import { DataError, readBoolean, readField, readList, readNumber, readOneOf, readOptional, readPoint, readPositive, readPositiveInteger, readRecord, readString, readStrict } from '../game/read'
import type { Reader } from '../game/read'
import { readProp } from '../game/site'
import type { Prop } from '../game/site'
import { BATTLE_PLAN, battleOptionsOf } from './battle-plan'
import { createExplosives } from './explosives'
import { yawToward } from './scenario'

/** Where a shot goes: a point of the plan, or `horda` (the live agent of the horde nearest the body, read when each round leaves). */
export type StressTarget = PlanPoint | 'horda'
/** A gun fired: `rounds` pulls of a semi weapon, or the trigger held `seconds` (an automatic one at its own rate). */
export type StressFire = { readonly kind: 'fire'; readonly weapon: string; readonly target: StressTarget; readonly height: number; readonly rounds?: number; readonly seconds?: number }
/** An explosive of the arsenal set off at the point (`detonate`, its remote trigger) or thrown at it from the hand (`throw`, its own fuse). */
export type StressBlast = { readonly kind: 'detonate' | 'throw'; readonly explosive: string; readonly target: PlanPoint }
/** `at` is in seconds of simulation after the measure starts. */
export type StressAction = (StressFire | StressBlast) & { readonly at: number; readonly label: string }

/**
 * What the script holds down from `at` on (the fields it names; the others stay): the walk, the run, the view (`yaw`, or `lookAt` from where the body is), a steady turn (rad/s), the camera. `place`
 * puts the body at a point first (the start of a phase: the walk before it may end anywhere the horde and the cars let it, and the phase's framing must not depend on that).
 */
export type StressMove = {
  readonly at: number
  readonly place?: PlanPoint
  readonly forward?: number
  readonly right?: number
  readonly run?: boolean
  readonly yaw?: number
  readonly lookAt?: PlanPoint
  readonly turn?: number
  readonly mode?: CameraChoice
}

export type StressPhase = { readonly id: string; readonly from: number; readonly to: number }

/** One case of the stress scene: where the body starts, the horde (the zones it fills and the reserve a release brings in later), how long the measure runs, its phases, moves, actions and prints. */
export type StressCase = {
  readonly spot: { readonly x: number; readonly z: number; readonly lookAt: PlanPoint }
  readonly zombies: number
  readonly reserve: number
  readonly hordeZones: readonly string[]
  /** Real seconds the page runs before the measure starts (the warm-up, the first shaders, the horde spreading). */
  readonly settleSeconds: number
  /** Seconds of simulation the measure lasts. */
  readonly seconds: number
  readonly phases: readonly StressPhase[]
  readonly moves: readonly StressMove[]
  readonly releases: ReadonlyArray<{ readonly at: number; readonly zone: string; readonly count: number }>
  readonly actions: readonly StressAction[]
  /** The prints the print pass takes, at a second of simulation each. */
  readonly shots: ReadonlyArray<{ readonly label: string; readonly at: number }>
  /** The case measures the battle (`src/test/battle.ts`, what `?cena=batalha` shows): the battle's own script runs it, and this one only writes the frames down. */
  readonly battle?: boolean
}

export const STRESS_CASES = ['longo', 'curto'] as const
export type StressCaseId = (typeof STRESS_CASES)[number]

/** The stress scene (`?cena=estresse`, data/recorte-1.stress.json): its seed, the extra vehicles and the case the page runs. */
export type StressPlan = StressCase & { readonly id: StressCaseId; readonly seed: number; readonly vehicles: readonly Prop[] }

const ACTION_KINDS: ReadonlyArray<StressAction['kind']> = ['fire', 'detonate', 'throw']
const CAMERA_MODES: readonly CameraChoice[] = ['shoulder', 'first']

const readTarget: Reader<StressTarget> = (value, path) => (value === 'horda' ? 'horda' : readPoint(value, path))

const readAction: Reader<StressAction> = (value, path) => {
  const kind = readField(readRecord(value, path), path, 'kind', readOneOf(ACTION_KINDS))
  const common = ['at', 'label', 'kind', 'target']
  const record = readStrict(kind === 'fire' ? [...common, 'weapon', 'height', 'rounds', 'seconds'] : [...common, 'explosive'])(value, path)
  const base = { at: readField(record, path, 'at', readNumber), label: readField(record, path, 'label', readString) }
  if (kind !== 'fire') return { ...base, kind, explosive: readField(record, path, 'explosive', readString), target: readField(record, path, 'target', readPoint) }
  const rounds = readOptional(record, path, 'rounds', readPositiveInteger)
  const seconds = readOptional(record, path, 'seconds', readPositive)
  if ((rounds === undefined) === (seconds === undefined)) throw new DataError(path, 'a fire action takes either `rounds` (semi) or `seconds` (held)')
  return { ...base, kind, weapon: readField(record, path, 'weapon', readString), target: readField(record, path, 'target', readTarget), height: readField(record, path, 'height', readPositive), ...(rounds === undefined ? {} : { rounds }), ...(seconds === undefined ? {} : { seconds }) }
}

const readMove: Reader<StressMove> = (value, path) => {
  const record = readStrict(['at', 'place', 'forward', 'right', 'run', 'yaw', 'lookAt', 'turn', 'mode'])(value, path)
  const fields = {
    place: readOptional(record, path, 'place', readPoint),
    forward: readOptional(record, path, 'forward', readNumber),
    right: readOptional(record, path, 'right', readNumber),
    run: readOptional(record, path, 'run', readBoolean),
    yaw: readOptional(record, path, 'yaw', readNumber),
    lookAt: readOptional(record, path, 'lookAt', readPoint),
    turn: readOptional(record, path, 'turn', readNumber),
    mode: readOptional(record, path, 'mode', readOneOf(CAMERA_MODES)),
  }
  return { at: readField(record, path, 'at', readNumber), ...Object.fromEntries(Object.entries(fields).filter(([, field]) => field !== undefined)) }
}

const readPhase: Reader<StressPhase> = (value, path) => {
  const record = readStrict(['id', 'from', 'to'])(value, path)
  return { id: readField(record, path, 'id', readString), from: readField(record, path, 'from', readNumber), to: readField(record, path, 'to', readNumber) }
}

const readStressCase: Reader<StressCase> = (value, path) => {
  const record = readStrict(['spot', 'zombies', 'reserve', 'hordeZones', 'settleSeconds', 'seconds', 'phases', 'moves', 'releases', 'actions', 'shots', 'battle'])(value, path)
  const spot = readStrict(['x', 'z', 'lookAt'])(record.spot, `${path}.spot`)
  const release: Reader<StressCase['releases'][number]> = (item, at) => {
    const entry = readStrict(['at', 'zone', 'count'])(item, at)
    return { at: readField(entry, at, 'at', readNumber), zone: readField(entry, at, 'zone', readString), count: readField(entry, at, 'count', readPositiveInteger) }
  }
  const shot: Reader<StressCase['shots'][number]> = (item, at) => {
    const entry = readStrict(['label', 'at'])(item, at)
    return { label: readField(entry, at, 'label', readString), at: readField(entry, at, 'at', readNumber) }
  }
  const read = {
    spot: { x: readField(spot, `${path}.spot`, 'x', readNumber), z: readField(spot, `${path}.spot`, 'z', readNumber), lookAt: readField(spot, `${path}.spot`, 'lookAt', readPoint) },
    zombies: readField(record, path, 'zombies', readPositiveInteger),
    reserve: readField(record, path, 'reserve', readNumber),
    hordeZones: readField(record, path, 'hordeZones', readList(readString, 1)),
    settleSeconds: readField(record, path, 'settleSeconds', readPositive),
    seconds: readField(record, path, 'seconds', readPositive),
    phases: readField(record, path, 'phases', readList(readPhase, 1)),
    moves: readField(record, path, 'moves', readList(readMove)),
    releases: readField(record, path, 'releases', readList(release)),
    actions: readField(record, path, 'actions', readList(readAction)),
    shots: readField(record, path, 'shots', readList(shot)),
    ...(readOptional(record, path, 'battle', readBoolean) ? { battle: true } : {}),
  }
  if (read.battle !== true && read.actions.length === 0) throw new DataError(`${path}.actions`, 'a case with no battle fires at least one action')
  const released = read.releases.reduce((sum, entry) => sum + entry.count, 0)
  if (released > read.reserve) throw new DataError(`${path}.releases`, `releases ${released} agents, the reserve holds ${read.reserve}`)
  for (const [index, phase] of read.phases.entries()) {
    const before = read.phases[index - 1]
    if (phase.to <= phase.from || (before !== undefined && before.to !== phase.from)) throw new DataError(`${path}.phases[${index}]`, 'phases follow each other without a gap')
  }
  if (read.phases[read.phases.length - 1]?.to !== read.seconds) throw new DataError(`${path}.phases`, 'the last phase ends with the measure')
  return read
}

export function parseStressPlan(json: unknown, caseId: StressCaseId = 'longo'): StressPlan {
  const record = readStrict(['note', 'seed', 'vehicles', 'cases'])(json, '$')
  const cases = readStrict(STRESS_CASES)(record.cases, '$.cases')
  return {
    id: caseId,
    seed: readField(record, '$', 'seed', readPositiveInteger),
    vehicles: readField(record, '$', 'vehicles', readList(readProp)),
    ...readField(cases, '$.cases', caseId, readStressCase),
  }
}

export type StressOptions = Pick<DistrictOptions, 'start' | 'hordeZones' | 'extraProps' | 'standPoles' | 'zombies' | 'hordeReserve'>

/** What the stress scene changes in the district's options: the body's spot and look, the horde, the extra vehicles, and every pole standing in the world (a shot reaches only a standing pole). */
export function stressOptionsOf(plan: StressPlan): StressOptions {
  if (plan.battle) return battleOptionsOf(BATTLE_PLAN)
  const from = { x: plan.spot.x, z: plan.spot.z }
  return { start: { ...from, yaw: yawToward(from, { x: plan.spot.lookAt[0], z: plan.spot.lookAt[1] }) }, zombies: plan.zombies, hordeReserve: plan.reserve, hordeZones: plan.hordeZones, extraProps: plan.vehicles, standPoles: true }
}

/** The groups a frame's time is told in; a system id no rule names counts as `outros`. */
export const STRESS_SYSTEMS = ['desenho', 'fisica', 'destruicao', 'mundo', 'hordaIA', 'hordaDesenho', 'jogador', 'casasClima', 'ruaRedes', 'tiros', 'outros'] as const
export type StressSystem = (typeof STRESS_SYSTEMS)[number]
const SYSTEM_RULES: ReadonlyArray<readonly [RegExp, StressSystem]> = [
  [/^(render\..*|room\.(render|lights|lights-check|pose-present))$/, 'desenho'],
  [/^room\.simulate-(frame|end)$/, 'mundo'],
  [/^room\.(simulate|pose-restore|pose-restore-input|pose-restore-late)$/, 'fisica'],
  [/^room\.(structural-.*|blast-pacing-.*)$/, 'destruicao'],
  [/^district\.horde$/, 'hordaIA'],
  [/^district\.horde-draw$/, 'hordaDesenho'],
  [/^district\.(player|player-pose|hud)$/, 'jogador'],
  [/^district\.(houses-weather|house-lights)$/, 'casasClima'],
  [/^(district\.streets|kit\.powerNetworks|street\..*)$/, 'ruaRedes'],
  [/^stress\.actions$/, 'tiros'],
]
const groupOf = (id: string): StressSystem => SYSTEM_RULES.find(([rule]) => rule.test(id))?.[1] ?? 'outros'

/** One frame of the measure: the wall time from this frame's start to the next one's (what the player sees), each group's time, the queues' and the counts after its drawing. */
export type StressFrame = {
  readonly frame: number
  /** Seconds of simulation since the measure started. */
  readonly t: number
  readonly ms: number
  readonly systems: Readonly<Record<StressSystem, number>>
  /** Time of each deferred queue in this frame (`queue:<id>`, the change of its `spentMs`). */
  readonly queues: Readonly<Record<string, number>>
  /** The budget's mode in this frame (`stats.budget.mode`): the ruler counts only the game's own, `deadline`. */
  readonly mode: string
  readonly substeps: number
  readonly droppedSeconds: number
  readonly calls: number
  readonly triangles: number
  readonly particles: number
  readonly pieces: number
  readonly fragments: number
  readonly decals: number
  readonly bodies: number
  readonly activeBodies: number
  readonly zombies: number
  readonly alive: boolean
  /** Where the body is (the script walks it). */
  readonly px: number
  readonly pz: number
  /** The actions that began in this frame. */
  readonly actions: readonly string[]
}

export type StressResult = {
  readonly frames: readonly StressFrame[]
  /** Each scheduler system's time over the whole measure, ms, and its worst frame. */
  readonly systemTotals: Readonly<Record<string, { readonly ms: number; readonly worst: number; readonly group: StressSystem }>>
  /** Frames over 100 ms: their mark in the page's timeline (`performance.mark`), what the trace is cut by. */
  readonly longMarks: readonly string[]
  readonly pending: readonly string[]
  /** Times the body died and the script stood it up again where it fell (the measure goes on with the same camera). */
  readonly revives: number
}

export type StressRun = {
  /** Seconds of simulation since the start. */
  readonly time: number
  readonly done: boolean
  result(): StressResult
  dispose(): void
}

/** A frame over this is marked in the page's timeline, for the trace the ruler keeps. */
export const LONG_FRAME_MS = 100
/** The mode the game's frame budget runs in; a frame in any other one makes the round invalid (the ruler reads `StressFrame.mode`). */
export const GAME_BUDGET_MODE = 'deadline'
const EYE_HEIGHT = 1.55
const BETWEEN_PULLS_SECONDS = 0.4
const RESERVE_ROUNDS = 300
/** The most frames per second of simulation the log holds room for (the log is allocated once, before the measure; a frame past it is counted, not kept). */
const LOG_FRAMES_PER_SECOND = 240
const LOG_SLACK_FRAMES = 600
/** Scheduler system ids the probe tells apart (the page has ~40; the ones past this share the last slot). */
const MAX_SLOTS = 256
const MAX_DEPTH = 64
/** The counts of a frame, in the order the log writes them. */
const COUNT_FIELDS = ['substeps', 'droppedSeconds', 'calls', 'triangles', 'particles', 'pieces', 'fragments', 'decals', 'bodies', 'activeBodies', 'zombies', 'px', 'pz'] as const

const unit = (vector: Vec3): Vec3 => {
  const length = Math.hypot(vector[0], vector[1], vector[2]) || 1
  return [vector[0] / length, vector[1] / length, vector[2] / length]
}

type Gauges = { stats?: () => { fragments?: number; particles?: number; pieces?: number; decals?: number } }
type Bodies = { world?: { bodyCount?: number; activeCount?: number } }

/** What the script acts on: the page's body, horde and explosives in the game, anything that writes the calls down in a test. */
export type StressHost = {
  handOf(): Vec3
  pointOf(to: readonly [number, number], height: number): Vec3
  /** The live agent of the horde nearest the body, or null when none is left. */
  nearestAgent(): PlanPoint | null
  shoot(origin: Vec3, direction: Vec3, energy: number, caliber: number): void
  /** Holds what the move names (`turn` is the driver's own). */
  move(move: StressMove): void
  /** Turns the view by `radians`. */
  turn(radians: number): void
  release(zone: string, count: number): void
  blast(action: StressBlast & { readonly at: number; readonly label: string }): void
  isAlive(): boolean
  /** The body died: stand it up where it fell. */
  revive(): void
}

export type StressDriver = {
  /** Seconds of simulation since the start. */
  readonly time: number
  readonly done: boolean
  readonly revives: number
  /** One fixed step: the moves, releases and actions due, the guns held. */
  step(dt: number): void
}

/**
 * The script of a case, by the step: at its second of simulation each move holds the body's walk and view, each release brings the reserve in, each action begins (`onBegin` gets its index in the plan)
 * and each gun fires through the SDK. It reads no clock and no random number besides the plan's seed (the arsenal's), so the same plan and seed give the same calls (`tests/stress.test.ts`).
 */
export function createStressDriver(plan: StressPlan, host: StressHost, arsenal: Arsenal, onBegin: (action: number) => void): StressDriver {
  const firing: Array<{ readonly action: StressAction & StressFire; readonly gun: WeaponState; pulls: number; held: number; wait: number }> = []
  const started = new Set<StressAction>()
  const moves = [...plan.moves]
  const releases = [...plan.releases]
  let time = 0
  let isDone = false
  let turn = 0
  let revives = 0

  const aimAt = (target: PlanPoint, height: number): { origin: Vec3; direction: Vec3 } => {
    const origin = host.handOf()
    const to = host.pointOf(target, height)
    return { origin, direction: unit([to[0] - origin[0], to[1] - origin[1], to[2] - origin[2]]) }
  }

  function begin(action: StressAction, index: number): void {
    onBegin(index)
    if (action.kind === 'fire') {
      firing.push({ action, gun: arsenal.create(action.weapon, { reserve: RESERVE_ROUNDS }), pulls: 0, held: 0, wait: 0 })
      return
    }
    host.blast(action)
  }

  function fire(entry: (typeof firing)[number], dt: number): boolean {
    const { action, gun } = entry
    const target = action.target === 'horda' ? host.nearestAgent() : action.target
    if (!target) return false
    const { origin, direction } = aimAt(target, action.height)
    let isHeld = false
    if (action.seconds !== undefined) {
      isHeld = entry.held > 0
      entry.held += dt
    } else if ((entry.wait -= dt) > 0) {
      gun.update(dt)
      return true
    } else {
      gun.release()
      entry.wait = BETWEEN_PULLS_SECONDS
      entry.pulls++
    }
    const result = gun.trigger(origin, direction, dt, isHeld)
    for (const shot of result.shots) host.shoot(shot.origin, shot.direction, shot.energy, shot.caliber)
    gun.update(dt)
    return action.seconds !== undefined ? entry.held < action.seconds : entry.pulls < (action.rounds ?? 0)
  }

  return {
    get time() {
      return time
    },
    get done() {
      return isDone
    },
    get revives() {
      return revives
    },
    step(dt) {
      if (isDone) return
      time += dt
      while (moves[0] && moves[0].at <= time) {
        const move = moves.shift() as StressMove
        if (move.turn !== undefined) turn = move.turn
        host.move(move)
      }
      host.turn(turn * dt)
      while (releases[0] && releases[0].at <= time) {
        const release = releases.shift()
        if (release) host.release(release.zone, release.count)
      }
      if (!host.isAlive()) {
        host.revive()
        revives++
      }
      for (const [index, action] of plan.actions.entries()) {
        if (started.has(action) || action.at > time) continue
        started.add(action)
        begin(action, index)
      }
      for (let at = firing.length - 1; at >= 0; at--) if (!fire(firing[at] as (typeof firing)[number], dt)) firing.splice(at, 1)
      if (time >= plan.seconds) isDone = true
    },
  }
}

/**
 * Runs the stress scene's measure on the live page loop (the game's own frames, rAF-paced, the frame budget in its deadline mode). The script (`createStressDriver`) holds the body's walk, view and camera
 * (`rig.held`, `rig.view`, `rig.setMode`: what the keys and the mouse hold in a game), brings the horde's reserve in (`horde.release`) and fires through the SDK (the arsenal's weapon into the destruction world,
 * `createExplosives` for the charges and the grenades). A body that dies is stood up where it fell (`backToStart` and back to its spot), so the camera stays the script's. Every frame is written down with the
 * time of each scheduler system (`scheduler.systemProbe`, exclusive: a system's time does not hold another's) and the budget's mode, into arrays allocated before the measure: the probe allocates nothing per
 * frame of its own (the SDK's `stats()` and the renderer's gauges still return their objects), and the frame objects are made once, by `result()`.
 */
export function startStress(district: District, plan: StressPlan): StressRun {
  const { world, player: rig, horde } = district
  const { scheduler } = world.frame
  const arsenal = createArsenal({ seed: plan.seed, locale: 'pt-BR' })
  const handOf = (): Vec3 => [rig.player.state.x, rig.player.state.y + EYE_HEIGHT, rig.player.state.z]
  const pointOf = (to: readonly [number, number], height: number): Vec3 => [to[0], world.ground.at(to[0], to[1]) + height, to[1]]
  const explosives = createExplosives({ district, arsenal, handOf, pointOf })
  const longMarks: string[] = []
  const pending: string[] = []

  // the log: one row per frame, in arrays made now
  const capacity = Math.ceil(plan.seconds * LOG_FRAMES_PER_SECOND) + LOG_SLACK_FRAMES
  const groups = STRESS_SYSTEMS.length
  const clock = new Float64Array(capacity * 2) // t, ms
  const counts = new Float64Array(capacity * COUNT_FIELDS.length)
  const spentBy = new Float64Array(capacity * groups)
  const aliveAt = new Uint8Array(capacity)
  const modeAt = new Uint8Array(capacity)
  const modes: string[] = []
  const queueColumns = new Map<string, Float64Array>()
  const beganFrame = new Int32Array(plan.actions.length)
  const beganAction = new Int32Array(plan.actions.length)
  let began = 0
  let rows = 0
  let lost = 0

  // exclusive time per system id: a system never runs inside another, but the probe is a stack all the same
  const slotOf = new Map<string, number>()
  const slotIds: string[] = []
  const slotGroup = new Int32Array(MAX_SLOTS)
  const slotMs = new Float64Array(MAX_SLOTS)
  const slotTotal = new Float64Array(MAX_SLOTS)
  const slotWorst = new Float64Array(MAX_SLOTS)
  const openSlot = new Int32Array(MAX_DEPTH)
  const openAt = new Float64Array(MAX_DEPTH)
  let depth = 0
  const nowGroups = new Float64Array(groups)
  const slotFor = (id: string): number => {
    const known = slotOf.get(id)
    if (known !== undefined) return known
    const slot = Math.min(slotIds.length, MAX_SLOTS - 1)
    if (slot === slotIds.length) {
      slotIds.push(id)
      slotGroup[slot] = STRESS_SYSTEMS.indexOf(groupOf(id))
    }
    slotOf.set(id, slot)
    return slot
  }
  const probe: NonNullable<typeof scheduler.systemProbe> = {
    enter(id) {
      if (depth >= MAX_DEPTH) return
      openSlot[depth] = slotFor(id)
      openAt[depth] = performance.now()
      depth++
    },
    leave(id) {
      if (depth === 0 || openSlot[depth - 1] !== slotFor(id)) return
      depth--
      const spent = performance.now() - (openAt[depth] ?? 0)
      const slot = openSlot[depth] ?? 0
      slotMs[slot] = (slotMs[slot] ?? 0) + spent
      if (depth > 0) openAt[depth - 1] = (openAt[depth - 1] ?? 0) + spent
    },
  }
  const previousProbe = scheduler.systemProbe
  scheduler.systemProbe = probe

  const rigHost: StressHost = {
    handOf,
    pointOf,
    nearestAgent() {
      const { store } = horde.crowd
      const { x, z } = rig.player.state
      let best: PlanPoint | null = null
      let bestDistance = Infinity
      for (let agent = 0; agent < store.n; agent++) {
        if ((store.hp[agent] ?? 0) <= 0) continue
        const distance = Math.hypot((store.x[agent] ?? 0) - x, (store.z[agent] ?? 0) - z)
        if (distance < bestDistance) {
          bestDistance = distance
          best = [store.x[agent] ?? 0, store.z[agent] ?? 0]
        }
      }
      return best
    },
    shoot: (origin, direction, energy, caliber) => world.destruction.world.shoot(origin, direction, energy, caliber, 'player'),
    move(move) {
      const { held, view, player } = rig
      if (move.place) {
        player.state.x = move.place[0]
        player.state.z = move.place[1]
        rig.snap()
      }
      if (move.forward !== undefined) held.forward = move.forward
      if (move.right !== undefined) held.right = move.right
      if (move.run !== undefined) held.run = move.run
      if (move.yaw !== undefined) view.yaw = move.yaw
      if (move.lookAt) view.yaw = yawToward({ x: player.state.x, z: player.state.z }, { x: move.lookAt[0], z: move.lookAt[1] })
      if (move.mode) rig.setMode(move.mode)
    },
    turn: (radians) => void (rig.view.yaw += radians),
    release: (zone, count) => horde.release(zone, count),
    blast(action) {
      const event = { at: action.at, explosive: action.explosive, to: action.target }
      if (action.kind === 'detonate') explosives.place({ ...event, kind: 'detonate' }, rows)
      else explosives.throwFrom({ ...event, kind: 'throw' }, rows)
    },
    isAlive: () => rig.player.state.alive,
    revive() {
      const { x, z } = rig.player.state
      const { yaw, pitch } = rig.view
      const held = { ...rig.held }
      rig.backToStart()
      rig.player.state.x = x
      rig.player.state.z = z
      rig.snap()
      rig.view.yaw = yaw
      rig.view.pitch = pitch
      Object.assign(rig.held, held)
    },
  }
  const driver = createStressDriver(plan, rigHost, arsenal, (action) => {
    if (began < beganFrame.length) {
      beganFrame[began] = rows
      beganAction[began] = action
      began++
    }
  })
  const stopActions = world.frame.add((context) => driver.step(context.dt), { phase: 'fixedSimulate', order: 400, id: 'stress.actions' })

  // each queue's time this frame: the change of its `spentMs`, written in the queue's column at `row` (a negative row only reads, to start the counting)
  const queueSpent = new Map<string, number>()
  const readQueues = (queues: ReturnType<typeof scheduler.stats>['budget']['queues'], row: number): void => {
    for (let at = 0; at < queues.length; at++) {
      const queue = queues[at]
      if (!queue) continue
      const was = queueSpent.get(queue.id)
      queueSpent.set(queue.id, queue.spentMs)
      if (row < 0 || was === undefined || queue.spentMs <= was) continue
      let column = queueColumns.get(queue.id)
      if (!column) queueColumns.set(queue.id, (column = new Float64Array(capacity)))
      column[row] = queue.spentMs - was
    }
  }
  readQueues(scheduler.stats().budget.queues, -1)
  const gauges = world.destruction.renderer as unknown as Gauges
  const loop = world.physics.loop as unknown as Bodies | null
  let frameStart = performance.now()
  let lastDropped = scheduler.stats().droppedSeconds

  // the frame's edge: the next frame's input phase, before every other system; the previous frame's drawing is done by then
  const stopFrames = world.frame.add(
    () => {
      const now = performance.now()
      const ms = now - frameStart
      frameStart = now
      nowGroups.fill(0)
      for (let slot = 0; slot < slotIds.length; slot++) {
        const spent = slotMs[slot] ?? 0
        if (spent === 0) continue
        slotMs[slot] = 0
        const group = slotGroup[slot] ?? 0
        nowGroups[group] = (nowGroups[group] ?? 0) + spent
        slotTotal[slot] = (slotTotal[slot] ?? 0) + spent
        if (spent > (slotWorst[slot] ?? 0)) slotWorst[slot] = spent
      }
      const stats = scheduler.stats()
      if (rows === 0 && driver.time === 0) {
        readQueues(stats.budget.queues, -1)
      } else if (rows < capacity) {
        const row = rows++
        const counted = gauges.stats?.() ?? {}
        const info = world.view.gl.info.render
        clock[row * 2] = driver.time
        clock[row * 2 + 1] = ms
        const base = row * COUNT_FIELDS.length
        counts[base] = stats.substepsLastFrame
        counts[base + 1] = stats.droppedSeconds - lastDropped
        counts[base + 2] = info.calls
        counts[base + 3] = info.triangles
        counts[base + 4] = counted.particles ?? 0
        counts[base + 5] = counted.pieces ?? 0
        counts[base + 6] = counted.fragments ?? 0
        counts[base + 7] = counted.decals ?? 0
        counts[base + 8] = loop?.world?.bodyCount ?? 0
        counts[base + 9] = loop?.world?.activeCount ?? 0
        counts[base + 10] = horde.crowd.store.n
        counts[base + 11] = rig.player.state.x
        counts[base + 12] = rig.player.state.z
        for (let group = 0; group < groups; group++) spentBy[row * groups + group] = nowGroups[group] ?? 0
        aliveAt[row] = rig.player.state.alive ? 1 : 0
        const mode = stats.budget.mode
        let modeId = modes.indexOf(mode)
        if (modeId < 0) modeId = modes.push(mode) - 1
        modeAt[row] = modeId
        readQueues(stats.budget.queues, row)
        if (ms > LONG_FRAME_MS) {
          const mark = `stress-long:${row}:${ms.toFixed(1)}`
          performance.mark(mark)
          longMarks.push(mark)
        }
      } else {
        lost++
        readQueues(stats.budget.queues, -1)
      }
      lastDropped = stats.droppedSeconds
    },
    { phase: 'input', order: -2_000_000, id: 'stress.frame' },
  )

  const stop = (): void => {
    stopActions()
    stopFrames()
    if (scheduler.systemProbe === probe) scheduler.systemProbe = previousProbe
  }
  return {
    get time() {
      return driver.time
    },
    get done() {
      return driver.done
    },
    result() {
      if (driver.done) stop()
      const frames: StressFrame[] = []
      let nextBegan = 0
      for (let row = 0; row < rows; row++) {
        const systems = Object.fromEntries(STRESS_SYSTEMS.map((group, at) => [group, spentBy[row * groups + at] ?? 0])) as Record<StressSystem, number>
        const queues: Record<string, number> = {}
        for (const [id, column] of queueColumns) if ((column[row] ?? 0) > 0) queues[`queue:${id}`] = column[row] ?? 0
        const actions: string[] = []
        while (nextBegan < began && (beganFrame[nextBegan] ?? 0) <= row) actions.push(plan.actions[beganAction[nextBegan] ?? 0]?.label ?? '')
        const field = (at: number): number => counts[row * COUNT_FIELDS.length + at] ?? 0
        frames.push({
          frame: row,
          t: clock[row * 2] ?? 0,
          ms: clock[row * 2 + 1] ?? 0,
          mode: modes[modeAt[row] ?? 0] ?? '',
          systems,
          queues,
          substeps: field(0),
          droppedSeconds: field(1),
          calls: field(2),
          triangles: field(3),
          particles: field(4),
          pieces: field(5),
          fragments: field(6),
          decals: field(7),
          bodies: field(8),
          activeBodies: field(9),
          zombies: field(10),
          alive: aliveAt[row] === 1,
          px: field(11),
          pz: field(12),
          actions,
        })
        nextBegan += actions.length
      }
      const systemTotals = Object.fromEntries(slotIds.map((id, slot) => [id, { ms: slotTotal[slot] ?? 0, worst: slotWorst[slot] ?? 0, group: STRESS_SYSTEMS[slotGroup[slot] ?? 0] ?? 'outros' }]))
      if (explosives.open() > 0) pending.push(`${explosives.open()} explosive(s) still flying or waiting when the measure ended`)
      if (lost > 0) pending.push(`${lost} frame(s) past the log's room (${capacity}) were not written down`)
      return { frames, systemTotals, longMarks, pending, revives: driver.revives }
    },
    dispose() {
      stop()
      explosives.dispose()
    },
  }
}
