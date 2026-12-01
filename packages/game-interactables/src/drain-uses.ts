/**
 * The uses of a basin with a trap (a toilet), for `createUses`: relieving oneself in it, with the body standing or seated by its sex and the lid and seat ring
 * set for it, what the body leaves landing in the water as it ends; the flush that pours the cistern into the bowl and primes the siphon; the plunger worked in
 * a clogged trap. The water and what is in it run in the world's drain (`World.drain`); the times run here, the same for every host: what goes over the rim is
 * gathered before the host spills it (`spill`, a puddle), and what the trap swallows goes down over its seconds (`swallow`, with its progress). The host shows
 * the water's litres (`setBasin`) and lends the loose things in the bowl (`looseInside`); a host without one of these refuses the uses (`hostBlocked`).
 */
import { PLUNGE_STROKE_SECONDS } from '@adatechnology/game-contracts'
import type { ControlBodyAction, ItemControlResult, ItemControlsHost } from '@adatechnology/game-contracts'

import { CLOGGED, PLUNGER_WATER } from './basin-drain'
import type { BasinContentInput, BasinDrain, BasinDrainState } from './basin-drain'
import type { BasinSpec, ObjectSpec, RelieveUseSpec, UseSpec, Vec3, World } from './types'

export type PlungeUseSpec = Extract<UseSpec, { do: 'plunge' }>

export type Soil = 'clean' | 'urine' | 'feces'

export interface DrainUses {
  /** Whether the basin has a trap these uses run. */
  has(basin: string): boolean
  /** The first of what these uses need of the host that it lacks (`setBasin`, `spill`, `looseInside`, `swallow`), or null when it has them all. */
  hostBlocked(host: ItemControlsHost): string | null
  /** What the body does to relieve itself (standing by its sex, or seated); null when the host lends no body. */
  relieveBody(use: RelieveUseSpec, host: ItemControlsHost): ControlBodyAction | null
  /** The use runs, the body already in its pose: the lid and the ring set, and what the body leaves on its way to the water. */
  relieve(use: RelieveUseSpec, host: ItemControlsHost, body: ControlBodyAction): ItemControlResult
  /** Why the plunger cannot be worked now, or null when it can. */
  plungeBlocked(use: PlungeUseSpec, host: ItemControlsHost): string | null
  plungeBody(use: PlungeUseSpec): ControlBodyAction
  plunge(use: PlungeUseSpec, body: ControlBodyAction): ItemControlResult
  /** A fixture ran (a flush): its basin takes the cistern's water. False when no trap of these uses takes it. */
  flushed(fixture: string, host: ItemControlsHost | null): boolean
  update(dt: number, host: ItemControlsHost | null): void
  /** The object leaves the world: what was going down the trap is gone at once. */
  dispose(host: ItemControlsHost | null): void
  /** What the body left in the basin and is still in the water. */
  soil(basin: string): Soil
  state(): Readonly<Record<string, BasinDrainState>>
}

export interface DrainUsesOptions {
  readonly spec: ObjectSpec
  /** The world that keeps the basins' water (`World.drain`), so a save keeps it, and the object's id there. */
  readonly world: World
  readonly objectId: string
  readonly t: (key: string, vars?: Record<string, string | number>) => string
}

/** Seconds a body takes to relieve itself when the use does not say. */
const RELIEVE_SECONDS = 8
/** Of the use's seconds, when what the body leaves lands in the water. */
const LANDS_AT = 0.7
/** Litres a flush pours when its fixture does not say (a 6-litre Brazilian cistern). */
const FLUSH_LITRES = 6
/** Seconds a loose thing takes down the trap before it leaves the world. */
const SWALLOW_SECONDS = 0.5
/** Seconds what goes over the rim is gathered before the host spills it (one stain grows, not one per step). */
const SPILL_GATHER_SECONDS = 0.25
/** What a body leaves: the litres of a pee, the lump of a poo and the paper wiped with after it (kg and width, height, depth in metres). */
const URINE: BasinContentInput = { kind: 'urine', kg: 0.3, litres: 0.3, size: [0.02, 0.02, 0.02] }
const FECES: BasinContentInput = { kind: 'feces', kg: 0.2, size: [0.12, 0.035, 0.035] }
const PAPER: BasinContentInput = { kind: 'paper', kg: 0.008, size: [0.06, 0.03, 0.03] }
const PEE: readonly BasinContentInput[] = [URINE]
const POO: readonly BasinContentInput[] = [FECES, PAPER, PAPER]
/** What these uses need of the host, besides a body. */
const HOST_NEEDS = ['setBasin', 'spill', 'looseInside', 'swallow'] as const

