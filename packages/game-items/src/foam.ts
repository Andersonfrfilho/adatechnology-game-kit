/**
 * Foam on a surface or an object (a soapy plate, a lathered hand, shampoo in the hair): how much of it is there, 0 (none) to 1 (covered). Scrubbing with soap or
 * detergent adds foam; running water takes it away in proportion to the water that runs over it, so a stronger stream rinses faster. Pure functions over a plain
 * state, so a sink, a shower or a body region keeps one per thing it washes and the host draws what `foamLeft` says.
 */

/** Foam on one thing: 0 none, 1 covered. */
export interface FoamState {
  readonly amount: number
}

/** Running water over the foam: litres per second that reach it. */
export interface FoamRinse {
  readonly flowLps: number
}

/** Litres of running water that rinse a full layer of foam (1) away: a soapy plate is clean after about a litre under the tap (10 s at 6 l/min). */
export const FOAM_RINSE_LITRES = 1

/** Below this the foam is gone (a film nobody sees): it snaps to 0 so a rinse ends. */
export const FOAM_GONE = 0.01

const clampShare = (value: number): number => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0)

const settled = (amount: number): FoamState => ({ amount: amount < FOAM_GONE ? 0 : amount })

/** No foam. */
export const emptyFoam = (): FoamState => ({ amount: 0 })

/** Foam after scrubbing in `amount` more (0..1 of a full layer); it saturates at 1. */
export const addFoam = (state: FoamState, amount: number): FoamState => ({ amount: clampShare(state.amount + Math.max(0, amount)) })

/** Foam after `dt` seconds under `water`: it loses the litres that ran over it, divided by `FOAM_RINSE_LITRES`. No water, no change. */
export const rinseFoam = (state: FoamState, water: FoamRinse, dt: number): FoamState => {
  const litres = Math.max(0, water.flowLps) * Math.max(0, dt)
  return settled(clampShare(state.amount - litres / FOAM_RINSE_LITRES))
}

/** Share of a full layer still on it, 0..1. */
export const foamLeft = (state: FoamState): number => clampShare(state.amount)
