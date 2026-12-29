// What can be done right now, as buttons on the screen: each with its key, by click, by touch or by the key itself.
import { BUTTON, make } from './impact-panel.js'

const HOLDER = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);z-index:46;display:flex;gap:10px'
const LOOK = `${BUTTON};font-size:17px;padding:12px 18px;background:#14161ae6;border-color:#e0a030;text-shadow:0 1px 3px #000;touch-action:manipulation`
/** @type {Record<string, string>} */
const NAMES = { KeyE: 'E', Space: 'Espaço', KeyC: 'C', KeyG: 'G', CapsLock: 'Caps Lock' }
const HELD_FOR = 90

/** Presses a key of the page, as the keyboard would. */
export const pressKey = (/** @type {string} */ code) => {
  const send = (/** @type {'keydown' | 'keyup'} */ type) => globalThis.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }))
  send('keydown')
  setTimeout(() => send('keyup'), HELD_FOR)
}

/** `actions`: { id, label, code, when() }[]: each is on the screen while `when()` says so. A label may be a function. */
/** @param {readonly { id: string, label: string | (() => string), code: string, when: () => unknown }[]} actions */
export function createActionButtons(actions) {
  const root = make('div', HOLDER)
  const buttons = actions.map((action) => {
    const button = make('button', LOOK)
    button.dataset.action = action.id
    button.style.display = 'none'
    // before the view takes the mouse, and before the gun hears it
    for (const type of ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) button.addEventListener(type, (event) => event.stopPropagation())
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault()
      event.stopPropagation()
      pressKey(action.code)
    })
    root.append(button)
    return { action, button, isShown: false }
  })
  document.body.append(root)
  return {
    update() {
      for (const entry of buttons) {
        const { action, button } = entry
        const isShown = /** @type {boolean} */ (action.when())
        if (isShown) {
          const text = `${typeof action.label === 'function' ? action.label() : action.label} (${NAMES[action.code] ?? action.code})`
          if (button.textContent !== text) button.textContent = text
        }
        if (isShown === entry.isShown) continue
        entry.isShown = isShown
        button.style.display = isShown ? 'block' : 'none'
      }
    },
    dispose: () => root.remove(),
  }
}
