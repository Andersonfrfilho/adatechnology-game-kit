// What a house takes from its street, as the scenario names it: the pieces the SDK draws (each a catalogue id of the module that owns it) and the pieces the SDK has no drawing for yet.
import type { Locale } from './house-tables-data.js'

export const HOUSE_CONNECTIONS_ID = 'house_connections'
export const HOUSE_CONNECTIONS_LOT_ID = 'house_connections_lot'
/** Type of the log entry that names the ids the area could not lay. */
export const HOUSE_CONNECTIONS_MISSING_LOG = 'house_connections_missing'

type Named = readonly [string, string]

/** A piece of the SDK that goes on a house's utility connection, and what to call it on the floor. */
export interface ConnectionPiece {
  readonly item: string
  readonly name: Named
  /** Turned about y to show its street face to the player (the post's drop bracket is on the -z face). */
  readonly rotationY?: number
  /** The owning module is the urban one: a piece of scenery, a slab to aim at, not a household piece with parts. */
  readonly isScenery?: boolean
  /** Pieces mounted on this one in reality, `dz` metres in front of its middle (the meter box sits on the face of the post, at its own height). */
  readonly mounts?: readonly { readonly item: string; readonly dz: number }[]
}

export const CONNECTION_PIECES: readonly ConnectionPiece[] = [
  { item: 'service_entrance_network', name: ['Padrão em rede (poste 6 m e medidor)', 'Network post (6 m and meter)'], rotationY: Math.PI, mounts: [{ item: 'power_meter', dz: 0.16 }] },
  { item: 'service_mast', name: ['Pontalete na fachada', 'Facade service mast'] },
  { item: 'service_entrance', name: ['Padrão antigo (poste próprio)', 'Old post (own pole)'] },
  { item: 'pole_concrete_distribution', name: ['Poste da rua', 'Street pole'], isScenery: true },
]

/** Every catalogue id the row lays: the pieces and what is mounted on them. */
export const CONNECTION_ITEMS: readonly string[] = CONNECTION_PIECES.flatMap((piece) => [piece.item, ...(piece.mounts ?? []).map((mount) => mount.item)])

/** A piece of the street networks (game-urban-three), drawn from the lot's own networks and set in the row, as it stands in the ground. */
export interface ConnectionSpecimen {
  readonly id: string
  readonly name: Named
  /** `surface`: a piece of `surfacePiecesOf` of this kind; `pipe`: the buried edges of these kinds, laid on the ground as a stub. */
  readonly from: { readonly surface: string } | { readonly pipes: readonly string[] }
}

export const CONNECTION_SPECIMENS: readonly ConnectionSpecimen[] = [
  { id: 'water_meter_box', name: ['Caixa do hidrômetro', 'Water meter box'], from: { surface: 'meter_box' } },
  { id: 'inspection_box_cover', name: ['Tampa de inspeção', 'Inspection cover'], from: { surface: 'inspection_cover' } },
  { id: 'downspout_mouth', name: ['Boca do condutor', 'Downspout mouth'], from: { surface: 'downspout_mouth' } },
  { id: 'sewer_lateral', name: ['Ramal de esgoto (trecho)', 'Sewer lateral (stub)'], from: { pipes: ['sewer_lateral'] } },
  { id: 'water_lateral', name: ['Ramal de água ao hidrômetro', 'Water lateral to the meter'], from: { pipes: ['water_service'] } },
]

export const textOf = (locale: Locale, pair: Named): string => (locale === 'en' ? pair[1] : pair[0])
