import type { skeleton as pure } from '@adatechnology/game-characters'
import { CELL, STATE, SWARM_PHASE, unit } from '@adatechnology/game-crowd'

import type { HordeCrowd } from './horde-crowd'

/** The cycles of a body of the pile at a wall, by their place in `Kind.climbs`. */
export const CLIMB_WAYS: readonly pure.UndeadClimb[] = ['crushed', 'reaches', 'scrambles', 'hauls', 'clings', 'clutches', 'clambers']
const [CRUSHED, REACHES, SCRAMBLES, HAULS, CLINGS, CLUTCHES, CLAMBERS] = [0, 1, 2, 3, 4, 5, 6]
/** How those of a tower hold, by the share of them: an arm round another, or folded up among them; the rest claw at what is over them. */
const [HOLD_ROUND, HOLD_FOLDED] = [0.48, 0.9]
const SALT_HOLDS = 721
/** How high its feet are (m) from which on a body that goes over the others is on all fours, and under which it is on its feet again. */
const [GETS_ON, GETS_OFF] = [0.3, 0.16]
/** How high its feet are at most (m) at the foot of a tower, and the bodies it carries from which it kneels. */
const [AT_FOOT, KNEELS] = [0.3, 2.5]
/** Higher than this over the ones that lie there (m), it is on something else. */
const ON_THEM = 0.35
/** A body lower than the frame before by more than this (m) is coming down. */
const COMES_DOWN = 0.001
/** Seconds a body keeps at one of them, or at none, at least; and the speeds (m/s) under which one that goes is stopped and over which one that is stopped goes. */
const [KEEPS_AT, STOPPED, GOES] = [0.35, 0.3, 0.65]

export type PileClimb = {
  /** What agent `i` does on the pile, by its place in `CLIMB_WAYS`; -1: it is not on it. Once a frame. */
  wayOf(i: number, was: number, dt: number): number
  /** How high agent `i` stands over the ground (m) by the crowd and not by the bodies that lie under it, which are drawn at their own height: on a slab, a pile, in the air; 0: on the ground. `hasGround`: the slabs are in the ground it is drawn on. */
  standsAt(i: number, hasGround: boolean): number
}

/** Who of `crowd` is at the foot, in the middle or on top of a pile against a wall: from the steps the crowd made of them (`traits.scales`). */
export const createPileClimb = (crowd: HordeCrowd): PileClimb => {
  const since = new Float32Array(crowd.store.capacity).fill(KEEPS_AT)
  /** How high each was the frame before (m). */
  const before = new Float32Array(crowd.store.capacity)
  const { store, grid, pile, numbers, mound, hauling, swarms, led } = crowd
  const isHauling = (i: number): boolean => (hauling?.[i] ?? 0) > 0
  const swarmOf = (i: number): number => swarms?.phase[i] ?? SWARM_PHASE.NONE
  const isRaised = (i: number): boolean => isHauling(i) || swarmOf(i) !== SWARM_PHASE.NONE || led?.has(i) === true || store.state[i] === STATE.PILE_STEP || store.state[i] === STATE.AIRBORNE
  if (!grid || !pile || !numbers) return { standsAt: (i, hasGround) => (!hasGround || isRaised(i) ? store.y[i]! : 0), wayOf: () => -1 }
  const climbs = (i: number): boolean => crowd.pack?.types[store.type[i]!]?.traits?.scales !== undefined
  const isOnPile = (i: number): boolean => {
    if (isRaised(i)) return true
    const cell = grid.cellOf(store.x[i]!, store.z[i]!)
    return cell >= 0 && pile[cell]! > 0
  }
  /** One already on all fours is over the others too where no step stands but some of them lie. */
  const isOnLying = (i: number): boolean => {
    const cell = grid.cellOf(store.x[i]!, store.z[i]!)
    return cell >= 0 && (mound?.[cell] ?? 0) > 0
  }
  /** Still on its way down from them, with nothing under it yet: its feet are not on a floor to walk on. */
  const isComingDown = (i: number): boolean => before[i]! - store.y[i]! > COMES_DOWN
  /** Stopped with a high wall or the others' steps before it: it claws at them. */
  const isHeld = (i: number, was: number): boolean => {
    if (store.renderSpeed[i]! >= (was === REACHES ? GOES : STOPPED)) return false
    const [x, z] = [store.x[i]! + Math.sin(store.yaw[i]!) * 0.6, store.z[i]! + Math.cos(store.yaw[i]!) * 0.6]
    const cell = grid.cellOf(x, z)
    return cell >= 0 && (grid.occ[cell] === CELL.SOLID || pile[cell]! > 0)
  }
  const isWallAhead = (i: number): boolean => {
    const ahead = 0.6
    const kind = grid.cellKind(store.x[i]! + Math.sin(store.yaw[i]!) * ahead, store.z[i]! + Math.cos(store.yaw[i]!) * ahead)
    return kind === CELL.SOLID || kind === CELL.LOW_WALL
  }
  const wanted = (i: number, was: number): number => {
    if (store.crawl[i] || !climbs(i)) return -1
    if (isHauling(i)) return HAULS
    if (led?.has(i)) return led.over[i] ? SCRAMBLES : -1
    // on a tower it goes hand over hand, then it is pressed against the ones before it; down on its knees at the foot of it, under more than it stands
    if (swarmOf(i) === SWARM_PHASE.CLIMBS) return CLAMBERS
    if (swarmOf(i) !== SWARM_PHASE.NONE) {
      if (swarmOf(i) === SWARM_PHASE.HOLDS && store.y[i]! < AT_FOOT && swarms!.carries[i]! > (was === CRUSHED ? KNEELS - 1 : KNEELS)) return CRUSHED
      const own = unit(store.identity[i]!, 0, SALT_HOLDS)
      return own < HOLD_ROUND ? CLINGS : own < HOLD_FOLDED ? CLUTCHES : REACHES
    }
    const isStep = store.state[i] === STATE.PILE_STEP
    if (isStep) {
      const on = pile[store.stepCell[i]!] ?? 0
      if (on - store.y[i]! > numbers.pileStep * 1.5) return CRUSHED
      return isWallAhead(i) ? REACHES : SCRAMBLES
    }
    if (store.state[i] !== STATE.CHASE) return -1
    if (isHeld(i, was)) return REACHES
    if (store.y[i]! < (was >= 0 ? GETS_OFF : GETS_ON) || !(isOnPile(i) || (was >= 0 && (isOnLying(i) || isComingDown(i))))) return -1
    return SCRAMBLES
  }
  return {
    standsAt(i, hasGround) {
      const y = store.y[i]!
      if (y <= 0) return 0
      if (isOnPile(i)) return y
      if (hasGround) return 0
      const cell = grid.cellOf(store.x[i]!, store.z[i]!)
      const lies = mound && cell >= 0 ? (mound[cell] ?? 0) / 1000 : 0
      return y > lies + ON_THEM ? y : 0
    },
    wayOf(i, was, dt) {
      const next = wanted(i, was)
      before[i] = store.y[i]!
      since[i] = since[i]! + dt
      // (one the others stand on is under them at once, and hands on the top of a wall are there at once)
      if (next === was || (since[i]! < KEEPS_AT && store.state[i] !== STATE.PILE_STEP && next !== HAULS && was !== HAULS)) return was
      since[i] = 0
      return next
    },
  }
}
