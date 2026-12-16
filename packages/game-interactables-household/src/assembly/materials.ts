// The destruction material of each drawn key of a household type, and the density and wall thickness its mass is shared by.
import type { ObjectSpec } from '@adatechnology/game-interactables'

const WOOD_FAMILY = new Set(['wood_soft', 'wood_hard', 'mdf', 'plywood'])
const METAL_FAMILY = new Set(['steel', 'aluminium', 'cast_iron', 'copper'])

/** Render material key → destruction material, where the type's body material is not the right answer for that key. */
const KEY_OVERRIDES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  shower: { plain: 'ceramic', metal: 'aluminium', glass: 'tempered_glass' },
  sink_kitchen: { wood: 'mdf' },
  sink_bathroom: { wood: 'mdf' },
  gourmet_counter: { wood: 'stone' },
  gourmet_counter_small: { wood: 'stone' },
  camp_table: { plain: 'mdf' },
  mailbox: { wood: 'steel' },
  sofa: { metal: 'spring_steel' },
  armchair: { metal: 'spring_steel' },
  bed_double: { metal: 'spring_steel' },
  bed_single: { metal: 'spring_steel' },
  box_bed: { metal: 'spring_steel' },
}

/** kg/m³ of what a piece is made of; anything else is 800. */
export const DENSITY: Readonly<Record<string, number>> = {
  steel: 7850,
  aluminium: 2700,
  cast_iron: 7200,
  copper: 8900,
  wood_soft: 550,
  wood_hard: 750,
  mdf: 700,
  plywood: 600,
  glass: 2500,
  tempered_glass: 2500,
  ceramic: 2300,
  plastic: 1000,
  rubber: 1100,
  fabric: 250,
  foam: 40,
  brick: 1800,
  concrete: 2400,
  stone: 2700,
  foliage: 100,
}
export const DEFAULT_DENSITY = 800

/** Wall thickness of hollow things (appliance shells, sheet metal, ceramic bowls), metres. */
export const THICKNESS: Readonly<Record<string, number>> = { steel: 0.0012, aluminium: 0.001, copper: 0.002, plastic: 0.003, ceramic: 0.012, glass: 0.004, tempered_glass: 0.006 }

interface MaterialParams {
  type: string
  spec: ObjectSpec
  /** The render material key the piece is mostly drawn with. */
  key: string
}

export function materialFor({ type, spec, key }: MaterialParams): string {
  const body = spec.destruction?.material ?? 'plastic'
  const over = KEY_OVERRIDES[type]?.[key]
  if (over) return over
  if (key === 'glass' || key === 'emissive') return body === 'tempered_glass' ? 'tempered_glass' : 'glass'
  if (key === 'metal') return METAL_FAMILY.has(body) ? body : 'steel'
  if (key === 'wood') return WOOD_FAMILY.has(body) ? body : 'wood_soft'
  if (key === 'foam') return 'foam'
  if (key === 'fabric') return 'fabric'
  if (key === 'plant') return 'foliage'
  return body
}
