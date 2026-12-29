// The key in time against one that is about to put its arms round the player: it is thrown back as it comes. Whoever it takes from behind sees nothing coming.
import { skeleton } from '@adatechnology/game-characters'
import { BALANCE, STATE } from '@adatechnology/game-crowd'

import { bellyOf, pushOff } from './push-off.js'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {import('@adatechnology/game-crowd').Crowd} Crowd */
/** @typedef {import('@adatechnology/game-crowd').CrowdTarget['state']} CrowdState */
/** @typedef {import('@adatechnology/game-characters-three').MannequinHorde} MannequinHorde */
/** @typedef {[number, number, number]} Vec3 */

const KEYS = ['KeyE']
/** Metres it reaches from, and how far to the side the player still sees it come (cosine from where they look). */
const REACH = { lunge: 2.1, arms: 1.2 }
const SEEN_FROM = 0.2
/** It is asked for only with this much of the way left (s), and for this long after the arms have closed it still counts. */
const LEAST = 0.15
const GRACE = 0.35
/** Seconds one thrown back cannot take hold, if the hands miss it. */
const REFUSED = 1
/** m/s it goes back with: one that threw itself at them falls, one on its feet gives way, and falls at times. */
const FELLS = 3
const GIVES = 3.6
const FALLS_AT_TIMES = 0.35
const STOPPED_SECONDS = 1

/**
 * @param {object} options
 * @param {TestRoom} options.room
 * @param {ReturnType<typeof import('./quick-key.js').createQuickKey>} options.quick
 * @param {() => Crowd} options.crowdOf
 * @param {() => MannequinHorde} options.hordeOf
 * @param {CrowdState} options.state
 * @param {() => boolean} options.canStart
 * @param {ReturnType<typeof import('./zombie-bite.js').createBite>} options.bite
 * @param {() => void} options.onShove
 * @param {(point: Vec3) => void} options.onHit
 */
export function createParry({ room, quick, crowdOf, hordeOf, state, canStart, bite, onShove, onHit }) {
  /** @type {number | null} */
  let coming = null
  /** @type {{ identity: number, isFelled: boolean, contactIn: number | null, left: number } | null} */
  let thrown = null
  /** Each of its tries is asked about once. */
  /** @type {number | null} */
  let last = null
  const rowOf = (/** @type {number} */ identity) => {
    const { store } = crowdOf()
    return store.identity.subarray(0, store.n).indexOf(identity)
  }
  /** Seconds till row `i` has its arms round the player, or null. */
  const comesIn = (/** @type {number} */ i) => {
    const { store } = crowdOf()
    if (store.balance[i] !== BALANCE.STANDING || store.crawl[i] || store.hunts[i] >= 0) return null
    const [dx, dz] = [store.x[i] - state.x, store.z[i] - state.z]
    const far = Math.hypot(dx, dz) || 1
    if ((-Math.sin(room.viewControl.yaw) * dx - Math.cos(room.viewControl.yaw) * dz) / far < SEEN_FROM) return null
    if (store.lunge[i] > 0) return far < REACH.lunge ? skeleton.UNDEAD_LUNGE.reaches - store.lunge[i] : null
    return store.state[i] === STATE.SWING && far < REACH.arms ? store.stateTimer[i] : null
  }
  const answer = (/** @type {number} */ identity) => (/** @type {boolean} */ isRight) => {
    coming = null
    if (!isRight) return
    // its arms are round them already: out of them before they close
    if (bite.isHolding) return void bite.breakFree()
    onShove()
    const row = rowOf(identity)
    const isFelled = row >= 0 && (crowdOf().store.lunge[row] > 0 || Math.random() < FALLS_AT_TIMES)
    thrown = { identity, isFelled, contactIn: pushOff(room, () => bellyOf(hordeOf(), rowOf(identity))), left: REFUSED }
  }
  const look = () => {
    const { store } = crowdOf()
    for (let i = 0; i < store.n; i++) {
      const seconds = comesIn(i)
      if (seconds === null) continue
      const identity = store.identity[i]
      if (identity === last || seconds < LEAST) continue
      last = coming = identity
      return quick.ask({ id: 'hug', keys: KEYS, seconds: seconds + GRACE, label: 'Empurre antes que agarre!', onDone: answer(identity) })
    }
  }
  return {
    /** It was thrown back in time: its hands do not take hold. */
    refuses: (/** @type {number} */ by) => thrown?.identity === crowdOf().store.identity[by],
    update(/** @type {number} */ delta) {
      if (last !== null && (rowOf(last) < 0 || comesIn(rowOf(last)) === null)) last = null
      // it was shot, it fell, or somebody else has them
      if (coming !== null && (rowOf(coming) < 0 || (bite.isHolding ? !bite.has(coming) : crowdOf().store.balance[rowOf(coming)] !== BALANCE.STANDING))) {
        coming = null
        quick.drop('hug')
      }
      if (thrown) {
        if (thrown.contactIn !== null && (thrown.contactIn -= delta) <= 0) {
          thrown.contactIn = null
          const crowd = crowdOf()
          const { store } = crowd
          const row = rowOf(thrown.identity)
          if (row >= 0 && store.balance[row] === BALANCE.STANDING) {
            const [dx, dz] = [store.x[row] - state.x, store.z[row] - state.z]
            const far = Math.hypot(dx, dz) || 1
            const [nx, nz] = [dx / far, dz / far]
            onHit([state.x + nx * 0.5, 1.2, state.z + nz * 0.5])
            if (thrown.isFelled) crowd.knockDown(row, { x: nx * FELLS, z: nz * FELLS })
            else {
              crowd.asPlayerCrowd().stun(row, STOPPED_SECONDS, 0, 0)
              store.pushX[row] += nx * GIVES
              store.pushZ[row] += nz * GIVES
            }
          }
        }
        if ((thrown.left -= delta) <= 0) thrown = null
      }
      if (coming === null && thrown === null && quick.asks === null && canStart()) look()
    },
  }
}
