// Several of the dead that have hold of one on its feet: each has its own part of them (`skeleton.PACK_SEATS`), bites it over and over at its own time, and how the one held stands changes with how
// many they are. The poses are the kit's (`packHoldOf`); who takes which place, when each bites and when it is over are here.
import { skeleton } from '@adatechnology/game-characters'
import { BALANCE, STATE } from '@adatechnology/game-crowd'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {import('@adatechnology/game-crowd').Crowd} Crowd */
/** @typedef {import('@adatechnology/game-characters-three').MannequinHorde} MannequinHorde */
/** @typedef {import('@adatechnology/game-characters-three/testing').MannequinAvatar} MannequinAvatar */
/** @typedef {TestRoom & { readonly avatar: MannequinAvatar | null }} BenchRoom the room with the mannequin of the player in it */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('@adatechnology/game-characters').skeleton.BiteHold} BiteHold */
/** @typedef {'hold' | 'bite' | 'tear'} BiteMoment */
/**
 * One of the pack. `x` and `z` are set with `hold`, when it first takes it.
 * @typedef {{ id: number, seat: number, hold: BiteHold | null, stage: number, moment: BiteMoment, since: number, rests: number, isTorn: boolean, tears: number, x: number, z: number }} Biter
 */
/** @typedef {{ id: number, at: () => Vec3, out: Vec3, away: number[], isFirst: boolean, size: number }} PackBite */
/** @typedef {{ torn: Map<number, number>, first: number, bites: { point: Vec3, out: Vec3, tears: number }[], pulled: { region: number, by: number } | null }} PackDeath */
/**
 * What the one who makes the pack is told of it.
 * @typedef {object} PackCalls
 * @property {(bite: PackBite) => void} onBite
 * @property {(bite: PackBite) => void} onTorn
 * @property {(death: PackDeath) => void} onDeath
 * @property {(id: number, voice: 'breath' | 'attack') => void} onVoice
 */

const { BITE_SECONDS, PACK_SEATS, packPoseOf } = skeleton
/** Metres within which another of them comes in. */
const COMES_FROM = 2.6
/** Pieces out of them all before the one held goes down, by how many have hold of it. */
const DIES_AFTER = [0, 0, 5, 4, 4]
/** From this many on an arm comes off in the hands of the one that has it as the body goes down. */
const PULLS_OFF_FROM = 3
const TORN_AT = 0.2
/** Seconds between two bites of the same one. */
const RESTS = [0.25, 0.7]
const TURNS = 5
/** They drag it from side to side (radians, seconds). */
const DRAGS = { by: 0.06, every: 1.9 }
const FOLLOWS = 9
/** This near its place it takes hold; on the way it keeps this far from the middle (m). */
const TAKES_AT = 0.16
const GOES_ROUND = 1
const WALKS_AT = 1.5
/** A place bitten again is torn wider, a little off the last. */
const WIDENS = 0.45
const OFF = 0.018
/** The share of its rests it is heard breathing in. */
const BREATHES = 0.6
/** One bite at a time can be fended off, a key drawn from these as it comes: the one that bites is thrown off its rhythm, and they drag themselves round away from it. */
const FENDS = { id: 'pack', keys: ['KeyF', 'KeyQ', 'KeyR'], label: 'Desvie da mordida!', warns: 0.55, every: 1.4, rests: 1.3, turns: 0.4, settles: 2.5 }
const REGION_OF = { nape: () => 1, forearm: (/** @type {string | undefined} */ side) => (side === 'L' ? 2 : 3), leg: (/** @type {string | undefined} */ side) => (side === 'L' ? 4 : 5) }

const wrapped = (/** @type {number} */ angle) => Math.atan2(Math.sin(angle), Math.cos(angle))

/**
 * Whoever stands near enough of (x, z) to come in, the nearest first: rows of the crowd.
 * @param {Pick<Crowd, 'store'>} crowd
 * @param {number} x
 * @param {number} z
 * @param {number[]} [except]
 * @param {(identity: number) => boolean} [isTaken]
 */
