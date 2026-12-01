/**
 * The uses at a fixture's water (`do: 'wash'` and `do: 'drink'` of `ObjectSpec.uses`): whether they can run now (the things they need at hand, dishes dirty in the
 * basin, a vessel to drink from) and the routine each runs over its seconds once started: open the water, scrub foam in, let the water rinse it off, close the water;
 * or fill the vessel under the stream, close the water, drink and put the vessel back. Pure: the host lends the hand, the items, the body's hand uses and the foam
 * (`ItemControlsHost`); the water is the object's own fixture in its interactables world, so it runs as fast as the fixture does and stops when its tank is dry.
 */
import type { ItemControlsHost, ReachedItem } from '@adatechnology/game-contracts'

import type { DrinkUseSpec, FixtureSpec, ObjectSpec, UseNeed, Vec3, WashUseSpec, World } from './types'
import { FLOW_DEFAULTS } from './world'

/** Seconds of scrubbing per thing washed, when the use does not say. */
export const WASH_SCRUB_SECONDS = 3
/** Litres drunk at most from a vessel filled at a tap: a glass of water. */
export const DRINK_LITRES = 0.25
/** A vessel filled at a tap is stopped this full (share of what it takes). */
export const FILL_SHARE = 0.85
/** Litres a mouth drinks per second. */
export const DRINK_LPS = 0.06
/** Litres drunk from cupped hands under a tap: three or four handfuls of some 30 ml. */
export const DRINK_HANDS_LITRES = 0.12
/** Litres a mouth takes from cupped hands per second: a handful a second, slower than from a glass. */
export const DRINK_HANDS_LPS = 0.03
/** Seconds the hand takes to reach the tap's lever, and to put a thing down. */
export const REACH_SECONDS = 0.6
/** Seconds the water may take to start running after the lever opens (the fixture flows from the next step) before the tap counts as dry. */
export const DRY_SECONDS = 0.5
/** How far under a tap's outlet the hands hold what goes under its stream (a glass's rim, a dish, the cupped hands), metres. */
export const UNDER_STREAM = 0.14
/** Dirt left on a dish once scrubbed: the rest goes with the rinse. */
const SCRUBBED_DIRT = 0.15

export type SinkUseSpec = WashUseSpec | DrinkUseSpec

export type SinkVerdict = { readonly available: true } | { readonly available: false; readonly reason: string; readonly vars?: Record<string, string> }
const YES: SinkVerdict = { available: true }

/** What a routine says when it ends: a locale key and its words. */
export interface RoutineEnd {
  readonly key: string
  readonly ok: boolean
  readonly vars?: Record<string, string>
}

/** A use at the water running over its seconds. `step` answers the end once it is over. */
export interface SinkRoutine {
  readonly use: string
  step(dt: number): RoutineEnd | null
}

export interface SinkRoutines {
  start(use: SinkUseSpec, host: ItemControlsHost): SinkRoutine
}

export interface SinkUsesOptions {
  readonly spec: ObjectSpec
  readonly world: World
  readonly objectId: string
}

/** A routine as a list of phases, each run until it answers true (done). */
type Phase = (dt: number) => boolean

const idsOf = (need: UseNeed): readonly string[] => (typeof need === 'string' ? [need] : need)

/** The item of each need, or the ids of the first need nothing answers. */
export function findNeeds(needs: readonly UseNeed[], host: ItemControlsHost): { readonly items: readonly ReachedItem[]; readonly missing?: readonly string[] } {
  const items: ReachedItem[] = []
  for (const need of needs) {
    const item = host.itemAt?.(idsOf(need)) ?? null
    if (!item) return { items, missing: idsOf(need) }
    items.push(item)
  }
  return { items }
}

/** The dirty dishes lying in the use's basin. */
export function dirtyDishes(use: WashUseSpec, spec: ObjectSpec, host: ItemControlsHost): readonly ReachedItem[] {
  const dishes = use.dishes
  const basin = dishes ? (spec.basins ?? []).find((b) => b.id === dishes.basin) : undefined
  if (!dishes || !basin) return []
  return (host.itemsInside?.(dishes.ids, basin.from, basin.to) ?? []).filter((item) => (item.dirt ?? 0) > 0)
}

/** Whether a use at the water can run now, and why not (a locale key with its words). `flowing`: the use's fixture runs now. */
export function sinkVerdict(use: SinkUseSpec, spec: ObjectSpec, host: ItemControlsHost, flowing: boolean): SinkVerdict {
  if (use.do === 'wash' && use.requiresFlowing && !flowing) return { available: false, reason: 'needs_running' }
  const found = findNeeds(use.needs ?? [], host)
  if (found.missing) return { available: false, reason: 'needs_item', vars: { need: found.missing[0] ?? '' } }
  if (use.do === 'drink') return drinkVerdict(use, found.items[0], host)
  const dosed = use.dose ? found.items[use.dose.need] : undefined
  if (dosed && (dosed.remaining ?? 1) <= 0) return { available: false, reason: 'item_spent', vars: { item: dosed.name } }
  if (use.dishes && dirtyDishes(use, spec, host).length === 0) return { available: false, reason: 'no_dirty_dishes' }
  return YES
}

