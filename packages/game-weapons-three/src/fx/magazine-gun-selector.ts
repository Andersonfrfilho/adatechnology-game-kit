import type * as THREE_NS from 'three'

import { selectorAngle } from '../animation/selector'
import regripPlaces from '../data/long-gun-regrips.json'
import type { WeaponModel } from '../models'
import type { HandDigit } from './hand-digit'
import type { LongGunPose } from './long-gun-stance'
import type { OnSidearmSound } from './sidearm-sound'

/**
 * The selector of a gun fed by magazines, worked by the hand on the grip: it goes a little round the grip until its thumb is on it, across the back of the gun or straight up the hand's own side,
 * carries it to where the rule says and comes back, the three fingers closed round the grip all along. The lever stands where the mode and the safety are whenever nobody works it (`selectorAngle`). The times are CHOSEN.
 */
type Three = typeof THREE_NS
type Point = readonly [number, number, number]
type Place = readonly [turn: number, roll: number, ahead: number, up: number, out: number]
export type SelectorAction = 'safety_on' | 'safety_off' | 'burst' | 'single_shots'
type SelectorState = { readonly safe: boolean; readonly burst: boolean }

export const SELECTOR_TIMES = { on: 0.24, from: 0.28, to: 0.44, let: 0.48, seconds: 0.74 } as const
/** The gun off its aim meanwhile, about the hand on the grip (`LongGunPose`): found by search with the places the hand goes to (`long-gun-regrips.json`), the muzzle goes to the support side, and the wrist has the turn that brings the thumb over the back of the grip. */
export const SELECTOR_LEAN: Readonly<Record<'under' | 'post', LongGunPose>> = {
  under: { across: 0, up: 0, ahead: 0, yaw: 0.707, pitch: 0.016, roll: 0.285 },
  post: { across: 0, up: 0, ahead: 0, yaw: 0.182, pitch: 0.076, roll: 0.098 },
}
/** The lever's way from safe to its last position is cut in this many, each a regrip of its own (`HandDigit.regrips`): its end goes round an arc no single bend of the digit follows (15 mm off it with two). */
const CUTS = 4
/** From the middle of the end of a digit to the face of what it is on, metres, and how far along the lever from its pivot it lies: in from the end of a short one, and no farther than this on a long one. */
const PAD = 0.0085
const IN = 0.004
const ALONG = 0.021
/** The end of a lever, for the way it points, metres. */
const END = 0.008
/** A lever drawn on both sides reaches this much of its length on each, at the least. */
const BOTH = 0.6
/** The thumb of a hand with nothing to do on it: on the frame under the lever's pivot, metres. */
const RESTS = { back: 0.012, under: 0.02 } as const

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export interface MagazineSelectorOptions {
  readonly THREE: Three
  readonly model: WeaponModel
  /** The hand on the grip. */
  readonly side: 'R' | 'L'
  /** A point of the model in the frame of that hand. */
  readonly inHand: (x: number, y: number, z: number) => [number, number, number]
  /** How far out the gun goes on a side of it (+1 the right) at a point. */
  readonly flankAt: (x: number, y: number, side: 1 | -1) => number
  readonly sound?: OnSidearmSound
}

export interface MagazineSelector {
  readonly active: SelectorAction | null
  readonly safe: boolean
  readonly burst: boolean
  /** The thumb goes across the back of the gun for it, and the gun leans to let it (`SELECTOR_LEAN`); on the lever's side already it needs none. */
  readonly crosses: boolean
  readonly regrip: { readonly name: string; readonly share: number; readonly along: number } | null
  can(action: string): action is SelectorAction
  start(action: SelectorAction): boolean
  /** The lever put where that state has it, with no hand. */
  lay(state: SelectorState): void
  update(dt: number): void
  /** The digits of the hand on the grip, the one that works the lever with its places on it. */
  digits(working: readonly HandDigit[]): readonly HandDigit[]
}

