// Bodies that run into each other: the player running into the dead fells or shoves them and stumbles, a press of them takes the player down. What counts as a touch and a push is the kit's.
import { BALANCE, createContactLatch, jerkOfShove } from '@adatechnology/game-crowd'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {import('@adatechnology/game-crowd').Crowd} Crowd */
/** @typedef {import('@adatechnology/game-crowd').CrowdStore} CrowdStore */
/** @typedef {import('@adatechnology/game-crowd').CrowdTarget['state']} CrowdState */
/** @typedef {[number, number, number]} Vec3 */

const REACH = 0.6
const LATCH = { pairCooldown: 1.2, releaseGap: 0.15 }
// closing speeds, m/s: a shove of the shoulder, one that fells the dead body, one that costs the player their feet
const SHOVES_FROM = 1.8
const FELLS_FROM = 3.6
const TRIPS_FROM = 4.6
const PASSED_ON = 0.8
const LIE_SECONDS = 1.1
const UNTOUCHED_SECONDS = 4
const SPEED_FOLLOW = 12

/**
 * @param {object} options
 * @param {TestRoom} options.room
 * @param {() => Crowd} options.crowdOf
 * @param {CrowdState} options.state
 * @param {(point: Vec3, speed: number) => void} options.onBump
 * @param {() => void} options.onFall
 */
export function createBumps({ room, crowdOf, state, onBump, onFall }) {
  const latch = createContactLatch(LATCH)
  let seconds = 0
  let safeUntil = 0
  /** @type {{ x: number, z: number } | null} */
  let last = null
  let [vx, vz] = [0, 0]
  const isDown = () => room.playerKnockout !== null

  const fell = (/** @type {Vec3} */ away) => {
    if (isDown() || seconds < safeUntil) return false
    safeUntil = seconds + LIE_SECONDS + UNTOUCHED_SECONDS
    onFall()
    room.knockOutPlayer({ away, lieSeconds: LIE_SECONDS, blackout: false })
    return true
  }
  const bump = (/** @type {CrowdStore} */ store, /** @type {number} */ agent, /** @type {number} */ nx, /** @type {number} */ nz, /** @type {number} */ closing) => {
    onBump([state.x + nx * 0.3, 1.1, state.z + nz * 0.3], closing)
    if (closing >= FELLS_FROM) crowdOf().knockDown(agent, { x: nx * closing * PASSED_ON, z: nz * closing * PASSED_ON })
    else {
      store.pushX[agent] += nx * closing * PASSED_ON
      store.pushZ[agent] += nz * closing * PASSED_ON
      jerkOfShove(store, agent, closing / FELLS_FROM)
    }
    // a second body in the same rush is what takes the runner down
    if (closing >= TRIPS_FROM && seconds - lastBump < LATCH.pairCooldown && fell([-nx, 0, -nz])) return
    lastBump = seconds
    room.shovePlayer({ away: [-nx, 0, -nz], distance: 0.12, seconds: 0.35, strength: 0, view: 'none' })
    room.avatar?.hitBy?.({ direction: [-nx, 0, -nz], strength: Math.min(0.6, closing / 8), place: 'chest' })
  }
  let lastBump = -Infinity

  return {
    get isDown() { return isDown() },
    get isSafe() { return isDown() || seconds < safeUntil },
    /** The press of the horde took the player's feet: away from the middle of who presses. */
    pressed() {
      const { store } = crowdOf()
      let [x, z] = [0, 0]
      for (let i = 0; i < store.n; i++) {
        const [dx, dz] = [state.x - store.x[i], state.z - store.z[i]]
        const distance = Math.hypot(dx, dz)
        if (distance > 1.2 || distance < 1e-3) continue
        x += dx / distance
        z += dz / distance
      }
      const length = Math.hypot(x, z)
      return fell(length > 0.05 ? [x / length, 0, z / length] : [Math.sin(state.yaw), 0, Math.cos(state.yaw)])
    },
    update(/** @type {number} */ delta) {
      seconds += delta
      if (last && delta > 0) {
        const follow = 1 - Math.exp(-delta * SPEED_FOLLOW)
        vx += ((state.x - last.x) / delta - vx) * follow
        vz += ((state.z - last.z) / delta - vz) * follow
      }
      last = { x: state.x, z: state.z }
      if (isDown() || !state.alive) return
      const { store } = crowdOf()
      const present = new Set()
      for (let i = 0; i < store.n; i++) {
        const key = String(store.identity[i])
        present.add(key)
        if (store.balance[i] !== BALANCE.STANDING && store.balance[i] !== BALANCE.STAGGERING) continue
        const [dx, dz] = [store.x[i] - state.x, store.z[i] - state.z]
        const distance = Math.hypot(dx, dz) || 1
        if (latch.touch(key, distance, REACH, seconds) !== 'fresh') continue
        const [nx, nz] = [dx / distance, dz / distance]
        const closing = (vx - store.vx[i]) * nx + (vz - store.vz[i]) * nz
        if (closing >= SHOVES_FROM && vx * nx + vz * nz > 1) bump(store, i, nx, nz, closing)
      }
      latch.keep((key) => present.has(key))
    },
    clear() {
      latch.clear()
      safeUntil = 0
      last = null
      vx = vz = 0
    },
  }
}
