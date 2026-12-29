// The panel of the impact room: what comes in, how it behaves and the buttons of the bench. Tab opens and closes it (the mouse belongs to the view while it is closed).
const STYLE = 'position:fixed;top:12px;right:12px;z-index:45;width:290px;max-height:calc(100vh - 24px);overflow:auto;box-sizing:border-box;padding:14px;border-radius:10px;background:#14161aee;color:#eee;font:14px system-ui;display:flex;flex-direction:column;gap:10px'
export const BUTTON = 'font:600 13px system-ui;padding:9px 8px;border-radius:7px;border:1px solid #3b4048;background:#262a31;color:#eee;cursor:pointer'

export const make = (tag, css = '', text = '') => {
  const element = document.createElement(tag)
  element.style.cssText = css
  element.textContent = text
  return element
}

/** `choices`: id → { label, value, options: [value, label, isOff?][] }. `scenes`, `actions`: [id, label][]; `toggles`: id → { label, value }. */
export function createPanel({ choices, scenes, actions, toggles, onScene, onChoice, onAction, onToggle }) {
  const root = make('div', STYLE)
  const hint = make('div', 'position:fixed;top:12px;right:12px;z-index:44;padding:6px 10px;border-radius:7px;background:#14161acc;color:#ddd;font:13px system-ui;pointer-events:none', 'Tab: painel')
  const line = make('div', 'position:fixed;left:14px;bottom:14px;z-index:44;padding:6px 10px;border-radius:7px;background:#14161acc;color:#ddd;font:13px system-ui;pointer-events:none;white-space:pre-line')
  const values = Object.fromEntries(Object.entries(choices).map(([id, { value }]) => [id, value]))
  const grid = () => make('div', 'display:grid;grid-template-columns:1fr 1fr;gap:6px')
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
    const paint = (button) => { button.style.background = isOn ? '#8a5a1c' : '#262a31' }
    const button = press(label, (self) => {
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
  root.lastChild.style.whiteSpace = 'pre-line'
  document.body.append(root, hint, line)
  let isOpen = true
  const show = (open) => {
    isOpen = open
    root.style.display = open ? 'flex' : 'none'
    if (open) document.exitPointerLock?.()
  }
  const handleKey = (event) => {
    if (event.code !== 'Tab') return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.type === 'keydown' && !event.repeat) show(!isOpen)
  }
  for (const type of ['keydown', 'keyup']) window.addEventListener(type, handleKey, true)
  return {
    values,
    get isOpen() { return isOpen },
    show,
    mark(scene) { for (const [id, button] of sceneButtons) button.style.background = id === scene ? '#8a5a1c' : '#262a31' },
    say(text) { if (line.textContent !== text) line.textContent = text },
    dispose() {
      for (const type of ['keydown', 'keyup']) window.removeEventListener(type, handleKey, true)
      root.remove()
      hint.remove()
      line.remove()
    },
  }
}
