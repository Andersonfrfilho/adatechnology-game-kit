import type { ContainerSpec, LiquidId } from './fluids'

/** The inner shape of a vessel, in its own space (origin at the inner bottom centre, +Y up): a bottle's body, a can, a tank. */
export type VesselShape = ContainerSpec['shape']

/** The name of the mark at the inner bottom centre of a vessel a model draws (a molotov's bottle), its +Y the vessel's up: its liquid is drawn there. */
export const VESSEL_MARK = 'liquid'

const LITERS_PER_CUBIC_METRE = 1000

/** Whether `value` (a vessel mark's `userData.vessel`) is the inner shape of a vessel. */
export const isVesselShape = (value: unknown): value is VesselShape => {
  if (typeof value !== 'object' || value === null || !('kind' in value)) return false
  if (value.kind === 'cylinder') return 'radius' in value && typeof value.radius === 'number' && 'height' in value && typeof value.height === 'number'
  return value.kind === 'box' && 'size' in value && Array.isArray(value.size) && value.size.length === 3
}

/** Litres the inside of a vessel holds. */
export const capacityOf = (shape: VesselShape): number =>
  LITERS_PER_CUBIC_METRE * (shape.kind === 'cylinder' ? Math.PI * shape.radius * shape.radius * shape.height : shape.size[0] * shape.size[1] * shape.size[2])

/** A stoppered vessel of inner `shape` filled with `contents` (a molotov's bottle with its fuel, the rag in its neck): as big as its inside, the liquid up to that. */
export function stopperedVessel(shape: VesselShape, contents: { readonly liquid: LiquidId; readonly liters: number }): ContainerSpec {
  const capacity = capacityOf(shape)
  return { capacity, liquid: contents.liquid, liters: Math.min(contents.liters, capacity), shape, opening: 0, closed: true }
}