/** Whether the hand holds one of `ids` (a catalogue id, or a room id that ends with it). */
const holds = (host: ItemControlsHost, ids: readonly string[]): boolean => {
  const held = host.hand()?.itemId
  return held !== undefined && ids.some((id) => held === id || held.endsWith(`_${id}`))
}

/** Drinking from the glass only with the glass in the hand (one on the counter is taken first); from the hands only with no glass in them. */
function drinkVerdict(use: DrinkUseSpec, vessel: ReachedItem | undefined, host: ItemControlsHost): SinkVerdict {
  if (use.from === 'hands') return holds(host, use.vessels ?? []) ? { available: false, reason: 'drink_from_vessel' } : YES
  if (vessel && vessel.where !== 'hand') return { available: false, reason: 'needs_in_hand', vars: { item: vessel.name } }
  return YES
}

/** Litres per second the fixture runs fully open. */
export const fixtureFlowLps = (fixture: FixtureSpec | undefined): number => (fixture ? (fixture.flow ?? FLOW_DEFAULTS[fixture.kind] ?? 6) / 60 : 0)

/** Runs the phases in turn, one step each at most: a phase that ends starts the next on the next step, so no phase ever runs a step of no time. */
function runPhases(phases: readonly Phase[]): (dt: number) => boolean {
  let index = 0
  return (dt) => {
    if (index < phases.length && phases[index]?.(dt)) index++
    return index >= phases.length
  }
}

function wait(seconds: number): Phase {
  let left = seconds
  return (dt) => (left -= dt) <= 0
}

/** The thing goes down on `spot` (a washed dish on the drainboard). */
function placePhase(host: ItemControlsHost, item: ReachedItem, spot: Vec3 | readonly [number, number, number] | undefined): Phase {
  return () => {
    if (spot) host.placeItem?.(item.objectId, [spot[0], spot[1], spot[2]])
    return true
  }
}

