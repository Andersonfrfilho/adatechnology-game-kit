/**
 * What an object does with the player's hand or on its own time (`ObjectSpec.uses`), for `createObjectControls`: a device's program that runs for its seconds, what
 * the hand holds put inside when it fits, a container emptied, a bowl filled from the hand, a basin soiled and washed by its flush. The rules are the data's: the
 * container's inside, the bowl's capacity and what it accepts, the access part that must be open (or closed, for a program).
 */
import { burnerPlaces, burnerPlaceText } from './burner-place'
import type { BodyGesture, ControlBodyAction, ControlledHand, ItemControl, ItemControlResult, ItemControlsHost } from '@adatechnology/game-contracts'

import type { BasinDrainState } from './basin-drain'
import { createDrainUses } from './drain-uses'
import { GESTURE_OF_USE } from './gestures'
import { fitsInVolume } from './fits-volume'
import { createSinkRoutines, handsAreFree, sinkVerdict } from './sink-uses'
import { createUseBody } from './use-body'
import type { UseBodyPose } from './use-body'
import type { SinkRoutine } from './sink-uses'
import type { BowlSpec, ContainerSpec, ObjectSpec, UseSpec, Vec3, World } from './types'

/**
 * Where the hand presses to run a device's program, object-local: the interaction the spec gives the device, else the part that shows it on (its button), else its plug,
 * the same point the world puts the device's own interaction at. Read from the spec, never from the id an interaction happens to get.
 */
export function devicePointOf(spec: ObjectSpec, device: string): Vec3 | undefined {
  const own = (spec.interactions ?? []).find((i) => i.action.do === 'toggle_device' && i.action.device === device)
  if (own) return own.pos
  const def = (spec.devices ?? []).find((d) => d.id === device)
  if (!def) return undefined
  const part = def.part ? spec.parts?.find((p) => p.id === def.part)?.pivot : undefined
  return part ?? def.plug ?? [0, 1, 0]
}

import type { Soil } from './drain-uses'

/** What a basin holds, worst last: a flush washes it back to clean. */
export type { Soil }

export interface UsesState {
  /** kg of food or litres of water in each bowl. */
  readonly bowls: Readonly<Record<string, number>>
  readonly soil: Readonly<Record<string, Soil>>
  /** The water of each basin with a trap (a toilet's bowl): its level, swirl, clog and what is in it. */
  readonly drains: Readonly<Record<string, BasinDrainState>>
  /** The program running, with its seconds left. */
  readonly program: { readonly use: string; readonly device: string; readonly left: number } | null
  /** The use at the water running now (`wash`, `drink`), by id. */
  readonly routine: string | null
  /** What the body does for the use running now (seated on a toilet, working a plunger), with its time; null when nothing. */
  readonly body: UseBodyPose | null
}

export interface Uses {
  has(id: string): boolean
  list(host: ItemControlsHost): ItemControl[]
  run(id: string, host: ItemControlsHost): ItemControlResult
  /** Advances the object's own time; `host` is the one that runs it now. */
  update(dt: number, host?: ItemControlsHost): void
  /** A fixture of the object ran its water: the basin it cleans is clean again (a toilet's: its bowl takes the flush). */
  flushed(fixture: string, host?: ItemControlsHost): void
  /** The object leaves the world: the body is let go and what was going down its drain is gone. */
  dispose(host?: ItemControlsHost): void
  state(): UsesState
}

export interface UsesOptions {
  readonly spec: ObjectSpec
  readonly world: World
  readonly objectId: string
}

const OPEN = 0.5
const PREFIX = 'use.'
const SOIL_RANK: Record<Soil, number> = { clean: 0, urine: 1, feces: 2 }

const clock = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Whether the hand's item is one the bowl accepts: its id, or a room id that ends with it (`item_dog_food` for `dog_food`). */
const accepts = (bowl: BowlSpec, hand: ControlledHand): boolean => (bowl.accepts ?? []).some((id) => hand.itemId === id || hand.itemId.endsWith(`_${id}`))

type Verdict = { readonly available: true } | { readonly available: false; readonly reason: string; readonly vars?: Record<string, string> }
const YES: Verdict = { available: true }
const no = (reason: string, vars?: Record<string, string>): Verdict => ({ available: false, reason, ...(vars ? { vars } : {}) })

