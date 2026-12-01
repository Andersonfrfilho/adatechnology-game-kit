/**
 * The uses of a basin with a trap (a toilet), for `createUses`: relieving oneself in it, with the body standing or seated by its sex and the lid and seat ring
 * set for it, what the body leaves landing in the water as it ends; the flush that pours the cistern into the bowl and primes the siphon; the plunger worked in
 * a clogged trap. The water and what is in it run in `createBasinDrain`; the host shows the water's litres (`setBasin`), spills what goes over the rim
 * (`spill`, a puddle) and lets go of the loose things the trap swallows (`swallow`).
 */
import type { ControlBodyAction, ItemControlResult, ItemControlsHost } from '@adatechnology/game-contracts'

import { CLOGGED, PLUNGER_WATER } from './basin-drain'
import type { BasinContentInput, BasinDrain, BasinDrainState } from './basin-drain'
import type { BasinSpec, ObjectSpec, RelieveUseSpec, UseSpec, Vec3, World } from './types'

export type PlungeUseSpec = Extract<UseSpec, { do: 'plunge' }>

export type Soil = 'clean' | 'urine' | 'feces'

export interface DrainUses {
  /** Whether the basin has a trap these uses run. */
  has(basin: string): boolean
  relieve(use: RelieveUseSpec, host: ItemControlsHost): ItemControlResult
  /** Why the plunger cannot be worked now, or null when it can. */
  plungeBlocked(use: PlungeUseSpec, host: ItemControlsHost): string | null
  plunge(use: PlungeUseSpec, host: ItemControlsHost): ItemControlResult
  /** A fixture ran (a flush): its basin takes the cistern's water. False when no trap of these uses takes it. */
  flushed(fixture: string, host: ItemControlsHost | null): boolean
  update(dt: number, host: ItemControlsHost | null): void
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
/** Seconds of one push and pull of the plunger. */
const STROKE_SECONDS = 0.8
/** Litres a flush pours when its fixture does not say (a 6-litre Brazilian cistern). */
const FLUSH_LITRES = 6
/** What a body leaves: the litres of a pee, the lump of a poo and the paper wiped with after it (kg and width, height, depth in metres). */
const URINE: BasinContentInput = { kind: 'urine', kg: 0.3, litres: 0.3, size: [0.02, 0.02, 0.02] }
const FECES: BasinContentInput = { kind: 'feces', kg: 0.2, size: [0.12, 0.035, 0.035] }
const PAPER: BasinContentInput = { kind: 'paper', kg: 0.008, size: [0.06, 0.03, 0.03] }
const PAPER_WADS = 2

interface Basin {
  readonly spec: BasinSpec
  readonly drain: BasinDrain
  clogged: boolean
  overflowing: boolean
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

const centre = (b: BasinSpec): Vec3 => [(b.from[0] + b.to[0]) / 2, b.from[1], (b.from[2] + b.to[2]) / 2]
/** The front of the rim (+z, where a body stands), where the water that rises over it falls. */
const frontRim = (b: BasinSpec): Vec3 => [(b.from[0] + b.to[0]) / 2, b.to[1], b.to[2]]

export function createDrainUses(options: DrainUsesOptions): DrainUses {
  const { spec, t, world, objectId } = options
  const basins = new Map<string, Basin>()
  for (const b of spec.basins ?? []) {
    const drain = world.drain(objectId, b.id)
    if (drain) basins.set(b.id, { spec: b, drain, clogged: false, overflowing: false })
  }
  const flushes = new Map<string, { basin: string; litres: number }>(
    (spec.fixtures ?? []).flatMap((f) => (f.cleans && basins.has(f.cleans) ? [[f.id, { basin: f.cleans, litres: f.volume ?? FLUSH_LITRES }] as const] : [])),
  )
  const pending: Pending[] = []
  let plunging: Plunging | null = null

  const typeKey = `type.${spec.type}`
  const name = (): string => {
    const text = t(typeKey)
    return text === typeKey ? spec.type.replace(/_/g, ' ') : text.charAt(0).toLowerCase() + text.slice(1)
  }

  const standsToPee = (use: RelieveUseSpec, host: ItemControlsHost): boolean => use.kind === 'urine' && !!use.stand && host.body?.()?.sex === 'male'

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
    const s = b.drain.state()
    const clogged = s.clog >= CLOGGED
    if (clogged && !b.clogged) host?.say(t('clogged', { name: name() }))
    b.clogged = clogged
  }

