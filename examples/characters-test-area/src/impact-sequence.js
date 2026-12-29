// Every movement of the zombie one after another, drawn at random but each going on from the last: what comes next is among what a body can do as that one left it, and starts when that one is over.

/** By how the body is: what it can do next, and for how many seconds at least before the next is asked. */
/** @typedef {keyof typeof NEXT} Situation */
const NEXT = {
  up: {
    still: 5, walk: 6, reach: 5, limp_left: 5, limp_right: 5, pack: 6, crawl: 6, bite: 4, bump_player: 3, bump_dead: 3, roll_back: 4, roll_left: 4, roll_right: 4, roll_front: 4, hurled: 4, fall_back: 2.6, fall_left: 2.6, fall_right: 2.6,
    shot_chest: 2, shot_arm_left: 2, shot_arm_right: 2, shot_leg_left: 2.5, shotgun: 3, punch: 2, machete: 2, lose_arm_left: 3, lose_jaw: 3,
  },
  down: { rise: 7, rise_hauled: 7, rise_folded: 7, rise_relapse: 10, rise_backwards: 7 },
  crawling: { walk: 8, reach: 8 },
  legless: { crawl: 5, lose_head: 5, die: 5 },
  gone: { fresh: 2 },
}
/** What ends a body: only once all the rest was shown. */
const ENDS = { explode: 6, lose_head: 6, die: 5 }
/** These take a part off for good: late, so the others are seen on a whole body. */
const LATE = new Set(['lose_arm_left', 'lose_jaw'])
/** Seconds past which an act that never settles is left behind. */
const LONGEST = 45

/** `act(id)` does one; `show(id)` says which is on, null when it stops. */
/** @param {{ act: (id: string) => void, show: (id: string | null) => void }} options */
export function createSequence({ act, show }) {
  const seen = new Set()
  /** @type {string | null} */
  let now = null
  /** @type {string | null} */
  let last = null
  let seconds = 0
  let least = 0

  /** @param {string[]} ids */
  const drawn = (ids) => ids[Math.floor(Math.random() * ids.length)]
  const choose = (/** @type {Situation} */ situation) => {
    /** @type {Record<string, number>} */
    const acts = NEXT[situation]
    if (situation !== 'up') return drawn(Object.keys(acts))
    const left = Object.keys(acts).filter((id) => !seen.has(id))
    if (left.length === 0) return drawn(Object.keys(ENDS))
    const whole = left.filter((id) => !LATE.has(id))
    // never the same family twice running when there is another: a fall after a fall says nothing
    const family = (/** @type {string} */ id) => id.split('_')[0]
    const pool = whole.length > 0 ? whole : left
    const others = pool.filter((id) => family(id) !== family(last ?? ''))
    return drawn(others.length > 0 ? others : pool)
  }
  /** @param {string} id @param {number} lasts */
  const go = (id, lasts) => {
    now = last = id
    seconds = 0
    least = lasts
    seen.add(id)
    if (id === 'fresh') seen.clear()
    act(id)
    show(id)
  }
  return {
    get now() { return now },
    toggle() {
      if (now) return this.stop()
      seen.clear()
      go('still', 1.5)
    },
    stop() {
      if (!now) return
      now = null
      show(null)
    },
    /** @param {number} delta @param {Situation} situation @param {boolean} isSettled */
    update(delta, situation, isSettled) {
      if (!now) return
      seconds += delta
      if (seconds < least || (!isSettled && seconds < LONGEST)) return
      const id = choose(situation)
      go(id, /** @type {Record<string, number>} */ (NEXT[situation])[id] ?? /** @type {Record<string, number>} */ (ENDS)[id])
    },
  }
}
