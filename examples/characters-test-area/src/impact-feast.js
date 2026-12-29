// The dead eating one that lies there: they walk to a place round it, kneel and tear it to pieces. Who takes which part and what comes off is the crowd's rule (`createFeast`); the kneeling is
// the horde's clip and the flesh its own drawing: here they are put together.
import { skeleton } from '@adatechnology/game-characters'
import { createFleshMorsels } from '@adatechnology/game-characters-three'
import { BALANCE, MISSING, STATE, createFeast } from '@adatechnology/game-crowd'

const { UNDEAD_FEEDING } = skeleton
const [HEAD, CHEST, LEG_L, LEG_R] = [0, 1, 4, 5]
const MOST_EATERS = 6
/** Metres within which the others smell it. */
const COMES_FROM = 7
/** Near enough to its place to go down on its knees (m), and how fast it slides the rest of it (1/s). */
const AT_PLACE = 0.07
const SETTLES = 8
/** Held up by the ones round it: this near it kneels where it is, else it looks for another place (m, s). */
const NEAR_PLACE = 0.45
const HELD_UP = { speed: 0.12, kneels: 0.5, leaves: 2.5 }
/** Share of the speed of its chase it walks to its food at. */
const WALKS_AT = 0.85
/** The first round starts as it chews: upright on its knees, then down. */
const STARTS_AT = 2.4
/** Once it has had enough: seconds of its last chewing before it gets up, and of walking off. */
const CHEWS_ON = 1.6
const WALKS_OFF = 5
const SEVER = 200
/** Clear of one that falls on its back: to its side, and past its feet (m), and how fast they get there (m/s). */
const CLEAR_ASIDE = 0.62
const CLEAR_AHEAD = 0.7
const STEPS_ASIDE = 0.9
/** Design values: the hole a piece leaves (m), and how much each more of the same part widens it. */
const HOLE = { first: 0.05, more: 0.014 }
/** What it chews till it is gone, and the scrap that falls from its mouth. */
const MORSEL = { size: 0.13, holds: 1.7 }
const SCRAP = { size: 0.06, holds: 0.22 }
const THROWN = 0.7

/** @typedef {import('@adatechnology/game-crowd').Region} Region */
/** @typedef {import('@adatechnology/game-crowd').FeastBody} FeastBody */
/** @typedef {import('@adatechnology/game-crowd').FeastPlace} FeastPlace */
/** @typedef {{ id: number, seconds: number, place: { x: number, z: number, yaw: number } | null, meal: { readonly seconds: number } | null, from?: { x: number, z: number }, heldUp?: number }} Eater */
/** @typedef {{ id: number, off: { x: number, z: number, yaw: number, seconds: number, chase: number } }} Leaver */

/**
 * @param {{
 *   THREE: Parameters<typeof createFleshMorsels>[0],
 *   scene: Parameters<typeof createFleshMorsels>[1],
 *   crowdOf: () => import('@adatechnology/game-crowd').Crowd,
 *   hordeOf: () => import('@adatechnology/game-characters-three').MannequinHorde,
 *   gore: ReturnType<typeof import('./zombie-gore.js').createGore>,
 *   onLeft: (identity: number) => void,
 *   isBusy?: (identity: number) => boolean,
 * }} options
 */
