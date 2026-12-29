// What the player reads: the thing to do and how far it is, the radio, the life, the rounds and the kits.
const BASE = 'position:fixed;z-index:42;color:#e9e4d8;font-family:system-ui;pointer-events:none;text-shadow:0 1px 4px #000'
const PULSE_BELOW = 35

function element(/** @type {string} */ style, /** @type {HTMLElement} */ parent = document.body) {
  const node = document.createElement('div')
  node.style.cssText = style
  parent.appendChild(node)
  return node
}
const clock = (/** @type {number} */ seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export function createHud() {
  const root = element(`${BASE};inset:0;display:none`)
  // the shot goes to the middle of the screen: a dot with a dark rim reads on the torch's light and in the dark
  element('position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #000a', root)
  const quiet = document.createElement('style')
  quiet.textContent = '.acm{display:none!important}'
  document.head.appendChild(quiet)
  const goal = element('position:absolute;left:28px;top:24px;max-width:420px', root)
  const kicker = element('font:600 12px system-ui;letter-spacing:.14em;text-transform:uppercase;color:#c9a45c', goal)
  const title = element('font:600 21px system-ui;margin-top:4px', goal)
  const detail = element('font:15px system-ui;margin-top:4px;color:#bdb6a6', goal)
  const radio = element('position:absolute;left:50%;bottom:120px;transform:translateX(-50%);max-width:640px;text-align:center;font:18px/1.4 system-ui;opacity:0;transition:opacity .3s', root)
  const prompt = element('position:absolute;left:50%;top:60%;transform:translateX(-50%);font:600 18px system-ui;text-align:center;display:none', root)
  const words = element('', prompt)
  const track = element('height:6px;width:220px;margin:8px auto 0;background:#000a;border-radius:3px;overflow:hidden', prompt)
  const bar = element('height:100%;width:0;background:#c9a45c', track)
  const marker = element('position:absolute;left:0;top:0;font:600 13px system-ui;text-align:center;color:#e8c27a;display:none', root)
  marker.innerHTML = '<div style="width:12px;height:12px;margin:0 auto 3px;border:2px solid #e8c27a;transform:rotate(45deg)"></div><span></span>'
  const far = /** @type {HTMLSpanElement} */ (marker.querySelector('span'))
  const life = element('position:absolute;left:28px;bottom:28px;width:320px', root)
  const lifeText = element('font:600 14px system-ui;margin-bottom:6px', life)
  const lifeTrack = element('height:8px;background:#000a;border-radius:4px;overflow:hidden', life)
  const lifeBar = element('height:100%;width:100%;background:#8fae6b;transition:width .2s', lifeTrack)
  const mate = element('font:14px system-ui;margin-top:8px;color:#bdb6a6', life)
  const rounds = element('position:absolute;right:28px;bottom:24px;text-align:right', root)
  const count = element('font:700 34px system-ui', rounds)
  const weapon = element('font:14px system-ui;color:#bdb6a6', rounds)
  const wounds = element(`${BASE};inset:0;z-index:41;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,#5a0808cc 100%)`)
  let radioFor = 0
  /** @type {string[]} */
  let queue = []

  return {
    show(/** @type {boolean} */ on) { root.style.display = on ? 'block' : 'none' },
    /** @param {{ index: number, total: number, title: string, detail?: string }} goal */
    goal({ index, total, title: text, detail: more }) {
      kicker.textContent = `Objetivo ${index} de ${total}`
      title.textContent = text
      detail.textContent = more ?? ''
    },
    detail(/** @type {string} */ text) { if (detail.textContent !== text) detail.textContent = text },
    timer: clock,
    say(/** @type {readonly string[]} */ lines) { queue = [...queue, ...lines] },
    silence() { queue = []; radioFor = 0; radio.style.opacity = String(0) },
    prompt(/** @type {string | null} */ text, share = 0) {
      prompt.style.display = text ? 'block' : 'none'
      if (!text) return
      words.textContent = text
      track.style.visibility = share > 0 ? 'visible' : 'hidden'
      bar.style.width = `${share * 100}%`
    },
    /** `at`: where the goal is on the screen, shares of it from the top left; null: nothing to point at. */
    marker(/** @type {{ x: number, y: number } | null} */ at, /** @type {number} */ metres = 0) {
      marker.style.display = at ? 'block' : 'none'
      if (!at) return
      marker.style.transform = `translate(${at.x * innerWidth}px,${at.y * innerHeight}px) translate(-50%,-50%)`
      far.textContent = `${Math.round(metres)} m`
    },
    /** @param {{ health: number, name: string, loaded: number | null, reserve?: number, kits: number, partner: string }} status */
    status({ health, name, loaded, reserve, kits, partner }) {
      if (mate.textContent !== partner) mate.textContent = partner
      lifeText.textContent = `Vida ${Math.ceil(health)}${kits ? `   ·   Kits médicos: ${kits} (U usa)` : ''}`
      lifeBar.style.width = `${health}%`
      lifeBar.style.background = health < PULSE_BELOW ? '#b8402f' : '#8fae6b'
      wounds.style.opacity = String(Math.min(1, Math.max(0, (70 - health) / 70)))
      count.textContent = loaded === null ? '' : `${loaded} / ${reserve}`
      weapon.textContent = name
    },
    update(/** @type {number} */ delta) {
      radioFor -= delta
      if (radioFor > 0) return
      const next = queue.shift()
      radio.style.opacity = String(next ? 1 : 0)
      if (!next) return
      radio.textContent = `Rádio: “${next}”`
      radioFor = 2 + next.length * 0.05
    },
    dispose() { quiet.remove(); root.remove(); wounds.remove() },
  }
}
