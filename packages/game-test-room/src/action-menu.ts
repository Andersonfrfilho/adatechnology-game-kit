/**
 * The action menu (U by default): everything that can be done with the piece aimed at, each with its own key; a number or a click does it, Esc or U closes.
 */
import type { ItemControl, ItemSeat } from '@adatechnology/game-contracts'
import type { RoomText } from './inventory-types'

/** What the room found out about the aimed piece. */
export type ActionTarget = {
  readonly seats: readonly ItemSeat[]
  readonly canGrab: boolean
  readonly canPush: boolean
  readonly canOpen: boolean
  readonly canStore: boolean
  /** The weapon the piece equips, when it is one. */
  readonly weaponId?: string
  /** What the piece itself does (`TestableItem.controls`): a TV turned on, a tap opened, a washing machine run. */
  readonly controls?: readonly ItemControl[]
  /** What the aim lands on inside the piece (a carton on the shelf of an open fridge, a letter in a mailbox): taken, or read when it is read. */
  readonly contents?: { readonly name: string; readonly canRead: boolean }
}

export type ActionRunners = {
  sit(pose: ItemSeat['pose']): void
  grab(): void
  push(): void
  open(): void
  store(): void
  equip(weaponId: string): void
  control(id: string): void
  takeContents(): void
  readContents(): void
}

export type ActionKeys = { readonly sit: string; readonly grab: string; readonly store: string; readonly equip: string }

export type ActionEntry = {
  readonly id: string
  readonly label: string
  readonly keyLabel: string
  /** False: listed greyed with `reason`, not run. Default true. */
  readonly available?: boolean
  readonly reason?: string
  run(): void
}

const keyName = (code: string): string => code.replace(/^Key/, '')

/** The actions the piece allows, in the order the menu lists them. */
export function listActions(target: ActionTarget, run: ActionRunners, keys: ActionKeys, t: RoomText): ActionEntry[] {
  const entries: ActionEntry[] = []
  const add = (id: string, keyLabel: string, action: () => void, vars?: Record<string, string>): void => {
    entries.push({ id, label: t(`act.menu.${id}`, vars), keyLabel, run: action })
  }
  const hold = (key: string): string => t('act.menu.hold', { key })
  const inside = target.contents
  if (inside) {
    add('take', 'E', run.takeContents, { name: inside.name })
    if (inside.canRead) add('read', 'E', run.readContents, { name: inside.name })
  }
  if (target.seats.some((seat) => seat.pose === 'sit')) add('sit', keyName(keys.sit), () => run.sit('sit'))
  if (target.seats.some((seat) => seat.pose === 'lie')) add('lie', hold(keyName(keys.sit)), () => run.sit('lie'))
  if (target.canOpen) add('open', 'E', run.open)
  for (const control of target.controls ?? []) {
    entries.push({ id: `control:${control.id}`, label: control.label, keyLabel: 'E', available: control.available, ...(control.reason ? { reason: control.reason } : {}), run: () => run.control(control.id) })
  }
  if (target.canGrab) add('grab', 'E', run.grab)
  if (target.canPush) add('push', 'E', run.push)
  if (target.canStore) add('store', keyName(keys.store), run.store)
  if (target.weaponId) {
    const weaponId = target.weaponId
    add('equip', keyName(keys.equip), () => run.equip(weaponId))
  }
  return entries
}

export type ActionMenuOptions = {
  readonly container: HTMLElement
  readonly t: RoomText
  readonly keys: readonly string[]
  /** The aimed piece's name and actions, read each time the menu opens; null when nothing is aimed at. */
  readonly entries: () => { readonly title: string; readonly entries: readonly ActionEntry[] } | null
  readonly onOpen?: (open: boolean) => void
  /** Called when there is nothing to list. */
  readonly onNothing?: () => void
}

export type ActionMenu = {
  readonly element: HTMLElement
  readonly open: boolean
  toggle(open?: boolean): boolean
  /** Opens the menu on `entries` (the choice E offers), the first one picked: E or Enter runs the picked one, the arrows move it. */
  choose(title: string, entries: readonly ActionEntry[]): void
  /** A key down while the menu may be open; true when the menu took it. */
  handleKey(code: string, modifiers: { readonly repeat: boolean; readonly ctrl: boolean }): boolean
}

