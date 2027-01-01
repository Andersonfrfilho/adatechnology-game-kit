import type { skeleton as pure } from '@adatechnology/game-characters'
import { CELL, STATE } from '@adatechnology/game-crowd'

import type { HordeCrowd } from './mannequin-horde'

/** The cycles of a body of the pile at a wall, by their place in `Kind.climbs`. */
export const CLIMB_WAYS: readonly pure.UndeadClimb[] = ['crushed', 'reaches', 'scrambles']
const [CRUSHED, REACHES, SCRAMBLES] = [0, 1, 2]
/** How high its feet are (m) from which on a body that goes over the others is on all fours, and under which it is on its feet again. */
const [GETS_ON, GETS_OFF] = [0.3, 0.16]
/** Seconds a body keeps at one of them at least, and the speed (m/s) under which one on the others' backs is stopped. */
const [KEEPS_AT, STOPPED] = [0.35, 0.3]

export type PileClimb = {
  /** What agent `i` does on the pile, by its place in `CLIMB_WAYS`; -1: it is not on it. Once a frame. */
  wayOf(i: number, was: number, dt: number): number
  /** Whether agent `i` stands as high as the crowd has it, on the pile, not on the bodies drawn under it. */
  isOnPile(i: number): boolean
}

/** Who of `crowd` is at the foot, in the middle or on top of a pile against a wall: from the steps the crowd made of them (`traits.scales`). */
export const createPileClimb = (crowd: HordeCrowd): PileClimb => {
  const since = new Float32Array(crowd.store.capacity)
  const { store, grid, pile, numbers } = crowd
  if (!grid || !pile || !numbers) return { isOnPile: (i) => store.state[i] === STATE.PILE_STEP || store.state[i] === STATE.AIRBORNE, wayOf: () => -1 }
  const climbs = (i: number): boolean => crowd.pack?.types[store.type[i]!]?.traits?.scales !== undefined
  const isOnPile = (i: number): boolean => {
    if (store.state[i] === STATE.PILE_STEP || store.state[i] === STATE.AIRBORNE) return true
    if (!climbs(i)) return false
    const cell = grid.cellOf(store.x[i]!, store.z[i]!)
    return cell >= 0 && pile[cell]! > 0
  }
  /** Stopped with a high wall or the others' steps before it: it claws at them. */
  const isHeld = (i: number): boolean => {
    if (store.renderSpeed[i]! >= STOPPED) return false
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
    const isStep = store.state[i] === STATE.PILE_STEP
    if (isStep) {
      const on = pile[store.stepCell[i]!] ?? 0
      if (on - store.y[i]! > numbers.pileStep * 1.5) return CRUSHED
      return isWallAhead(i) ? REACHES : SCRAMBLES
    }
    if (store.state[i] !== STATE.CHASE) return -1
    if (isHeld(i)) return REACHES
    if (store.y[i]! < (was >= 0 ? GETS_OFF : GETS_ON) || !isOnPile(i)) return -1
    return SCRAMBLES
  }
  return {
    isOnPile,
    wayOf(i, was, dt) {
      const next = wanted(i, was)
      since[i] = was < 0 && next >= 0 ? 0 : since[i]! + dt
      if (next === was || (was >= 0 && next >= 0 && since[i]! < KEEPS_AT)) return was
      since[i] = 0
      return next
    },
  }
}
