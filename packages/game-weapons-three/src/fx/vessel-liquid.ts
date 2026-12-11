import type * as THREE_NS from 'three'
import { VESSEL_MARK, isVesselShape, stopperedVessel } from '@adatechnology/game-contracts'
import type { HostLiquid, VesselShape } from '@adatechnology/game-contracts'

/** Makes `mark` the vessel mark of its model (`VESSEL_MARK`), with the inner shape (metres) of the vessel from it (kept in `userData`, so a clone of the model keeps it). */
export function markVessel(mark: THREE_NS.Object3D, shape: VesselShape): void {
  mark.name = VESSEL_MARK
  mark.userData['vessel'] = shape
}

/** The vessel a model draws: its mark (the inner bottom centre) and inner shape. Null when it draws none. */
export function vesselOf(model: THREE_NS.Object3D): { readonly object: THREE_NS.Object3D; readonly shape: VesselShape } | null {
  const object = model.getObjectByName(VESSEL_MARK)
  const shape: unknown = object?.userData['vessel']
  return object && isVesselShape(shape) ? { object, shape } : null
}

/** The liquid a weapon's model holds (`ExplosiveDef.contents`), for the host's liquids (`ModuleHost.holdLiquid`): its vessel filled and stoppered. Null when the model draws no vessel. */
export function vesselLiquidOf(model: THREE_NS.Object3D, contents: { readonly liquid: string; readonly liters: number }): { readonly object: THREE_NS.Object3D; readonly liquid: HostLiquid } | null {
  const vessel = vesselOf(model)
  return vessel ? { object: vessel.object, liquid: { container: stopperedVessel(vessel.shape, contents) } } : null
}
