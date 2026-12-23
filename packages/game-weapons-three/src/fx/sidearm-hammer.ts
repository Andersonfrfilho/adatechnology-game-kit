import type * as THREE_NS from 'three'

import type { ModelParts } from '../models'
import { cockedOf } from './sidearm-fire'
import { thumbHoldOf } from './sidearm-thumb'
import type { ThumbHold } from './sidearm-thumb'

/**
 * The thumb of the support hand on an exposed hammer. `cock` draws it back; `decock` holds it, the trigger is squeezed and the thumb lets it down slowly: the way of a gun without a
 * lever that lowers it.
 */
type Three = typeof THREE_NS
export type HammerAction = 'cock' | 'decock'
/** The moments, seconds: the thumb on the spur, the hammer on its way, at the end of it, let go, the hand round the grip again. */
export const HAMMERS = {
  cock: { on: 0.3, from: 0.34, to: 0.54, let: 0.6, end: 0.88 },
  decock: { on: 0.3, from: 0.4, to: 0.72, let: 0.78, end: 1.05 },
} as const satisfies Record<HammerAction, { readonly on: number; readonly from: number; readonly to: number; readonly let: number; readonly end: number }>

/** Half the thickness of the end of a thumb, metres: how far its bone stays off the spur. */
const THUMB = 0.009

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/** How far back the hammer is `time` into the action, 0..1. */
export const hammerDuring = (action: HammerAction, time: number): number => {
  const { from, to } = HAMMERS[action]
  const share = eased(from, to, time)
  return action === 'cock' ? share : 1 - share
}
/** How far the trigger is squeezed to let a held hammer go, 0..1. */
export const squeezeDuring = (action: HammerAction, time: number): number => (action === 'decock' ? eased(HAMMERS.decock.on, HAMMERS.decock.from, time) * (1 - eased(HAMMERS.decock.to - 0.12, HAMMERS.decock.to, time)) : 0)

/** The thumb of the hand that has the gun alone: how far the hand has gone round the grip to the hammer, and how far that has gone on its way, 0..1. */
export const thumbedAlone = (action: HammerAction, time: number): { readonly share: number; readonly along: number } => {
  const { on, from, to, let: lets, end } = HAMMERS[action]
  return { share: eased(0, on, time) * (1 - eased(lets, end, time)), along: eased(from, to, time) }
}

export type HammerHold = { readonly anchor: ThumbHold; /** Where the end of the thumb lies, in the model's frame. */ readonly thumb: THREE_NS.Vector3 }

/** The support hand with its thumb on the hammer down (`cock`) and drawn back (`cocked`), for a gun held in the hand of `side`. */
export const hammerHoldsOf = (THREE: Three, root: THREE_NS.Object3D, parts: ModelParts, side: 'R' | 'L'): { readonly cock: HammerHold; readonly cocked: HammerHold } | null => {
  const { hammer } = parts
  if (!hammer) return null
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  const box = new THREE.Box3().setFromObject(hammer).applyMatrix4(toRoot)
  const pivot = hammer.getWorldPosition(new THREE.Vector3()).applyMatrix4(toRoot)
  // on the back of the spur, near its top
  const down = new THREE.Vector3(box.min.x + 0.002, box.max.y, 0).add(new THREE.Vector3(-0.5, 0.86, 0).multiplyScalar(THUMB))
  const back = down.clone().sub(pivot).applyAxisAngle(new THREE.Vector3(0, 0, 1), cockedOf(parts)).add(pivot)
  const hold = (thumb: THREE_NS.Vector3): HammerHold => ({ anchor: thumbHoldOf(THREE, thumb, parts.slide ? 'hammer' : 'spur', side), thumb })
  return { cock: hold(down), cocked: hold(back) }
}
