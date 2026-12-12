import type { VoltageClass } from '../pole-modular'
import type { NetworkRules } from './rules'

/** The networks of a street. `power_lv` is the low voltage the houses take; `lighting`, `signal` and `cctv` are fed by it. */
export type NetworkKind =
  | 'power_hv'
  | 'power_mv'
  | 'power_lv'
  | 'lighting'
  | 'signal'
  | 'cctv'
  | 'rail_catenary'
  | 'telecom'
  | 'sewer'
  | 'storm'
  | 'water'

export type NetworkNodeKind =
  | 'substation'
  | 'feed'
  | 'pole'
  | 'riser_pole'
  | 'transmission_tower'
  | 'rail_mast'
  | 'guy_anchor'
  | 'transformer'
  | 'light'
  | 'signal'
  | 'cctv'
  | 'splice'
  | 'manhole'
  | 'cleanout'
  | 'inlet'
  | 'outfall'
  | 'valve'
  | 'hydrant'
  | 'reservoir'
  | 'treatment'
  | 'pumping_station'
  | 'connection'
  | 'box'

/** A point of a network, in world metres. */
export type NetworkNode = {
  /** Stable: 'pole:main_street:07', 'pv:main_street:03', 'lot:street_south_3:sewer'. */
  readonly id: string
  readonly kind: NetworkNodeKind
  /** `y` is the fixing height of an aerial point, or the level of the cover of a buried one (the ground there). */
  readonly at: readonly [number, number, number]
  /** Buried: the level of the bottom of the pipe at this node. */
  readonly invert?: number
  readonly carries: readonly NetworkKind[]
  /** Id in a registry: the pole `concrete_distribution`, `tx_230kv_double`, `traffic_signal_post`, the transformer `t45`, the cover `pv_600`. */
  readonly spec?: string
  /** A connection node: the lot it serves. */
  readonly lot?: string
  /** A guy wire holds the pole (corner, deflection and end of line). */
  readonly guyed?: boolean
  /** A transformer standing on the sidewalk in its cabinet (pad-mounted, underground power) instead of hanging on a pole. */
  readonly mount?: 'pad'
  /** Autonomous off-grid node (e.g. `solar_lamp`): stays powered during street power outages until physically damaged. */
  readonly offGrid?: boolean
  /** Nominal transmission/distribution voltage class when applicable (`69kV`..`500kV`). */
  readonly voltage?: VoltageClass
  /** Explicit yaw orientation around Y (radians) for poles/towers on non-orthogonal corridors. */
  readonly yaw?: number
}

export type NetworkEdgeKind =
  | 'tx_line'
  | 'shield_wire'
  | 'mv_span'
  | 'lv_span'
  | 'telecom_span'
  | 'service_drop'
  | 'telecom_drop'
  | 'light_feed'
  | 'signal_feed'
  | 'cctv_feed'
  | 'rail_messenger'
  | 'rail_contact'
  | 'guy_wire'
  | 'riser_drop'
  | 'sewer_main'
  | 'sewer_lateral'
  | 'storm_gallery'
  | 'storm_lateral'
  | 'storm_gutter'
  | 'water_main'
  | 'water_service'
  | 'mv_duct'
  | 'lv_duct'
  | 'telecom_duct'
  | 'service_lateral'
  | 'telecom_lateral'
  | 'light_cable'

/** An aerial edge: a span between poles/towers or a drop to a lot/fixture. */
export type AerialEdgeKind =
  | 'tx_line'
  | 'shield_wire'
  | 'mv_span'
  | 'lv_span'
  | 'telecom_span'
  | 'service_drop'
  | 'telecom_drop'
  | 'light_feed'
  | 'signal_feed'
  | 'cctv_feed'
  | 'rail_messenger'
  | 'rail_contact'
  | 'guy_wire'
/** A vertical/conduit transition edge between an aerial riser pole and an underground duct box. */
export type TransitionEdgeKind = 'riser_drop'
/** A buried edge: a pipe, or a duct of underground power and telecom. */
export type BuriedEdgeKind = Exclude<NetworkEdgeKind, AerialEdgeKind | TransitionEdgeKind>
/** The ducts of underground power and telecom: the bank under the sidewalk, the laterals to the lots and the cables to the light columns. */
export type DuctEdgeKind = Extract<NetworkEdgeKind, 'mv_duct' | 'lv_duct' | 'telecom_duct' | 'service_lateral' | 'telecom_lateral' | 'light_cable'>
/** How a street takes its power: on poles (the default) or under the sidewalk in a duct bank. */
export type PowerMode = 'overhead' | 'underground'

/**
 * The class a rule reads an edge by: the clearance of a conductor, the slope and cover of a pipe. A service drop has the clearance of the
 * low voltage, a light feed is the short link from the pole to its lamp.
 */
export type NetworkClass = 'power_hv' | 'power_mv' | 'power_lv' | 'street_light' | 'service_drop' | 'telecom' | 'rail_catenary' | 'guy' | 'sewer' | 'storm' | 'water'
/** The classes of the conductors in the air. */
export type AerialClass = Extract<NetworkClass, 'power_hv' | 'power_mv' | 'power_lv' | 'street_light' | 'service_drop' | 'telecom' | 'rail_catenary' | 'guy'>

/** A link between two nodes, in the direction of the flow: from the source to the load, and from the house to the destination. */
export type NetworkEdge = {
  readonly id: string
  readonly kind: NetworkEdgeKind
  readonly from: string
  readonly to: string
  /** Buried: metres. */
  readonly diameter?: number
  /** Gravity networks: m/m, positive along the flow. When the inverts are known the validator reads the slope from them. */
  readonly slope?: number
  /** Aerial: metres of sag at mid span. */
  readonly sag?: number
  /** 3 phases of medium voltage, 4 of low voltage, 1..n telecom cables. */
  readonly conductors?: number
  /** Aerial: the fixing heights at `from` and `to` when they are not the nodes' own (a pole carries each network at its own band). */
  readonly heights?: readonly [number, number]
  /** Buried: the inverts at `from` and `to` when they are not the nodes' own (a lateral entering a main from above). */
  readonly inverts?: readonly [number, number]
  /** A duct bank: its width across, metres (its height is `diameter`). A round pipe has none. */
  readonly width?: number
}

/** The networks of a district, as data. */
export type UtilityNetworks = {
  readonly nodes: readonly NetworkNode[]
  readonly edges: readonly NetworkEdge[]
  readonly seed: number
  readonly rules: NetworkRules
}

/** What lies under a point of an aerial span, for the clearance table. */
export type NetworkSurface = 'road' | 'sidewalk' | 'lot'

/** A building a span must not cross, by its plan outline (world x, z) and height. */
export type NetworkBuilding = {
  readonly id: string
  /** The lot it stands on: a drop to a connection of the same lot may end over it. */
  readonly lot?: string
  readonly outline: readonly (readonly [number, number])[]
  readonly height: number
}

/** A tree crown a span must not go through: a vertical cylinder from `bottom` to `top`. */
export type NetworkCrown = { readonly x: number; readonly z: number; readonly radius: number; readonly bottom: number; readonly top: number }
