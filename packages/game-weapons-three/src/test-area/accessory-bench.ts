import type * as THREE_NS from 'three'
import type { BenchChange, ChoiceOption, HostTool, HostToolAttachment, ModuleControl, ModuleHost, ModuleLayer, ModuleMetric, ToolCommand } from '@adatechnology/game-contracts'
import type { Arsenal, FittedAttachment, MountKind } from '@adatechnology/game-weapons'
import { aimZoomOf } from '@adatechnology/game-weapons'
import { attachmentsKey } from '../attachments-key'
import { createAccessoryMenu, type AccessoryMenuItem } from './accessory-menu'
import type { AccessoryText } from './accessory-text'

/** The places of a weapon the bench offers accessories for, in the order the panel lists them. */
export const ACCESSORY_MOUNTS: readonly MountKind[] = ['muzzle', 'rail_top', 'rail_left', 'rail_right', 'rail_bottom', 'underbarrel', 'magazine', 'feed', 'sling', 'barrel']
/** Keys of the accessories. V (the stock) is the room's kick when the weapon has no stock that moves; the others are free in the room. */
export const ACCESSORY_KEYS = { light: 'KeyL', laser: 'KeyK', dot: 'Period', stock: 'KeyV', underbarrel: 'KeyU', menu: 'KeyT' } as const
const MENU_KEY = 'T'
/** What the keys are called on the menu. */
const SWITCH_KEYS = { light: 'L', laser: 'K', dot: '.' } as const
const FIT_PREFIX = 'fit_'
const NONE = 'none'
export const SUPPORTED_CONTROL_ID = 'supported_stance'
const ACTION_IDS = { light: 'toggle_light', laser: 'toggle_laser', dot: 'toggle_dot', stock: 'toggle_stock', underbarrel: 'switch_underbarrel' } as const
const SECONDARY_BUTTON = 2
const TEXT_FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export const accessoryControls = (text: AccessoryText): ModuleControl[] => [
  ...ACCESSORY_MOUNTS.map((mount): ModuleControl => ({ kind: 'choice', id: `${FIT_PREFIX}${mount}`, name: text.mounts[mount] ?? mount, options: [{ id: NONE, name: text.none }], default: NONE })),
  { kind: 'boolean', id: SUPPORTED_CONTROL_ID, name: text.supported.name, hint: text.supported.hint, default: false },
  ...(Object.keys(ACTION_IDS) as Array<keyof typeof ACTION_IDS>).map((key): ModuleControl => ({ kind: 'action', id: ACTION_IDS[key], name: text.actions[key].name, hint: text.actions[key].hint })),
]

export const accessoryLayers = (text: AccessoryText): ModuleLayer[] => [
  { id: 'attachments', name: text.layers.attachments },
  { id: 'beams', name: text.layers.beams },
]

export const accessoryMetrics = (text: AccessoryText, tool: () => HostTool): ModuleMetric[] => [
  { id: 'weapon_mass', name: text.metrics.mass, unit: 'kg', digits: 2, read: () => tool().mass ?? 0 },
  { id: 'aim_time', name: text.metrics.aim, unit: 's', digits: 2, read: () => tool().aimSeconds ?? 0 },
  { id: 'accessories_fitted', name: text.metrics.fitted, digits: 0, read: () => (tool().attachments ?? []).length },
  { id: 'suppressed', name: text.metrics.suppressed, read: () => (tool().suppressed ? text.yes : text.no) },
]

/** The share of the way to the eye by which the crosshair is out. */
const CROSSHAIR_OUT = 0.6

export interface AccessoryBenchOptions {
  readonly arsenal: Arsenal
  readonly host: ModuleHost
  readonly text: AccessoryText
  /** The right button does not aim now (it fires the other hand's gun). */
  readonly unsighted?: () => boolean
}

export interface AccessoryBench {
  /** Gives it a change of the bench (a choice of accessory for a mount, a button); false when the change is not one of its own. */
  handleChange(change: BenchChange): boolean
  /** How far the weapon is brought to the eye by the right button: 0 at the hip, 1 aimed (it eases over the weapon's time to the sights). */
  readonly aimProgress: number
  dispose(): void
}

