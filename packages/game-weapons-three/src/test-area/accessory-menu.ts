/**
 * The accessories of the gun in hand, on the screen: a line that says the key (it was three panels away, and was not found), and with the key the categories; a number opens one, then a number puts
 * a part on or takes it off (0 goes back). A category with more than the nine numbers goes on in a next one, so every part is reached by the keys. Plain DOM over the page, like the room's own signs.
 */
/** The categories of the menu, in the order it lists them. */
export const ACCESSORY_GROUPS = ['sights', 'stock', 'barrel', 'muzzle', 'beams', 'other'] as const
export type AccessoryGroup = (typeof ACCESSORY_GROUPS)[number]
export type AccessoryMenuItem = { readonly id: string; readonly name: string; readonly place: string; readonly group: AccessoryGroup; readonly on: boolean; /** The key that turns it on and off once it is on the gun. */ readonly key?: string }
export type AccessoryMenuText = { readonly title: string; readonly fitted: string; readonly keys: string; readonly turns: string; readonly back: string; readonly groups: Readonly<Record<AccessoryGroup, string>> }
/** The numbers of a page; 0 goes back. */
const PAGE = 9

export interface AccessoryMenu {
  readonly open: boolean
  /** What the gun takes; an empty list hides the line. */
  show(items: readonly AccessoryMenuItem[]): void
  toggle(open?: boolean): void
  /** A number with the menu open (0: back to the categories); false when nothing answers to it. */
  press(digit: number): boolean
  dispose(): void
}

const STYLE = `.acm{position:fixed;top:88px;right:calc(min(310px,34vw) + 16px);z-index:6;display:none;flex-direction:column;align-items:stretch;min-width:210px;font:13px/1.35 system-ui,sans-serif;color:#fff;background:rgba(18,20,24,.88);border:1px solid #2a2e36;border-radius:6px;max-height:calc(100vh - 230px);overflow:auto}
.acm button{all:unset;cursor:pointer;display:flex;gap:8px;align-items:center;padding:6px 10px}
.acm button:hover,.acm button:focus-visible{background:rgba(255,255,255,.12)}
.acm kbd{font:600 12px system-ui,sans-serif;color:#0b0c0e;background:#ffd23f;border-radius:3px;padding:0 6px}
.acm .acm-name{flex:1}
.acm small{color:#b8bec9}
.acm .on{color:#7ee08a;font-weight:600}
.acm p{margin:0;padding:6px 10px;color:#b8bec9;border-top:1px solid #2a2e36;font-size:12px}`

export const createAccessoryMenu = (text: AccessoryMenuText, key: string, choose: (id: string) => void): AccessoryMenu => {
  const root = document.createElement('div')
  root.className = 'acm'
  root.dataset['testid'] = 'accessory-menu'
  const style = document.createElement('style')
  style.textContent = STYLE
  const list = document.createElement('div')
  root.append(style, list)
  document.body.appendChild(root)
  let items: readonly AccessoryMenuItem[] = []
  let open = false
  /** The category open, by its place on the list; null: the categories. */
  let chosen: number | null = null
  const pages = (): { readonly name: string; readonly items: readonly AccessoryMenuItem[] }[] =>
    ACCESSORY_GROUPS.flatMap((group) => {
      const found = items.filter((item) => item.group === group)
      return Array.from({ length: Math.ceil(found.length / PAGE) }, (_, i) => ({ name: i === 0 ? text.groups[group] : `${text.groups[group]} ${i + 1}`, items: found.slice(i * PAGE, (i + 1) * PAGE) }))
    })
  const line = (label: string, name: string, note: string, act: () => void, on = false): HTMLButtonElement => {
    const button = document.createElement('button')
    button.type = 'button'
    const mark = document.createElement('kbd')
    mark.textContent = label
    const words = document.createElement('span')
    words.className = on ? 'acm-name on' : 'acm-name'
    words.textContent = name
    const small = document.createElement('small')
    small.textContent = note
    button.append(mark, words, small)
    // the page's own surface keeps the keys
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', act)
    return button
  }
  const draw = (): void => {
    root.style.display = items.length > 0 ? 'flex' : 'none'
    const worn = items.filter(({ on }) => on).length
    const rows = [line(key, text.title, `${worn}/${items.length}`, () => menu.toggle())]
    const listed = pages()
    const page = chosen === null ? undefined : listed[chosen]
    if (open && page) {
      page.items.forEach((item, i) => rows.push(line(String(i + 1), item.name, item.on ? (item.key ? `${text.fitted} · ${item.key} ${text.turns}` : text.fitted) : item.place, () => choose(item.id), item.on)))
      rows.push(line('0', text.back, page.name, () => menu.press(0)))
    } else if (open) {
      listed.forEach((each, i) => {
        const on = each.items.filter((item) => item.on).map((item) => item.name)
        rows.push(line(String(i + 1), each.name, on.length > 0 ? `${text.fitted}: ${on.join(', ')}` : String(each.items.length), () => menu.press(i + 1), on.length > 0))
      })
    }
    list.replaceChildren(...rows)
    if (open) {
      const help = document.createElement('p')
      help.textContent = text.keys
      list.append(help)
    }
  }
  const menu: AccessoryMenu = {
    get open() {
      return open && items.length > 0
    },
    show(next) {
      items = next
      if (items.length === 0) open = false
      // the gun changed: a category it no longer has is left
      if (chosen !== null && chosen >= pages().length) chosen = null
      draw()
    },
    toggle(wanted) {
      open = wanted ?? !open
      chosen = null
      draw()
    },
    press(digit) {
      if (!menu.open) return false
      const listed = pages()
      if (chosen === null) {
        if (digit < 1 || digit > listed.length) return false
        chosen = digit - 1
        draw()
        return true
      }
      if (digit === 0) {
        chosen = null
        draw()
        return true
      }
      const item = listed[chosen]?.items[digit - 1]
      if (!item) return false
      choose(item.id)
      return true
    },
    dispose: () => root.remove(),
  }
  return menu
}
