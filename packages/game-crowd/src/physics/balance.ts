import { skeleton } from '@adatechnology/game-characters'

import { ROLL_SPIN, clearWayOf } from '../corpse-rest'
import { DROPS, FALL_SIDE, FALL_SIDES, HURLED, ROLLS, fallSideOf, liesOf, rollOf } from '../fall-side'
import { hitFallSideOf, jerkOfShove } from '../hit-reaction'
import { SALT, unit } from '../identity'
import { BALANCE, FALL_CAUSE, HELD_UP, STATE } from '../types'
import type { PhysicsContext } from './context'
import type { CrowdBalanceOptions } from './options'

const GRAVITY_FORCE = 9.8
const GROUND_MASS_FACTOR = 3
/** How long a blow that a fall ended takes to be tried again, seconds (design value; the same as one stopped by a hit). */
const CHECKED_SECONDS = 0.65

/** Speed above which entering a cell with a body can trip (m/s), and the speed the trip chance is given for. */
const TRIP_MIN_SPEED = 0.5
const TRIP_REFERENCE_SPEED = 1.4
const TRIP_MOUND = 150
const TRIP_CLEARANCE = 0.1
/** Drop height (m) that makes a body stagger, and that knocks it down (`design-chain-horde.md` §6, item 5). */
const COLLAPSE_STAGGER = 0.6
const COLLAPSE_FALL = 1
const CAUSE_ORDER = [FALL_CAUSE.PRESSURE, FALL_CAUSE.SHOVE, FALL_CAUSE.TRIP, FALL_CAUSE.LANDING, FALL_CAUSE.COLLAPSE, FALL_CAUSE.BLAST, FALL_CAUSE.SHOT]
const CHAIN_WINDOW_STEPS = 240
/** Metres it keeps from a wall as it gets up running. */
const RISE_ROOM = 0.35
/** Design values: metres a rolling body needs clear past the end of its way and to its sides, and from how near one that lies is in it. */
const ROLL_ROOM = { ends: 0.6, aside: 0.7, near: 0.2 } as const

/** A fall that waited for its turn (the ceiling of falls per step) is dropped after this many steps. */
const CARRY_STEPS = 24
/** Pressure and trip are drawn again every step; the rest (a shove, a landing, a collapse, a blast, a shot) is a fact and waits for its turn. */
const isCarried = (cause: number): boolean => cause !== FALL_CAUSE.PRESSURE && cause !== FALL_CAUSE.TRIP

type FallRequest = { index: number; identity: number; cause: number; score: number; born: number }

export type Balance = {
  /** Asks for agent `i` to go down; the ones with the highest `score` go first, up to the ceiling of the step. */
  requestFall(i: number, cause: number, score: number): void
  /** Agent `i` starts staggering if it stands; whether it staggers now (a type that cannot fall never does). */
  stagger(i: number): boolean
  /** A push of `speed` m/s (an increment) on a standing agent: staggers it, or asks for the fall, by its stability. */
  shove(i: number, speed: number, cause: number): void
  step(options: Required<CrowdBalanceOptions>, contactShove: Float32Array): void
  /** Carries out the requests of the step, in the order of the score. */
  flush(): void
  /** A body landed after a drop of `height` m (a pile or a mound gave way). */
  landed(i: number, height: number): void
  /** A body that came down from a flight at `(vx, vz)` m/s along the floor rolls on, when its kind does and it was fast enough. */
  rollOn(i: number, vx: number, vz: number): void
  /** Agent `i` dies on its feet of a round `score` times the one that fells it: hard enough, its body goes on as a living one's would (`Corpse.roll`). */
  diesOf(i: number, score: number): void
  /** Where agent `i`, which is getting up, will stand, into `out` (left as it is when it stands where it lay). */
  risesTo(i: number, out: [number, number]): void
  /** Falls requested and not yet carried out. */
  pending(): number
}

