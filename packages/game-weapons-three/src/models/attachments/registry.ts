import { buildAmmoBackpack } from './ammo-backpack'
import { buildBarrel } from './barrel'
import { buildBipodModel } from './bipod'
import { buildForegrip } from './foregrip'
import { buildForendGripShells } from './forend-grip-shells'
import { buildHandgunDot, buildHandgunLaser, buildHandgunLight, buildHandgunSuppressor } from './handgun-parts'
import { buildAimingLaser, buildAngledGrip, buildGripBipod, buildSwitchableScope } from './carbine-parts'
import { buildLaser } from './laser'
import { buildLight } from './light'
import { buildDrumMagazine, buildDualCoupler, buildExtendedMagazine } from './magazine'
import { buildCompensator, buildMuzzleBrake } from './muzzle-device'
import { OPTIC_MODEL_IDS, buildOptic } from './optic'
import { buildSling } from './sling'
import { buildStockSwap } from './stock'
import { buildSuppressor } from './suppressor'
import { buildTripod } from './tripod'
import type { AttachmentModelRegistry } from './types'
import { buildUnderbarrelLauncher } from './ugl'

/**
 * The model of each accessory by `AttachmentDef.model`. The ports of the gallery (optics, bipod, brakes, drum, belt box, rail) draw what the page draws; the others are creations of the
 * kit. Accessories without a model (the integral optics the weapon already draws) are simply not drawn.
 */
export const ATTACHMENT_MODELS: AttachmentModelRegistry = {
  ...Object.fromEntries(OPTIC_MODEL_IDS.map((id) => [id, buildOptic])),
  bipod: buildBipodModel,
  sawn_off_barrel: buildBarrel,
  long_barrel: buildBarrel,
  stock_swap: buildStockSwap,
  muzzle_brake: buildMuzzleBrake(1),
  muzzle_brake_heavy: buildMuzzleBrake(2),
  compensator: buildCompensator,
  suppressor: buildSuppressor,
  oil_filter_suppressor: buildSuppressor,
  integral_suppressor: buildSuppressor,
  vertical_grip: buildForegrip,
  angled_grip: buildAngledGrip,
  grip_bipod: buildGripBipod,
  switchable_scope_1_4x: buildSwitchableScope,
  aiming_laser: buildAimingLaser,
  forend_grip_shells: buildForendGripShells,
  weapon_light: buildLight,
  laser_sight: buildLaser,
  pistol_light: buildHandgunLight,
  pistol_laser: buildHandgunLaser,
  pistol_suppressor: buildHandgunSuppressor,
  pistol_red_dot: buildHandgunDot,
  m203: buildUnderbarrelLauncher,
  gp_25: buildUnderbarrelLauncher,
  ag36: buildUnderbarrelLauncher,
  ammo_backpack: buildAmmoBackpack,
  tripod: buildTripod,
  sling: buildSling,
  drum_magazine: buildDrumMagazine,
  extended_magazine: buildExtendedMagazine,
  dual_coupler: buildDualCoupler,
}
