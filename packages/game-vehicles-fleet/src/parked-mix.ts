import { motorcycles } from './groups'
import type { FleetVehicleId } from './groups'

/** A model parked and how often, against the others of its mix. */
export type ParkedModel = { readonly ref: FleetVehicleId; readonly weight: number }
/** A model of a mix with its kind: a motorcycle stands only in the street's moto bays, a car only in car bays. */
export type ParkedChoiceOfFleet = ParkedModel & { readonly bike: boolean }

/** The ordinary cars that stand in the street, never a service vehicle (police, ambulance, bus): by the kind of the district they park in. */
export const PARKED_MIXES = {
  // the popular quarter: small cheap hatches first, old ones, a few pickups, and many motorcycles
  residential_popular: [
    { ref: 'compact_hatch', weight: 5 }, { ref: 'entry_hatch', weight: 5 }, { ref: 'family_hatch', weight: 3 }, { ref: 'boxy_hatch', weight: 2 }, { ref: 'beetle', weight: 1 },
    { ref: 'midsize_sedan', weight: 2 }, { ref: 'compact_pickup', weight: 2 }, { ref: 'midsize_pickup', weight: 1 }, { ref: 'compact_suv', weight: 1 },
    { ref: 'commuter_motorcycle', weight: 3 }, { ref: 'trail_bike', weight: 1 }, { ref: 'step_through_scooter', weight: 1 },
  ],
  // the centre and the mixed quarters: sedans, SUVs, taxis and ride-share cars
  mixed: [
    { ref: 'midsize_sedan', weight: 4 }, { ref: 'compact_suv', weight: 3 }, { ref: 'hybrid_suv', weight: 2 }, { ref: 'midsize_suv', weight: 2 }, { ref: 'large_suv', weight: 1 }, { ref: 'fastback_sedan', weight: 1 },
    { ref: 'taxi', weight: 2 }, { ref: 'rideshare_hatch', weight: 2 }, { ref: 'electric_hatch', weight: 1 }, { ref: 'compact_hatch', weight: 3 }, { ref: 'midsize_pickup', weight: 1 }, { ref: 'commuter_motorcycle', weight: 1 },
  ],
} as const satisfies Record<string, readonly ParkedModel[]>

export type ParkedMixKind = keyof typeof PARKED_MIXES

const BIKE_IDS: readonly string[] = motorcycles

/** The mix of a district kind (the plan's `DistrictKind`); a kind with no mix of its own parks the mixed one. */
export const parkedMixOf = (kind: string | undefined): readonly ParkedChoiceOfFleet[] =>
  (kind !== undefined && kind in PARKED_MIXES ? PARKED_MIXES[kind as ParkedMixKind] : PARKED_MIXES.mixed).map((model) => ({ ...model, bike: BIKE_IDS.includes(model.ref) }))
