import type * as THREE_NS from 'three'

import type { HandgunContract } from '@adatechnology/game-weapons'

import type { ModelParts } from '../models'
import { LEVER_TURN } from '../models/handgun-levers'
import { thumbHoldOf } from './sidearm-thumb'
import type { ThumbHold } from './sidearm-thumb'

/**
 * The levers of a handgun: the manual safety on and off, the lever or button that lowers the hammer (it springs back), the selector of a machine pistol. One by the trigger is worked by
 * the index that is already there; the others by the support hand, since the hand that holds the gun reaches them only by leaving its grip (measured: 2 cm up and 23 degrees round).
 */
export type LeverAction = 'safety_on' | 'safety_off' | 'lower' | 'burst' | 'single_shots'
export type LeverName = 'safety' | 'lower' | 'selector'
/** The moments, seconds: the digit on the lever, the lever on its way, at the end of it, (one that springs back) home again, the digit where it was. */
export const LEVERS = { on: 0.26, from: 0.3, to: 0.4, back: 0.5, home: 0.58, end: 0.88 } as const
/** Where the gun is held while the support thumb works a lever or the hammer, root space, metres and radians: on the desk of the slide that wrist fell 20 to 34 degrees short of the turn. */
export const THUMB_DESK = { across: 0.08, up: 0.05, ahead: 0.38, pitch: 0.58, lean: 0.12, yaw: -0.07 } as const
/** And for the hammer, over the back of the gun: leaned further, or that arm sticks 8 to 14 degrees short with a revolver seen from the body's own eyes. */
export const HAMMER_DESK = { ...THUMB_DESK, lean: 0.42 } as const
/** The support hand on a lever that stays where it is put, and on one that springs back: on it, let go, home. */
export const LEVER_HAND = { stays: { on: LEVERS.on, let: LEVERS.to + 0.04, end: LEVERS.end }, back: { on: LEVERS.on, let: LEVERS.home + 0.03, end: LEVERS.end } } as const
export const LEVER_OF: Readonly<Record<LeverAction, LeverName>> = { safety_on: 'safety', safety_off: 'safety', lower: 'lower', burst: 'selector', single_shots: 'selector' }
export const isLever = (action: string | null): action is LeverAction => action !== null && action in LEVER_OF

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/** Half the thickness of the end of a digit and how far it stays off what it is on, how far in from the lever's end it lies, and how far over (or under) its middle, metres. */
const DIGIT = { off: 0.0105, in: 0.003, over: 0.004 } as const
export type LeverPoint = { readonly name: LeverName; /** The index of the hand that holds the gun works it; else the support hand. */ readonly own: boolean; /** The thumb of that hand works it, the other hand on the gun or not: a safety on the frame, over the grip. */ readonly thumbed: boolean; /** The support hand's hold for each of the two; null: not its work. */ readonly holds: { readonly ready: ThumbHold; readonly worked: ThumbHold } | null; /** Where the end of the digit lies, in the model's frame: the lever as it stands ready, and turned. */ readonly ready: THREE_NS.Vector3; readonly worked: THREE_NS.Vector3 }
/** Where a digit lies on each of the levers, for a gun held in the hand of `side`. */
export const leverPointsOf = (THREE: typeof THREE_NS, root: THREE_NS.Object3D, levers: SidearmLevers, contract: HandgunContract, side: 'R' | 'L'): readonly LeverPoint[] => {
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  /** The side of the gun the support hand is on. */
  const near = side === 'R' ? -1 : 1
  return levers.on.map(({ name, part, turn, both }) => {
    const at = part.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse)
    const box = new THREE.Box3().setFromObject(part).applyMatrix4(inverse)
    const own = contract.safety === 'guard' && name === 'safety' && (both || near === 1)
    // a frame safety is where the thumb of the hand that shoots lies
    const thumbed = contract.safety === 'frame' && (name === 'safety' || (name === 'lower' && contract.decocker === 'safety')) && (both || near === -1)
    const on = own ? -near : both ? near : -1
    const end = box.max.x - at.x > at.x - box.min.x ? box.max.x - DIGIT.in : box.min.x + DIGIT.in
    // pressed down from over it, up from under it
    const down = turn * (end - at.x) < 0
    const ready = new THREE.Vector3(end - at.x, down ? DIGIT.over : -DIGIT.over, 0)
    const worked = ready.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), turn)
    const z = on * (Math.max(box.max.z, -box.min.z) + DIGIT.off)
    const placed = (point: THREE_NS.Vector3): THREE_NS.Vector3 => point.setX(point.x + at.x).setY(point.y + at.y).setZ(z)
    const ends = { ready: placed(ready), worked: placed(worked) }
    const holdAt = (point: THREE_NS.Vector3): ThumbHold => (thumbHoldOf(THREE, point, on !== near ? 'across' : contract.safety === 'guard' && name === 'safety' ? 'ahead' : 'near', side))
    return { name, own, thumbed, ...ends, holds: own || thumbed ? null : { ready: holdAt(ends.ready), worked: holdAt(ends.worked) } }
  })
}

