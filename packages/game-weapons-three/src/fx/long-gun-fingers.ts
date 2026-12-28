import type * as THREE_NS from 'three'
import type { ToolHand } from '@adatechnology/game-contracts'
import type { LongGunDef } from '@adatechnology/game-weapons'

import longGunRegrips from '../data/long-gun-regrips.json'
import type { WeaponModel } from '../models'
import type { HandDigit } from './firearm-in-hand'
import { LONG_GUN_GRIP, thumbOnStock } from './long-gun-grip'

/**
 * What the fingers of the hand on the grip do on a long gun, fed by a tube or by magazines: the index on the trigger and off it, the thumb along the wrist of the stock, and the finger the contract gives each button on it, where the
 * model has that button (`ModelParts.safetyButton`, `actionRelease`). Points in the frame of that hand.
 */
type Point = readonly [number, number, number]

/** Where the index goes from the trigger, metres ahead and up: along the frame, by way of the guard's outside, and before the guard for a release the model does not draw. */
const FINGER = { clear: { ahead: 0.035, up: 0.022 }, by: { ahead: 0.012, up: 0.006 }, release: { ahead: 0.038, up: -0.004 } } as const
/** The pad on a button through the guard is this far over the button's middle, metres. */
const OVER_CROSS = 0.0015
/** From the middle of the end of a digit to the face of what it is on, metres. */
const PAD = 0.0085

type Place = readonly [turn: number, roll: number, ahead: number, up: number, out: number]

/** The hand goes round its grip to the buttons (`HandDigit.regrips`) of a gun that has them all drawn: from the grip no finger gets there. One with its release not drawn keeps its hand still. */
export const goesRoundTo = ({ parts }: WeaponModel): boolean => parts.actionRelease !== undefined

/** No digit goes to a button on its own: the whole hand does. */
export const NO_BUTTON = { name: null, reach: 0, turned: 0 } as const

/** The grip the hand carries the gun by, off the trigger, on its way to the sling and from it (`LONG_GUN_GRIP.carry`), by its name among the regrips of the index. */
export const CARRY_GRIP = 'carry'

export interface LongGunFingersOptions {
  readonly THREE: typeof THREE_NS
  readonly model: WeaponModel
  /** The gun's contract, for the digit its safety takes; null: a gun whose levers the hand works in another way (`magazine-gun-actions.ts`). */
  readonly def: LongGunDef | null
  readonly side: ToolHand
  /** A point of the model in the frame of the hand on the grip. */
  readonly inHand: (x: number, y: number, z: number) => [number, number, number]
  /** How far out the gun goes on the hand's own side at a point of it. */
  readonly flankAt: (x: number, y: number) => number
  /** The index on a trigger (`DIGIT`): its pad ahead and past it, off the frame, out past the guard; and how far the pull takes it. */
  readonly pad: { readonly triggerAhead: number; readonly triggerPast: number; readonly clearOff: number; readonly byOff: number; readonly travel: number }
}

export const longGunFingers = ({ THREE, model, def, side, inHand, flankAt, pad }: LongGunFingersOptions): { readonly working: readonly HandDigit[]; readonly support: readonly HandDigit[] } | null => {
  const goesRound = goesRoundTo(model)
  const all = longGunRegrips as unknown as Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, Place>>>>>>
  // a gun held by another stock than its own has the places of that grip
  const places: Readonly<Record<string, Place | undefined>> = (all[`${model.id}:${model.parts.frames?.stockHold?.grip}`] ?? all[model.id])?.[side] ?? {}
  const { trigger: triggerPart, safetyButton, actionRelease, frames } = model.parts
  if (!triggerPart) return null
  /** The side the hand on the grip is on: +1 the right. */
  const out = side === 'L' ? -1 : 1
  const inModel = (of: THREE_NS.Object3D, at: Point): THREE_NS.Vector3 => model.root.worldToLocal(of.localToWorld(new THREE.Vector3(...at)))
  const trigger = model.root.worldToLocal(triggerPart.getWorldPosition(new THREE.Vector3()))
  const onTrigger = (back: number): [number, number, number] => inHand(trigger.x + pad.triggerAhead - back, trigger.y, out * -pad.triggerPast)
  const onFlank = ({ ahead, up }: { readonly ahead: number; readonly up: number }, off: number): [number, number, number] => inHand(trigger.x + ahead, trigger.y + up, out * (flankAt(trigger.x + ahead, trigger.y + up) + off))
  type Lever = { readonly from: Point; readonly to: Point }
  const pushed = (at: { readonly ahead: number; readonly up: number }): Lever => ({ from: onFlank(at, pad.clearOff), to: onFlank(at, 0) })

  const safety = (): Lever | null => {
    if (!safetyButton?.part.parent) return null
    const { part, fire, safe, top } = safetyButton
    if (top !== undefined) {
      const face = (at: Point): Point => {
        const { x, y, z } = inModel(part.parent!, [at[0], at[1] + top, at[2]])
        return inHand(x, y + PAD, z)
      }
      return { from: face(fire), to: face(safe) }
    }
    const { x, y } = inModel(part.parent!, fire)
    const at = { ahead: x - trigger.x, up: y - trigger.y + OVER_CROSS }
    return goesRound ? { from: onFlank(at, PAD), to: onFlank(at, PAD - Math.abs(safe[2] - fire[2])) } : pushed(at)
  }
  const release = (): Lever => {
    if (!actionRelease) return pushed(FINGER.release)
    const { part, under, up } = actionRelease
    const end = inModel(part, [0, -under, 0])
    return { from: inHand(end.x, end.y - PAD, end.z), to: inHand(end.x, end.y + up - PAD, end.z) }
  }

  const safetyLever = safety(), lower = release()
  const buttonsOf = (digit: 'index' | 'thumb'): Pick<HandDigit, 'levers' | 'regrips'> => {
    const own = { ...(safetyLever && def?.safety.finger === digit ? { safety: safetyLever } : {}), ...(def && digit === 'index' ? { lower } : {}) }
    if (!goesRound) return { levers: own }
    return { regrips: Object.fromEntries(Object.entries(own).map(([name, lever]) => [name, { ...lever, ...(places[name] ? { place: places[name] } : {}) }])) }
  }
  const clear = onFlank(FINGER.clear, pad.clearOff), buttons = buttonsOf('index')
  const carrying = frames?.stockHold ? { [CARRY_GRIP]: { from: clear, to: clear, slides: true, place: LONG_GUN_GRIP[frames.stockHold.grip].carry } } : {}
  const thumbAt = frames?.stockHold ? thumbOnStock(frames.stockHold, side) : null
  return {
    working: [
      { digit: 'index', at: onTrigger(0), pressed: onTrigger(pad.travel), clear, clearBy: onFlank(FINGER.by, pad.byOff), ...buttons, regrips: { ...buttons.regrips, ...carrying } },
      ...(thumbAt ? [{ digit: 'thumb' as const, at: inHand(...thumbAt), ...buttonsOf('thumb') }] : []),
    ],
    support: [],
  }
}
