import { automaticGunOf } from './automatic-guns'
import { submachineGunOf } from './submachine-guns'
import type { WeaponId } from './types'

/** The hands can leave the bolt of this gun behind, its handle hung in a notch. */
export const hasHandleNotch = (id: WeaponId): boolean => {
  const automatic = automaticGunOf(id)
  return (submachineGunOf(id)?.handleNotch ?? (automatic?.feed === 'magazine' && automatic.handleNotch)) === true
}