/** How far a lever is from where the gun is ready, 0..1, `time` into an action. */
export const leverTurned = (action: LeverAction, time: number): number => {
  const there = eased(LEVERS.from, LEVERS.to, time)
  if (action === 'lower') return there * (1 - eased(LEVERS.back, LEVERS.home, time))
  return action === 'safety_on' || action === 'burst' ? there : 1 - there
}

export interface SidearmLevers {
  /** The levers the gun has, each with the part that turns, the way it goes (radians from ready), and whether it is on both sides. */
  readonly on: readonly { readonly name: LeverName; readonly part: THREE_NS.Object3D; readonly turn: number; readonly both: boolean }[]
  can(action: LeverAction): boolean
  /** Turns the levers to where they are `time` into the action. */
  update(action: LeverAction | null, time: number): void
  /** Where the digit is in the action: on which lever, how near it, and how far the lever has gone from `ready`. */
  digit(action: LeverAction | null, time: number): { readonly name: LeverName | null; readonly reach: number; readonly turned: number }
  /** How far the hammer has been let down by the lever, 0..1. */
  lowered(action: LeverAction | null, time: number): number
  /** Puts them at once where the rule has them. */
  lay(state: { readonly safe: boolean; readonly burst: boolean }): void
  readonly safe: boolean
  readonly burst: boolean
}

export const createSidearmLevers = (parts: ModelParts, contract: HandgunContract | null): SidearmLevers => {
  const on: { name: LeverName; part: THREE_NS.Object3D; turn: number; both: boolean; rest: number }[] = []
  const add = (name: LeverName, part: THREE_NS.Object3D | undefined, turn: number, both: boolean): void => {
    if (part) on.push({ name, part, turn, both, rest: part.rotation.z })
  }
  const up = contract?.safe === 'up' ? 1 : -1
  if (contract?.safety) add('safety', parts.safety, up * LEVER_TURN.safety, contract.ambidextrous)
  // a safety that also lowers the hammer goes on past `fire`, or past `safe` where that is the way down
  if (contract?.decocker) add('lower', contract.decocker === 'safety' ? parts.safety : parts.decocker, contract.decocker === 'safety' && contract.safety === 'slide' ? up * LEVER_TURN.safety : contract.decocker === 'lever' ? LEVER_TURN.lower : -LEVER_TURN.lower, contract.decocker === 'safety' && contract.ambidextrous)
  if (contract?.selector) add('selector', parts.selector, -LEVER_TURN.selector, false)
  const state = { safe: false, burst: false }
  const digitNow = { name: null as LeverName | null, reach: 0, turned: 0 }
  const withSafe = contract?.decocker === 'safety' && contract.safety === 'slide'
  const show = (action: LeverAction | null, time: number): void => {
    for (const { name, part, turn, rest } of on) if (name !== 'lower' || part !== parts.safety) part.rotation.z = rest + turn * (action && LEVER_OF[action] === name ? leverTurned(action, time) : name === 'safety' ? Number(state.safe) : name === 'selector' ? Number(state.burst) : 0)
    const lower = on.find(({ name }) => name === 'lower')
    // the lever is over the marks from half its way
    if (parts.fireMark) parts.fireMark.visible = !(action && LEVER_OF[action] === 'safety' ? leverTurned(action, time) > 0.5 : state.safe)
    if (action === 'lower' && lower && lower.part === parts.safety) lower.part.rotation.z = lower.rest + lower.turn * leverTurned(action, time)
  }
  return {
    on,
    can(action) {
      if (!on.some(({ name }) => name === LEVER_OF[action])) return false
      if (action === 'lower') return !state.safe
      return action === 'safety_on' ? !state.safe : action === 'safety_off' ? state.safe : action === 'burst' ? !state.burst : state.burst
    },
    update(action, time) {
      show(action, time)
      if (!action || time < LEVERS.to) return
      if (action === 'safety_on' || action === 'safety_off') state.safe = action === 'safety_on'
      if (action === 'burst' || action === 'single_shots') state.burst = action === 'burst'
    },
    digit(action, time) {
      digitNow.name = action ? LEVER_OF[action] : null
      const let_ = action === 'lower' ? LEVERS.home : LEVERS.to
      digitNow.reach = action ? eased(0, LEVERS.on, time) * (1 - eased(let_ + 0.03, LEVERS.end, time)) : 0
      digitNow.turned = action ? leverTurned(action, time) : 0
      return digitNow
    },
    lowered: (action, time) => (action === 'lower' || (action === 'safety_on' && withSafe) ? eased(LEVERS.to - 0.03, LEVERS.to, time) : 0),
    lay(next) {
      state.safe = next.safe && on.some(({ name }) => name === 'safety')
      state.burst = next.burst && on.some(({ name }) => name === 'selector')
      show(null, 0)
    },
    get safe() {
      return state.safe
    },
    get burst() {
      return state.burst
    },
  }
}
