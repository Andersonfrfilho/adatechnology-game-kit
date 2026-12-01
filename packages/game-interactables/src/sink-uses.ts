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

/** What a host must lend for a wash to run with the body doing it: the hand use, the foam and, for dishes, the dishes in the bowl and their place on the rack. */
type WashBody = Required<Pick<ItemControlsHost, 'playUse' | 'lather' | 'rinse'>> & Pick<ItemControlsHost, 'itemsInside' | 'placeItem' | 'setDirt' | 'takeDose'>
/** What a host must lend to drink from a vessel: the hand use, the vessel and its liquid. */
type VesselBody = Required<Pick<ItemControlsHost, 'playUse' | 'vesselAt' | 'fillItem' | 'drinkItem'>>
/** What a host must lend to drink from the cupped hands: the hand use, the hands free and the water they catch. */
type HandsBody = Required<Pick<ItemControlsHost, 'playUse' | 'handsFree' | 'drinkFromHands'>>

/** The host's wash capabilities, or null when it cannot show the body washing (CLAUDE.md §18: no action without its animation). */
export function washBody(use: WashUseSpec, host: ItemControlsHost): WashBody | null {
  const { playUse, lather, rinse, itemsInside, placeItem, setDirt, takeDose } = host
  if (!playUse || !lather || !rinse) return null
  if (use.dishes && (!itemsInside || !placeItem || !setDirt)) return null
  if (use.dose && !takeDose) return null
  return { playUse, lather, rinse, itemsInside, placeItem, setDirt, takeDose }
}

/** The host's capabilities to drink from a vessel, or null. */
export function vesselBody(host: ItemControlsHost): VesselBody | null {
  const { playUse, vesselAt, fillItem, drinkItem } = host
  return playUse && vesselAt && fillItem && drinkItem ? { playUse, vesselAt, fillItem, drinkItem } : null
}

/** The host's capabilities to drink from the cupped hands, or null. */
export function handsBody(host: ItemControlsHost): HandsBody | null {
  const { playUse, handsFree, drinkFromHands } = host
  return playUse && handsFree && drinkFromHands ? { playUse, handsFree, drinkFromHands } : null
}

const NO_BODY: SinkVerdict = { available: false, reason: 'no_animation' }
const NEEDS_FREE_HAND: SinkVerdict = { available: false, reason: 'needs_free_hand' }

/** Whether a use at the water can run now, and why not (a locale key with its words). `flowing`: the use's fixture runs now. */
export function sinkVerdict(use: SinkUseSpec, spec: ObjectSpec, host: ItemControlsHost, flowing: boolean): SinkVerdict {
  if (use.do === 'drink') return drinkVerdict(use, host)
  if (!washBody(use, host)) return NO_BODY
  if (use.requiresFlowing && !flowing) return { available: false, reason: 'needs_running' }
  const found = findNeeds(use.needs ?? [], host)
  if (!handsFreeFor(use, found.items, host)) return NEEDS_FREE_HAND
  if (found.missing) return { available: false, reason: 'needs_item', vars: { need: found.missing[0] ?? '' } }
  const dosed = use.dose ? found.items[use.dose.need] : undefined
  if (dosed && (dosed.remaining ?? 1) <= 0) return { available: false, reason: 'item_spent', vars: { item: dosed.name } }
  if (use.dishes && dirtyDishes(use, spec, host).length === 0) return { available: false, reason: 'no_dirty_dishes' }
  return YES
}

/** Both hands are free (nothing held, no weapon or tool in them), the one rule every use that takes the hands asks; a host that cannot say (no `handsFree`) is taken at its hand alone. */
export function handsAreFree(host: ItemControlsHost): boolean {
  return host.handsFree?.() ?? host.hand() === null
}

/**
 * Washing takes the hands: they are free, or hold only what the wash needs (the soap, the sponge) or a dish it washes. A weapon or anything else in them is put
 * away first. A host that cannot say what the hands hold (no `handsFree`) is taken at its hand alone.
 */
function handsFreeFor(use: WashUseSpec, needed: readonly ReachedItem[], host: ItemControlsHost): boolean {
  if (handsAreFree(host)) return true
  if (host.hand() === null) return false
  if (needed.some((item) => item.where === 'hand')) return true
  return use.dishes !== undefined && host.itemAt?.(use.dishes.ids)?.where === 'hand'
}

/**
 * Drinking from a vessel only with it in the hand (one on the counter is taken first) and empty of any other liquid; from the cupped hands only with both hands
 * free (no glass, no weapon or tool in them). A vessel is what the host says holds liquid (`vesselAt`), never guessed from a name.
 */