const fittedOf = (parts: readonly HostToolAttachment[] | undefined): FittedAttachment[] =>
  (parts ?? []).map((part) => ({ id: part.id, mount: part.mount as MountKind, ...(part.integral ? { integral: true } : {}), ...(part.on === undefined ? {} : { on: part.on }) }))

const fillText = (template: string, vars: Record<string, string>): string => template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')

/**
 * The accessory bench of the weapons area: a choice per mount that fits and removes what is compatible with the weapon in hand (and only that), the keys of the light (L), the laser (K),
 * the stock (V) and the launcher under the barrel (U), and the right mouse button, which aims: the camera zooms by the optic that is fitted (or by the iron sights of the weapon's category,
 * `rules.aim.ironSightZoom`), over the seconds the weapon takes to the sights.
 */
export function createAccessoryBench(options: AccessoryBenchOptions): AccessoryBench {
  const { arsenal, host, text } = options
  const camera = host.camera as THREE_NS.PerspectiveCamera
  const bench = host.bench
  const pending = new Map<MountKind, string>()
  let signature = ''
  let aiming = false
  let aimProgress = 0
  let crosshairNow = 1
  let baseFov = camera.fov
  let appliedZoom = 1

  const nameOf = (id: string): string => text.attachments[id] ?? arsenal.attachments.get(id)?.name ?? id

  const offers = (tool: HostTool, mount: MountKind): ChoiceOption[] => {
    const fitted = fittedOf(tool.attachments)
    const here = fitted.find((part) => part.mount === mount)
    const choices: ChoiceOption[] = [{ id: NONE, name: text.none }]
    if (here) choices.push({ id: here.id, name: nameOf(here.id) })
    for (const def of arsenal.attachments.values()) {
      if (def.id === here?.id || !arsenal.canFit(tool.weapon, def.id, { fitted, mount }).ok) continue
      choices.push({ id: def.id, name: nameOf(def.id) })
    }
    return choices
  }

  let listed: readonly (AccessoryMenuItem & { readonly mount: MountKind })[] = []
  const pick = (id: string): void => {
    const item = listed.find((each) => each.id === id)
    if (!item) return
    pending.set(item.mount, item.on ? NONE : item.id)
    settle()
  }
  const menu = createAccessoryMenu(text.menu, MENU_KEY, pick)
  const refresh = (): void => {
    const tool = host.tool()
    const next = `${tool.weapon}|${attachmentsKey(tool.attachments)}`
    if (next === signature) return
    signature = next
    const def = arsenal.weapons.get(tool.weapon)
    const found: (AccessoryMenuItem & { readonly mount: MountKind })[] = []
    for (const mount of ACCESSORY_MOUNTS) {
      const has = (def?.mounts ?? []).some((place) => place.kind === mount)
      const here = (tool.attachments ?? []).find((part) => part.mount === mount)
      const choices = offers(tool, mount)
      const isFixed = here?.integral === true
      // all that goes there, in the catalogue's order, what is on it now or not: the numbers stay, and one takes the other's place
      const others = fittedOf(tool.attachments).filter((part) => part.mount !== mount)
      if (has && !isFixed) for (const { id } of arsenal.attachments.values()) if (id === here?.id || arsenal.canFit(tool.weapon, id, { fitted: others, mount }).ok) {
        const name = nameOf(id)
        const turns = (['light', 'laser', 'dot'] as const).find((kind) => isKind(id, kind))
        found.push({ id, name, place: text.mounts[mount] ?? mount, on: here?.id === id, mount, ...(turns ? { key: SWITCH_KEYS[turns] } : {}) })
      }
      bench?.patch(`${FIT_PREFIX}${mount}`, { hidden: !has, disabled: isFixed, options: choices, ...(pending.has(mount) ? {} : { value: here?.id ?? NONE }) })
    }
    listed = found
    menu.show(listed)
  }

  const refuse = (mount: MountKind, reason: string | undefined): void => {
    host.log(fillText(text.fitRefused, { mount: text.mounts[mount] ?? mount, weapon: arsenal.name(host.tool().weapon), reason: reason ?? '' }), { mount, reason })
    pending.delete(mount)
    signature = ''
  }

  const settle = (): void => {
    for (const [mount, wanted] of pending) {
      const here = (host.tool().attachments ?? []).find((part) => part.mount === mount && !part.integral)
      if (here?.id === wanted || (!here && wanted === NONE)) {
        pending.delete(mount)
        continue
      }
      const request: ToolCommand = here ? { type: 'remove', attachment: here.id } : { type: 'fit', attachment: wanted, mount }
      const result = host.command?.(request)
      if (!result || (!result.ok && result.reason !== 'busy')) refuse(mount, result?.reason)
      if (result?.reason === 'busy') return
    }
  }

  const isKind = (id: string, kind: 'light' | 'laser' | 'dot'): boolean => {
    const def = arsenal.attachments.get(id)
    return kind === 'dot' ? def?.optic?.switched === true : def?.kind === kind
  }
  const hasKind = (kind: 'light' | 'laser' | 'dot'): boolean => (host.tool().attachments ?? []).some(({ id }) => isKind(id, kind))
  const hasLauncher = (): boolean => (host.tool().attachments ?? []).some((part) => arsenal.attachments.get(part.id)?.launcher !== undefined)

  const toggleKind = (kind: 'light' | 'laser' | 'dot'): void => {
    const part = (host.tool().attachments ?? []).find(({ id }) => isKind(id, kind))
    if (!part) host.log(kind === 'light' ? text.noLight : kind === 'laser' ? text.noLaser : text.noDot)
    else host.command?.({ type: 'toggle', attachment: part.id })
  }

  const toggleStock = (): boolean => {
    const tool = host.tool()
    const kind = arsenal.weapons.get(tool.weapon)?.stock?.kind
    if (kind === undefined || kind === 'fixed' || kind === 'none') return false
    host.command?.({ type: 'stock', state: tool.stock === 'collapsed' ? 'extended' : 'collapsed' })
    return true
  }

  const switchUnderbarrel = (): void => {
    const tool = host.tool()
    if (!hasLauncher()) host.log(text.noLauncher)
    else host.command?.({ type: 'underbarrel', on: tool.underbarrelActive !== true })
  }

  const act = (id: string): boolean => {
    if (id === ACTION_IDS.light) toggleKind('light')
    else if (id === ACTION_IDS.laser) toggleKind('laser')
    else if (id === ACTION_IDS.dot) toggleKind('dot')
    else if (id === ACTION_IDS.stock) {
      if (!toggleStock()) host.log(text.noStock)
    } else if (id === ACTION_IDS.underbarrel) switchUnderbarrel()
    else return false
    return true
  }

  // the optic fitted, else the iron sights of the weapon's category: every gun closes the view in when it aims, not only one with a scope
  const zoomOf = (tool: HostTool): number => aimZoomOf(arsenal, tool.weapon, tool.attachments?.map((part) => part.id))

  const aims = (tool: HostTool): boolean => {
    // a weapon in each hand is held out: the right button is the left hand's trigger
    if (tool.offHand) return false
    const kind = arsenal.weapons.get(tool.weapon)?.action.kind
    return kind === 'firearm' || kind === 'launcher'
  }

  const setAim = (on: boolean): void => {
    if (on === aiming) return
    aiming = on
    host.command?.({ type: 'stance', aiming: on })
  }

  const follow = (dt: number): void => {
    const tool = host.tool()
    const seconds = Math.max(0.05, tool.aimSeconds ?? 0.2)
    const before = aimProgress
    aimProgress = Math.max(0, Math.min(1, aimProgress + (aiming ? dt : -dt) / seconds))
    if (aimProgress !== before) host.setShoulderAim?.(aimProgress)
    const crosshair = host.player().cameraMode === 'first' && !options.unsighted?.() ? 1 - Math.min(1, aimProgress / CROSSHAIR_OUT) : 1
    if (crosshair !== crosshairNow) host.setCrosshair?.((crosshairNow = crosshair))
    const zoom = 1 + (zoomOf(tool) - 1) * aimProgress
    if (Math.abs(zoom - appliedZoom) < 1e-4) return
    if (appliedZoom === 1) baseFov = camera.fov
    appliedZoom = zoom
    camera.fov = zoom === 1 ? baseFov : (2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) / zoom) * 180) / Math.PI
    camera.updateProjectionMatrix()
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    // someone else holds the player (at the wheel of a vehicle): L, K, U and V are theirs
    if (host.playerHeld?.()) return
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || TEXT_FIELDS.has((event.target as HTMLElement | null)?.tagName ?? '')) return
    const number = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1]
    const chosen = menu.open && number ? listed[Number(number) - 1] : undefined
    // a key the weapon has nothing for goes on to the room (U: the aimed piece's actions, L: sit, K: kick), not to a "no launcher" note
    const handled =
      event.code === ACCESSORY_KEYS.menu ? listed.length > 0 && (menu.toggle(), true)
      : chosen ? (pick(chosen.id), true)
      : event.code === ACCESSORY_KEYS.light ? hasKind('light') && act(ACTION_IDS.light)
      : event.code === ACCESSORY_KEYS.laser ? hasKind('laser') && act(ACTION_IDS.laser)
      : event.code === ACCESSORY_KEYS.dot ? hasKind('dot') && act(ACTION_IDS.dot)
      : event.code === ACCESSORY_KEYS.underbarrel ? hasLauncher() && act(ACTION_IDS.underbarrel)
      : event.code === ACCESSORY_KEYS.stock && toggleStock()
    if (!handled) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  // only the room's own surface aims: a click on a panel, an input or an overlay is left alone
  const isOnRoom = (event: MouseEvent): boolean => Boolean(document.pointerLockElement) || event.target instanceof HTMLCanvasElement
  const onMouseDown = (event: MouseEvent): void => {
    if (event.button !== SECONDARY_BUTTON || !isOnRoom(event) || !aims(host.tool())) return
    event.preventDefault()
    event.stopImmediatePropagation()
    setAim(true)
  }
  const onMouseUp = (event: MouseEvent): void => {
    if (event.button === SECONDARY_BUTTON) setAim(false)
  }
  const onBlur = (): void => setAim(false)

  // capture phase: the room grabs on the right button and kicks on V, and these win only where the weapon in hand has something to do with them
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('mousedown', onMouseDown, true)
  window.addEventListener('mouseup', onMouseUp)
  window.addEventListener('blur', onBlur)
  const offFrame = host.onFrame((dt) => {
    refresh()
    settle()
    follow(dt)
  })
  const offEvents = host.on((event) => {
    if (event.type === 'attachment') {
      const template = event.action === 'fit' ? text.fitting : event.action === 'remove' ? text.removing : text.broke
      host.log(fillText(template, { attachment: nameOf(event.attachment), weapon: arsenal.name(event.weapon), seconds: String(event.duration ?? 0) }), { attachment: event.attachment, action: event.action })
    }
    if (event.type !== 'tool') return
    pending.clear()
    setAim(false)
    bench?.patch(SUPPORTED_CONTROL_ID, { value: false })
    signature = ''
  })

  return {
    get aimProgress() {
      return aimProgress
    },
    handleChange(change) {
      if (change.kind === 'action') return act(change.id)
      if (change.kind === 'control' && change.id === SUPPORTED_CONTROL_ID && typeof change.value === 'boolean') {
        host.command?.({ type: 'stance', supported: change.value })
        return true
      }
      if (change.kind !== 'control' || !change.id.startsWith(FIT_PREFIX) || typeof change.value !== 'string') return false
      const mount = change.id.slice(FIT_PREFIX.length) as MountKind
      pending.set(mount, change.value)
      settle()
      return true
    },
    dispose() {
      if (crosshairNow !== 1) host.setCrosshair?.(1)
      if (aimProgress > 0) host.setShoulderAim?.(0)
      menu.dispose()
      offFrame()
      offEvents()
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('mousedown', onMouseDown, true)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('blur', onBlur)
      if (appliedZoom !== 1) {
        camera.fov = baseFov
        camera.updateProjectionMatrix()
      }
    },
  }
}