interface Basin {
  readonly spec: BasinSpec
  readonly drain: BasinDrain
  readonly centre: Vec3
  /** The front of the rim (+z, where a body stands), where the water that rises over it falls. */
  readonly frontRim: Vec3
  clogged: boolean
  overflowing: boolean
  /** Litres gone over the rim not yet spilled, and for how long they have been gathered. */
  spill: number
  spillTime: number
}

interface Pending {
  readonly basin: string
  readonly lands: readonly BasinContentInput[]
  left: number
}

interface Plunging {
  readonly basin: string
  left: number
  stroke: number
}

interface Swallowing {
  readonly id: string
  readonly point: Vec3
  time: number
}

export function createDrainUses(options: DrainUsesOptions): DrainUses {
  const { spec, t, world, objectId } = options
  const basins = new Map<string, Basin>()
  for (const b of spec.basins ?? []) {
    const drain = world.drain(objectId, b.id)
    if (!drain) continue
    const centre: Vec3 = [(b.from[0] + b.to[0]) / 2, b.from[1], (b.from[2] + b.to[2]) / 2]
    basins.set(b.id, { spec: b, drain, centre, frontRim: [centre[0], b.to[1], b.to[2]], clogged: false, overflowing: false, spill: 0, spillTime: 0 })
  }
  const flushes = new Map<string, { basin: string; litres: number }>(
    (spec.fixtures ?? []).flatMap((f) => (f.cleans && basins.has(f.cleans) ? [[f.id, { basin: f.cleans, litres: f.volume ?? FLUSH_LITRES }] as const] : [])),
  )
  const list = [...basins.values()]
  /** The drains' states as last handed out: built again only when one of them changed (the drawing reads it every frame). */
  let states: Readonly<Record<string, BasinDrainState>> = {}
  const pending: Pending[] = []
  const swallowing: Swallowing[] = []
  let plunging: Plunging | null = null

  const typeKey = `type.${spec.type}`
  const name = (): string => {
    const text = t(typeKey)
    return text === typeKey ? spec.type.replace(/_/g, ' ') : text.charAt(0).toLowerCase() + text.slice(1)
  }

  /** The loose things lying in the bowl go into its water, to ride the next siphon. */
  const takeLoose = (b: Basin, host: ItemControlsHost | null): void => {
    const top: Vec3 = [b.spec.to[0], b.spec.to[1] + 0.08, b.spec.to[2]]
    // what the water already holds is known by the drain itself, so a loaded save does not take it twice
    const inWater = new Set(b.drain.state().contents.flatMap((c) => (c.objectId ? [c.objectId] : [])))
    for (const thing of host?.looseInside?.(b.spec.from, top) ?? []) {
      if (inWater.has(thing.id)) continue
      b.drain.add({ kind: 'object', kg: thing.kg, size: thing.size, objectId: thing.id })
    }
  }

  const report = (b: Basin, host: ItemControlsHost | null): void => {
    const clogged = b.drain.clog() >= CLOGGED
    if (clogged && !b.clogged) host?.say(t('clogged', { name: name() }))
    b.clogged = clogged
  }

  const stepPending = (dt: number): void => {
    let kept = 0
    for (const p of pending) {
      p.left -= dt
      if (p.left > 0) {
        pending[kept++] = p
        continue
      }
      for (const content of p.lands) basins.get(p.basin)?.drain.add(content)
    }
    pending.length = kept
  }

  const stepPlunge = (dt: number, host: ItemControlsHost | null): void => {
    if (!plunging) return
    const b = basins.get(plunging.basin)
    plunging.left -= dt
    plunging.stroke += dt
    if (b && plunging.stroke >= PLUNGE_STROKE_SECONDS) {
      plunging.stroke -= PLUNGE_STROKE_SECONDS
      const cause = b.drain.cause()
      b.drain.plunge()
      if (cause !== 'none' && b.drain.cause() === 'none') {
        host?.say(t(cause === 'object' ? 'plunge_object' : 'plunge_cleared', { name: name() }))
        b.clogged = false
      }
    }
    if (plunging.left > 0) return
    if (b && b.drain.clog() >= CLOGGED) host?.say(t('plunge_still', { name: name() }))
    plunging = null
  }

  const stepSwallowing = (dt: number, host: ItemControlsHost | null): void => {
    let kept = 0
    for (const s of swallowing) {
      s.time += dt
      const progress = Math.min(1, s.time / SWALLOW_SECONDS)
      host?.swallow?.(s.id, s.point, progress)
      if (progress < 1) swallowing[kept++] = s
    }
    swallowing.length = kept
  }

  const stepSpill = (b: Basin, spilled: number, dt: number, host: ItemControlsHost | null): void => {
    if (spilled > 0 && !b.overflowing) host?.say(t('overflow', { name: name() }))
    b.overflowing = spilled > 0
    b.spill += spilled
    if (b.spill <= 0) return
    b.spillTime += dt
    if (b.spillTime < SPILL_GATHER_SECONDS) return
    host?.spill?.(b.frontRim, b.spill, b.drain.dirty() ? 'sewage' : 'water')
    b.spill = 0
    b.spillTime = 0
  }

  const stepBasin = (b: Basin, dt: number, host: ItemControlsHost | null): void => {
    const step = b.drain.update(dt)
    for (const id of step.swallowed) swallowing.push({ id, point: b.centre, time: 0 })
    stepSpill(b, step.spilled, dt, host)
    host?.setBasin?.(b.spec.id, b.drain.litres())
    report(b, host)
  }

  return {
    has: (basin) => basins.has(basin),
    hostBlocked: (host) => HOST_NEEDS.find((need) => host[need] === undefined) ?? null,
    relieveBody(use, host) {
      const body = host.body?.()
      if (!body) return null
      const seconds = use.seconds ?? RELIEVE_SECONDS
      const b = basins.get(use.basin)
      if (use.kind === 'urine' && use.stand && body.sex === 'male') return { pose: 'relieve_stand', seconds, at: use.stand, faces: b ? b.centre : [0, 0, 0] }
      return { pose: 'relieve_sit', seconds, ...(use.seat ? { seat: use.seat } : {}) }
    },
    relieve(use, host, body) {
      if (use.cover) host.setPart(use.cover, true)
      if (use.ring) host.setPart(use.ring, body.pose === 'relieve_stand')
      pending.push({ basin: use.basin, lands: use.kind === 'urine' ? PEE : POO, left: body.seconds * LANDS_AT })
      return { ok: true, text: t(`done_relieve_${use.kind}`, { name: name() }), body }
    },
    plungeBlocked(use, host) {
      if (!host.hand()?.tools?.includes(use.tool)) return 'needs_plunger'
      const b = basins.get(use.basin)
      return b && b.drain.level() < PLUNGER_WATER ? 'plunge_no_water' : null
    },
    plungeBody(use) {
      const b = basins.get(use.basin)
      return { pose: 'plunge', seconds: use.seconds, at: use.stand, faces: b ? b.centre : [0, 0, 0] }
    },
    plunge(use, body) {
      plunging = { basin: use.basin, left: use.seconds, stroke: 0 }
      return { ok: true, text: t('done_plunge', { name: name() }), body }
    },
    flushed(fixture, host) {
      const flush = flushes.get(fixture)
      const b = flush ? basins.get(flush.basin) : undefined
      if (!flush || !b) return false
      takeLoose(b, host)
      b.drain.flush(flush.litres)
      return true
    },
    update(dt, host) {
      stepPending(dt)
      stepPlunge(dt, host)
      stepSwallowing(dt, host)
      for (const b of list) stepBasin(b, dt, host)
    },
    dispose(host) {
      for (const s of swallowing) host?.swallow?.(s.id, s.point, 1)
      swallowing.length = 0
      pending.length = 0
      plunging = null
    },
    soil(basin) {
      const contents = basins.get(basin)?.drain.state().contents ?? []
      if (contents.some((c) => c.kind === 'feces' || c.kind === 'paper')) return 'feces'
      return contents.some((c) => c.kind === 'urine') ? 'urine' : 'clean'
    },
    state() {
      for (const b of list) {
        if (states[b.spec.id] === b.drain.state()) continue
        states = Object.fromEntries(list.map((each) => [each.spec.id, each.drain.state()]))
        break
      }
      return states
    },
  }
}
