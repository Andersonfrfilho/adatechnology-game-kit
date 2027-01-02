import { handgunOf } from './handguns'
import { longGunOf } from './long-guns'
import { handlingOf } from './handling'
import type { WeaponDef } from './types'

/**
 * The blow with the butt of a handgun (owner, 2026-12-25), one for all of them: what tells a gun from another is its mass. The hand goes up beside the head with the muzzle up, and comes down and
 * ahead with the bottom of the grip first, onto the region of the body the aim is on. The hands, the body and the room read it from here.
 */
export type PistolWhip = {
  readonly id: 'whip'
  readonly damage: 'blunt'
  /** Seconds, whole; when the hand is up (`raised`), when the butt lands and when it leaves what it met (`off`), seconds into it. */
  readonly seconds: number
  readonly raised: number
  readonly lands: number
  readonly off: number
  /** The butt as it lands, metres a second, and what it lands with, joules. */
  readonly speed: number
  readonly energy: number
}

/** The forearm and the hand behind the blow, kg: 1.6 % and 0.6 % of a body of 75 kg (Winter, "Biomechanics and Motor Control of Human Movement", table 4.1). */
const FOREARM_KG = 1.65
/** With a service 9 mm. The moments are CHOSEN; the speed is an estimate, that of a hammer fist thrown by somebody untrained. */
const SERVICE = { seconds: 0.86, raised: 0.24, lands: 0.37, off: 0.42, speed: 6 } as const

/** The regions of a body the butt goes for: what a raised hand comes down on. The forearms and the hands are the guard, and under the belly a body standing does not get. */
export const WHIP_REGIONS = ['head', 'neck', 'chest', 'ribsL', 'ribsR', 'stomach', 'upperArmL', 'upperArmR'] as const

/** The blow of a handgun, or of a long gun whose contract has one (`LongGunDef.butt`); null for the others. The same arm swings a heavier gun slower. */
export const whipOf = (def: Pick<WeaponDef, 'id' | 'mass' | 'action'>): PistolWhip | null => {
  const long = longGunOf(def.id)
  if (long) return { id: 'whip', damage: 'blunt', ...long.butt, energy: 0.5 * (def.mass + 2 * FOREARM_KG) * long.butt.speed ** 2 }
  if (!handgunOf(def.id)) return null
  const { slower } = handlingOf(def)
  const speed = SERVICE.speed / slower
  return {
    id: 'whip',
    damage: 'blunt',
    seconds: SERVICE.seconds * slower,
    raised: SERVICE.raised * slower,
    lands: SERVICE.lands * slower,
    off: SERVICE.off * slower,
    speed,
    energy: 0.5 * (def.mass + FOREARM_KG) * speed ** 2,
  }
}