  const stepPending = (dt: number): void => {
    for (const p of pending) {
      p.left -= dt
      if (p.left > 0) continue
      for (const content of p.lands) basins.get(p.basin)?.drain.add(content)
    }
    for (let i = pending.length - 1; i >= 0; i--) if ((pending[i] as Pending).left <= 0) pending.splice(i, 1)
  }

  const stepPlunge = (dt: number, host: ItemControlsHost | null): void => {
    if (!plunging) return
    const b = basins.get(plunging.basin)
    plunging.left -= dt
    plunging.stroke += dt
    if (b && plunging.stroke >= STROKE_SECONDS) {
      plunging.stroke -= STROKE_SECONDS
      const cause = b.drain.state().cause
      b.drain.plunge()
      if (cause !== 'none' && b.drain.state().cause === 'none') {
        host?.say(t(cause === 'object' ? 'plunge_object' : 'plunge_cleared', { name: name() }))
        b.clogged = false
      }
    }
    if (plunging.left > 0) return
    if (b && b.drain.state().clog >= CLOGGED) host?.say(t('plunge_still', { name: name() }))
    plunging = null
  }

  const stepBasin = (b: Basin, dt: number, host: ItemControlsHost | null): void => {
    const step = b.drain.update(dt)
    for (const id of step.swallowed) {
      host?.swallow?.(id, centre(b.spec))
    }
    if (step.spilled > 0) {
      const dirty = b.drain.state().contents.some((c) => c.kind !== 'object')
      host?.spill?.(frontRim(b.spec), step.spilled, dirty ? 'sewage' : 'water')
      if (!b.overflowing) host?.say(t('overflow', { name: name() }))
    }
    b.overflowing = step.spilled > 0
    host?.setBasin?.(b.spec.id, b.drain.state().litres)
    report(b, host)
  }

  return {
    has: (basin) => basins.has(basin),
    relieve(use, host) {
      const standing = standsToPee(use, host)
      const seconds = use.seconds ?? RELIEVE_SECONDS
      if (use.cover) host.setPart(use.cover, true)
      if (use.ring) host.setPart(use.ring, standing)
      const lands = use.kind === 'urine' ? [URINE] : [FECES, ...Array.from({ length: PAPER_WADS }, () => PAPER)]
      pending.push({ basin: use.basin, lands, left: seconds * LANDS_AT })
      const b = basins.get(use.basin)
      const body: ControlBodyAction = standing
        ? { pose: 'relieve_stand', seconds, at: use.stand as Vec3, faces: b ? centre(b.spec) : [0, 0, 0] }
        : { pose: 'relieve_sit', seconds, ...(use.seat ? { seat: use.seat } : {}) }
      return { ok: true, text: t(`done_relieve_${use.kind}`, { name: name() }), body }
    },
    plungeBlocked(use, host) {
      const hand = host.hand()
      if (!hand?.tools?.includes(use.tool)) return 'needs_plunger'
      const b = basins.get(use.basin)
      return b && b.drain.state().level < PLUNGER_WATER ? 'plunge_no_water' : null
    },
    plunge(use) {
      const b = basins.get(use.basin)
      plunging = { basin: use.basin, left: use.seconds, stroke: 0 }
      return {
        ok: true,
        text: t('done_plunge', { name: name() }),
        body: { pose: 'plunge', seconds: use.seconds, at: use.stand, faces: b ? centre(b.spec) : [0, 0, 0] },
      }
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
      for (const b of basins.values()) stepBasin(b, dt, host)
    },
    soil(basin) {
      const contents = basins.get(basin)?.drain.state().contents ?? []
      if (contents.some((c) => c.kind === 'feces' || c.kind === 'paper')) return 'feces'
      return contents.some((c) => c.kind === 'urine') ? 'urine' : 'clean'
    },
    state: () => Object.fromEntries([...basins].map(([id, b]) => [id, b.drain.state()])),
  }
}