const CSS = `
.tr-actions{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:240px;display:none;flex-direction:column;gap:4px;z-index:30;pointer-events:auto;background:rgba(12,14,19,.88);border:1px solid #2c313b;border-radius:8px;padding:8px;color:#e8eaee;font:13px/1.4 system-ui,sans-serif}
.tr-actions.open{display:flex}
.tr-actions h3{margin:0 0 4px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#9aa3b2}
.tr-actions button{display:flex;flex-wrap:wrap;gap:0 8px;align-items:center;text-align:left;background:#232831;border:1px solid #3a404c;color:inherit;border-radius:5px;padding:4px 8px;cursor:pointer;font:inherit}
.tr-actions button span{flex:1}.tr-actions kbd{color:#ffd23f;font:inherit;font-weight:700}
.tr-actions button.picked{border-color:#ffd23f;background:#33302a}
.tr-actions button:disabled{cursor:default;opacity:.55}
.tr-actions button small{flex-basis:100%;color:#9aa3b2;font-size:11px}
`
/** Keys that run the picked entry of an open menu. */
const CONFIRM_KEYS: readonly string[] = ['Enter', 'NumpadEnter', 'KeyE']

const buttonOf = (entry: ActionEntry, index: number, choose: (index: number) => void): HTMLButtonElement => {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.action = entry.id
  button.disabled = entry.available === false
  const label = document.createElement('span')
  label.textContent = `${index + 1}. ${entry.label}`
  const key = document.createElement('kbd')
  key.textContent = entry.keyLabel
  button.append(label, key)
  if (entry.available === false && entry.reason) {
    const reason = document.createElement('small')
    reason.textContent = entry.reason
    button.append(reason)
  }
  button.onclick = () => choose(index)
  return button
}

export function createActionMenu(o: ActionMenuOptions): ActionMenu {
  const element = document.createElement('div')
  element.className = 'tr-panel tr-actions'
  element.dataset.actionMenu = ''
  const style = document.createElement('style')
  style.textContent = CSS
  element.appendChild(style)
  o.container.appendChild(element)
  let isOpen = false
  let current: readonly ActionEntry[] = []
  let buttons: HTMLButtonElement[] = []
  let picked = -1

  const pick = (index: number): void => {
    picked = index
    buttons.forEach((button, at) => button.classList.toggle('picked', at === index))
  }
  const show = (title: string, entries: readonly ActionEntry[], picking: boolean): void => {
    current = entries
    const heading = document.createElement('h3')
    heading.textContent = title
    buttons = current.map((entry, index) => buttonOf(entry, index, choose))
    element.replaceChildren(style, heading, ...buttons)
    pick(picking ? current.findIndex((entry) => entry.available !== false) : -1)
    isOpen = true
    element.classList.add('open')
    o.onOpen?.(true)
  }
  const close = (): void => {
    if (!isOpen) return
    isOpen = false
    element.classList.remove('open')
    o.onOpen?.(false)
  }
  const toggle = (open: boolean = !isOpen): boolean => {
    if (open === isOpen) return isOpen
    if (!open) {
      close()
      return false
    }
    const found = o.entries()
    if (!found || found.entries.length === 0) {
      o.onNothing?.()
      return false
    }
    show(found.title, found.entries, false)
    return true
  }
  const choose = (index: number): void => {
    const entry = current[index]
    if (!entry || entry.available === false) return
    close()
    entry.run()
  }
  const move = (step: number): void => {
    const n = current.length
    for (let k = 1; k <= n; k++) {
      const at = (((picked + step * k) % n) + n) % n
      if (current[at]?.available !== false) return pick(at)
    }
  }

  return {
    element,
    get open() {
      return isOpen
    },
    toggle,
    choose: (title, entries) => show(title, entries, true),
    handleKey(code, { repeat, ctrl }) {
      if (ctrl) return false
      if (o.keys.includes(code)) {
        if (!repeat) toggle()
        return true
      }
      if (!isOpen) return false
      if (code === 'Escape') close()
      if (code === 'ArrowDown' || code === 'ArrowUp') move(code === 'ArrowDown' ? 1 : -1)
      if (CONFIRM_KEYS.includes(code) && !repeat && picked >= 0) choose(picked)
      const digit = /^Digit([1-9])$/.exec(code)
      if (digit) choose(Number(digit[1]) - 1)
      return true
    },
  }
}
