/**
 * What the accessory bench says over the scene, on a dark panel like the menu's: a line that stays a moment, and each part being put on or taken off, with its bar and the seconds left, until it
 * ends. A part takes the rule up to half a minute: a line that is gone in two seconds reads as nothing happening.
 */
export interface AccessoryNotice {
  say(line: string): void
  /** The job `key` (one a gun) as it is now: what it says, how far it is (0..1) and what is left of it. */
  work(key: string, title: string, done: number, left: string): void
  /** The job ends, and its last line stays a moment. */
  end(key: string, line: string): void
  /** What waits for the job to end; empty: nothing. */
  later(line: string): void
  tick(dt: number): void
  dispose(): void
}

/** How long a line stays, seconds. */
const STAYS = 3
const STYLE = `.acn{position:fixed;left:50%;bottom:136px;transform:translateX(-50%);z-index:7;display:flex;flex-direction:column;gap:6px;width:max-content;max-width:min(440px,90vw);pointer-events:none;font:600 14px/1.35 system-ui,sans-serif;color:#fff;text-align:center}
.acn div:not(:empty){background:rgba(18,20,24,.92);border:1px solid #2a2e36;border-radius:6px;padding:7px 14px}
.acn small{display:block;font-weight:400;color:#b8bec9}
.acn .acn-bar{height:6px;margin-top:6px;background:#2a2e36;border-radius:3px;overflow:hidden}
.acn .acn-bar i{display:block;height:100%;background:#ffd23f}`

export const createAccessoryNotice = (): AccessoryNotice => {
  const element = (tag: string, className = ''): HTMLElement => Object.assign(document.createElement(tag), { className })
  const root = element('div', 'acn')
  root.dataset['testid'] = 'accessory-notice'
  const style = document.createElement('style')
  style.textContent = STYLE
  const said = element('div')
  const jobs = element('div')
  jobs.style.cssText = 'display:contents'
  const waiting = element('div')
  root.append(style, said, jobs, waiting)
  document.body.appendChild(root)
  const rows = new Map<string, { readonly box: HTMLElement; readonly title: HTMLElement; readonly left: HTMLElement; readonly fill: HTMLElement }>()
  let stays = 0
  const say = (line: string): void => {
    said.textContent = line
    stays = STAYS
  }
  const rowOf = (key: string) => {
    const found = rows.get(key)
    if (found) return found
    const box = element('div')
    const row = { box, title: element('span'), left: element('small'), fill: element('i') }
    const bar = element('span', 'acn-bar')
    bar.style.display = 'block'
    bar.append(row.fill)
    box.append(row.title, row.left, bar)
    jobs.append(box)
    rows.set(key, row)
    return row
  }
  return {
    say,
    work(key, title, done, left) {
      const row = rowOf(key)
      if (row.title.textContent !== title) row.title.textContent = title
      if (row.left.textContent !== left) row.left.textContent = left
      row.fill.style.width = `${Math.round(Math.max(0, Math.min(1, done)) * 100)}%`
    },
    end(key, line) {
      rows.get(key)?.box.remove()
      rows.delete(key)
      say(line)
    },
    later(line) {
      if (waiting.textContent !== line) waiting.textContent = line
    },
    tick(dt) {
      if (stays <= 0) return
      stays -= dt
      if (stays <= 0) said.textContent = ''
    },
    dispose: () => root.remove(),
  }
}
