import type * as THREE_NS from 'three'

import type { HandgunContract } from '@adatechnology/game-weapons'

import type { ModelKit } from './kit'
import { createModelRays } from './model-rays'
import type { BuiltModel } from './types'

/**
 * The levers a handgun's contract says it has and its builder did not draw (one drawn from photos has its own): the manual safety, the lever or the button that lowers the hammer, the
 * selector of a machine pistol. Each turns about its own pin (`parts.safety`, `parts.decocker`, `parts.selector`), standing as the gun is when it is ready to fire single shots.
 */

/** A lever: from the rear of the slide (`fromRear`) or from the trigger (`fromTrigger`), its height from the slide's foot, how long, tall and thick its arm is and the way it points, metres. */
type Lever = { readonly fromRear?: number; readonly fromTrigger?: number; readonly up: number; readonly arm: number; readonly tall: number; readonly ahead: 1 | -1 }
const THICK = 0.0032
const PIN = 0.0038
const LEVERS = {
  safety: {
    // the thumb's rest at the back of the frame, its arm forward along the slide's foot
    frame: { fromRear: 0.014, up: -0.0035, arm: 0.02, tall: 0.0055, ahead: 1 },
    slide: { fromRear: 0.016, up: 0.0125, arm: 0.016, tall: 0.0055, ahead: 1 },
    guard: { fromTrigger: 0.018, up: -0.007, arm: 0.012, tall: 0.005, ahead: 1 },
  },
  decocker: {
    // over the front of the grip panel, its thumb piece behind the pin
    lever: { fromTrigger: -0.006, up: -0.009, arm: 0.018, tall: 0.006, ahead: -1 },
    button: { fromRear: 0.012, up: 0.017, arm: 0.007, tall: 0.004, ahead: 1 },
  },
  selector: { slide: { fromRear: 0.013, up: 0.0085, arm: 0.0085, tall: 0.0045, ahead: 1 } },
} as const satisfies { safety: Record<'frame' | 'slide' | 'guard', Lever>; decocker: Record<'lever' | 'button', Lever>; selector: Record<'slide', Lever> }

/** How far each lever turns from where the gun is ready, radians: on safe, with the hammer lowered, on automatic. */
export const LEVER_TURN = { safety: 0.5, lower: 0.45, selector: 0.7 } as const

/** The flanks already measured on each handgun, by where on its side: a gun is always drawn the same, so its triangles are asked once. */
const flanks = new WeakMap<HandgunContract, Map<string, number>>()

export const addHandgunLevers = (kit: ModelKit, built: BuiltModel, contract: HandgunContract): void => {
  const { THREE } = kit
  const { group, parts } = built
  const { slide, trigger } = parts
  if (!slide || !trigger) return
  group.updateMatrixWorld(true)
  const boundsOf = (object: THREE_NS.Object3D): THREE_NS.Box3 => new THREE.Box3().setFromObject(object).applyMatrix4(group.matrixWorld.clone().invert())
  const slideBox = boundsOf(slide), triggerBox = boundsOf(trigger)
  const cast = createModelRays(THREE, group)
  const measured = flanks.get(contract) ?? new Map<string, number>()
  flanks.set(contract, measured)
  /** The flank of the gun at a point of its side, metres from its middle. */
  const flankAt = (x: number, y: number, side: number): number => {
    const key = `${x},${y},${side}`
    const known = measured.get(key)
    if (known !== undefined) return known
    const hit = cast(new THREE.Vector3(x, y, side * 0.1), new THREE.Vector3(0, 0, -side))
    const flank = hit ? Math.abs(hit.point.z) : Math.max(slideBox.max.z, -slideBox.min.z)
    measured.set(key, flank)
    return flank
  }
  const draw = (lever: Lever, parent: THREE_NS.Object3D, both: boolean): THREE_NS.Group => {
    const x = lever.fromRear === undefined ? triggerBox.getCenter(new THREE.Vector3()).x + lever.fromTrigger! : slideBox.min.x + lever.fromRear
    const y = slideBox.min.y + lever.up
    const at = parent.worldToLocal(group.localToWorld(new THREE.Vector3(x, y, 0)))
    const pivot = kit.pivot(parent, at.x, at.y, 0)
    for (const side of both ? [-1, 1] : [-1]) {
      const middle = x + (lever.ahead * lever.arm) / 2
      const flank = Math.max(flankAt(x, y, side), flankAt(middle, y, side), flankAt(x + lever.ahead * lever.arm, y, side))
      kit.cylinderZ(pivot, PIN, THICK + 0.0036, kit.M.dark, 0, 0, side * (flank + THICK / 2 - 0.0002), 14)
      kit.box(pivot, lever.arm, lever.tall, THICK, kit.M.dark, (lever.ahead * lever.arm) / 2, 0, side * (flank + THICK / 2 + 0.0007))
      // the ribs the thumb catches on, at the end of the arm
      kit.box(pivot, 0.003, lever.tall + 0.0016, THICK + 0.0032, kit.M.dark, lever.ahead * (lever.arm - 0.0012), 0, side * (flank + THICK / 2 + 0.0012))
    }
    return pivot
  }
  if (contract.safety && !parts.safety) parts.safety = draw(LEVERS.safety[contract.safety], contract.safety === 'slide' ? slide : group, contract.ambidextrous)
  if ((contract.decocker === 'lever' || contract.decocker === 'button') && !parts.decocker) parts.decocker = draw(LEVERS.decocker[contract.decocker], contract.decocker === 'button' ? slide : group, false)
  if (contract.selector && !parts.selector) parts.selector = draw(LEVERS.selector.slide, slide, false)
}
