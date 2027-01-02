// The panel of the impact room: what comes in, how it behaves and the buttons of the bench. Tab opens and closes it (the mouse belongs to the view while it is closed).
const STYLE = 'position:fixed;top:12px;right:12px;z-index:45;width:290px;max-height:calc(100vh - 24px);overflow:auto;box-sizing:border-box;padding:14px;border-radius:10px;background:#14161aee;color:#eee;font:14px system-ui;display:flex;flex-direction:column;gap:10px'
/** A page that runs evenly again: so many frames in a row under so many ms; waited for at most this long (ms). */
const SETTLED = { frame: 50, frames: 12, most: 6000 }
export const BUTTON = 'font:600 13px system-ui;padding:9px 8px;border-radius:7px;border:1px solid #3b4048;background:#262a31;color:#eee;cursor:pointer'

/**
 * @template {keyof HTMLElementTagNameMap} Tag
 * @param {Tag} tag
 */
export const make = (tag, css = '', text = '') => {
  const element = document.createElement(tag)
  element.style.cssText = css
  element.textContent = text
  return element
}

/** `choices`: id → { label, value, options: [value, label, isOff?][] }. `scenes`, `actions`: [id, label][]; `toggles`: id → { label, value }. */
/**
 * @param {{
 *   choices: Record<string, { label: string, value: string | number, options: [value: string | number, label: string, isOff?: boolean][] }>,
 *   scenes: [id: string, label: string][],
 *   actions: [id: string, label: string][],
 *   toggles: Record<string, { label: string, value: boolean }>,
 *   onScene: (id: string) => void,
 *   onChoice: (id: string, value: string) => void,
 *   onAction: (id: string) => void,
 *   onToggle: (id: string, isOn: boolean) => void,
 * }} options
 */
export function createPanel({ choices, scenes, actions, toggles, onScene, onChoice, onAction, onToggle }) {
  const root = make('div', STYLE)
  const hint = make('div', 'position:fixed;top:12px;right:12px;z-index:44;padding:6px 10px;border-radius:7px;background:#14161acc;color:#ddd;font:13px system-ui;pointer-events:none', 'Tab: painel')
  const line = make('div', 'position:fixed;left:14px;bottom:14px;z-index:44;padding:6px 10px;border-radius:7px;background:#14161acc;color:#ddd;font:13px system-ui;pointer-events:none;white-space:pre-line')
  /** @type {Record<string, HTMLSelectElement>} */
  const selects = {}
  const values = Object.fromEntries(Object.entries(choices).map(([id, { value }]) => [id, value]))
  const grid = () => make('div', 'display:grid;grid-template-columns:1fr 1fr;gap:6px')
  /** @param {string} label @param {(button: HTMLButtonElement) => void} act */
  const press = (label, act) => {
    const button = make('button', BUTTON, label)
    button.addEventListener('click', () => { act(button); button.blur() })
    return button
  }

  root.append(make('b', 'font-size:15px', 'Cena'))
  const sceneButtons = new Map()
  const sceneGrid = grid()
  for (const [id, label] of scenes) {
    const button = press(label, () => onScene(id))
    sceneButtons.set(id, button)
    sceneGrid.append(button)
  }
  root.append(sceneGrid)
  for (const [id, { label, options }] of Object.entries(choices)) {
    const row = make('label', 'display:flex;justify-content:space-between;align-items:center;gap:8px', label)
    const select = make('select', 'font:13px system-ui;padding:5px;border-radius:6px;background:#262a31;color:#eee;border:1px solid #3b4048;width:165px')
    for (const [value, text, isOff] of options) {
      const option = make('option', '', text)
      option.value = String(value)
      option.disabled = Boolean(isOff)
      select.append(option)
    }
    select.value = String(values[id])
    selects[id] = select
    select.addEventListener('change', () => {
      values[id] = select.value
      onChoice(id, select.value)
      select.blur()
    })
    row.append(select)
    root.append(row)
  }
  const toggleGrid = grid()
  for (const [id, { label, value }] of Object.entries(toggles)) {
    let isOn = value
    const paint = (/** @type {HTMLButtonElement} */ button) => { button.style.background = isOn ? '#8a5a1c' : '#262a31' }
    const button = press(label, (/** @type {HTMLButtonElement} */ self) => {
      isOn = !isOn
      paint(self)
      onToggle(id, isOn)
    })
    paint(button)
    toggleGrid.append(button)
  }
  const actionGrid = grid()
  for (const [id, label] of actions) actionGrid.append(press(label, () => onAction(id)))
  root.append(toggleGrid, actionGrid, make('small', 'opacity:.7;line-height:1.5', 'WASD anda · mouse mira e atira · R recarrega\n1 a 0 arma · V câmera · E empurra · Tab painel'))
  ;/** @type {HTMLElement} */ (root.lastChild).style.whiteSpace = 'pre-line'
  document.body.append(root, hint, line)
  let isOpen = true
  /** @param {boolean} open */
  const show = (open) => {
    isOpen = open
    root.style.display = open ? 'flex' : 'none'
    if (open) document.exitPointerLock?.()
  }
  /** @param {KeyboardEvent} event */
  const handleKey = (event) => {
    if (event.code !== 'Tab') return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.type === 'keydown' && !event.repeat) show(!isOpen)
  }
  for (const type of /** @type {const} */ (['keydown', 'keyup'])) window.addEventListener(type, handleKey, true)
  return {
    values,
    /** Puts a choice at `value`, as the scene wants it, without telling anybody. */
    choose(/** @type {string} */ id, /** @type {string | number} */ value) {
      values[id] = value
      selects[id].value = String(value)
    },
    get isOpen() { return isOpen },
    show,
    /** @param {string} scene */
    mark(scene) { for (const [id, button] of sceneButtons) button.style.background = id === scene ? '#8a5a1c' : '#262a31' },
    /** @param {string} text */
    say(text) { if (line.textContent !== text) line.textContent = text },
    /**
     * Says `text` over the whole page, lets it be painted, and then does `work`, which stops the page while it lasts. It stays until the frames run evenly again (the first ones draw and settle
     * what is new), and `then` starts what there is to see.
     * @param {string} text @param {() => void} work @param {() => void} then
     */
    during(text, work, then) {
      const cover = make('div', 'position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:#0c0e11;color:#eee;font:600 20px system-ui', text)
      document.body.append(cover)
      const start = () => {
        cover.remove()
        then()
      }
      /** @param {number} before @param {number} even @param {number} until */
      const settle = (before, even, until) => requestAnimationFrame((now) => {
        const isEven = now - before < SETTLED.frame
        if (even >= SETTLED.frames || now > until) start()
        else settle(now, isEven ? even + 1 : 0, until)
      })
      requestAnimationFrame(() => setTimeout(() => {
        try {
          work()
        } catch (error) {
          cover.remove()
          throw error
        }
        const now = performance.now()
        settle(now, 0, now + SETTLED.most)
      }))
    },
    dispose() {
      for (const type of /** @type {const} */ (['keydown', 'keyup'])) window.removeEventListener(type, handleKey, true)
      root.remove()
      hint.remove()
      line.remove()
    },
  }
}