export function packNear({ store }, x, z, except = [], isTaken = () => false) {
  const far = (/** @type {number} */ i) => Math.hypot(store.x[i] - x, store.z[i] - z)
  return [...Array(store.n).keys()]
    .filter((i) => store.balance[i] === BALANCE.STANDING && !store.crawl[i] && !except.includes(store.identity[i]) && !isTaken(store.identity[i]) && far(i) < COMES_FROM)
    .sort((a, b) => far(a) - far(b))
}

/**
 * `first`: the identity of the one that has hold of them already; `seat`: the place it has (`PACK_SEATS`); `yaw`: the way they face; `onDeath({ torn, bites, pulled, first })`: they had enough of it.
 * @param {PackCalls & {
 *   room: TestRoom, crowdOf: () => Crowd, hordeOf: () => MannequinHorde, struggle: import('@adatechnology/game-characters-three/testing').AvatarStruggle,
 *   first: number, seat?: number, yaw: number, isTaken?: (identity: number) => boolean, quick?: ReturnType<typeof import('./quick-key.js').createQuickKey>,
 * }} options
 */
export function createPack({ room, crowdOf, hordeOf, struggle, first, seat: firstSeat = 0, yaw: facing, isTaken, onBite, onTorn, onDeath, onVoice, quick }) {
  const benchRoom = /** @type {BenchRoom} */ (room)
  const victim = /** @type {MannequinAvatar} */ (benchRoom.avatar).skeleton
  const poses = /** @type {Map<number, Float64Array>} */ (new Map())
  const poseOf = (/** @type {number} */ count) => poses.get(count) ?? /** @type {Float64Array} */ (poses.set(count, packPoseOf(victim, count)).get(count))
  const biterOf = (/** @type {number} */ id, /** @type {number} */ seat) => /** @type {Biter} */ ({ id, seat, hold: null, stage: 0, moment: 'hold', since: 0, rests: 0.3 + Math.random() * 0.4, isTorn: false, tears: 0, x: /** @type {number} */ (/** @type {number | null} */ (null)), z: /** @type {number} */ (/** @type {number | null} */ (null)) })
  let biters = [biterOf(first, firstSeat)]
  let stage = 2
  let yaw = facing
  /** @type {number | null} */
  let turned = null
  let clock = 0
  let isOver = false
  let fendsIn = 0
  let jerk = 0
  struggle.to(poseOf(stage))

  const rowOf = (/** @type {number} */ id) => {
    const { store } = crowdOf()
    return store.identity.subarray(0, store.n).indexOf(id)
  }
  const spot = (/** @type {number} */ left, /** @type {number} */ ahead) => {
    const [x, , z] = room.playerPosition
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
    return { x: x + s * ahead + c * left, z: z + c * ahead - s * left }
  }
  const letGo = (/** @type {Biter} */ biter) => {
    hordeOf().biteAs(biter.id, null)
    biters = biters.filter((other) => other !== biter)
  }
  const recruit = () => {
    const free = PACK_SEATS.findIndex((_, seat) => !biters.some((biter) => biter.seat === seat))
    if (free < 0) return
    const [x, , z] = room.playerPosition
    const [row] = packNear(crowdOf(), x, z, biters.map(({ id }) => id), isTaken)
    if (row !== undefined) biters.push(biterOf(crowdOf().store.identity[row], free))
  }
  /** On its way to its place, round them and never through. */
  const walk = (/** @type {Biter} */ biter, /** @type {number} */ row, /** @type {number} */ delta) => {
    const { store } = crowdOf()
    const [px, , pz] = room.playerPosition
    const goal = spot(...PACK_SEATS[biter.seat].from)
    const at = { x: store.x[row], z: store.z[row] }
    const left = Math.hypot(goal.x - at.x, goal.z - at.z)
    if (left < TAKES_AT) return true
    const [from, to] = [Math.atan2(at.x - px, at.z - pz), Math.atan2(goal.x - px, goal.z - pz)]
    const round = wrapped(to - from)
    const next = Math.abs(round) > 0.7 ? { x: px + Math.sin(from + Math.sign(round) * 0.7) * GOES_ROUND, z: pz + Math.cos(from + Math.sign(round) * 0.7) * GOES_ROUND } : goal
    const length = Math.hypot(next.x - at.x, next.z - at.z) || 1
    const speed = Math.min(WALKS_AT, left / Math.max(delta, 0.05))
    store.state[row] = STATE.STUNNED
    store.stateTimer[row] = 1
    store.vx[row] = ((next.x - at.x) / length) * speed
    store.vz[row] = ((next.z - at.z) / length) * speed
    store.yaw[row] = Math.atan2(px - at.x, pz - at.z)
    return false
  }
  const pointOf = (/** @type {Biter} */ { hold }, off = 0) => {
    const [left, up, ahead] = /** @type {BiteHold} */ (hold).at
    const { x, z } = spot(left + off, ahead)
    return /** @type {Vec3} */ ([x, up + off / 2, z])
  }
  const outOf = (/** @type {Biter} */ { hold }) => {
    const [left, up, ahead] = /** @type {BiteHold} */ (hold).out
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
    return /** @type {Vec3} */ ([s * ahead + c * left, up, c * ahead - s * left])
  }
  const toldOf = (/** @type {Biter} */ biter, off = 0) => {
    const out = outOf(biter)
    return { id: biter.id, at: () => pointOf(biter, off), out, away: out.map((value) => -value), isFirst: biter.tears === 0, size: 1 + WIDENS * Math.max(0, biter.tears - 1) }
  }
  const go = (/** @type {Biter} */ biter, /** @type {BiteMoment} */ moment) => {
    biter.moment = moment
    if (moment === 'hold' && Math.random() < BREATHES) onVoice(biter.id, 'breath')
    biter.since = 0
    biter.isTorn = false
    hordeOf().biteAs(biter.id, { hold: /** @type {BiteHold} */ (biter.hold), moment })
  }
  const bite = (/** @type {Biter} */ biter, /** @type {number} */ delta) => {
    const was = biter.since
    biter.since += delta
    const reached = (/** @type {number} */ seconds) => was < seconds && biter.since >= seconds
    if (biter.moment === 'hold') {
      if (biter.since > biter.rests) go(biter, 'bite')
    } else if (biter.moment === 'bite') {
      if (reached(BITE_SECONDS.lunge)) onBite(toldOf(biter, (Math.random() - 0.5) * 2 * OFF))
      if (biter.since >= BITE_SECONDS.lunge + BITE_SECONDS.chew) go(biter, 'tear')
    } else {
      if (reached(TORN_AT)) {
        biter.tears++
        onTorn(toldOf(biter, (Math.random() - 0.5) * 2 * OFF))
      }
      if (biter.since >= BITE_SECONDS.tear) {
        biter.rests = RESTS[0] + Math.random() * (RESTS[1] - RESTS[0])
        go(biter, 'hold')
      }
    }
  }
  /** The next bite to come, if there is time to see it. */
  const askToFend = () => {
    const biter = biters.find(({ hold, moment }) => hold && moment === 'hold')
    if (!biter) return
    biter.rests = biter.since + FENDS.warns
    fendsIn = FENDS.every
    quick?.ask({
      id: FENDS.id,
      keys: FENDS.keys,
      label: FENDS.label,
      seconds: FENDS.warns + BITE_SECONDS.lunge,
      onDone(isRight) {
        if (!isRight || isOver || !biters.includes(biter)) return
        jerk = biter.seat % 2 === 0 ? -FENDS.turns : FENDS.turns
        biter.rests = FENDS.rests
        go(biter, 'hold')
      },
    })
  }
  const finish = () => {
    isOver = true
    quick?.drop(FENDS.id)
    const torn = new Map()
    const bitten = biters.filter(({ tears }) => tears > 0)
    for (const { seat, tears } of bitten) torn.set(REGION_OF[/** @type {keyof typeof REGION_OF} */ (PACK_SEATS[seat].site)](PACK_SEATS[seat].side), tears)
    const arms = bitten.filter(({ seat }) => seat < 2).sort((a, b) => b.tears - a.tears)
    onDeath({ torn, first: biters[0].id, bites: bitten.map((biter) => ({ point: pointOf(biter), out: outOf(biter), tears: biter.tears })), pulled: stage >= PULLS_OFF_FROM && arms[0] ? { region: 2 + arms[0].seat, by: arms[0].id } : null })
  }

  return {
    /** The way the one held faces: they drag it round. */
    get yaw() { return yaw },
    get count() { return biters.filter(({ hold }) => hold).length },
    get size() { return biters.length },
    has: (/** @type {number} */ identity) => biters.some(({ id }) => id === identity),
    /** Before the crowd's step. False: nobody has hold of them any more. */
    update(/** @type {number} */ delta) {
      if (isOver) return false
      const { store } = crowdOf()
      clock += delta
      for (const biter of [...biters]) {
        const row = rowOf(biter.id)
        if (row < 0 || store.balance[row] !== BALANCE.STANDING || store.crawl[row]) letGo(biter)
      }
      if (biters.length === 0) return false
      recruit()
      if (turned === null) {
        const row = rowOf(biters[0].id)
        const [x, , z] = room.playerPosition
        turned = Math.atan2(store.x[row] - x, store.z[row] - z) - Math.atan2(...PACK_SEATS[biters[0].seat].from)
      }
      jerk *= Math.exp(-delta * FENDS.settles)
      const wanted = turned + jerk + DRAGS.by * (Math.sin((clock / DRAGS.every) * Math.PI * 2) + 0.4 * Math.sin((clock / DRAGS.every) * Math.PI * 4.6))
      yaw += wrapped(wanted - yaw) * (1 - Math.exp(-delta * TURNS))
      benchRoom.avatar?.holdYaw(yaw)
      const highest = Math.max(...biters.filter(({ hold }) => hold).map(({ seat }) => seat + 1), 2)
      if (highest !== stage) {
        stage = highest
        struggle.to(poseOf(stage))
      }
      // a hold is some milliseconds to find the first time: one a frame
      let isSolved = false
      for (const biter of biters) {
        const row = rowOf(biter.id)
        if (!biter.hold && biter.id !== first && !walk(biter, row, delta)) continue
        if (biter.stage !== stage && !isSolved) {
          const hold = hordeOf().packBiteOf(row, victim, biter.seat, Math.max(stage, biter.seat + 1))
          if (!hold) continue
          isSolved = true
          if (!biter.hold) onVoice(biter.id, 'attack')
          if (!biter.hold) [biter.x, biter.z] = [store.x[row], store.z[row]]
          biter.stage = stage
          biter.hold = hold
          hordeOf().biteAs(biter.id, { hold, moment: biter.moment })
        }
        if (biter.hold) bite(biter, delta)
      }
      fendsIn -= delta
      if (quick && fendsIn <= 0 && quick.asks === null) askToFend()
      if (biters.reduce((sum, { tears }) => sum + tears, 0) >= DIES_AFTER[stage]) finish()
      return !isOver
    },
    /** After the crowd's step, which keeps bodies apart: each where its mouth is on the skin. */
    settle(/** @type {number} */ delta) {
      const hands = crowdOf().asPlayerCrowd()
      const { store } = crowdOf()
      const [px, , pz] = room.playerPosition
      for (const biter of biters) {
        const row = biter.hold ? rowOf(biter.id) : -1
        if (row < 0) continue
        const goal = spot(/** @type {BiteHold} */ (biter.hold).left, /** @type {BiteHold} */ (biter.hold).ahead)
        const k = 1 - Math.exp(-delta * FOLLOWS)
        biter.x += (goal.x - biter.x) * k
        biter.z += (goal.z - biter.z) * k
        hands.hold(row, biter.x, biter.z, 1, px, pz)
        store.state[row] = STATE.STUNNED
        store.stateTimer[row] = 1
      }
    },
    end(/** @type {number} */ cooldown) {
      isOver = true
      quick?.drop(FENDS.id)
      benchRoom.avatar?.holdYaw(null)
      for (const { id } of biters) {
        hordeOf().biteAs(id, null)
        const row = rowOf(id)
        if (row >= 0) crowdOf().asPlayerCrowd().chase(row, cooldown)
      }
      biters = []
    },
  }
}
