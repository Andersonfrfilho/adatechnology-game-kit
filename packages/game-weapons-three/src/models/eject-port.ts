import type * as THREE_NS from 'three'

/**
 * Where a weapon's ejection port faces, in the weapon's own axes (x along the barrel, y up, z to the right): `right` (up, a little back and out of the right side, as most
 * rifles, SMGs and pistols throw), `left` (the PK), `up` (the Garand's clip-ping and the lever shotguns), `down` (the P90, the Kriss Vector, the KSG, the M2 and the minigun), and the
 * directions the chambers of a revolver (`back`) and the breech of a break action (`backUp`) push the spent cases.
 */
export const EJECT_SIDES = {
  right: [-0.25, 0.55, 0.8],
  left: [-0.25, 0.3, -0.92],
  up: [-0.1, 0.97, 0.2],
  down: [0, -1, 0.05],
  back: [-1, -0.1, 0],
  backUp: [-1, 0.9, 0],
} as const

export type EjectSide = keyof typeof EJECT_SIDES

/** The sides a model's port can be on (the others belong to the chambers and the breech). */
export type PortSide = 'right' | 'left' | 'up' | 'down'

/** How far a case's path may stray from the port's direction. */
export const EJECT_SCATTER = 0.12

/** The unit vector of a side in the weapon's axes. */
export const ejectDirection = (THREE: typeof THREE_NS, side: EjectSide): THREE_NS.Vector3 => new THREE.Vector3(...EJECT_SIDES[side]).normalize()
