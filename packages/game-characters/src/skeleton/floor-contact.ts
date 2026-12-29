import { groundOf } from './ground/clips'
import { ELEMENT_STRIDE, lowsInto, partIndex } from './ground/volume'
import type { GroundPart } from './ground/volume'
import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'

/** The limbs a body no longer has: what is off holds nothing up. */
export type LimbsOff = {
  readonly armL: boolean
  readonly armR: boolean
  readonly legL: boolean
  readonly legR: boolean
  /** The leg from the middle of the shin down, and the foot alone. */
  readonly shinL?: boolean
  readonly shinR?: boolean
  readonly footL?: boolean
  readonly footR?: boolean
}

const ARM = ['upperArm', 'elbow', 'forearm', 'hand', 'fingers'] as const
/** What goes with a limb: its stump stays. */
const OFF_WITH_ARM = ['elbow', 'forearm', 'hand', 'fingers'] as const
const OFF_WITH_FOOT = ['heel', 'arch', 'ball', 'toes'] as const
const OFF_WITH_SHIN = ['shank', ...OFF_WITH_FOOT] as const
const OFF_WITH_LEG = ['knee', 'shank', 'heel', 'arch', 'ball', 'toes'] as const

/**
 * Puts a posed body on the floor as a last step, whatever was mixed or laid over it: two poses that touch the floor give one between them that does not. It rests on the trunk and the legs; an arm
 * under the floor does not lift it, and it is let down only as far as the arms go. Returns the metres to lift the body by (less than 0: to let it down). No allocation.
 */
export const createFloorContact = (skeleton: Skeleton): ((pose: Pick<MixablePose, 'position' | 'orientation'>, off: LimbsOff) => number) => {
  const { volume } = groundOf(skeleton)
  const lows = new Float64Array(volume.count)
  const bits = { arm: 1, armL: 2, armR: 4, legL: 8, legR: 16, shinL: 32, shinR: 64, footL: 128, footR: 256 } as const
  const kindOf = new Map<number, number>()
  const mark = (parts: readonly string[], side: 'L' | 'R', bit: number): void => {
    for (const part of parts) {
      const index = partIndex(`${part}${side}` as GroundPart)
      kindOf.set(index, (kindOf.get(index) ?? 0) | bit)
    }
  }
  for (const side of ['L', 'R'] as const) {
    mark(ARM, side, bits.arm)
    mark(OFF_WITH_ARM, side, side === 'L' ? bits.armL : bits.armR)
    mark(OFF_WITH_LEG, side, side === 'L' ? bits.legL : bits.legR)
    mark(OFF_WITH_SHIN, side, side === 'L' ? bits.shinL : bits.shinR)
    mark(OFF_WITH_FOOT, side, side === 'L' ? bits.footL : bits.footR)
  }
  const kinds = Uint16Array.from({ length: volume.count }, (_, e) => kindOf.get(volume.elements[e * ELEMENT_STRIDE + 13]!) ?? 0)
  return (pose, off) => {
    lowsInto(volume, pose, null, lows)
    const gone = (off.armL ? bits.armL : 0) | (off.armR ? bits.armR : 0) | (off.legL ? bits.legL : 0) | (off.legR ? bits.legR : 0) | (off.shinL ? bits.shinL : 0) | (off.shinR ? bits.shinR : 0) | (off.footL ? bits.footL : 0) | (off.footR ? bits.footR : 0)
    let body = Infinity
    let arms = Infinity
    for (let e = 0; e < volume.count; e++) {
      const kind = kinds[e]!
      if (kind & gone) continue
      if (kind & bits.arm) arms = Math.min(arms, lows[e]!)
      else body = Math.min(body, lows[e]!)
    }
    return body > 0 ? -Math.min(body, Math.max(0, arms)) : -body
  }
}
