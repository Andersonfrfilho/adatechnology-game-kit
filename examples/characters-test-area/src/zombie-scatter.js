// The two-handed shove that clears a press of the dead (E): who is in front goes down, who is around is thrown back and falls over whoever is behind.
import { BALANCE } from '@adatechnology/game-crowd'

import { pushOff } from './push-off.js'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {import('@adatechnology/game-crowd').Crowd} Crowd */
/** @typedef {import('@adatechnology/game-crowd').CrowdTarget['state']} CrowdState */
/** @typedef {[number, number, number]} Vec3 */

const REACH = 1.5
const CROWDED_WITHIN = 1.25
const COOLDOWN = 1.6
// m/s the shove gives by where a body stands; the crowd's balance decides who falls (it fells from 2.5)
const AHEAD = { from: 0.35, speed: 3 }
const AROUND = 1.9
const STOPPED_SECONDS = 0.8

/**
 * `hasButton`: the page shows its own button for it.
 * @param {object} options
 * @param {TestRoom} options.room
 * @param {() => Crowd} options.crowdOf
 * @param {CrowdState} options.state
 * @param {() => boolean} options.canStart
 * @param {() => void} options.onShove
 * @param {(point: Vec3) => void} options.onHit
 * @param {boolean} [options.hasButton]
 */
export function createScatter({ room, crowdOf, state, canStart, onShove, onHit, hasButton = false }) {
  let wait = 0
  /** @type {number | null} */
  let contactIn = null
  const hint = document.createElement('div')
  hint.textContent = 'E: espalhar os zumbis'
  hint.style.cssText = 'position:fixed;left:50%;top:80%;transform:translateX(-50%);z-index:44;display:none;color:#fff;font:600 18px system-ui;text-shadow:0 2px 6px #000'
  document.body.appendChild(hint)
  const near = (/** @type {number} */ within) => {
    const { store } = crowdOf()
    /** @type {number[]} */
    const list = []
    for (let i = 0; i < store.n; i++) if (Math.hypot(store.x[i] - state.x, store.z[i] - state.z) < within) list.push(i)
    return list
  }
  /** Clears around the player, hardest along (x, z). */
  const push = (/** @type {number} */ x, /** @type {number} */ z) => {
    const crowd = crowdOf()
    const { store } = crowd
    for (const i of near(REACH)) {
      const [dx, dz] = [store.x[i] - state.x, store.z[i] - state.z]
      const distance = Math.hypot(dx, dz) || 1
      const [nx, nz] = [dx / distance, dz / distance]
      onHit([state.x + nx * 0.5, 1.2, state.z + nz * 0.5])
      if (nx * x + nz * z > AHEAD.from && store.balance[i] !== BALANCE.FALLEN) crowd.knockDown(i, { x: nx * AHEAD.speed, z: nz * AHEAD.speed })
      else {
        crowd.asPlayerCrowd().stun(i, STOPPED_SECONDS, 0, 0)
        store.pushX[i] += nx * AROUND
        store.pushZ[i] += nz * AROUND
      }
    }
  }
  // whoever lies there is under the hands
  const isUp = (/** @type {number} */ i) => !crowdOf().store.crawl[i] && crowdOf().store.balance[i] !== BALANCE.FALLEN
  /** Enough of them close by for a shove to be worth it. */
  const isPressed = () => wait <= 0 && canStart() && near(CROWDED_WITHIN).filter(isUp).length > 1
  const forward = () => /** @type {[number, number]} */ ([-Math.sin(room.viewControl.yaw), -Math.cos(room.viewControl.yaw)])
  const start = () => {
    if (wait > 0 || !canStart() || near(REACH).length === 0) return false
    wait = COOLDOWN
    onShove()
    contactIn = pushOff(room)
    return true
  }
  const handleKey = (/** @type {KeyboardEvent} */ event) => {
    if (event.code !== 'KeyE' || event.repeat || !start()) return
    event.stopImmediatePropagation()
  }
  window.addEventListener('keydown', handleKey, true)
  return {
    get isPressed() { return isPressed() },
    push,
    start,
    update(/** @type {number} */ delta) {
      wait -= delta
      hint.style.display = !hasButton && isPressed() ? 'block' : 'none'
      if (contactIn === null || (contactIn -= delta) > 0) return
      contactIn = null
      push(...forward())
    },
    dispose() {
      window.removeEventListener('keydown', handleKey, true)
      hint.remove()
    },
  }
}
