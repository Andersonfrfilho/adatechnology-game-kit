import { automaticGunOf } from './automatic-guns'
import type { MagazineGunContract } from './magazine-gun'
import { submachineGunOf } from './submachine-guns'
import type { WeaponId } from './types'

/** The contract of a long gun fed by magazines, whichever group it is of; null: none. Another group adds its own reader here, and the rule and the hands follow. */
export const magazineGunOf = (id: WeaponId): MagazineGunContract | null => {
  const automatic = automaticGunOf(id)
  return submachineGunOf(id) ?? (automatic?.feed === 'magazine' ? automatic : null)
}
