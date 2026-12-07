/**
 * The controls of one object for a host that moves the object's parts itself (a test room plays the parts' clips, a game its own animation): what the object's spec
 * says it does (its devices, fixtures, burners and fuel, run by an interactables world of its own fed by the mains), plus what it does with the player's hand or on
 * its own time (`ObjectSpec.uses`: a program, putting in, emptying, filling a bowl, relieving oneself). Data-driven: nothing here knows a TV from a toilet. Pure: no
 * three.js; the drawing of what the state shows (a screen's picture, a bowl's level, a fire) reads `state()`.
 */
import type { ItemControl, ItemControlResult, ItemControls, ItemControlsHost } from '@adatechnology/game-contracts'

import { createUses } from './object-uses'
import type { UsesState } from './object-uses'
import type { Action, ActiveEmitter, Interactable, InteractablesLocale, ObjectSpec, Strings, Vec3, WorldState } from './types'
import { createWorld } from './world'

/** The id the object has in its own world. */
export const CONTROLLED_OBJECT = 'object'
const MAINS = 'mains'
const MAINS_TANK = 'water'
const MAINS_GAS = 'gas'
/** The gas of the mains never runs out in the time a test goes on (kg). */
const MAINS_GAS_KG = 1e9

/** World interactions a host that moves the parts itself does on its own (opening, taking, reading, sitting) or that belong to a building (a breaker). */
const HOST_KINDS: ReadonlySet<Action['do']> = new Set(['toggle_part', 'open_container', 'take', 'read', 'sit', 'toggle_breaker'])

export interface ObjectControlsOptions {
  readonly spec: ObjectSpec
  readonly locale?: string
  /** The content pack's strings (`Household.strings`). */
  readonly strings?: Partial<Record<InteractablesLocale, Strings>>
  /** Whether the mains give power, water and gas. Default all three: a piece standing on its own in a test room is plugged in and piped. */
  readonly mains?: { readonly power?: boolean; readonly water?: boolean; readonly gas?: boolean }
}

/** What the object shows now, for its drawing. */
export interface ObjectControlsState extends UsesState {
  /** Screens on and powered, with their channel. */
  readonly screens: ReadonlyArray<{ readonly device: string; readonly channel: number }>
  /** Fires and smoke of its burners, object-local (the water runs from the parts the host moves). */
  readonly emitters: readonly ActiveEmitter[]
  /** Ids of its devices that are on and powered now (a wash running, a fridge's compressor): what turns and hums while they run. */
  readonly running?: readonly string[]
}

export interface ObjectControls extends ItemControls {
  state(): ObjectControlsState
  /** What the object is now as plain JSON (its world's `serialize`: parts, devices, water, a toilet's drain), for a save. */
  serialize(): WorldState
  /** Puts the object back where `serialize` found it. */
  load(state: WorldState): void
}

const PLUG_FALLBACK: Vec3 = [0, 0.3, 0]

/**
 * A wall socket at each plugged device's plug, when the mains give water one tank behind every fixture and, when they give gas, the gas a burner that takes `auto` fuel
 * draws from: the mains of a piece standing on its own. Without water there is no tank at all, since the world takes the first tank it is given as every fixture's default.
 */
function mainsSpec(spec: ObjectSpec, supply: { readonly water: boolean; readonly gas: boolean }): ObjectSpec {
  const plugged = (spec.devices ?? []).filter((d) => d.socket !== undefined && !d.circuit)
  const needsGas = supply.gas && (spec.burners ?? []).some((burner) => burner.fuel === 'auto')
  return {
    type: MAINS,
    sockets: plugged.map((d, i) => ({ id: `socket_${i}`, pos: d.plug ?? PLUG_FALLBACK })),
    tanks: supply.water ? [{ id: MAINS_TANK, capacity: 1e9 }] : [],
    ...(needsGas ? { fuels: [{ id: MAINS_GAS, kind: 'gas' as const, capacity: MAINS_GAS_KG }] } : {}),
  }
}

