import type { CarriedSlot } from './carry-plan'

/** What a line is of: a gun by where it is carried, or the shield. */
export type CarryEntry = CarriedSlot | 'shield'
/** A gun on the body, or the shield, as its line says it. */
export type CarryLine = { readonly slot: CarryEntry; readonly name: string; readonly place: string; readonly inHand: boolean; /** Rounds in it, and magazines left in its own pouch. */ readonly rounds: string; readonly spares: string }
export type CarryMenuText = { readonly title: string; readonly keys: string; readonly choose: string }
/** The guns the body carries, always on the screen: what each has left and where it is; `open`, the numbers draw them. */
export type CarryMenu = { readonly open: boolean; show(lines: readonly CarryLine[]): void; toggle(open: boolean): void; /** Why what was asked for is not done, under the crosshair for a moment: the side panel is shut while one plays. */ say(line: string): void; dispose(): void }

const STYLE = `.cym{position:fixed;left:8px;bottom:112px;z-index:6;display:none;gap:4px;flex-direction:column;align-items:flex-start;font:12px/1.3 system-ui,sans-serif;color:#fff;pointer-events:none}
.cym ul{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}
.cym li{pointer-events:auto;cursor:pointer;display:grid;grid-template-columns:auto 1fr;gap:1px 7px;padding:5px 9px;width:238px;box-sizing:border-box;background:rgba(18,20,24,.82);border:1px solid #333a45;border-radius:6px}
.cym li.on{border-color:#7ee08a}
.cym.open li{border-color:#ffd23f}
.cym kbd{grid-row:1/3;align-self:center;font:600 12px system-ui,sans-serif;color:#0b0c0e;background:#ffd23f;border-radius:3px;padding:1px 6px}
.cym b{font-weight:600}
.cym small{color:#b8bec9}
.cym p{margin:0;padding:3px 9px;width:238px;box-sizing:border-box;background:rgba(18,20,24,.82);border-radius:6px;color:#b8bec9}
.cym-say{position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:7;max-width:min(480px,90vw);padding:7px 14px;background:rgba(18,20,24,.88);border:1px solid #ffd23f;border-radius:6px;font:600 14px/1.35 system-ui,sans-serif;color:#fff;text-align:center;pointer-events:none}
.cym-say:empty{display:none}`
/** How long a line stays under the crosshair, milliseconds. */
const SAID_FOR = 3200

export const createCarryMenu = (text: CarryMenuText, choose: (slot: CarryEntry) => void): CarryMenu => {
  const root = document.createElement('div')
  root.className = 'cym'
  root.dataset['testid'] = 'carry-menu'
  const style = document.createElement('style')
  style.textContent = STYLE
  const help = document.createElement('p')
  const list = document.createElement('ul')
  root.append(style, help, list)
  const said = document.createElement('div')
  said.className = 'cym-say'
  said.setAttribute('role', 'status')
  document.body.append(root, said)
  let hush: ReturnType<typeof setTimeout> | undefined
  let open = false
  let shown = ''
  const word = (tag: 'b' | 'small' | 'kbd', value: string): HTMLElement => {
    const element = document.createElement(tag)
    element.textContent = value
    return element
  }
  const settle = (): void => {
    root.classList.toggle('open', open)
    help.textContent = open ? text.choose : text.keys
  }
  settle()
  return {
    get open() {
      return open
    },
    show(lines) {
      const now = JSON.stringify(lines)
      if (now === shown) return
      shown = now
      root.style.display = lines.length > 1 ? 'flex' : 'none'
      if (lines.length < 2) open = false
      list.replaceChildren(...lines.map(({ slot, name, place, inHand, rounds, spares }, i) => {
        const line = document.createElement('li')
        line.dataset['slot'] = slot
        line.className = inHand ? 'on' : ''
        line.append(word('kbd', String(i + 1)), word('b', [name, rounds].filter(Boolean).join(' · ')), word('small', [place, spares].filter(Boolean).join(' · ')))
        line.addEventListener('mousedown', (event) => event.preventDefault())
        line.addEventListener('click', () => choose(slot))
        return line
      }))
      settle()
    },
    toggle(next) {
      open = next && shown !== '' && root.style.display !== 'none'
      settle()
    },
    say(line) {
      clearTimeout(hush)
      said.textContent = line
      hush = setTimeout(() => said.replaceChildren(), SAID_FOR)
    },
    dispose() {
      clearTimeout(hush)
      root.remove()
      said.remove()
    },
  }
}
