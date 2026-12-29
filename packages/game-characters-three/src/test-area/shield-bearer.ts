import { createArmedBody } from './armed-body'
import type { ArmedBody, ArmedBodyOptions } from './armed-body'
import type { GunnerShields } from './mannequin-gunner'

export type ShieldBearer = Pick<ArmedBody, 'shield' | 'front' | 'update' | 'settle' | 'dispose'>

/** Puts a handgun and a shield in the hands of a target: the rounds meet the shield first, whoever fires them. Down, it lets go of both; up again it has them back. */
export const createShieldBearer = ({ shields, shield, ...options }: Omit<ArmedBodyOptions, 'shield' | 'wear'> & { readonly shields: GunnerShields; readonly shield: string }): ShieldBearer => createArmedBody({ ...options, shield: { id: shield, shields } })
