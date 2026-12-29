// All the movements of the zombie in the order of the buttons, none left out: by itself, or one at a time forwards and back.

/** Seconds each is on for at least; what does not end by itself (standing, walking) for this long. */
const LEAST = 4.5
const LEAST_OF = { pack: 6, crawl: 7, rise: 1, explode: 6 }
/** Seconds past which one that never settles is left behind. */
const LONGEST = 45

/** `acts`: `{ id, label }[]`; `act(id)` does one, `actAnew(id)` on a body that has just come in; `show(text)` says which is on, null when it is over. */
/**
 * @param {{ acts: { id: string, label: string }[], act: (id: string) => void, actAnew: (id: string) => void, show: (text: string | null) => void }} options
 */
export function createParade({ acts, act, actAnew, show }) {
  let at = -1
  let isRunning = false
  let isOn = false
  let seconds = 0
  /** What puts the body back as the next one needs it is on, and not one of the list. */
  let isBetween = false

  /** @param {number} n @param {(id: string) => void} [perform] */
  const start = (n, perform = act) => {
    at = (n + acts.length) % acts.length
    seconds = 0
    isBetween = false
    isOn = true
    show(`${at + 1} de ${acts.length} · ${acts[at].label}`)
    perform(acts[at].id)
  }
  /** What has to be done first for act `id` to be seen on a whole body, on its feet; null when it can start. */
  /** @param {string} id @param {string} situation @param {boolean} isWhole */
  const before = (id, situation, isWhole) => {
    if (situation === 'gone' || situation === 'legless' || !isWhole) return 'fresh'
    if (situation === 'down' && !id.startsWith('rise')) return 'rise'
    return situation === 'crawling' ? 'walk' : null
  }
  return {
    get now() { return isOn ? acts[at].id : null },
    /** The next to be shown goes on from `id`, pressed by hand. */
    /** @param {string} id */
    goTo(id) {
      const n = acts.findIndex((/** @type {{ id: string }} */ candidate) => candidate.id === id)
      if (n >= 0) at = n
    },
    toggle() {
      if (isRunning) return this.stop()
      isRunning = true
      start(at + 1)
    },
    /** One on or one back, and stays on it. */
    /** @param {number} by */
    step(by) {
      isRunning = false
      // the body as the last one left it may not be able to: a new one always is
      start(at < 0 && by < 0 ? 0 : at + by, actAnew)
    },
    stop() {
      isRunning = isOn = false
      show(null)
    },
    /** @param {number} delta @param {string} situation @param {boolean} isSettled @param {boolean} isWhole */
    update(delta, situation, isSettled, isWhole) {
      if (!isRunning) return
      seconds += delta
      const least = isBetween ? 0.6 : (/** @type {Record<string, number>} */ (LEAST_OF)[acts[at].id] ?? LEAST)
      if (seconds < least || (!isSettled && seconds < LONGEST)) return
      const next = acts[(at + 1) % acts.length].id
      const first = before(next, situation, isWhole)
      if (!first || (isBetween && seconds >= LONGEST)) return start(at + 1)
      seconds = 0
      isBetween = true
      act(first)
    },
  }
}
