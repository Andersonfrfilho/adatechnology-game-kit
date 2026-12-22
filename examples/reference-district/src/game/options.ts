import type * as THREE_NS from 'three'

import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import type { CivilianBuilding, CivilianSpec } from '@adatechnology/game-crowd'
import type { LampShares } from '@adatechnology/game-urban'
import type { UtilityNetworks } from '@adatechnology/game-urban/networks'
import type { ZoneFog } from '@adatechnology/game-weather-three'

import type { KitWeather, PowerNetworksPack, StreetPack } from '@adatechnology/game-kit-scene'
import type { StreetLeaks, StreetSewers } from '@adatechnology/game-urban-three'
import type { Houses } from './assemble/houses'
import type { DistrictHud } from './assemble/hud'
import type { PlayerRig } from './assemble/player'
import type { Horde } from './assemble/horde'
import type { Props } from './assemble/props'
import type { DistrictLoadingText } from './loading'
import type { Prop, Site } from './site'

/** The two views of the district: the third person over the shoulder (`?camera=third`) and the first person. There is no view from above. */
export type CameraChoice = 'shoulder' | 'first'

/** Civilians on the street with the horde on them: who they are, the places they walk between (`waypoints` gives each its points) and the agents set loose among them. Each is drawn as the mannequin (`createMannequinHorde`). */
export type CivilianScene = {
  readonly people: readonly CivilianSpec[]
  readonly buildings: Readonly<Record<string, CivilianBuilding>>
  readonly waypoints: (building: CivilianBuilding) => [number, number][]
  /** Points where an agent of the horde is released at the start. */
  readonly agents: readonly (readonly [x: number, z: number])[]
}

export type DistrictOptions = {
  readonly container: HTMLElement
  /** The zombies of the horde, spread over the zones the district names. */
  readonly zombies: number
  /** Agents the crowd has room for beyond `zombies`: the ones a scripted run releases later (default none). */
  readonly hordeReserve?: number
  /** The horde's least running speed, m/s (default the district's 3: the mannequin's run). */
  readonly hordeRunSpeed?: number
  /** Ids of the horde zones of the site to fill (default all of them). */
  readonly hordeZones?: readonly string[]
  /** A state of `game-weather` held for the whole run (`overcast`, `heavy_rain`...). */
  readonly weather: string
  /** Hour of the day the world is held at, 0 to 24. */
  readonly hour: number
  /** The street lamps at night: the share that works and the share that flickers, chosen by the site's seed; the rest are burnt out. Default every lamp works. */
  readonly lights?: LampShares
  /** Fog laid over the weather's own (the zone fog of `game-weather-three`). Default the weather's fog alone. */
  readonly fog?: ZoneFog
  readonly camera: CameraChoice
  /** `false` hides the yellow warning boxes of the pieces the cut still lacks (`?avisos=0`). Default shown. */
  readonly warnings?: boolean
  /** Civilians fleeing the horde on the street (`?teste=fuga`): drawn and moved with the horde. Default none. */
  readonly civilians?: CivilianScene
  /** Where the player stands and which way the view looks (yaw 0 looks toward -z). Default: the main street, looking east. */
  readonly start?: { readonly x: number; readonly z: number; readonly yaw: number }
  /** Vehicles and props beyond the site's, put in by the same path as the site's (`createProps`: the fleet's model standing as its destructible). Default none. */
  readonly extraProps?: readonly Prop[]
  /** Stands every pole in the destruction world from the start (`attachPowerNetworks({ standPoles })`), so a shot stops on them; by default only a blast brings a pole into the world. */
  readonly standPoles?: boolean
  /** `'underground'`: the downtown's power runs under its sidewalks in a duct bank (pad transformers, light columns, no wires); the periphery keeps its poles. Default overhead everywhere. */
  readonly power?: 'overhead' | 'underground'
  /** Where the kit's recorded sounds are served (default `./sfx/`); `null` plays the recipes only; `false` makes a silent world. */
  readonly sounds?: string | null | false
  /** The threads of the page's coordinator (default the automatic count; `0` runs every job on the main thread). */
  readonly workers?: number | 'auto'
  /** The words of the HUD and the death screen: `pt-BR` (default) or `en`. */
  readonly locale?: string
  /** The name the HUD shows at the top left (the scenario); absent, none. */
  readonly title?: string
  /** What "restart the scene" does: the page rebuilds the district from the same options (same seed, same scene). Default: reload the page with the same address. */
  readonly onRestart?: () => void
  /** The texts of the loading card shown while the district is assembled (default `DISTRICT_LOADING_TEXT`, pt-BR); `false` shows no card. */
  readonly loading?: DistrictLoadingText | false
}

export type District = {
  readonly THREE: typeof THREE_NS
  readonly world: KitWorld
  readonly site: Site
  /** The utility networks as data (`game-urban/networks`), for the drawing of T2.8d and the outages of T2.8f. */
  readonly networks: UtilityNetworks
  /** What shows of the buried networks and the pipes under the street; each blow that digs the ground is answered in `sewers.breaches`. */
  readonly sewers: StreetSewers
  /** What the breaks leak, the houses that lose their water and the covers that fly off, with their events (`attachStreet`). */
  readonly leaks: StreetLeaks
  /** The rain on the streets: gutters to the inlets, the houses' downspouts, the sidewalks (`attachStreet`). */
  readonly runoff: StreetPack['runoff']
  /** The marked bays along the kerbs, the lowered kerbs and the parked cars (`attachStreet`). */
  readonly parking: StreetPack['parking']
  /** The power of the map (`attachPowerNetworks`): the grid state, the poles promoted when a blow reaches them, the signals and cameras on it. */
  readonly power: PowerNetworksPack
  /** The weather held for the run: a probe may force another state. */
  readonly weather: KitWeather
  readonly houses: Houses
  /** The loose pieces and parked vehicles of the site, and the fleet they are built from. */
  readonly props: Props
  readonly horde: Horde
  readonly player: PlayerRig
  readonly hud: DistrictHud
  /** Stops the loop and gives every resource back. */
  dispose(): void
}
