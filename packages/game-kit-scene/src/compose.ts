import { composeCityNetworks } from '@adatechnology/game-urban/networks'
import type { ComposeCityNetworksParams, GeneratedNetworks, NetworkContextId } from '@adatechnology/game-urban/networks'

/** What every preset takes: the plan, the lots and the house connections of `composeCityNetworks`; the context is the preset's own. */
export type ComposeNetworksParams = Omit<ComposeCityNetworksParams, 'context'>

const composeIn = (context: NetworkContextId, params: ComposeNetworksParams): GeneratedNetworks => composeCityNetworks({ ...params, context })

/**
 * A city centre (`urban_center`): the power of the streets underground, a traffic signal and a camera fed from the first low-voltage node. The networks as data; draw them with
 * `createUrbanThree(...).drawNetworks` and give the drawing to `attachPowerNetworks` to put the poles, the signals and the houses on the grid.
 */
export const composeCity = (params: ComposeNetworksParams): GeneratedNetworks => composeIn('urban_center', params)

/** A village (`village_rural`): wooden distribution poles on the poles' own streets, and a solar lamp that stays lit when the grid goes dark. */
export const composeVillage = (params: ComposeNetworksParams): GeneratedNetworks => composeIn('village_rural', params)

/** A residential neighbourhood (`suburb_residential`): concrete distribution poles on the sidewalk, a drop to every lot; the same as `generateNetworks` lays for the plan's streets. */
export const composeNeighborhood = (params: ComposeNetworksParams): GeneratedNetworks => composeIn('suburb_residential', params)

/** A highway corridor (`highway_corridor`): a camera and a solar remote junction besides what every preset lays along the plan's highway, rail and 69-500 kV transmission lines (portal gantries, masts, catenary, towers). */
export const composeHighway = (params: ComposeNetworksParams): GeneratedNetworks => composeIn('highway_corridor', params)
