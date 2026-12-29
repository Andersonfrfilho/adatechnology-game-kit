// One of the dead on the floor finished with the foot (E): the heel on its head, when it does not get out of the way. A foot that misses is a foot in its hands: a boot holds, bare skin does not.
import { skeleton } from '@adatechnology/game-characters'
import { BALANCE } from '@adatechnology/game-crowd'

const KEY = 'KeyE'
/** From the feet to its head, along the floor (m), and how high a head may be for a heel to come down on it. */
const REACH = 0.95
const LOW = 0.5
const COOLDOWN = 1.1
/** Of ten stomps, those that find the head: of one that lies there, and of one that crawls and sees them. */
const LANDS = { fallen: 0.85, crawling: 0.65 }
const AHEAD = -0.2

export function createStomp({ room, host, state, crowdOf, hordeOf, gore, canStart, isShod, onCaught, onHead, random = () => Math.random() }) {
  let wait = 0
  let going = null
  /** Crawling, lying or on its way up: what tells is how high its head still is. */
  const isDown = (store, row) => store.crawl[row] === 1 || store.balance[row] === BALANCE.FALLEN || store.balance[row] === BALANCE.GETTING_UP
  const headOf = (row) => hordeOf().mouthOf(row)
  /** The head on the floor nearest to the feet, in front of them. */
  const candidate = () => {
    if (wait > 0 || going || !canStart()) return -1
    const { store } = crowdOf()
    const [lookX, lookZ] = [-Math.sin(room.viewControl.yaw), -Math.cos(room.viewControl.yaw)]
    let best = -1
    let nearest = REACH
    for (let row = 0; row < store.n; row++) {
      if (!isDown(store, row)) continue
      if (Math.hypot(store.x[row] - state.x, store.z[row] - state.z) > REACH + 1.9) continue
      const head = headOf(row)
      if (!head || head[1] > LOW) continue
      const [x, z] = [head[0] - state.x, head[2] - state.z]
      const distance = Math.hypot(x, z)
      if (distance > nearest || (x * lookX + z * lookZ) / (distance || 1) < AHEAD) continue
      best = row
      nearest = distance
    }
    return best
  }
  const start = () => {
    const row = candidate()
    if (row < 0) return false
    const { store } = crowdOf()
    const head = headOf(row)
    const distance = Math.hypot(head[0] - state.x, head[2] - state.z)
    // the head is on the side of the foot that comes down
    const turned = room.viewControl.yaw
    const isLeft = (head[0] - state.x) * Math.cos(turned) - (head[2] - state.z) * Math.sin(turned) < 0
    const kind = skeleton.groundKickKindOf(distance) ?? 'low'
    const contact = room.avatar?.strike?.(`kick_${kind}_${isLeft ? 'L' : 'R'}`)
    if (contact === null || contact === undefined) return false
    wait = COOLDOWN
    going = { identity: store.identity[row], left: contact, lands: random() < (store.crawl[row] ? LANDS.crawling : LANDS.fallen) }
    return true
  }
  const land = () => {
    const { store } = crowdOf()
    const row = store.identity.subarray(0, store.n).indexOf(going.identity)
    const { lands } = going
    going = null
    if (row < 0) return
    const head = headOf(row)
    const isLow = isDown(store, row) && head !== null && head[1] <= LOW
    if (lands && isLow && Math.hypot(head[0] - state.x, head[2] - state.z) < REACH * 1.3) return onHead(row, head)
    // the heel meets the floor beside it
    room.renderer.emit('dust', [state.x, 0.03, state.z], [0, 1, 0], 6, 0.8)
    host.bodySounds?.hit('shove', 'body', [state.x, 0.05, state.z], { energyJ: 60 })
    gore.heard('attack', head ?? [store.x[row], 0.3, store.z[row]])
    if (isLow && !isShod()) onCaught(row)
  }
  const handleKey = (event) => {
    if (event.code !== KEY || event.repeat || !start()) return
    event.stopImmediatePropagation()
  }
  window.addEventListener('keydown', handleKey, true)
  return {
    /** Whether there is a head under the foot now. */
    get isReady() { return candidate() >= 0 },
    start,
    update(delta) {
      wait -= delta
      if (going && (going.left -= delta) <= 0) land()
    },
    dispose: () => window.removeEventListener('keydown', handleKey, true),
  }
}