function drinkVerdict(use: DrinkUseSpec, host: ItemControlsHost): SinkVerdict {
  if (use.from === 'hands') {
    const body = handsBody(host)
    if (!body) return NO_BODY
    if (body.handsFree()) return YES
    return host.vesselAt?.()?.where === 'hand' ? { available: false, reason: 'drink_from_vessel' } : NEEDS_FREE_HAND
  }
  const body = vesselBody(host)
  if (!body) return NO_BODY
  const vessel = body.vesselAt()
  if (!vessel) return { available: false, reason: 'needs_vessel' }
  if (vessel.where !== 'hand') return { available: false, reason: 'needs_in_hand', vars: { item: vessel.name } }
  const other = vessel.liquid?.kind !== undefined && vessel.liquid.kind !== 'water' && vessel.liquid.litres > 1e-3
  return other ? { available: false, reason: 'vessel_not_empty', vars: { item: vessel.name } } : YES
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

  /** The body steps up to the fixture first (to reach under its stream), for at most `REACH_SECONDS * 3`; a host whose body does not walk goes on at once. */
  const approachPhase = (use: SinkUseSpec, host: ItemControlsHost): Phase => {
    let walked = 0
    const at = underStream(use)
    return (dt) => {
      walked += dt
      return !at || !host.approach || walked > REACH_SECONDS * 3 || host.approach(at, dt)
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

  /**
   * Scrubbing foam into one thing (dirt coming off with it), then rinsing until the foam is gone (the rest of the dirt with it). The hand holds the dish it scrubs,
   * or, washing a part of the body, `tool`: what the use scrubs with (the toothbrush, the bar of soap, the bottle of shampoo).
   */
  const scrubAndRinse = (use: WashUseSpec, body: WashBody, target: ReachedItem | string, fail: (end: RoutineEnd) => void, tool?: ReachedItem): Phase[] => {
    const item = typeof target === 'string' ? undefined : target
    const id = item?.objectId ?? (target as string)
    const seconds = use.scrubSeconds ?? WASH_SCRUB_SECONDS
    const dirt = item?.dirt ?? 0
    let scrubbed = -1
    const scrub: Phase = (dt) => {
      if (scrubbed < 0) {
        scrubbed = 0
        // the body has to show the scrub (§18): with another use still playing, nothing is washed
        if (!body.playUse(use.clip, (item ?? tool)?.objectId, underStream(use))) {
          fail({ key: 'hands_busy', ok: false })
          return true
        }
      }
      scrubbed = Math.min(seconds, scrubbed + dt)
      body.lather(id, dt / seconds)
      if (dirt > 0) body.setDirt?.(id, dirt - (dirt - Math.min(dirt, SCRUBBED_DIRT)) * (scrubbed / seconds))
      return scrubbed >= seconds
    }
    const running = waterOf(use)
    // the rinse is held under the stream by its own hand use, played again each time it ends (§18: the water does not rinse a dish the hands keep away from it)
    let sinceRinsePlay = Infinity
    let clean = false
    const rinse: Phase = (dt) => {
      const flow = running(dt)
      if (flow === null) {
        fail({ key: 'no_water', ok: false })
        return true
      }
      if (use.rinse && !clean && sinceRinsePlay >= use.rinse.seconds) {
        if (!body.playUse(use.rinse.clip, item?.objectId, underStream(use))) {
          fail({ key: 'hands_busy', ok: false })
          return true
        }
        sinceRinsePlay = 0
      }
      sinceRinsePlay += dt
      if (!clean) {
        if (flow <= 0 || body.rinse(id, flow, dt) > 0) return false
        clean = true
        if (dirt > 0) body.setDirt?.(id, 0)
      }
      // the hands bring the clean dish back from under the tap before it goes anywhere
      return !use.rinse || sinceRinsePlay >= use.rinse.seconds
    }
    return [scrub, rinse]
  }

  const startWash = (use: WashUseSpec, host: ItemControlsHost, body: WashBody): SinkRoutine => {
    const { items } = findNeeds(use.needs ?? [], host)
    let end: RoutineEnd | null = null
    const fail = (reason: RoutineEnd): void => {
      end ??= reason
    }
    const tap = tapPhases(use)
    const dosed = use.dose ? items[use.dose.need] : undefined
    // the dose comes out only once the water runs: a dry tap spends nothing and leaves no foam
    const waterForDose = waterOf(use)
    const dose: Phase = (dt) => {
      const flow = waterForDose(dt)
      if (flow === null) {
        fail({ key: 'no_water', ok: false })
        return true
      }
      if (flow <= 0) return false
      if (dosed && body.takeDose?.(dosed.objectId, use.dose?.amount).taken === 0) fail({ key: 'item_spent', ok: false, vars: { item: dosed.name } })
      return true
    }
    // washing the body, the hand holds the first thing the use needs (the toothbrush, the soap, the shampoo)
    const tool = use.dishes ? undefined : items[0]
    const dishes = use.dishes ? dirtyDishes(use, spec, host) : []
    const rack = use.dishes?.rack ?? []
    const work: Phase[] = use.dishes
      ? dishes.flatMap((dish, index) => [...scrubAndRinse(use, body, dish, fail), placePhase(host, dish, rack[Math.min(index, rack.length - 1)])])
      : scrubAndRinse(use, body, use.surface, fail, tool)
    const guarded = work.map((phase): Phase => (dt) => end !== null || phase(dt))
    // what the hand took from where it lay goes back there, however the wash ended
    const giveBack = tool?.where === 'reach' ? placePhase(host, tool, tool.at) : (): boolean => true
    const run = runPhases([approachPhase(use, host), tap.open, dose, ...guarded, tap.close, giveBack])
    const done: RoutineEnd = use.dishes ? { key: 'done_wash_dishes', ok: true, vars: { n: String(dishes.length) } } : { key: 'done_wash', ok: true, vars: { surface: use.surface } }
    return { use: use.id, step: (dt) => (run(dt) ? (end ?? done) : null) }
  }

  /** The glass in the hand: the water opened, the glass held under it until nearly full, the water closed, the glass drunk from. */
  const startDrink = (use: DrinkUseSpec, host: ItemControlsHost, body: VesselBody, vessel: ReachedItem): SinkRoutine => {
    const tap = tapPhases(use)
    const want = Math.min(use.litres ?? DRINK_LITRES, (vessel.liquid?.capacity ?? DRINK_LITRES) * FILL_SHARE)
    let filled = vessel.liquid?.kind === 'water' ? vessel.liquid.litres : 0
    let drunk = 0
    let end: RoutineEnd | null = null
    const running = waterOf(use)
    const played = (clip: string, at?: readonly [number, number, number]): boolean => {
      if (body.playUse(clip, vessel.objectId, at)) return true
      end ??= { key: 'hands_busy', ok: false }
      return false
    }
    let filling = false
    const fill: Phase = (dt) => {
      if (end) return true
      if (!filling && !(filling = played(use.fillClip ?? 'fill_cup', underStream(use)))) return true
      const flow = running(dt)
      if (flow === null) {
        end = { key: 'no_water', ok: false }
        return true
      }
      if (flow <= 0) return false
      const took = body.fillItem(vessel.objectId, 'water', Math.min(flow * dt, want - filled))
      filled += took
      return filled >= want - 1e-6 || took <= 0
    }
    let sipping = false
    const drink: Phase = (dt) => {
      if (end) return true
      if (!sipping && !(sipping = played(use.clip))) return true
      const sip = body.drinkItem(vessel.objectId, Math.min(DRINK_LPS * dt, filled - drunk))
      drunk += sip
      return drunk >= filled - 1e-6 || sip <= 0
    }
    const run = runPhases([approachPhase(use, host), tap.open, fill, tap.close, drink])
    const done = (): RoutineEnd => (drunk > 1e-3 ? { key: 'done_drink', ok: true, vars: { litres: drunk.toFixed(2) } } : { key: 'not_drunk', ok: false })
    return { use: use.id, step: (dt) => (run(dt) ? (end ?? done()) : null) }
  }

  /** No glass: the water opened, the body bent over it drinking from the cupped hands while it runs, the water closed. */
  const startDrinkHands = (use: DrinkUseSpec, host: ItemControlsHost, body: HandsBody): SinkRoutine => {
    const tap = tapPhases(use)
    const want = use.litres ?? DRINK_HANDS_LITRES
    let drunk = 0
    let end: RoutineEnd | null = null
    const running = waterOf(use)
    let bent = false
    const drink: Phase = (dt) => {
      if (!bent) {
        bent = body.playUse(use.clip, undefined, underStream(use))
        if (!bent) {
          end = { key: 'hands_busy', ok: false }
          return true
        }
      }
      const flow = running(dt)
      if (flow === null) {
        end = { key: 'no_water', ok: false }
        return true
      }
      if (flow <= 0) return false
      const sip = body.drinkFromHands('water', Math.min(DRINK_HANDS_LPS * dt, flow * dt, want - drunk))
      drunk += sip
      return drunk >= want - 1e-6 || sip <= 0
    }
    const run = runPhases([approachPhase(use, host), tap.open, drink, tap.close])
    const done = (): RoutineEnd => (drunk > 1e-3 ? { key: 'done_drink_hands', ok: true, vars: { litres: drunk.toFixed(2) } } : { key: 'not_drunk', ok: false })
    return { use: use.id, step: (dt) => (run(dt) ? (end ?? done()) : null) }
  }

  /** A routine that ends at once, saying why (the verdict changed between the menu and the start). */
  const refused = (use: SinkUseSpec, key: string): SinkRoutine => ({ use: use.id, step: () => ({ key, ok: false }) })

  return {
    start(use, host) {
      if (use.do === 'wash') {
        const body = washBody(use, host)
        return body ? startWash(use, host, body) : refused(use, 'no_animation')
      }
      if (use.from === 'hands') {
        const body = handsBody(host)
        return body ? startDrinkHands(use, host, body) : refused(use, 'no_animation')
      }
      const body = vesselBody(host)
      const vessel = body?.vesselAt()
      if (!body) return refused(use, 'no_animation')
      return vessel ? startDrink(use, host, body, vessel) : refused(use, 'needs_vessel')
    },
  }
}
