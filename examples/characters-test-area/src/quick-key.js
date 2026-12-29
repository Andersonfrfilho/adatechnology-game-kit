// A key to press in time: it is shown large with a ring that closes on it, and whoever presses it before the ring is shut has done it. By the keyboard, by a click or by touch.
import { make } from './impact-panel.js'

/** @typedef {{ id: string, keys: readonly string[], seconds: number, label: string, onDone: (isRight: boolean) => void }} Ask */
/** @typedef {{ id: string, keys: readonly string[], code: string, seconds: number, left: number, onDone: (isRight: boolean) => void }} Asked */

const SIZE = 74
const RING_FROM = 1.9
const SHOWN_AFTER = 0.35
const COLOURS = { open: '#e0a030', right: '#57c46a', wrong: '#d04038' }
const nameOf = (/** @type {string} */ code) => code.replace('Key', '')

// the guns, the kicks and the room each hear their own letters: this one is there from the loading of the page, before any of them
/** @type {Set<(event: KeyboardEvent) => void>} */
const hearers = new Set()
window.addEventListener('keydown', (event) => hearers.forEach((hear) => hear(event)), true)

export function createQuickKey() {
  /** @type {Asked | null} */
  let asked = null
  let fades = 0
  const root = make('div', 'position:fixed;left:50%;top:56%;transform:translate(-50%,-50%);z-index:47;display:none;color:#fff;font:700 20px system-ui;text-align:center;text-shadow:0 2px 6px #000')
  root.dataset.quickKey = ''
  const face = make('div', `position:relative;margin:26px auto 14px;width:${SIZE}px;height:${SIZE}px;line-height:${SIZE}px;border-radius:50%;background:#14161ae6;font-size:38px;cursor:pointer;touch-action:manipulation`)
  const letter = make('span')
  const ring = make('div', 'position:absolute;inset:-4px;border-radius:50%;border:5px solid;pointer-events:none')
  const words = make('div')
  face.append(letter, ring)
  root.append(face, words)
  document.body.append(root)

  const paint = (/** @type {keyof typeof COLOURS} */ colour) => (ring.style.borderColor = COLOURS[colour])
  const finish = (/** @type {boolean} */ isRight) => {
    const { onDone } = /** @type {Asked} */ (asked)
    asked = null
    fades = SHOWN_AFTER
    ring.style.transform = 'scale(1)'
    paint(isRight ? 'right' : 'wrong')
    onDone(isRight)
  }
  const handleKey = (/** @type {KeyboardEvent} */ event) => {
    if (!asked || event.repeat || !asked.keys.includes(event.code)) return
    event.stopImmediatePropagation()
    if (event.cancelable) event.preventDefault()
    finish(event.code === asked.code)
  }
  const handlePointer = (/** @type {Event} */ event) => {
    if (!asked) return
    event.preventDefault()
    event.stopPropagation()
    finish(true)
  }
  for (const type of ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) face.addEventListener(type, (event) => event.stopPropagation())
  face.addEventListener('pointerdown', handlePointer)
  hearers.add(handleKey)

  return {
    /** What is asked for now (`id` of `ask`), or null. */
    get asks() { return asked?.id ?? null },
    get code() { return asked?.code ?? null },
    /**
     * One of `keys` within `seconds`; another of them is the wrong one, any other key is not its business. `onDone(isRight)`: pressed, or too late.
     * @param {Ask} request
     */
    ask({ id, keys, seconds, label, onDone }) {
      asked = { id, keys, code: keys[Math.floor(Math.random() * keys.length)], seconds, left: seconds, onDone }
      letter.textContent = nameOf(asked.code)
      words.textContent = label
      paint('open')
      root.style.display = 'block'
      fades = 0
    },
    /** It is of no use any more: neither done nor missed. */
    drop(/** @type {string} */ id) {
      if (asked?.id !== id) return
      asked = null
      root.style.display = 'none'
    },
    update(/** @type {number} */ delta) {
      if (!asked) {
        if (fades > 0 && (fades -= delta) <= 0) root.style.display = 'none'
        return
      }
      asked.left -= delta
      ring.style.transform = `scale(${1 + (RING_FROM - 1) * Math.max(0, asked.left / asked.seconds)})`
      if (asked.left <= 0) finish(false)
    },
    dispose() {
      hearers.delete(handleKey)
      root.remove()
    },
  }
}