export function createRoomFeast({ THREE, scene, crowdOf, hordeOf, gore, onLeft, isBusy = () => false }) {
  const morsels = createFleshMorsels(THREE, scene)
  /** @type {import('@adatechnology/game-crowd').Feast | null} */
  let feast = null
  let eaten = -1
  /** @type {Eater[]} */
  let eaters = []
  /** The ones that had enough, on their way off: they go on when the feast is over. */
  /** @type {Leaver[]} */
  let leavers = []
  let hasLanded = false

  /** @param {number} identity */
  const rowOf = (identity) => {
    const { store } = crowdOf()
    return store.identity.subarray(0, store.n).indexOf(identity)
  }
  const middleOf = (/** @type {{ start: number[], end: number[] }} */ { start, end }) => /** @type {[number, number, number]} */ (start.map((value, axis) => (value + end[axis]) / 2))
  /** @param {number} row @param {number} region */
  const volumesOf = (row, region) => [...(hordeOf().bodyVolumes(row) ?? [])].filter((volume) => volume.region === region).map(({ start, end }) => ({ start: [...start], end: [...end] }))
  /** How it lies: its hips, where its head is from them, and where each limb is now. */
  /** @param {number} row @returns {FeastBody | null} */
  const bodyOf = (row) => {
    const [head] = volumesOf(row, HEAD)
    const [chest] = volumesOf(row, CHEST)
    if (!head || !chest) return null
    const legs = [LEG_L, LEG_R].flatMap((region) => volumesOf(row, region).slice(0, 1))
    const hips = legs.length === 2 ? legs[0].start.map((value, axis) => (value + legs[1].start[axis]) / 2) : chest.start
    const length = Math.hypot(head.start[0] - hips[0], head.start[2] - hips[2]) || 1
    return {
      x: hips[0],
      z: hips[2],
      headX: (head.start[0] - hips[0]) / length,
      headZ: (head.start[2] - hips[2]) / length,
      partOf: (region) => {
        const [first] = volumesOf(row, region)
        return first ? { x: first.end[0], z: first.end[2] } : null
      },
    }
  }
  /** @param {number} row @param {Region} region @param {number} pieces */
  const pointOn = (row, region, pieces) => {
    const volumes = volumesOf(row, region)
    return volumes.length > 0 ? middleOf(volumes[region === CHEST ? 0 : pieces % Math.min(2, volumes.length)]) : null
  }
  /** @param {number} id */
  const mouthOf = (id) => () => {
    const row = rowOf(id)
    return row < 0 ? null : hordeOf().mouthOf(row)
  }
  /** A piece in the teeth of `id`: chewed till it is gone, and a scrap of it that falls. */
  /** @param {number} id */
  const showPiece = (id, isEaten = true) => {
    const at = mouthOf(id)
    const angle = Math.random() * Math.PI * 2
    /** @type {[number, number, number]} */
    const thrown = [Math.cos(angle) * THROWN * Math.random(), 0.4, Math.sin(angle) * THROWN * Math.random()]
    morsels.tear({ at, size: MORSEL.size * (0.8 + 0.4 * Math.random()), holds: isEaten ? MORSEL.holds : 0.6, isEaten, thrown })
    morsels.tear({ at, size: SCRAP.size * (0.7 + 0.6 * Math.random()), holds: SCRAP.holds, thrown })
  }
  /** @param {Eater} eater @param {number} dead */
  const tear = (eater, dead) => {
    const crowd = crowdOf()
    const { store } = crowd
    const told = /** @type {import('@adatechnology/game-crowd').Feast} */ (feast).tear(eater.id)
    hordeOf().feed(rowOf(eater.id))
    if (!told) return
    const { region, pieces } = told
    const point = pointOn(dead, region, pieces)
    if (!point) return
    const skin = hordeOf().wound(dead, { origin: [point[0], point[1] + 0.6, point[2]], direction: [0, -1, 0], radius: HOLE.first + HOLE.more * pieces })
    gore.eaten(/** @type {[number, number, number]} */ (skin ?? point))
    showPiece(eater.id)
    if (told.isOpened) store.missing[dead] |= MISSING.OPEN_CHEST
    if (told.isOff) {
      // what is left of it can still get up: a limb less, not weaker
      const { hp } = store
      const had = hp[dead]
      crowd.damage(dead, { region, amount: SEVER, distance: 1, cut: 1 })
      if (rowOf(eaten) === dead) hp[dead] = had
    }
  }
  /** @param {Eater} eater @param {number} row @param {FeastPlace} place @param {FeastBody} body @param {number} delta */
  const walk = (eater, row, place, body, delta) => {
    const { store } = crowdOf()
    const at = { x: store.x[row], z: store.z[row] }
    const left = Math.hypot(place.x - at.x, place.z - at.z)
    // told by the ground it gained, not by its speed: pushed against a neighbour it walks on the spot
    const gained = eater.from ? Math.hypot(at.x - eater.from.x, at.z - eater.from.z) : Infinity
    eater.heldUp = gained < HELD_UP.speed * delta ? (eater.heldUp ?? 0) + delta : 0
    eater.from = at
    const isPressed = left < NEAR_PLACE && eater.heldUp > HELD_UP.kneels
    if (eater.heldUp > HELD_UP.leaves) {
      feast?.leave(eater.id)
      eater.heldUp = 0
      return
    }
    if (left < AT_PLACE || isPressed) {
      const part = { x: place.x + Math.sin(place.yaw) * UNDEAD_FEEDING.ahead, z: place.z + Math.cos(place.yaw) * UNDEAD_FEEDING.ahead }
      eater.place = isPressed ? { ...at, yaw: Math.atan2(part.x - at.x, part.z - at.z) } : place
      eater.seconds = STARTS_AT + Math.random() * 0.8
      eater.meal = { get seconds() { return eater.seconds } }
      hordeOf().eatAs(eater.id, eater.meal)
      return
    }
    const way = /** @type {{ x: number, z: number }} */ (/** @type {import('@adatechnology/game-crowd').Feast} */ (feast).wayOf(eater.id, body, at))
    const length = Math.hypot(way.x - at.x, way.z - at.z) || 1
    const speed = Math.min(store.chaseSpeed[row] * WALKS_AT, length / Math.max(delta, 0.05))
    store.vx[row] = ((way.x - at.x) / length) * speed
    store.vz[row] = ((way.z - at.z) / length) * speed
    store.yaw[row] = Math.atan2(way.x - at.x, way.z - at.z)
  }
  /** It comes down among them: whoever is where it falls steps aside. */
  /** @param {number} row @param {number} dead */
  const giveWay = (row, dead) => {
    const { store } = crowdOf()
    const [dx, dz] = [store.x[row] - store.x[dead], store.z[row] - store.z[dead]]
    const [ahead, left] = [[Math.sin(store.yaw[dead]), Math.cos(store.yaw[dead])], [Math.cos(store.yaw[dead]), -Math.sin(store.yaw[dead])]]
    const aside = dx * left[0] + dz * left[1]
    const isInTheWay = Math.abs(aside) < CLEAR_ASIDE && dx * ahead[0] + dz * ahead[1] < CLEAR_AHEAD
    const speed = isInTheWay ? STEPS_ASIDE * (aside < 0 ? -1 : 1) : 0
    store.vx[row] = left[0] * speed
    store.vz[row] = left[1] * speed
  }
  /** @param {{ id: number }} eater */
  const stopEater = ({ id }) => {
    feast?.leave(id)
    hordeOf().eatAs(id, null)
  }
  /** One that has had enough gets up and walks off, away from what it ate. */
  /** @param {Eater} eater @param {number} row */
  const leave = (eater, row) => {
    const { store } = crowdOf()
    stopEater(eater)
    const yaw = (eater.place?.yaw ?? store.yaw[row]) + Math.PI + (Math.random() - 0.5)
    leavers.push({ id: eater.id, off: { x: Math.sin(yaw), z: Math.cos(yaw), yaw, seconds: WALKS_OFF, chase: store.chaseSpeed[row] * WALKS_AT } })
    eaters = eaters.filter((other) => other !== eater)
  }
  /** Its body is moved from here, not by the hunt. */
  /** @param {number} row */
  const keep = (row) => {
    const { store } = crowdOf()
    store.state[row] = STATE.STUNNED
    store.stateTimer[row] = 1
  }
  /** @param {Leaver} leaver @param {number} row @param {number} delta */
  const walkOff = ({ id, off }, row, delta) => {
    const { store } = crowdOf()
    // it is still on its knees as it turns
    if (hordeOf().clipOf(row) === 'feeding') return true
    store.yaw[row] = off.yaw
    store.vx[row] = off.x * off.chase
    store.vz[row] = off.z * off.chase
    off.seconds -= delta
    if (off.seconds <= 0) onLeft(id)
    return off.seconds > 0
  }
  const end = () => {
    if (!feast) return
    for (const eater of [...eaters]) {
      const row = rowOf(eater.id)
      if (row >= 0) leave(eater, row)
      else stopEater(eater)
    }
    feast = null
    eaten = -1
    eaters = []
  }

  return {
    get isOn() { return feast !== null },
    /** Whether someone is at it still, or on the way to it. */
    get isEaten() { return eaters.length > 0 },
    /** Whether that one is at the body, with its mouth full. */
    isEating: (/** @type {number} */ identity) => eaters.some(({ id, meal }) => id === identity && meal),
    /** Whether that one eats here, or is on its way to it or off it. */
    has: (/** @type {number} */ identity) => eaters.some(({ id }) => id === identity) || leavers.some(({ id }) => id === identity),
    get isHollow() { return feast?.isHollow ?? false },
    /** The body `identity`, just dead: `first`, who killed it, and whoever is near and on its feet eat it, going on from what they tore while it stood (`torn`, pieces by region). How many they are. */
    /** @param {number} identity @param {number} first @param {ReadonlyMap<Region, number>} [torn] */
    begin(identity, first, torn) {
      end()
      const { store } = crowdOf()
      const dead = rowOf(identity)
      const near = [...Array(store.n).keys()]
        .filter((i) => i !== dead && !isBusy(store.identity[i]) && store.balance[i] === BALANCE.STANDING && !store.crawl[i])
        .map((i) => ({ id: store.identity[i], far: store.identity[i] === first ? -1 : Math.hypot(store.x[i] - store.x[dead], store.z[i] - store.z[dead]) }))
        .filter(({ far }) => far < COMES_FROM)
        .sort((a, b) => a.far - b.far)
        .slice(0, MOST_EATERS)
      if (near.length === 0) return 0
      feast = createFeast(torn)
      eaten = identity
      hasLanded = false
      eaters = near.map(({ id }) => ({ id, seconds: -1, place: null, meal: null }))
      return eaters.length
    },
    end,
    showPiece,
    /** Before the crowd's step. `canStart`: the body lies. */
    /** @param {number} delta @param {boolean} canStart */
    update(delta, canStart) {
      morsels.update(delta)
      const { store } = crowdOf()
      leavers = leavers.filter((leaver) => {
        const row = rowOf(leaver.id)
        if (row < 0 || store.balance[row] !== BALANCE.STANDING) return false
        keep(row)
        return walkOff(leaver, row, delta)
      })
      if (!feast) return
      const dead = rowOf(eaten)
      if (dead < 0) return end()
      hasLanded ||= canStart
      const body = hasLanded ? bodyOf(dead) : null
      for (const eater of [...eaters]) {
        const row = rowOf(eater.id)
        if (row < 0 || store.balance[row] !== BALANCE.STANDING) {
          // shot or knocked off it: it comes back once it is up
          if (eater.meal) stopEater(eater)
          Object.assign(eater, { seconds: -1, place: null, meal: null })
          continue
        }
        keep(row)
        if (!body) {
          giveWay(row, dead)
          continue
        }
        if (!eater.meal) {
          const place = feast.placeOf(eater.id, body) ?? feast.join(eater.id, body, { x: store.x[row], z: store.z[row] })
          if (place) walk(eater, row, place, body, delta)
          continue
        }
        const { x, z, yaw } = /** @type {{ x: number, z: number, yaw: number }} */ (eater.place)
        crowdOf().asPlayerCrowd().hold(row, x, z, 1 - Math.exp(-delta * SETTLES), x + Math.sin(yaw), z + Math.cos(yaw))
        const was = eater.seconds % UNDEAD_FEEDING.seconds
        eater.seconds += delta
        const now = eater.seconds % UNDEAD_FEEDING.seconds
        if (was < UNDEAD_FEEDING.rips && now >= UNDEAD_FEEDING.rips) tear(eater, dead)
        else if (feast.isSated(eater.id) && now > UNDEAD_FEEDING.rips + CHEWS_ON) leave(eater, row)
      }
    },
    clear() {
      end()
      leavers = []
      morsels.clear()
    },
    dispose() {
      end()
      morsels.dispose()
    },
  }
}
