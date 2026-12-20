/**
 * The fight's vitals on the screen (owner, 2026-12-19: "mostra na tela a saúde, o fôlego e o atordoamento de cada um"): one card per body (the two fighters of the bout, or the player and
 * the body it fights), each with its health, stamina and stun as bars, and a line under them (what it is doing). Plain DOM over the page, nothing takes the mouse; made on first use.
 */

type Locale = 'en' | 'pt-BR'

/** A card: the body's name, its health, stamina and stun as shares (0 to 1), and a line under them. */
export type VitalsCard = { readonly name: string; readonly health: number; readonly stamina: number; readonly stun: number; readonly note?: string }

export type VitalsHud = {
  /** Shows `cards` under `title` (null hides the panel). */
  show(title: string | null, cards: readonly VitalsCard[]): void
  dispose(): void
}

const WORDS: Readonly<Record<Locale, { readonly health: string; readonly stamina: string; readonly stun: string }>> = {
  en: { health: 'health', stamina: 'stamina', stun: 'stun' },
  'pt-BR': { health: 'saúde', stamina: 'fôlego', stun: 'atordoamento' },
}

const STYLE = `.mvh{position:fixed;top:56px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;z-index:30;font:12px/1.25 system-ui,sans-serif;color:#f4f4f4;text-shadow:0 1px 2px #000}
.mvh-title{font-weight:600;font-size:13px;background:rgba(0,0,0,.55);padding:2px 10px;border-radius:4px}
.mvh-cards{display:flex;gap:14px}
.mvh-card{background:rgba(0,0,0,.55);padding:6px 9px;border-radius:6px;min-width:190px}
.mvh-name{font-weight:600;margin-bottom:3px}
.mvh-row{display:flex;align-items:center;gap:6px;margin:2px 0}
.mvh-label{width:78px;opacity:.85}
.mvh-bar{flex:1;height:8px;background:rgba(255,255,255,.18);border-radius:4px;overflow:hidden}
.mvh-fill{height:100%;border-radius:4px}
.mvh-note{opacity:.8;margin-top:2px;font-size:11px}`

export const createVitalsHud = (locale: Locale): VitalsHud => {
  const doc = (globalThis as { document?: Document }).document
  let root: HTMLDivElement | null = null
  let titleEl: HTMLDivElement | null = null
  let cardsEl: HTMLDivElement | null = null
  let last = ''
  const words = WORDS[locale]
  const build = (): void => {
    if (root || !doc?.body) return
    const style = doc.createElement('style')
    style.textContent = STYLE
    root = doc.createElement('div')
    root.className = 'mvh'
    root.dataset['testid'] = 'mannequin-vitals'
    root.appendChild(style)
    titleEl = doc.createElement('div')
    titleEl.className = 'mvh-title'
    cardsEl = doc.createElement('div')
    cardsEl.className = 'mvh-cards'
    root.append(titleEl, cardsEl)
    doc.body.appendChild(root)
  }
  const bar = (label: string, share: number, color: string): string =>
    `<div class="mvh-row"><span class="mvh-label">${label}</span><span class="mvh-bar"><span class="mvh-fill" style="display:block;width:${Math.round(Math.min(1, Math.max(0, share)) * 100)}%;background:${color}"></span></span></div>`
  const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  return {
    show(title, cards) {
      if (title === null) {
        if (root) root.style.display = 'none'
        last = ''
        return
      }
      build()
      if (!root || !titleEl || !cardsEl) return
      root.style.display = 'flex'
      const html = cards
        .map(
          (card) =>
            `<div class="mvh-card"><div class="mvh-name">${escape(card.name)}</div>${bar(words.health, card.health, card.health > 0.35 ? '#4caf50' : '#e53935')}${bar(words.stamina, card.stamina, card.stamina > 0.3 ? '#42a5f5' : '#ffb300')}${bar(words.stun, card.stun, '#ab47bc')}${card.note ? `<div class="mvh-note">${escape(card.note)}</div>` : ''}</div>`,
        )
        .join('')
      const key = title + html
      if (key === last) return
      last = key
      titleEl.textContent = title
      cardsEl.innerHTML = html
    },
    dispose() {
      root?.remove()
      root = null
      titleEl = null
      cardsEl = null
      last = ''
    },
  }
}