export function createSinkRoutines(options: SinkUsesOptions): SinkRoutines {
  const { spec, world, objectId } = options
  const fixtureOf = (id: string): FixtureSpec | undefined => (spec.fixtures ?? []).find((f) => f.id === id)
  const flowing = (use: SinkUseSpec): boolean => world.water.isFlowing(objectId, use.fixture)
  const water = (use: SinkUseSpec): number => (flowing(use) ? fixtureFlowLps(fixtureOf(use.fixture)) : 0)
  /** The point under the fixture's outlet the hands bring things to, object-local. */
  const underStream = (use: SinkUseSpec): readonly [number, number, number] | undefined => {
    const outlet = fixtureOf(use.fixture)?.outlet
    return outlet ? [outlet[0], outlet[1] - UNDER_STREAM, outlet[2]] : undefined
  }
  /** The water running now, litres per second; 0 while it starts; null once it stayed dry past `DRY_SECONDS`. */
  const waterOf = (use: SinkUseSpec): ((dt: number) => number | null) => {
    let dry = 0
    return (dt) => {
      const flow = water(use)
      dry = flow > 0 ? 0 : dry + dt
      return dry > DRY_SECONDS ? null : flow
    }
  }

  /** Opens the water (when the use opens it, after the hand reaches the lever) and closes it again at the end, if this use opened it. */
  const tapPhases = (use: SinkUseSpec): { readonly open: Phase; readonly close: Phase } => {
    let opened = false
    const reach = wait(REACH_SECONDS)
    return {
      open: (dt) => {
        if (opened || use.opensFixture === false || flowing(use)) return true
        if (!reach(dt)) return false
        opened = world.setFixture(objectId, use.fixture, true)
        return true
      },
      close: () => {
        if (opened) world.setFixture(objectId, use.fixture, false)
        return true
      },
    }
  }

  /** Scrubbing foam into one thing (dirt coming off with it), then rinsing until the foam is gone (the rest of the dirt with it). */
  const scrubAndRinse = (use: WashUseSpec, host: ItemControlsHost, target: ReachedItem | string, fail: (end: RoutineEnd) => void): Phase[] => {
    const item = typeof target === 'string' ? undefined : target
    const id = item?.objectId ?? (target as string)
    const seconds = use.scrubSeconds ?? WASH_SCRUB_SECONDS
    const dirt = item?.dirt ?? 0
    let scrubbed = -1
    const scrub: Phase = (dt) => {
      if (scrubbed < 0) {
        scrubbed = 0
        host.playUse?.(use.clip, item?.objectId, underStream(use))
      }
      scrubbed = Math.min(seconds, scrubbed + dt)
      host.lather?.(id, dt / seconds)
      if (dirt > 0) host.setDirt?.(id, dirt - (dirt - Math.min(dirt, SCRUBBED_DIRT)) * (scrubbed / seconds))
      return scrubbed >= seconds
    }
    const running = waterOf(use)
    const rinse: Phase = (dt) => {
      const flow = running(dt)
      if (flow === null) {
        fail({ key: 'no_water', ok: false })
        return true
      }
      if (flow <= 0 || (host.rinse?.(id, flow, dt) ?? 0) > 0) return false
      if (dirt > 0) host.setDirt?.(id, 0)
      return true
    }
    return [scrub, rinse]
  }

  const startWash = (use: WashUseSpec, host: ItemControlsHost): SinkRoutine => {
    const { items } = findNeeds(use.needs ?? [], host)
    let end: RoutineEnd | null = null
    const fail = (reason: RoutineEnd): void => {
      end ??= reason
    }
    const tap = tapPhases(use)
    const dosed = use.dose ? items[use.dose.need] : undefined
    const dose: Phase = () => {
      if (dosed && host.takeDose?.(dosed.objectId, use.dose?.amount).taken === 0) fail({ key: 'item_spent', ok: false, vars: { item: dosed.name } })
      return true
    }
    const dishes = use.dishes ? dirtyDishes(use, spec, host) : []
    const rack = use.dishes?.rack ?? []
    const work: Phase[] = use.dishes
      ? dishes.flatMap((dish, index) => [...scrubAndRinse(use, host, dish, fail), placePhase(host, dish, rack[Math.min(index, rack.length - 1)])])
      : scrubAndRinse(use, host, use.surface, fail)
    const guarded = work.map((phase): Phase => (dt) => end !== null || phase(dt))
    const run = runPhases([tap.open, dose, ...guarded, tap.close])
    const done: RoutineEnd = use.dishes ? { key: 'done_wash_dishes', ok: true, vars: { n: String(dishes.length) } } : { key: 'done_wash', ok: true, vars: { surface: use.surface } }
    return { use: use.id, step: (dt) => (run(dt) ? (end ?? done) : null) }
  }

  /** The glass in the hand: the water opened, the glass held under it until nearly full, the water closed, the glass drunk from. */
  const startDrink = (use: DrinkUseSpec, host: ItemControlsHost, vessel: ReachedItem): SinkRoutine => {
    const tap = tapPhases(use)
    const want = Math.min(use.litres ?? DRINK_LITRES, (vessel.liquid?.capacity ?? DRINK_LITRES) * FILL_SHARE)
    let filled = vessel.liquid?.kind === 'water' ? vessel.liquid.litres : 0
    let drunk = 0
    let end: RoutineEnd | null = null
    const running = waterOf(use)
    let filling = false
    const fill: Phase = (dt) => {
      if (!filling) filling = host.playUse?.(use.fillClip ?? 'fill_cup', vessel.objectId, underStream(use)) ?? true
      const flow = running(dt)
      if (flow === null) {
        end = { key: 'no_water', ok: false }
        return true
      }
      if (flow <= 0) return false
      const took = host.fillItem?.(vessel.objectId, 'water', Math.min(flow * dt, want - filled)) ?? 0
      filled += took
      return filled >= want - 1e-6 || took <= 0
    }
    let sipping = false
    const drink: Phase = (dt) => {
      if (end) return true
      if (!sipping) sipping = host.playUse?.(use.clip, vessel.objectId) ?? true
      const sip = host.drinkItem?.(vessel.objectId, Math.min(DRINK_LPS * dt, filled - drunk)) ?? 0
      drunk += sip
      return drunk >= filled - 1e-6 || sip <= 0
    }
    const run = runPhases([tap.open, fill, tap.close, drink])
    return { use: use.id, step: (dt) => (run(dt) ? (end ?? { key: 'done_drink', ok: true, vars: { litres: drunk.toFixed(2) } }) : null) }
  }

  /** No glass: the water opened, the body bent over it drinking from the cupped hands while it runs, the water closed. */
  const startDrinkHands = (use: DrinkUseSpec, host: ItemControlsHost): SinkRoutine => {
    const tap = tapPhases(use)
    const want = use.litres ?? DRINK_HANDS_LITRES
    let drunk = 0
    let end: RoutineEnd | null = null
    const running = waterOf(use)
    let bent = false
    const drink: Phase = (dt) => {
      if (!bent) bent = host.playUse?.(use.clip, undefined, underStream(use)) ?? true
      const flow = running(dt)
      if (flow === null) {
        end = { key: 'no_water', ok: false }
        return true
      }
      if (flow <= 0) return false
      const sip = host.drinkFromHands?.('water', Math.min(DRINK_HANDS_LPS * dt, flow * dt, want - drunk)) ?? 0
      drunk += sip
      return drunk >= want - 1e-6 || sip <= 0
    }
    const run = runPhases([tap.open, drink, tap.close])
    return { use: use.id, step: (dt) => (run(dt) ? (end ?? { key: 'done_drink_hands', ok: true, vars: { litres: drunk.toFixed(2) } }) : null) }
  }

  return {
    start(use, host) {
      if (use.do === 'wash') return startWash(use, host)
      if (use.from === 'hands') return startDrinkHands(use, host)
      const needs = use.needs ?? []
      const vessel = findNeeds(needs, host).items[0]
      if (!vessel) return { use: use.id, step: () => ({ key: 'needs_item', ok: false, vars: { need: idsOf(needs[0] ?? '')[0] ?? '' } }) }
      return startDrink(use, host, vessel)
    },
  }
}
