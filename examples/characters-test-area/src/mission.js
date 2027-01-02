// Runs the mission of `mission-script.js`: what has to be done now, the hands on it (E held), the dead it brings (always from where the camera does not see), the rounds and
// the kits carried, and the way back to the last thing done after a death.
import { STATE } from '@adatechnology/game-crowd'
import { createContainedItemModel } from '@adatechnology/game-items-three'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { createHud } from './mission-hud.js'
import { START, STARTING_ROUNDS, STEPS } from './mission-script.js'
import { STREET_HALF } from './mission-site.js'

export const itemDrawing = createContainedItemModel(GOODS_ITEMS, { destructible: true })

const EYE = 1.7
const HAND_REACH = 1.7
const MAXIMUM_ALIVE = 10
const KIT_HEALS = 45
const KIT_SECONDS = 2.2
const SECONDS_BETWEEN_ARRIVALS = 1.1
// a body may come in from here (x0, z0, x1, z1): the ends of the street, the yards, the back rooms
const WAYS_IN = [[-23, -5, -15, 5], [15, -5, 23, 5], [-7, -29.5, 7, -27], [-7, -8.5, 7, -6.5], [-8, 19.5, 8, 22.5]]
const NEAREST_ARRIVAL = 8
const FARTHEST_ARRIVAL = 34
const TRIES_PER_FRAME = 3
// one that has not come closer for this long is brought back in elsewhere, unseen
const LOST_SECONDS = 22
const FLASHLIGHT = { color: 0xfff1d6, intensity: 17, distance: 32, angle: 0.62, penumbra: 0.85, decay: 1 }

const distance = (/** @type {number} */ ax, /** @type {number} */ az, /** @type {number} */ bx, /** @type {number} */ bz) => Math.hypot(ax - bx, az - bz)

/** @typedef {[number, number, number]} Point */
/** A spot of the mission: a point of a building's plan, or of the street. @typedef {{ house?: string, u?: number, v?: number, x?: number, z?: number }} Place */
/** What E does: a step, or what it has to give besides. @typedef {{ place: Place, action: string, hold: number, item?: string, stays?: boolean, gives?: Gifts }} Thing */
/** @typedef {{ rounds?: Record<string, number>, weapons?: string[], kits?: number }} Gifts */
/** @typedef {{ rounds: Record<string, number>, kits: number, index: number, position: [number, number], look: number }} Checkpoint */
/**
 * @typedef {object} Step
 * @property {string} id
 * @property {string} title
 * @property {Place} [place]
 * @property {string} [item]
 * @property {boolean} [stays]
 * @property {number} [hold]
 * @property {string} [action]
 * @property {Gifts} [gives]
 * @property {Thing} [supply]
 * @property {number} [wave]
 * @property {number} [every]
 * @property {(string | number)[][]} [inside]
 * @property {string[]} [radio]
 * @property {boolean} [clear]
 * @property {number} [seconds]
 * @property {number} [near]
 * @property {boolean} [truck]
 * @property {string} [power]
 */

/**
 * @param {object} options
 * @param {typeof import('three')} options.THREE
 * @param {import('@adatechnology/game-test-room').TestRoom} options.room
 * @param {import('@adatechnology/game-contracts').ModuleHost} options.host
 * @param {import('three').Group} options.group
 * @param {ReturnType<typeof import('./mission-site.js').createSite>} options.site
 * @param {{ x: number, z: number }} options.state
 * @param {{ health: number }} options.player
 * @param {() => import('@adatechnology/game-crowd').Crowd} options.crowdOf
 * @param {() => import('@adatechnology/game-crowd').NavGrid} options.gridOf
 * @param {() => boolean} options.isBusy
 * @param {(tally: { seconds: number, kills: number }) => void} options.onEnd
 * @param {() => void} [options.clearDead]
 * @param {(x: number, z: number, dx: number, dz: number) => void} [options.onStand]
 * @param {() => string} [options.partnerLine]
 */