export function createObjectControls(options: ObjectControlsOptions): ObjectControls {
  const { spec } = options
  const forwarded = new Map<string, boolean>()
  const said: string[] = []
  let host: ItemControlsHost | null = null
  const world = createWorld({
    locale: options.locale ?? 'en',
    ...(options.strings ? { strings: options.strings } : {}),
    grid: options.mains?.power ?? true,
    takeContents: false,
    onEvent: (event) => {
      if (event.type === 'message') said.push(event.text)
      if (event.type === 'part' && event.object === CONTROLLED_OBJECT) forwardPart(event.part, event.target >= 0.5)
      if (event.type === 'fixture' && event.object === CONTROLLED_OBJECT && event.flowing) uses.flushed(event.fixture, host ?? undefined)
    },
  })
  /** A part the world moved goes to the host, once per change of where it is headed. */
  const forwardPart = (part: string, open: boolean): void => {
    if (forwarded.get(part) === open) return
    forwarded.set(part, open)
    host?.setPart(part, open)
  }
  const piped = options.mains?.water ?? true
  world.add(MAINS, mainsSpec(spec, { water: piped, gas: options.mains?.gas ?? true }), { x: 0, y: 0, z: 0, ry: 0 })
  if (piped) world.water.setDefaultTank(`${MAINS}:${MAINS_TANK}`)
  world.add(CONTROLLED_OBJECT, spec, { x: 0, y: 0, z: 0, ry: 0 })
  const uses = createUses({ spec, world, objectId: CONTROLLED_OBJECT })
  // a device a program runs (a washing machine) is started by its programs, not switched on bare
  const programmedDevices = new Set((spec.uses ?? []).flatMap((u) => (u.do === 'program' ? [u.device] : [])))
  const switchesOf = (device: string): string[] => [
    `device.${device}`,
    ...(spec.interactions ?? []).flatMap((i) => (i.action.do === 'toggle_device' && i.action.device === device ? [i.id] : [])),
  ]
  const programmed = new Set([...programmedDevices].flatMap(switchesOf).map((id) => `${CONTROLLED_OBJECT}:${id}`))
  const own = (i: Interactable): boolean => i.object === CONTROLLED_OBJECT && !HOST_KINDS.has(i.kind) && !programmed.has(i.id)
  const interactions = (): Interactable[] => world.interactables().filter(own)
  const lend = (lent: ItemControlsHost): void => {
    host = lent
  }

  return {
    list(lent) {
      lend(lent)
      // the object stands at the origin of its own world: an interaction's point is object-local, where the hand goes
      const fromWorld: ItemControl[] = interactions().map((i) => {
        const gesture = i.gesture
        return { id: i.id, label: i.label, available: i.available, ...(i.reason ? { reason: world.t(i.reason) } : {}), ...(gesture ? { gesture, at: [i.pos[0], i.pos[1], i.pos[2]] as const } : {}), ...(i.turn ? { turn: i.turn } : {}) }
      })
      return [...fromWorld, ...uses.list(lent)]
    },
    run(id, lent): ItemControlResult {
      lend(lent)
      if (uses.has(id)) return uses.run(id, lent)
      const found = interactions().find((i) => i.id === id)
      if (!found) return { ok: false, text: '' }
      said.length = 0
      const ok = world.act(id)
      return { ok, text: said.length > 0 ? said.join(' · ') : found.label }
    },
    update(dt, lent) {
      lend(lent)
      world.update(dt)
      uses.update(dt, lent)
    },
    state() {
      const screens = (spec.devices ?? [])
        .filter((d) => d.kind === 'screen' && world.power.isOn(CONTROLLED_OBJECT, d.id) && world.power.isPowered(CONTROLLED_OBJECT, d.id))
        .map((d) => ({ device: d.id, channel: world.power.channel(CONTROLLED_OBJECT, d.id) }))
      const emitters = world.emitters().filter((e) => e.object === CONTROLLED_OBJECT && e.kind !== 'water')
      const running = (spec.devices ?? []).filter((d) => world.power.isOn(CONTROLLED_OBJECT, d.id) && world.power.isPowered(CONTROLLED_OBJECT, d.id)).map((d) => d.id)
      return { ...uses.state(), screens, emitters, running }
    },
    serialize: () => world.serialize(),
    load: (state) => world.load(state),
    dispose() {
      uses.dispose(host ?? undefined)
      host = null
      world.remove(CONTROLLED_OBJECT)
      world.remove(MAINS)
    },
  }
}
