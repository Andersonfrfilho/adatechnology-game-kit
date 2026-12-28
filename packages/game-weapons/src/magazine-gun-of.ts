import type { MagazineGunContract } from './magazine-gun'
import { submachineGunOf } from './submachine-guns'
import type { WeaponId } from './types'

/** The contract of a long gun fed by magazines, whichever group it is of; null: none. Another group (rifles, machine guns) adds its own reader here, and the rule and the hands follow. */
export const magazineGunOf = (id: WeaponId): MagazineGunContract | null => submachineGunOf(id)