export function createMission({ THREE, room, host, group, site, state, player, crowdOf, gridOf, isBusy, onEnd, clearDead, onStand, partnerLine }) {
  const hud = createHud()
  const ray = new THREE.Vector3()
  const frustum = new THREE.Frustum()
  const matrix = new THREE.Matrix4()
  let index = 0
  /** @type {Record<string, number>} */
  let rounds = {}
  let kits = 0
  let kills = 0
  let seconds = 0
  let stepSeconds = 0
  let nextWave = 0
  let toArrive = 0
  let arrivalIn = 0
  /** @type {[string, number, number][]} */
  let inside = []
  /** @type {{ thing: Thing, seconds: number } | null} */
  let hold = null
  /** @type {{ left: number } | null} */
  let healing = null
  let isRunning = false
  let isSupplied = false
  /** @type {import('@adatechnology/game-test-room').TestRoom['tool'] | null} */
  let lastTool = null
  /** @type {Checkpoint | null} */
  let checkpoint = null
  let isLit = true
  /** @type {{ drawn: import('three').Object3D, stays?: boolean } | null} */
  let prop = null
  /** @type {import('three').Object3D[]} */
  const kept = []
  /** @type {Map<number, { nearest: number, since: number }>} */
  const watched = new Map()

  const step = () => /** @type {Step} */ (STEPS[index])
  const placeOf = (/** @type {Place} */ place) => /** @type {Point} */ (place.house ? site.pointOf(place.house, /** @type {number} */ (place.u), /** @type {number} */ (place.v)) : [place.x, 0, place.z])
  /** The top of what stands there: a table, a shelf, or the floor. */
  const topOf = (/** @type {Point} */ [x, , z]) => {
    const hit = room.world.raycast([x, 1.55, z], [0, -1, 0], 1.6)
    return hit ? hit.point[1] : 0.02
  }

  const isSeen = (/** @type {number} */ x, /** @type {number} */ z) => {
    const eye = room.camera.position
    for (const height of [0.4, 1.6]) {
      ray.set(x, height, z)
      if (!frustum.containsPoint(ray)) continue
      const length = ray.sub(eye).length()
      ray.divideScalar(length)
      const wall = room.world.raycast(eye.toArray(), ray.toArray(), length)
      if (!wall || wall.distance > length - 0.3) return true
    }
    return false
  }
  const lookAgain = () => {
    room.camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(room.camera.projectionMatrix, room.camera.matrixWorldInverse))
  }
  const wayIn = () => {
    for (let i = 0; i < TRIES_PER_FRAME; i++) {
      const [x0, z0, x1, z1] = WAYS_IN[Math.floor(Math.random() * WAYS_IN.length)]
      const [x, z] = [x0 + Math.random() * (x1 - x0), z0 + Math.random() * (z1 - z0)]
      const away = distance(x, z, state.x, state.z)
      if (away < NEAREST_ARRIVAL || away > FARTHEST_ARRIVAL || !site.isFree(x, z) || gridOf().blocked(x, z) || isSeen(x, z)) continue
      return [x, z]
    }
    return null
  }
  const bringIn = () => {
    const at = wayIn()
    if (!at) return false
    const agent = crowdOf().spawn(at[0], at[1], 0)
    if (agent < 0) return false
    crowdOf().store.state[agent] = STATE.CHASE
    return true
  }
  /** The ones that were in the rooms: there before the player opens the door, never in front of the eyes. */
  const settleInside = () => {
    inside = inside.filter(([house, u, v]) => {
      const [x, , z] = site.pointOf(house, u, v)
      if (crowdOf().store.n >= MAXIMUM_ALIVE) return true
      if (distance(x, z, state.x, state.z) < 3) return false
      if (isSeen(x, z) || gridOf().blocked(x, z)) return true
      crowdOf().spawn(x, z, 0)
      return false
    })
  }
  const bringBackTheLost = () => {
    const { store } = crowdOf()
    if (step().clear !== true && step().every === undefined) return
    for (let i = 0; i < store.n; i++) {
      const away = distance(store.x[i], store.z[i], state.x, state.z)
      const seen = watched.get(store.identity[i])
      if (!seen || away < seen.nearest - 0.5 || away < 3) watched.set(store.identity[i], { nearest: away, since: seconds })
      else if (seconds - seen.since > LOST_SECONDS && !isSeen(store.x[i], store.z[i])) {
        watched.delete(store.identity[i])
        crowdOf().remove(i)
        toArrive++
        return
      }
    }
  }

  const give = (/** @type {Gifts} */ { rounds: more = {}, weapons = [], kits: some = 0 } = {}) => {
    for (const [weapon, count] of Object.entries(more)) {
      rounds[weapon] = (rounds[weapon] ?? 0) + count
      if (room.tool.def.id === weapon) room.tool.reserve = rounds[weapon]
    }
    kits += some
    for (const weapon of weapons) room.equip(weapon)
  }
  /** The rounds are the player's: each weapon taken in the hand has those left of it. */
  const countRounds = () => {
    const { tool } = room
    if (tool !== lastTool) {
      lastTool = tool
      if (tool.caliber) tool.reserve = rounds[tool.def.id] ?? 0
    } else if (tool.caliber) rounds[tool.def.id] = tool.reserve
  }

  const dropProp = () => {
    if (!prop) return
    if (prop.stays) kept.push(prop.drawn)
    else {
      discardObject3D(prop.drawn)
    }
    prop = null
  }
  const layProp = () => {
    dropProp()
    const { item, place, stays } = step()
    if (!item) return
    const drawn = itemDrawing({ type: item }, THREE)
    if (!drawn) return
    const at = placeOf(/** @type {Place} */ (place))
    drawn.position.set(at[0], topOf(at), at[2])
    drawn.traverse((node) => { node.castShadow = false })
    group.add(drawn)
    prop = { drawn, stays }
  }

  const save = () => {
    checkpoint = { index, rounds: { ...rounds }, kits, position: [state.x, state.z], look: room.viewControl.yaw }
  }
  const begin = (/** @type {number} */ next) => {
    index = next
    stepSeconds = 0
    hold = null
    isSupplied = false
    watched.clear()
    const now = step()
    if (now.truck) site.callTruck()
    else site.sendTruckBack()
    toArrive += now.wave ?? 0
    nextWave = now.every ?? 0
    inside.push(.../** @type {[string, number, number][]} */ (now.inside ?? []))
    layProp()
    hud.goal({ index: index + 1, total: STEPS.length, title: now.title })
    hud.silence()
    hud.say(now.radio ?? [])
    save()
  }
  const finish = () => {
    const done = step()
    give(done.gives)
    if (done.power) site.setPower(done.power, true)
    if (done.seconds) toArrive = 0
    if (index + 1 < STEPS.length) return begin(index + 1)
    dropProp()
    isRunning = false
    hud.show(false)
    onEnd({ seconds, kills })
  }

  const showStatus = () => {
    const { tool } = room
    hud.status({ health: player.health, name: room.arsenal.name(tool.def.id), loaded: tool.caliber ? tool.ammo : null, reserve: tool.reserve, kits, partner: partnerLine?.() ?? '' })
  }

  /** What E does here now: the step's own thing, or what is left to take besides. */
  const actionHere = () => {
    const now = step()
    const things = /** @type {Thing[]} */ ([now.hold && now, now.supply && !isSupplied && now.supply].filter(Boolean))
    return things.find((thing) => {
      const [x, , z] = placeOf(thing.place)
      return distance(x, z, state.x, state.z) < HAND_REACH
    }) ?? null
  }
  const reachOut = (/** @type {Thing} */ thing) => {
    const at = placeOf(thing.place)
    const y = prop && thing === step() ? prop.drawn.position.y + 0.08 : Math.max(0.6, topOf(at))
    host.gesture?.({ gesture: thing.item && !thing.stays ? 'pick_up' : 'press', at: () => [at[0], y, at[2]], onAct() {} })
  }
  const release = () => { hold = null }
  const handleKey = (/** @type {KeyboardEvent} */ event) => {
    if (!isRunning || event.repeat) return
    if (event.type === 'keyup') {
      if (event.code === 'KeyE') release()
      return
    }
    if (event.code === 'KeyT') {
      event.stopImmediatePropagation()
      isLit = !isLit
    }
    if (event.code === 'KeyU' && kits > 0 && !healing && player.health < 100 && !isBusy()) {
      healing = { left: KIT_SECONDS }
      event.stopImmediatePropagation()
      host.gesture?.({ gesture: 'press', at: () => [state.x - Math.sin(room.viewControl.yaw) * 0.25, 1.15, state.z - Math.cos(room.viewControl.yaw) * 0.25], onAct() {} })
    }
    if (event.code !== 'KeyE' || isBusy()) return
    const thing = actionHere()
    if (!thing) return
    event.stopImmediatePropagation()
    hold = { thing, seconds: 0 }
    reachOut(thing)
  }
  window.addEventListener('keydown', handleKey, true)
  window.addEventListener('keyup', handleKey, true)

  /** @type {ReturnType<NonNullable<typeof room.lights>['acquire']> | null} */
  let torch = null
  const forward = new THREE.Vector3()
  const lightTheWay = () => {
    if (!isLit) {
      torch?.release()
      torch = null
      return
    }
    room.camera.getWorldDirection(forward)
    /** @type {Point} */
    const position = [state.x + forward.x * 0.6, 1.5, state.z + forward.z * 0.6]
    /** @type {Point} */
    const target = [position[0] + forward.x * 10, position[1] + forward.y * 10, position[2] + forward.z * 10]
    if (torch?.alive) torch.update({ position, target })
    else torch = room.lights?.acquire({ owner: 'player_flashlight', kind: 'spot', priority: 700, ...FLASHLIGHT, position, target }) ?? null
  }

  const point = new THREE.Vector3()
  const showMarker = () => {
    const now = step()
    if (!now.place) return hud.marker(null)
    const [x, , z] = placeOf(/** @type {Place} */ (now.place))
    const metres = distance(x, z, state.x, state.z)
    if (metres < 1.2) return hud.marker(null)
    point.set(x, prop ? prop.drawn.position.y + 0.35 : 1.3, z).applyMatrix4(room.camera.matrixWorldInverse)
    const isBehind = point.z > -0.1
    if (isBehind) point.z = -0.1
    point.applyMatrix4(room.camera.projectionMatrix)
    const side = isBehind ? Math.sign(point.x || 1) : Math.max(-0.92, Math.min(0.92, point.x))
    const screen = { x: (Math.max(-0.92, Math.min(0.92, side)) + 1) / 2, y: (1 - Math.max(-0.6, Math.min(0.7, isBehind ? 0 : point.y))) / 2 }
    hud.marker(screen, metres)
  }
  const stepDetail = () => {
    const now = step()
    if (now.clear) return `Restam ${crowdOf().store.n + toArrive}`
    if (now.seconds) return `Comboio em ${hud.timer(Math.max(0, now.seconds - stepSeconds))}`
    if (Math.abs(state.x) > STREET_HALF - 1.4) return 'A rua está bloqueada por aqui.'
    return ''
  }
  const isDone = () => {
    const now = step()
    if (now.clear) return stepSeconds > 3 && toArrive === 0 && crowdOf().store.n === 0
    if (now.seconds) return stepSeconds >= now.seconds
    if (!now.near) return false
    const [x, , z] = placeOf(/** @type {Place} */ (now.place))
    return distance(x, z, state.x, state.z) < now.near
  }
  const work = (/** @type {number} */ delta) => {
    const here = isBusy() ? null : actionHere()
    if (!hold || here !== hold.thing) {
      hold = null
      return hud.prompt(healing ? 'Usando o kit médico…' : here ? `Segure E: ${here.action}` : null, healing ? 1 - healing.left / KIT_SECONDS : 0)
    }
    hold.seconds += delta
    hud.prompt(`${hold.thing.action}…`, Math.min(1, hold.seconds / hold.thing.hold))
    if (hold.seconds < hold.thing.hold) return
    const { thing } = hold
    hold = null
    if (thing === step()) return finish()
    isSupplied = true
    give(thing.gives)
  }

  const stand = (/** @type {number[]} */ [x, z], /** @type {number[]} */ [lookX, lookZ]) => {
    room.placePlayer([x, EYE, z], [lookX, EYE - 0.1, lookZ])
    onStand?.(x, z, lookX - x, lookZ - z)
  }

  return {
    get isRunning() { return isRunning },
    get step() { return step().id },
    isSeen,
    /** For the checks: goes straight on to a step. */
    skipTo(/** @type {string} */ id) {
      toArrive = 0
      const next = STEPS.findIndex((one) => one.id === id)
      for (let i = index; i < next; i++) {
        give(/** @type {Step} */ (STEPS[i]).gives)
        if (/** @type {Step} */ (STEPS[i]).power) site.setPower(/** @type {string} */ (/** @type {Step} */ (STEPS[i]).power), true)
      }
      begin(next)
    },
    standAt: (/** @type {Place} */ place, /** @type {Place} */ look) => stand([placeOf(place)[0], placeOf(place)[2]], [placeOf(look)[0], placeOf(look)[2]]),
    toStart: () => stand([START.x, START.z], START.look),
    start() {
      rounds = { ...STARTING_ROUNDS }
      kits = 1
      kills = 0
      seconds = 0
      toArrive = 0
      inside = []
      lastTool = null
      site.setPower('station', false)
      isRunning = true
      hud.show(true)
      begin(0)
    },
    /** After a death: from the last thing done, with what was carried then. */
    resume() {
      const from = /** @type {Checkpoint} */ (checkpoint)
      hud.silence()
      rounds = { ...from.rounds }
      kits = Math.max(1, from.kits)
      toArrive = 0
      inside = []
      lastTool = null
      const [x, z] = from.position
      stand([x, z], [x - Math.sin(from.look), z - Math.cos(from.look)])
      isRunning = true
      hud.show(true)
      Object.assign(state, { x, z })
      begin(from.index)
    },
    pause() {
      isRunning = false
      release()
      hud.prompt(null)
      // the last blow landed after the numbers of its frame
      showStatus()
    },
    killed() { kills++ },
    update(/** @type {number} */ delta) {
      lightTheWay()
      site.update(delta)
      if (!isRunning) return
      seconds += delta
      stepSeconds += delta
      lookAgain()
      countRounds()
      if (healing && (healing.left -= delta) <= 0) {
        healing = null
        kits--
        player.health = Math.min(100, player.health + KIT_HEALS)
      }
      const now = step()
      if (now.every && stepSeconds < /** @type {number} */ (now.seconds) - 10 && (nextWave -= delta) <= 0) {
        nextWave = now.every
        toArrive += /** @type {number} */ (now.wave)
      }
      arrivalIn -= delta
      if (toArrive > 0 && arrivalIn <= 0 && crowdOf().store.n < MAXIMUM_ALIVE && bringIn()) {
        toArrive--
        arrivalIn = SECONDS_BETWEEN_ARRIVALS
      }
      settleInside()
      bringBackTheLost()
      work(delta)
      if (!isRunning) return
      if (isDone()) finish()
      if (!isRunning) return
      hud.detail(stepDetail())
      showMarker()
      showStatus()
      hud.update(delta)
    },
    dispose() {
      window.removeEventListener('keydown', handleKey, true)
      window.removeEventListener('keyup', handleKey, true)
      torch?.release()
      dropProp()
      for (const drawn of kept) drawn.removeFromParent()
      hud.dispose()
      clearDead?.()
    },
  }
}
