import type { Vec3 } from '@adatechnology/game-destruction'
import { createArsenal } from '@adatechnology/game-weapons'
import type { WeaponState } from '@adatechnology/game-weapons'
import type { PlanPoint } from '@adatechnology/game-urban'

import type { District, DistrictOptions } from '../game/options'
import { DataError, readField, readList, readNumber, readOneOf, readOptional, readPoint, readPositive, readPositiveInteger, readRecord, readString, readStrict } from '../game/read'
import { readProp } from '../game/site'
import type { Prop } from '../game/site'
import { createExplosives } from './explosives'
import { yawToward } from './scenario'

/** A gun fired at a point: `rounds` pulls of a semi weapon, or the trigger held `seconds` (an automatic one at its own rate). */
export type StressFire = { readonly kind: 'fire'; readonly weapon: string; readonly height: number; readonly rounds?: number; readonly seconds?: number }
/** An explosive of the arsenal set off at the point (`detonate`, its remote trigger) or thrown at it from the hand (`throw`, its own fuse). */
export type StressBlast = { readonly kind: 'detonate' | 'throw'; readonly explosive: string }
export type StressAction = (StressFire | StressBlast) & {
  /** Seconds of simulation after the measure starts. */
  readonly at: number
  readonly label: string
  readonly target: PlanPoint
  /** Seconds after `at` when the print of this action is taken (the print pass only). */
  readonly shot: number
}

/** The stress scene (`?cena=estresse`, data/recorte-1.stress.json): where the body stands still, the zones the horde fills, the extra vehicles, how long the measure runs and what it fires. */
export type StressPlan = {
  readonly seed: number
  readonly spot: { readonly x: number; readonly z: number; readonly lookAt: PlanPoint }
  readonly hordeZones: readonly string[]
  readonly vehicles: readonly Prop[]
  /** Real seconds the page runs before the measure starts (the warm-up, the first shaders, the horde spreading). */
  readonly settleSeconds: number
  /** Seconds of simulation the measure lasts. */
  readonly seconds: number
  readonly actions: readonly StressAction[]
}

const ACTION_KINDS: ReadonlyArray<StressAction['kind']> = ['fire', 'detonate', 'throw']

const readAction = (value: unknown, path: string): StressAction => {
  const kind = readField(readRecord(value, path), path, 'kind', readOneOf(ACTION_KINDS))
  const common = ['at', 'label', 'kind', 'target', 'shot']
  const record = readStrict(kind === 'fire' ? [...common, 'weapon', 'height', 'rounds', 'seconds'] : [...common, 'explosive'])(value, path)
  const base = { at: readField(record, path, 'at', readNumber), label: readField(record, path, 'label', readString), target: readField(record, path, 'target', readPoint), shot: readField(record, path, 'shot', readNumber) }
  if (kind !== 'fire') return { ...base, kind, explosive: readField(record, path, 'explosive', readString) }
  const rounds = readOptional(record, path, 'rounds', readPositiveInteger)
  const seconds = readOptional(record, path, 'seconds', readPositive)
  if ((rounds === undefined) === (seconds === undefined)) throw new DataError(path, 'a fire action takes either `rounds` (semi) or `seconds` (held)')
  return { ...base, kind, weapon: readField(record, path, 'weapon', readString), height: readField(record, path, 'height', readPositive), ...(rounds === undefined ? {} : { rounds }), ...(seconds === undefined ? {} : { seconds }) }
}

export function parseStressPlan(json: unknown): StressPlan {
  const record = readStrict(['note', 'seed', 'spot', 'hordeZones', 'vehicles', 'settleSeconds', 'seconds', 'actions'])(json, '$')
  const spot = readStrict(['x', 'z', 'lookAt'])(record.spot, '$.spot')
  return {
    seed: readField(record, '$', 'seed', readPositiveInteger),
    spot: { x: readField(spot, '$.spot', 'x', readNumber), z: readField(spot, '$.spot', 'z', readNumber), lookAt: readField(spot, '$.spot', 'lookAt', readPoint) },
    hordeZones: readField(record, '$', 'hordeZones', readList(readString, 1)),
    vehicles: readField(record, '$', 'vehicles', readList(readProp)),
    settleSeconds: readField(record, '$', 'settleSeconds', readPositive),
    seconds: readField(record, '$', 'seconds', readPositive),
    actions: readField(record, '$', 'actions', readList(readAction, 1)),
  }
}