/** Null: the model has no lever of three positions. */
export const createMagazineSelector = ({ THREE, model, side, inHand, flankAt, sound }: MagazineSelectorOptions): MagazineSelector | null => {
  const lever = model.parts.safety
  const angleOf = ({ safe, burst }: SelectorState): number | null => selectorAngle(model.parts, burst ? 'auto' : 'semi', safe)
  const safeAt = angleOf({ safe: true, burst: false }), semiAt = angleOf({ safe: false, burst: false }), autoAt = angleOf({ safe: false, burst: true })
  if (!lever?.parent || safeAt === null || semiAt === null || autoAt === null) return null
  // the last position of the lever is automatic on most, single shots on a Kalashnikov: its contract says the order
  const lastAt = Math.abs(semiAt - safeAt) > Math.abs(autoAt - safeAt) ? semiAt : autoAt
  model.root.updateWorldMatrix(true, true)
  const drawn = lever.rotation.z
  const pivot = model.root.worldToLocal(lever.getWorldPosition(new THREE.Vector3()))
  const corners: THREE_NS.Vector3[] = [], into = new THREE.Matrix4(), back = model.root.matrixWorld.clone().invert()
  lever.traverse((child) => {
    const at = (child as THREE_NS.Mesh).geometry?.getAttribute('position')
    into.multiplyMatrices(back, child.matrixWorld)
    if (at) for (let i = 0; i < at.count; i++) corners.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(into).sub(pivot))
  })
  const longOn = (out: 1 | -1): number => Math.max(0, ...corners.filter(({ z }) => (z + pivot.z) * out > 0).map(({ x, y }) => Math.hypot(x, y)))
  // the thumb comes over the back of the gun to the side away from its hand
  const thumbs: 1 | -1 = side === 'R' ? -1 : 1, others: 1 | -1 = side === 'R' ? 1 : -1
  const out = longOn(thumbs) > BOTH * longOn(others) ? thumbs : others
  const digit = 'thumb' as const
  const own = corners.filter(({ z }) => (z + pivot.z) * out > 0), long = longOn(out)
  const end = own.filter(({ x, y }) => Math.hypot(x, y) > long - END).reduce((sum, corner) => sum.add(corner), new THREE.Vector3())
  const length = Math.min(long - IN, ALONG), way = Math.atan2(end.y, end.x), face = Math.max(...own.map(({ z }) => (z + pivot.z) * out))
  const padAt = (angle: number): Point => inHand(pivot.x + length * Math.cos(way + angle), pivot.y + length * Math.sin(way + angle), out * (face + PAD))
  const place = (regripPlaces as unknown as Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, Place>>>> | undefined>>)[model.id]?.[side]?.selector
  const known = { firm: true, ...(place ? { place } : {}) }
  const cutAt = (cut: number): number => safeAt + ((lastAt - safeAt) * cut) / CUTS
  const nameOf = (cut: number): string => `selector_${cut}`
  const regrips = Object.fromEntries(Array.from({ length: CUTS }, (_, cut) => [nameOf(cut), { from: padAt(cutAt(cut)), to: padAt(cutAt(cut + 1)), ...known }]))

  const state = { safe: false, burst: false }
  const after = (action: SelectorAction): SelectorState => (action === 'safety_on' || action === 'safety_off' ? { safe: action === 'safety_on', burst: state.burst } : { safe: false, burst: action === 'burst' })
  let angle = 0, from = 0, time = 0
  let active: SelectorAction | null = null
  let regrip: MagazineSelector['regrip'] = null
  const turn = (to: number): void => {
    angle = to
    lever.rotation.z = drawn + angle
  }

  return {
    get active() {
      return active
    },
    get safe() {
      return state.safe
    },
    get burst() {
      return state.burst
    },
    crosses: out === thumbs,
    get regrip() {
      return regrip
    },
    can: (action): action is SelectorAction => (action === 'safety_on' || action === 'safety_off' ? state.safe !== (action === 'safety_on') : action === 'burst' ? state.safe || !state.burst : action === 'single_shots' && (state.safe || state.burst)),
    start(action) {
      if (active) return false
      active = action
      time = 0
      from = angle
      return true
    },
    lay(next) {
      active = regrip = null
      Object.assign(state, next)
      turn(angleOf(state)!)
    },
    update(dt) {
      if (!active) return
      const T = SELECTOR_TIMES, before = time, next = after(active)
      time += dt
      turn(from + (angleOf(next)! - from) * eased(T.from, T.to, time))
      if (before < T.to && time >= T.to) sound?.('light_click', { lead: 0 })
      const gone = Math.min(CUTS, Math.max(0, ((angle - safeAt) / (lastAt - safeAt)) * CUTS)), cut = Math.min(CUTS - 1, Math.floor(gone))
      regrip = { name: nameOf(cut), share: eased(0, T.on, time) * (1 - eased(T.let, T.seconds, time)), along: gone - cut }
      if (time < T.seconds) return
      Object.assign(state, next)
      active = regrip = null
    },
    digits(working) {
      if (working.some((one) => one.digit === digit)) return working.map((one) => (one.digit === digit ? { ...one, regrips: { ...one.regrips, ...regrips } } : one))
      const x = pivot.x - RESTS.back, y = pivot.y - RESTS.under
      return [...working, { digit, at: inHand(x, y, out * (flankAt(x, y, out) + PAD)), regrips }]
    },
  }
}