/** From one way of giving way to the next it tries. */
const DROP_STRIDE = 5
/** Design value: metres within which giving way is on the spot. */
const DROP_IN_PLACE = 0.35

export function createBalance(ctx: PhysicsContext): Balance {
  const { store } = ctx
  const requests: FallRequest[] = []
  const balanceOptions = (): Required<CrowdBalanceOptions> => ctx.options.balance!

  const stabilityOf = (i: number): number => (ctx.typeOf(i).balance?.stability ?? 1) * store.stability[i]!
  const canFall = (i: number): boolean => ctx.typeOf(i).balance?.canFall !== false
  const criticalOf = (i: number): number => balanceOptions().criticalFactor * store.mass[i]! * GRAVITY_FORCE * stabilityOf(i)

  /** A body that has lost its legs and is on its belly already: nothing is left to fall, to stagger or to get up on. */
  const isDownForGood = (i: number): boolean => store.crawl[i] !== 0 && store.balance[i] === BALANCE.STANDING

  /** It runs over the ones heaped at a low wall, on all fours (`skeleton.OVER_WALL_WAYS` that end on their feet). */
  const runsOver = (i: number): boolean => store.over[i]! > 0 && skeleton.OVER_WALL_WAYS[store.overWay[i]!]?.lies === 'feet'
  const requestFall = (i: number, cause: number, score: number): void => {
    // who is held by those round it, or has all fours on what it runs over, is not put down by what runs into it
    if (!canFall(i) || isDownForGood(i) || ((store.heldUp[i] !== HELD_UP.NONE || runsOver(i)) && cause <= FALL_CAUSE.TRIP)) return
    requests.push({ index: i, identity: store.identity[i]!, cause, score, born: ctx.step })
  }

  const stagger = (i: number): boolean => {
    if (store.balance[i] !== BALANCE.STANDING || !canFall(i) || isDownForGood(i)) return store.balance[i] === BALANCE.STAGGERING
    store.balance[i] = BALANCE.STAGGERING
    store.balanceTimer[i] = 0
    return true
  }

  const shove = (i: number, speed: number, cause: number): void => {
    const options = balanceOptions()
    const knockSpeed = options.shoveFall * stabilityOf(i)
    if (store.balance[i] !== BALANCE.STANDING && store.balance[i] !== BALANCE.STAGGERING) return
    if (speed > knockSpeed) requestFall(i, cause, speed / knockSpeed)
    else if (speed > options.shoveStagger) stagger(i)
  }

  const countsAsChainFall = (i: number, cause: number): boolean => {
    if (cause === FALL_CAUSE.PRESSURE || cause === FALL_CAUSE.BLAST || cause === FALL_CAUSE.SHOT) return false
    if (ctx.step - ctx.lastBlastStep > CHAIN_WINDOW_STEPS) return false
    const direct = store.blastStep[i] === ctx.lastBlastStep ? store.directShove[i]! : 0
    return direct < balanceOptions().shoveStagger
  }

  /** Whether nothing stands or lies on the `way` metres agent `i` would roll along `(ux, uz)`. */
  const hasRoomToRoll = (i: number, ux: number, uz: number, way: number): boolean => {
    const [x, z] = [store.x[i]!, store.z[i]!]
    if (clearWayOf(x, z, ux, uz, way + ROLL_ROOM.ends, ctx.grid.blocked) < way + ROLL_ROOM.ends) return false
    for (let k = 0; k < store.n; k++) {
      if (k === i || (store.balance[k] !== BALANCE.FALLEN && store.balance[k] !== BALANCE.GETTING_UP)) continue
      const [dx, dz] = [store.x[k]! - x, store.z[k]! - z]
      const along = dx * ux + dz * uz
      if (along > ROLL_ROOM.near && along < way + ROLL_ROOM.ends && Math.abs(dx * uz - dz * ux) < ROLL_ROOM.aside) return false
    }
    return true
  }

  /** Agent `i`, going down the way of `(wx, wz)`, goes on by `rolling` (`ROLLS`, `HURLED`) when it can: whether it does. */
  const roll = (i: number, wx: number, wz: number, rolling: number, isLanding: boolean): boolean => {
    const speed = Math.hypot(wx, wz)
    if (speed < 1e-3 || store.crawl[i]) return false
    const [ux, uz] = [wx / speed, wz / speed]
    // from behind it goes head over heels, unless it came down on a side already
    const isAhead = Math.sin(store.renderYaw[i]!) * ux + Math.cos(store.renderYaw[i]!) * uz > Math.SQRT1_2
    const side = isAhead && !isLanding ? FALL_SIDE.front : store.fallSide[i]!
    if (rolling === HURLED && side !== FALL_SIDE.back) return false
    const way = rollOf(rolling, side)
    const from = isLanding ? way.down : 0
    if (!hasRoomToRoll(i, ux, uz, way.alongAt(way.seconds) - way.alongAt(from))) return false
    store.rolling[i] = rolling
    store.fallSide[i] = side
    store.balanceTimer[i] = from
    // it is spun round to the way it is thrown as it goes (`stepRoll`), and the roll carries it instead of the push
    store.yaw[i] = Math.atan2(ux * way.ahead, uz * way.ahead)
    store.pushX[i] = store.pushZ[i] = 0
    return true
  }

  const lastDrops = [-1, -1]
  /** The kind of a way down: it and its mirror are one. */
  const kindOf = (drop: number): number => drop >> 1
  /**
   * Agent `i`, felled by a round where it stands, gives way: whether it does. Its identity draws the way, among those the round and what is round it leave: one from behind never sends it back; and never
   * the way of the two before it. In a heap, with a body wherever it would come down, it comes down on them where it stands.
   */
  const drop = (i: number, wx: number, wz: number): boolean => {
    if (!ctx.typeOf(i).balance?.drops || store.crawl[i]) return false
    const [ux, uz] = [Math.sin(store.renderYaw[i]!), Math.cos(store.renderYaw[i]!)]
    const isPushedAhead = (wx + store.hitX[i]!) * ux + (wz + store.hitZ[i]!) * uz > 0
    const ways = skeleton.UNDEAD_DROPS
    const first = Math.floor(unit(store.identity[i]!, 0, SALT.DROP) * ways.length)
    for (let k = 0; k < 2 * ways.length; k++) {
      // a stride with no common factor with their number: every one of them is tried, and then again for a heap
      const n = (first + k * DROP_STRIDE) % ways.length
      const isHeaped = k >= ways.length
      const way = ways[n]!
      if (lastDrops.includes(kindOf(n)) || (isPushedAhead && way.lies === 'back')) continue
      const gone = way.alongAt(way.seconds)
      const ahead = Math.sign(gone) || 1
      const isClear = isHeaped
        ? Math.abs(gone) < DROP_IN_PLACE && clearWayOf(store.x[i]!, store.z[i]!, ux * ahead, uz * ahead, DROP_IN_PLACE, ctx.grid.blocked) === DROP_IN_PLACE
        : hasRoomToRoll(i, ux * ahead, uz * ahead, Math.abs(gone))
      if (!isClear) continue
      lastDrops.shift()
      lastDrops.push(kindOf(n))
      store.rolling[i] = DROPS + n
      store.balanceTimer[i] = 0
      store.yaw[i] = store.renderYaw[i]!
      store.pushX[i] = store.pushZ[i] = 0
      return true
    }
    return false
  }

  /** One step of the roll of agent `i`; at its end it lies as any that fell, on what the roll leaves it on. */
  const stepRoll = (i: number): void => {
    const way = rollOf(store.rolling[i]!, store.fallSide[i]!)
    const was = store.balanceTimer[i]!
    const now = Math.min(way.seconds, was + ctx.h)
    store.balanceTimer[i] = now
    const [ux, uz] = [Math.sin(store.yaw[i]!) * way.ahead, Math.cos(store.yaw[i]!) * way.ahead]
    const gone = way.alongAt(now) - way.alongAt(was)
    const [x, z] = [store.x[i]! + ux * gone, store.z[i]! + uz * gone]
    if (!ctx.grid.blocked(x + ux * ROLL_ROOM.ends, z + uz * ROLL_ROOM.ends)) {
      store.x[i] = x
      store.z[i] = z
    }
    store.pushX[i] = store.pushZ[i] = 0
    const off = store.yaw[i]! - store.renderYaw[i]!
    store.renderYaw[i]! += Math.atan2(Math.sin(off), Math.cos(off)) * (now < way.seconds ? 1 - Math.exp(-ctx.h * ROLL_SPIN) : 1)
    if (now < way.seconds) return
    store.rolling[i] = 0
    store.balanceTimer[i] = 0
    store.yaw[i] = store.renderYaw[i] = store.yaw[i]! + way.turn
    store.fallSide[i] = liesOf(way)
    store.landed[i] = 1
  }

  const rollOn = (i: number, vx: number, vz: number): void => {
    const rolls = ctx.typeOf(i).balance?.rolls
    if (rolls && Math.hypot(vx, vz) >= rolls.landing) roll(i, vx, vz, ROLLS, true)
  }

  /** Agent `i`, going down of `cause` with `(wx, wz)` m/s, is hurled or rolls on when the blow was hard enough: whether it does. */
  const goOn = (i: number, cause: number, score: number, wx: number, wz: number): boolean => {
    const rolls = ctx.typeOf(i).balance?.rolls
    if (!rolls) return false
    const isShot = cause === FALL_CAUSE.SHOT
    const limits = isShot ? rolls.shot : rolls
    // a round gives it no speed: it goes the way of the round
    const [x, z] = isShot ? [wx + store.hitX[i]!, wz + store.hitZ[i]!] : [wx, wz]
    return (score >= limits.hurled && roll(i, x, z, HURLED, false)) || (score >= limits.from && roll(i, x, z, ROLLS, false)) || (isShot && drop(i, wx, wz))
  }

  const diesOf = (i: number, score: number): void => {
    if (!ctx.typeOf(i).balance?.rolls || (store.balance[i] !== BALANCE.STANDING && store.balance[i] !== BALANCE.STAGGERING)) return
    const [wx, wz] = [store.vx[i]! + store.pushX[i]!, store.vz[i]! + store.pushZ[i]!]
    store.fallSide[i] = hitFallSideOf(store, i, wx, wz)
    if (goOn(i, FALL_CAUSE.SHOT, score, wx, wz)) store.balance[i] = BALANCE.FALLEN
  }

  const goDown = (i: number, cause: number, score: number): void => {
    ctx.stats.falls[CAUSE_ORDER.indexOf(cause as (typeof CAUSE_ORDER)[number])]!++
    if (countsAsChainFall(i, cause)) ctx.stats.fallsBeyondBlast++
    if (store.state[i] === STATE.PILE_STEP) ctx.releasePileStep(i)
    // what its hands were at ends there: it does not finish a blow as it gets up
    if (ctx.typeOf(i).traits?.limbCombat && (store.state[i] === STATE.SWING || store.state[i] === STATE.GRAB)) {
      store.state[i] = STATE.CHASE
      store.attackTimer[i] = Math.max(store.attackTimer[i]!, CHECKED_SECONDS)
    }
    store.balance[i] = BALANCE.FALLEN
    store.balanceTimer[i] = 0
    store.fallCause[i] = cause
    const wx = store.vx[i]! + store.pushX[i]!
    const wz = store.vz[i]! + store.pushZ[i]!
    store.fallSide[i] = cause === FALL_CAUSE.SHOT ? hitFallSideOf(store, i, wx, wz) : fallSideOf(wx, wz, store.renderYaw[i]!, store.identity[i]!)
    // what brings it down ends the way over
    if (runsOver(i)) store.over[i] = 0
    store.landed[i] = store.rolling[i] = 0
    goOn(i, cause, score, wx, wz)
    store.vx[i] = store.vz[i] = 0
    store.pushX[i]! /= GROUND_MASS_FACTOR
    store.pushZ[i]! /= GROUND_MASS_FACTOR
    store.aimX[i] = store.aimZ[i] = 0
    const target = ctx.target()
    if (target && target.state.grabbedBy === i) target.release()
    ctx.emit('fall', { agent: i, cause, x: store.x[i]!, z: store.z[i]!, identity: store.identity[i]! })
  }

  const flush = (): void => {
    if (!requests.length) return
    const options = balanceOptions()
    requests.sort((a, b) => b.score - a.score || a.identity - b.identity)
    let fallen = ctx.stats.fallen
    let fallsLeft = options.maxFallsPerStep
    const waiting: FallRequest[] = []
    for (const request of requests) {
      const i = request.index
      if (i >= store.n || store.identity[i] !== request.identity) continue
      const balance = store.balance[i]
      if (balance !== BALANCE.STANDING && balance !== BALANCE.STAGGERING) continue
      if (fallsLeft > 0 && fallen < options.maxFallen) {
        goDown(i, request.cause, request.score)
        fallsLeft--
        fallen++
        continue
      }
      stagger(i)
      if (isCarried(request.cause) && ctx.step - request.born < CARRY_STEPS) waiting.push(request)
    }
    requests.length = 0
    requests.push(...waiting)
  }

  const hasBodyOnTop = (i: number): boolean => {
    const cell = ctx.grid.cellOf(store.x[i]!, store.z[i]!)
    if (cell < 0) return false
    const options = ctx.options.mound
    if (!options) return false
    const top = store.y[i]! + options.bodyThickness * store.build[i]!
    return ctx.moundAt(cell) / 1000 > top + 0.05 || ctx.weightOn(i) > 0
  }

  /** A body bumped hard enough to stagger is seen to be: it jerks the way it was sent. */
  const jerk = (i: number, contactShove: number, options: Required<CrowdBalanceOptions>): void => {
    if (options.shoveFlinch > 0 && contactShove > options.shoveStagger) jerkOfShove(store, i, options.shoveFlinch * (contactShove / (options.shoveFall * stabilityOf(i))))
  }

  const stepStanding = (i: number, ratio: number, contactShove: number, options: Required<CrowdBalanceOptions>): void => {
    jerk(i, contactShove, options)
    // those round it hold it: what runs into it jerks it, and no more
    if (store.heldUp[i] !== HELD_UP.NONE) return
    if (contactShove > options.shoveFall * stabilityOf(i)) return requestFall(i, FALL_CAUSE.SHOVE, contactShove / (options.shoveFall * stabilityOf(i)))
    if (ratio > options.staggerEnter || contactShove > options.shoveStagger) stagger(i)
    else tryTrip(i)
  }

  const tryTrip = (i: number): void => {
    const cell = ctx.grid.cellOf(store.x[i]!, store.z[i]!)
    if (cell < 0 || cell === ctx.grid.cellOf(store.prevX[i]!, store.prevZ[i]!)) return
    const mound = ctx.moundAt(cell)
    if (mound < TRIP_MOUND || store.y[i]! >= mound / 1000 - TRIP_CLEARANCE) return
    const speed = Math.hypot(store.vx[i]! + store.pushX[i]!, store.vz[i]! + store.pushZ[i]!)
    if (speed <= TRIP_MIN_SPEED) return
    const chance = (ctx.typeOf(i).balance?.trip ?? 0.04) * store.tripFactor[i]! * (speed / TRIP_REFERENCE_SPEED)
    if (unit(store.identity[i]!, ctx.step, SALT.TRIP) < chance) requestFall(i, FALL_CAUSE.TRIP, 1)
  }

  const stepStaggering = (i: number, ratio: number, contactShove: number, options: Required<CrowdBalanceOptions>): void => {
    jerk(i, contactShove, options)
    store.balanceTimer[i]! += ctx.h
    if (contactShove > options.shoveFall * stabilityOf(i)) return requestFall(i, FALL_CAUSE.SHOVE, contactShove / (options.shoveFall * stabilityOf(i)))
    if (ratio > 1 && unit(store.identity[i]!, ctx.step, SALT.FALL) < 1 - Math.exp(-options.fallRate * (ratio - 1) ** 2 * ctx.h)) return requestFall(i, FALL_CAUSE.PRESSURE, ratio)
    if (ratio < options.staggerLeave && store.balanceTimer[i]! >= options.staggerMin) {
      store.balance[i] = BALANCE.STANDING
      store.balanceTimer[i] = 0
    }
  }

  const riseOf = (i: number) => ctx.typeOf(i).balance?.rise?.[FALL_SIDES[store.fallSide[i]!]!]

  /** It came down rolling, and there is a way up that goes on with that. */
  const goesOnRolling = (i: number): boolean => store.landed[i] === 1 && !store.crawl[i] && (riseOf(i)?.others?.some(({ rolled = 0 }) => rolled > 0) ?? false)
  /** The way agent `i` gets up this time. */
  const drawnWay = (i: number): number => {
    const others = riseOf(i)?.others
    if (!others) return 0
    let left = unit(store.identity[i]!, ctx.step, SALT.RISE_WAY)
    const isRolling = goesOnRolling(i)
    for (let n = 0; n < others.length; n++) if ((left -= (isRolling ? others[n]!.rolled : others[n]!.share) ?? 0) < 0) return n + 1
    return 0
  }
  const otherWayOf = (i: number) => (store.riseWay[i]! > 0 && !store.crawl[i] ? riseOf(i)?.others?.[store.riseWay[i]! - 1] : undefined)

  const stepFallen = (i: number, ratio: number, options: Required<CrowdBalanceOptions>): void => {
    if (store.rolling[i]) return stepRoll(i)
    store.balanceTimer[i]! += ctx.h
    const lies = goesOnRolling(i) ? 0 : (ctx.typeOf(i).balance?.lies ?? options.fallenMin) + store.reaction[i]!
    if (store.balanceTimer[i]! < lies || ratio >= options.releaseFactor || hasBodyOnTop(i)) return
    // no legs to rise on: it goes on over its arms from where it lies, once it has rolled onto its belly
    if (store.crawl[i] && !(riseOf(i)?.bellySeconds)) return standUp(i, options)
    store.balance[i] = BALANCE.GETTING_UP
    store.balanceTimer[i] = 0
    store.riseWay[i] = store.crawl[i] ? 0 : drawnWay(i)
  }

  const exitOf = (i: number, options: Required<CrowdBalanceOptions>): skeleton.RiseExit => {
    const own = riseOf(i)
    return (store.crawl[i] ? own?.belly : (otherWayOf(i)?.exit ?? own?.exit)) ?? options.getUpExits[FALL_SIDES[store.fallSide[i]!]!]
  }

  const placeOfExit = (i: number, exit: skeleton.RiseExit, out: [number, number]): void => {
    const yaw = store.renderYaw[i]!
    const way = Math.hypot(exit.x, exit.z)
    if (way === 0) return
    const dirX = (Math.cos(yaw) * exit.x + Math.sin(yaw) * exit.z) / way
    const dirZ = (Math.cos(yaw) * exit.z - Math.sin(yaw) * exit.x) / way
    const gone = clearWayOf(store.x[i]!, store.z[i]!, dirX, dirZ, way, ctx.grid.blocked)
    out[0] = store.x[i]! + dirX * gone
    out[1] = store.z[i]! + dirZ * gone
  }

  const risesTo = (i: number, out: [number, number]): void => placeOfExit(i, exitOf(i, balanceOptions()), out)

  const stood: [number, number] = [0, 0]
  /** Agent `i` has risen: it stands where its rise left the body and faces that way (`getUpExits`), or as far on the way there as the grid lets it. */
  const standUp = (i: number, options: Required<CrowdBalanceOptions>): void => {
    store.balance[i] = BALANCE.STANDING
    store.balanceTimer[i] = 0
    const exit = exitOf(i, options)
    const runs = Math.min(otherWayOf(i)?.runs?.speed ?? 0, store.chaseSpeed[i]!)
    stood[0] = store.x[i]!
    stood[1] = store.z[i]!
    placeOfExit(i, exit, stood)
    store.x[i] = stood[0]
    store.z[i] = stood[1]
    store.yaw[i] = store.renderYaw[i] = store.renderYaw[i]! + exit.turn
    if (runs > 0) {
      store.vx[i] = store.dvx[i] = Math.sin(store.yaw[i]!) * runs
      store.vz[i] = store.dvz[i] = Math.cos(store.yaw[i]!) * runs
      store.renderSpeed[i] = runs
    }
    ctx.emit('stand', { agent: i, x: store.x[i]!, z: store.z[i]!, identity: store.identity[i]! })
  }

  /** One step of getting up: a way that runs takes the body along, as far as the grid lets it. */
  const stepRising = (i: number, options: Required<CrowdBalanceOptions>): void => {
    const way = otherWayOf(i)
    const seconds = store.crawl[i] ? (riseOf(i)?.bellySeconds ?? 0) : (way?.seconds ?? options.getUpSeconds)
    const was = store.balanceTimer[i]!
    const now = (store.balanceTimer[i] = was + ctx.h)
    if (way?.runs) {
      const gone = skeleton.riseGoneAt(way.runs, now / seconds) - skeleton.riseGoneAt(way.runs, was / seconds)
      const yaw = store.renderYaw[i]! + exitOf(i, options).turn
      const [ux, uz] = [Math.sin(yaw), Math.cos(yaw)]
      if (gone > 0 && !ctx.grid.blocked(store.x[i]! + ux * (gone + RISE_ROOM), store.z[i]! + uz * (gone + RISE_ROOM))) {
        store.x[i] = store.x[i]! + ux * gone
        store.z[i] = store.z[i]! + uz * gone
      }
    }
    if (now >= seconds) standUp(i, options)
  }

  const step = (options: Required<CrowdBalanceOptions>, contactShove: Float32Array): void => {
    const smoothing = 1 - Math.exp(-ctx.h / options.pressureTau)
    let fallen = 0
    let staggering = 0
    for (let i = 0; i < store.n; i++) {
      const state = store.balance[i]!
      if (state === BALANCE.THROWN) continue
      store.pressure[i]! += (store.field[i]! - store.pressure[i]!) * smoothing
      const ratio = store.pressure[i]! / criticalOf(i)
      if (state === BALANCE.STANDING) stepStanding(i, ratio, contactShove[i]!, options)
      else if (state === BALANCE.STAGGERING) stepStaggering(i, ratio, contactShove[i]!, options)
      else if (state === BALANCE.FALLEN) stepFallen(i, ratio, options)
      else stepRising(i, options)
      if (store.balance[i] === BALANCE.STAGGERING) staggering++
      else if (store.balance[i] === BALANCE.FALLEN || store.balance[i] === BALANCE.GETTING_UP) fallen++
    }
    ctx.stats.fallen = fallen
    ctx.stats.staggering = staggering
  }

  const landed = (i: number, height: number): void => {
    if (store.balance[i] !== BALANCE.STANDING && store.balance[i] !== BALANCE.STAGGERING) return
    if (height > COLLAPSE_FALL) requestFall(i, FALL_CAUSE.COLLAPSE, height / COLLAPSE_FALL)
    else if (height > COLLAPSE_STAGGER) stagger(i)
  }

  return { requestFall, stagger, shove, step, flush, landed, rollOn, diesOf, risesTo, pending: () => requests.length }
}