export type StressOptions = Pick<DistrictOptions, 'start' | 'hordeZones' | 'extraProps' | 'standPoles'>

/** What the stress scene changes in the district's options: the body's spot and look, the horde's zones, the extra vehicles, and every pole standing in the world (a shot reaches only a standing pole). */
export function stressOptionsOf(plan: StressPlan): StressOptions {
  const from = { x: plan.spot.x, z: plan.spot.z }
  return { start: { ...from, yaw: yawToward(from, { x: plan.spot.lookAt[0], z: plan.spot.lookAt[1] }) }, hordeZones: plan.hordeZones, extraProps: plan.vehicles, standPoles: true }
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
const EYE_HEIGHT = 1.55
const BETWEEN_PULLS_SECONDS = 0.4
const RESERVE_ROUNDS = 300

const unit = (vector: Vec3): Vec3 => {
  const length = Math.hypot(vector[0], vector[1], vector[2]) || 1
  return [vector[0] / length, vector[1] / length, vector[2] / length]
}

type Gauges = { stats?: () => { fragments?: number; particles?: number; pieces?: number; decals?: number } }
type Bodies = { world?: { bodyCount?: number; activeCount?: number } }

/**
 * Runs the stress scene's measure on the live page loop (the game's own frames, rAF-paced, the frame budget in its deadline mode): the body stands still at the plan's spot, the actions fire at their
 * second of simulation through the SDK (the arsenal's weapon into the destruction world, `createExplosives` for the charges and the grenade), and every frame is written down with the time of each
 * scheduler system (`scheduler.systemProbe`, exclusive: a system's time does not hold another's). Nothing here changes what the world does but the shots and blasts it fires.
 */
export function startStress(district: District, plan: StressPlan): StressRun {
  const { world, player: rig, horde } = district
  const { scheduler } = world.frame
  const arsenal = createArsenal({ seed: plan.seed, locale: 'pt-BR' })
  const handOf = (): Vec3 => [rig.player.state.x, rig.player.state.y + EYE_HEIGHT, rig.player.state.z]
  const pointOf = (to: readonly [number, number], height: number): Vec3 => [to[0], world.ground.at(to[0], to[1]) + height, to[1]]
  const explosives = createExplosives({ district, arsenal, handOf, pointOf })
  const frames: StressFrame[] = []
  const longMarks: string[] = []
  const totals = new Map<string, { ms: number; worst: number }>()
  const pending: string[] = []
  const firing: Array<{ readonly action: StressAction & StressFire; readonly gun: WeaponState; pulls: number; held: number; wait: number }> = []
  let started = new Set<StressAction>()
  let time = 0
  let isDone = false
  let begunNow: string[] = []

  // exclusive time per system id: a system never runs inside another, but the probe is a stack all the same
  const open: Array<{ id: string; at: number }> = []
  let frameTimes = new Map<string, number>()
  const probe: NonNullable<typeof scheduler.systemProbe> = {
    enter(id) {
      open.push({ id, at: performance.now() })
    },
    leave(id) {
      const entry = open.pop()
      if (!entry || entry.id !== id) return
      const spent = performance.now() - entry.at
      frameTimes.set(id, (frameTimes.get(id) ?? 0) + spent)
      const outer = open[open.length - 1]
      if (outer) outer.at += spent
    },
  }
  const previousProbe = scheduler.systemProbe
  scheduler.systemProbe = probe

  const aimAt = (target: PlanPoint, height: number): { origin: Vec3; direction: Vec3 } => {
    const origin = handOf()
    const to = pointOf(target, height)
    return { origin, direction: unit([to[0] - origin[0], to[1] - origin[1], to[2] - origin[2]]) }
  }

  function begin(action: StressAction): void {
    begunNow.push(action.label)
    if (action.kind === 'fire') {
      firing.push({ action, gun: arsenal.create(action.weapon, { reserve: RESERVE_ROUNDS }), pulls: 0, held: 0, wait: 0 })
      return
    }
    const event = { at: action.at, explosive: action.explosive, to: action.target }
    if (action.kind === 'detonate') explosives.place({ ...event, kind: 'detonate' }, frames.length)
    else explosives.throwFrom({ ...event, kind: 'throw' }, frames.length)
  }

  function fire(entry: (typeof firing)[number], dt: number): boolean {
    const { action, gun } = entry
    const { origin, direction } = aimAt(action.target, action.height)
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
    for (const shot of result.shots) world.destruction.world.shoot(shot.origin, shot.direction, shot.energy, shot.caliber, 'player')
    gun.update(dt)
    return action.seconds !== undefined ? entry.held < action.seconds : entry.pulls < (action.rounds ?? 0)
  }

  const stopActions = world.frame.add(
    (context) => {
      if (isDone) return
      time += context.dt
      for (const action of plan.actions) {
        if (started.has(action) || action.at > time) continue
        started.add(action)
        begin(action)
      }
      for (const entry of [...firing]) if (!fire(entry, context.dt)) firing.splice(firing.indexOf(entry), 1)
      if (time >= plan.seconds) isDone = true
    },
    { phase: 'fixedSimulate', order: 400, id: 'stress.actions' },
  )

  const queueSpent = new Map<string, number>()
  const readQueues = (): Record<string, number> => {
    const spent: Record<string, number> = {}
    for (const queue of scheduler.stats().budget.queues) {
      const was = queueSpent.get(queue.id)
      queueSpent.set(queue.id, queue.spentMs)
      if (was !== undefined && queue.spentMs > was) spent[`queue:${queue.id}`] = queue.spentMs - was
    }
    return spent
  }
  readQueues()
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
      const systems = Object.fromEntries(STRESS_SYSTEMS.map((group) => [group, 0])) as Record<StressSystem, number>
      for (const [id, spent] of frameTimes) {
        systems[groupOf(id)] += spent
        const total = totals.get(id) ?? { ms: 0, worst: 0 }
        total.ms += spent
        total.worst = Math.max(total.worst, spent)
        totals.set(id, total)
      }
      frameTimes = new Map()
      const stats = scheduler.stats()
      const counts = gauges.stats?.() ?? {}
      const info = world.view.gl.info.render
      if (frames.length > 0 || time > 0) {
        frames.push({
          frame: frames.length,
          t: time,
          ms,
          systems,
          queues: readQueues(),
          substeps: stats.substepsLastFrame,
          droppedSeconds: stats.droppedSeconds - lastDropped,
          calls: info.calls,
          triangles: info.triangles,
          particles: counts.particles ?? 0,
          pieces: counts.pieces ?? 0,
          fragments: counts.fragments ?? 0,
          decals: counts.decals ?? 0,
          bodies: loop?.world?.bodyCount ?? 0,
          activeBodies: loop?.world?.activeCount ?? 0,
          zombies: horde.crowd.store.n,
          alive: rig.player.state.alive,
          actions: begunNow,
        })
        if (ms > LONG_FRAME_MS) {
          const mark = `stress-long:${frames.length - 1}:${ms.toFixed(1)}`
          performance.mark(mark)
          longMarks.push(mark)
        }
      } else readQueues()
      begunNow = []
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
      return time
    },
    get done() {
      return isDone
    },
    result() {
      if (isDone) stop()
      const systemTotals = Object.fromEntries([...totals].map(([id, total]) => [id, { ...total, group: groupOf(id) }]))
      if (explosives.open() > 0) pending.push(`${explosives.open()} explosive(s) still flying or waiting when the measure ended`)
      return { frames, systemTotals, longMarks, pending }
    },
    dispose() {
      stop()
      explosives.dispose()
      started = new Set()
    },
  }
}