/** A burner's top a pot stands on: its point, a little over it (metres). */
const ON_BURNER = 0.02

/**
 * The uses of an object: the ones its builder declares, and the ones every object of its kind has by what it is: every burner takes the cookware in the hand
 * (`put_on`), so a stove, a camp stove or a grill never misses it (docs/checklist-ajustes.md §0 grupo C).
 */
export function usesOf(spec: Pick<ObjectSpec, 'uses' | 'burners'>): UseSpec[] {
  const onBurners = (spec.burners ?? []).map((burner): UseSpec => ({ id: `put_on_${burner.id}`, do: 'put_on', burner: burner.id, label: 'use.put_on' }))
  return [...(spec.uses ?? []), ...onBurners]
}

export function createUses(options: UsesOptions): Uses {
  const { spec, world, objectId } = options
  const all = usesOf(spec)
  const burners = new Map((spec.burners ?? []).map((b) => [b.id, b]))
  const containers = new Map<string, ContainerSpec>((spec.containers ?? []).map((c) => [c.id, c]))
  const bowls = new Map<string, BowlSpec>((spec.bowls ?? []).map((b) => [b.id, b]))
  const level = new Map<string, number>((spec.bowls ?? []).map((b) => [b.id, Math.min(b.capacity, b.level ?? 0)]))
  const soil = new Map<string, Soil>((spec.basins ?? []).filter((b) => b.soils).map((b) => [b.id, 'clean']))
  const cleans = new Map<string, string>((spec.fixtures ?? []).flatMap((f) => (f.cleans ? [[f.id, f.cleans] as const] : [])))
  let program: { use: Extract<UseSpec, { do: 'program' }>; left: number } | null = null
  let lastHost: ItemControlsHost | null = null
  const sinkRoutines = createSinkRoutines({ spec, world, objectId })
  let routine: SinkRoutine | null = null
  const drains = createDrainUses({ spec, world, objectId, t: (key, vars) => world.t(key, vars) })
  const useBody = createUseBody()

  const typeKey = `type.${spec.type}`
  const name = (): string => {
    const text = world.t(typeKey)
    return text === typeKey ? spec.type.replace(/_/g, ' ') : text.charAt(0).toLowerCase() + text.slice(1)
  }
  const accessOpen = (host: ItemControlsHost, part: string | undefined): boolean => !part || host.partOpening(part) >= OPEN

  const verdict = (use: UseSpec, host: ItemControlsHost): Verdict => {
    const hand = host.hand()
    switch (use.do) {
      case 'program':
        if (!world.power.isPowered(objectId, use.device)) return no('no_power')
        return use.access && host.partOpening(use.access) >= OPEN ? no('needs_closed') : YES
      case 'put_in': {
        const c = containers.get(use.container)
        if (!hand) return no('hand_empty')
        if (!c || !accessOpen(host, c.access)) return no('requires_open')
        return fitsInVolume(hand.size, c.volume.half) ? YES : no('not_fit')
      }
      case 'put_on':
        if (!hand) return no('hand_empty')
        return hand.tools?.includes('cookware') ? YES : no('not_cookware')
      case 'empty':
        return accessOpen(host, containers.get(use.container)?.access) ? YES : no('requires_open')
      case 'fill': {
        const bowl = bowls.get(use.bowl)
        if (!bowl) return no('empty')
        if ((level.get(bowl.id) ?? 0) >= bowl.capacity - 1e-6) return no('bowl_full')
        if (!hand) return no('hand_empty')
        if (bowl.holds === 'water' && hand.liquid?.kind === 'water' && hand.liquid.closed) return no('requires_open')
        const fits = bowl.holds === 'water' ? hand.liquid?.kind === 'water' && hand.liquid.litres > 0 : accepts(bowl, hand)
        return fits ? YES : no('not_accepted')
      }
      case 'relieve':
        return drains.has(use.basin) ? drainVerdict(host, () => (handsAreFree(host) ? null : 'needs_free_hand'), () => drains.relieveBody(use, host)) : YES
      case 'wash':
      case 'drink':
        return routine ? no('busy') : sinkVerdict(use, spec, host, world.water.isFlowing(objectId, use.fixture))
      case 'plunge':
        return drainVerdict(host, () => drains.plungeBlocked(use, host), () => drains.plungeBody(use))
    }
  }

  /** A use of a basin with a trap: the host must lend what the drain needs, the use's own rule must hold, and the body must be able to take its pose. */
  const drainVerdict = (host: ItemControlsHost, rule: () => string | null, body: () => ControlBodyAction | null): Verdict => {
    const missing = drains.hostBlocked(host)
    if (missing) return no('host_lacks', { capability: missing })
    const broken = rule()
    if (broken) return no(broken)
    const action = body()
    if (!action) return no('needs_body')
    const why = useBody.blocked(action, host)
    return why ? no(why) : YES
  }

  /** The body takes the use's pose, then the use runs; when the body cannot, nothing of the use happens. */
  const withBody = (action: ControlBodyAction | null, host: ItemControlsHost, vars: Record<string, string>, run: (action: ControlBodyAction) => ItemControlResult): ItemControlResult => {
    if (!action) return { ok: false, text: world.t('needs_body', vars) }
    return useBody.begin(action, host) ? run(action) : { ok: false, text: world.t('body_busy', vars) }
  }

  /** A catalogue item's name in the content pack's strings (`item.<id>`), or its id in words. */
  const itemName = (id: string): string => {
    const text = world.t(`item.${id}`)
    return text === `item.${id}` ? id.replace(/_/g, ' ') : text
  }
  const reasonOf = (v: Extract<Verdict, { available: false }>, use: UseSpec, host: ItemControlsHost): string => {
    const words = { ...textVars(use, host), ...v.vars }
    return world.t(v.reason, words.need ? { ...words, need: itemName(words.need) } : words)
  }

  const textVars = (use: UseSpec, host: ItemControlsHost): Record<string, string> => ({
    name: name(),
    item: host.hand()?.name ?? '',
    bowl: world.t(`bowl.${use.do === 'fill' ? (bowls.get(use.bowl)?.holds ?? 'food') : 'food'}`),
  })

  const places = burnerPlaces(spec.burners ?? [])
  const labelOf = (use: UseSpec, host: ItemControlsHost): string => {
    const text = world.t((use.do === 'put_in' || use.do === 'put_on') && !host.hand() ? `use.${use.do}.none` : use.label, textVars(use, host))
    const place = use.do === 'put_on' ? burnerPlaceText(places.get(use.burner), (word) => world.t(word)) : ''
    return place ? `${text} (${place})` : text
  }

  const runUse = (use: UseSpec, host: ItemControlsHost): ItemControlResult => {
    const vars = textVars(use, host)
    switch (use.do) {
      case 'program': {
        world.setDevice(objectId, use.device, true)
        program = { use, left: use.seconds }
        return { ok: true, text: world.t('done_program', { ...vars, program: world.t(use.label), time: clock(use.seconds) }) }
      }
      case 'put_in': {
        const c = containers.get(use.container) as ContainerSpec
        return host.placeHand(c.volume.center) ? { ok: true, text: world.t('done_put_in', vars) } : { ok: false, text: world.t('not_fit', vars) }
      }
      case 'put_on': {
        const at = burners.get(use.burner)?.pos ?? [0, 0, 0]
        return host.placeHand([at[0], at[1] + ON_BURNER, at[2]]) ? { ok: true, text: world.t('done_put_on', vars) } : { ok: false, text: world.t('not_fit', vars) }
      }
      case 'empty': {
        const c = containers.get(use.container) as ContainerSpec
        const [cx, cy, cz] = c.volume.center
        const [hx, hy, hz] = c.volume.half
        const n = host.emptyInside([cx - hx, cy - hy, cz - hz], [cx + hx, cy + hy, cz + hz])
        return { ok: n > 0, text: world.t(n > 0 ? 'done_empty' : 'empty', { ...vars, n }) }
      }
      case 'fill':
        return fill(bowls.get(use.bowl) as BowlSpec, host, vars)
      case 'plunge':
        return withBody(drains.plungeBody(use), host, vars, (action) => drains.plunge(use, action))
      case 'relieve': {
        if (drains.has(use.basin)) return withBody(drains.relieveBody(use, host), host, vars, (action) => drains.relieve(use, host, action))
        const now = soil.get(use.basin) ?? 'clean'
        soil.set(use.basin, SOIL_RANK[use.kind] > SOIL_RANK[now] ? use.kind : now)
        return { ok: true, text: world.t(`done_relieve_${use.kind}`, vars) }
      }
      case 'wash':
      case 'drink':
        routine = sinkRoutines.start(use, host)
        return { ok: true, text: world.t(`started_${use.do}`, { ...vars, label: world.t(use.label, vars) }) }
    }
  }

  const fill = (bowl: BowlSpec, host: ItemControlsHost, vars: Record<string, string>): ItemControlResult => {
    const now = level.get(bowl.id) ?? 0
    const added = bowl.holds === 'water' ? host.pourHand(bowl.capacity - now) : bowl.capacity - now
    level.set(bowl.id, Math.min(bowl.capacity, now + added))
    return { ok: added > 0, text: world.t(added > 0 ? 'done_fill' : 'not_accepted', vars) }
  }

  const stopProgram = (): string => {
    if (!program) return ''
    world.setDevice(objectId, program.use.device, false)
    program = null
    return world.t('done_program_stop', { name: name() })
  }

  const stepRoutine = (dt: number): void => {
    const end = routine?.step(dt)
    if (!end) return
    routine = null
    const words = end.vars?.need ? { ...end.vars, need: itemName(end.vars.need) } : end.vars
    lastHost?.say(world.t(end.key, { name: name(), ...words }))
  }

  /** The gesture of the body for a use and the object-local point the hand goes to: the program's button, the inside of the bin, the bowl. */
  const gestureOf = (use: UseSpec): { gesture: BodyGesture; at: Vec3 } | null => {
    const gesture = GESTURE_OF_USE[use.do]
    if (!gesture) return null
    const at =
      use.do === 'program'
        ? devicePointOf(spec, use.device)
        : use.do === 'put_in' || use.do === 'empty'
          ? containers.get(use.container)?.volume.center
          : use.do === 'fill'
            ? bowls.get(use.bowl)?.center
            : use.do === 'put_on'
              ? burners.get(use.burner)?.pos
              : undefined
    return at ? { gesture, at: [at[0], at[1], at[2]] } : null
  }

  const visible = (use: UseSpec): boolean => use.do !== 'program' || program === null

  return {
    has: (id) => id.startsWith(PREFIX),
    list(host) {
      lastHost = host
      const entries: ItemControl[] = []
      if (program) entries.push({ id: `${PREFIX}stop`, label: world.t('use.program.stop', { name: name(), left: clock(program.left) }), available: true })
      for (const use of all.filter(visible)) {
        const v = verdict(use, host)
        const body = gestureOf(use)
        entries.push({ id: `${PREFIX}${use.id}`, label: labelOf(use, host), available: v.available, ...(v.available ? {} : { reason: reasonOf(v, use, host) }), ...(body ?? {}) })
      }
      return entries
    },
    run(id, host) {
      lastHost = host
      if (id === `${PREFIX}stop`) return { ok: program !== null, text: stopProgram() }
      const use = all.find((u) => `${PREFIX}${u.id}` === id)
      if (!use || !visible(use)) return { ok: false, text: '' }
      const v = verdict(use, host)
      return v.available ? runUse(use, host) : { ok: false, text: reasonOf(v, use, host) }
    },
    update(dt, host) {
      if (host) lastHost = host
      drains.update(dt, lastHost)
      useBody.update(dt)
      stepRoutine(dt)
      if (!program) return
      program.left -= dt
      if (program.left > 0) return
      const done = world.t('done_program_end', { name: name(), program: world.t(program.use.label) })
      world.setDevice(objectId, program.use.device, false)
      program = null
      lastHost?.say(done)
    },
    flushed(fixture, host) {
      if (host) lastHost = host
      if (drains.flushed(fixture, lastHost)) return
      const basin = cleans.get(fixture)
      if (!basin || soil.get(basin) === 'clean') return
      soil.set(basin, 'clean')
      lastHost?.say(world.t('done_clean', { name: name() }))
    },
    dispose(host) {
      drains.dispose(host ?? lastHost)
      useBody.end()
    },
    state: () => ({
      bowls: Object.fromEntries(level),
      soil: Object.fromEntries([...soil].map(([id, now]) => [id, drains.has(id) ? drains.soil(id) : now])),
      drains: drains.state(),
      program: program ? { use: program.use.id, device: program.use.device, left: program.left } : null,
      routine: routine?.use ?? null,
      body: useBody.pose,
    }),
  }
}
