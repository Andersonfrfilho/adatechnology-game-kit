/**
 * The accessories of the gun in hand, on the screen: a line that says the key (it was three panels away, and was not found), and with the key the list, each with the number that puts it on or
 * takes it off. Plain DOM over the page, like the room's own signs.
 */
export type AccessoryMenuItem = { readonly id: string; readonly name: string; readonly place: string; readonly on: boolean; /** The key that turns it on and off once it is on the gun. */ readonly key?: string }
export type AccessoryMenuText = { readonly title: string; readonly fitted: string; readonly keys: string; readonly turns: string }

export interface AccessoryMenu {
  readonly open: boolean
  /** What the gun takes; an empty list hides the line. */
  show(items: readonly AccessoryMenuItem[]): void
  toggle(open?: boolean): void
  dispose(): void
}

const STYLE = `.acm{position:fixed;top:44px;right:calc(min(310px,34vw) + 16px);z-index:6;display:none;flex-direction:column;align-items:stretch;min-width:210px;font:13px/1.35 system-ui,sans-serif;color:#fff;background:rgba(18,20,24,.88);border:1px solid #2a2e36;border-radius:6px;max-height:70vh;overflow:auto}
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
    if (open) {
      items.forEach((item, i) => rows.push(line(i < 9 ? String(i + 1) : '·', item.name, item.on ? (item.key ? `${text.fitted} · ${item.key} ${text.turns}` : text.fitted) : item.place, () => choose(item.id), item.on)))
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
      draw()
    },
    toggle(wanted) {
      open = wanted ?? !open
      draw()
    },
    dispose: () => root.remove(),
  }
  return menu
}
