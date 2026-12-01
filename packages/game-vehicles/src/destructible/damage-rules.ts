import type { PartRole } from './model'

/** The numbers `createVehicleDestructible` reads: how each part resists, heats, wears, bursts and breaks. Kept apart so `impl.ts` holds the behaviour. */
export const ROLE_RESIST: Partial<Record<PartRole, number>> = {
  frame: 6,
  engine: 10,
  gearbox: 8,
  pillar: 4,
  fuel_tank: 0.4,
  radiator: 0.3,
  battery: 0.8,
  brakes: 5,
  steering: 4,
  shocks: 4,
  alternator: 3,
  oil_pan: 0.6,
  hitch: 5,
  rim: 4,
}
/** Scale of blunt damage by material. */
export const BLUNT: Record<string, number> = { steel: 0.8, aluminium: 1, glass: 1.5, plastic: 1.2, rubber: 0.3 }
/** Parts inside the body take a fraction of an outside blow. */
/** Share of the wave that reaches what the body covers (the engine under the hood, the tank under the floor). */
export const SHIELDED_REACH = 0.25
/** kg/m3 of the materials of a vehicle part. */
export const DENSITY: Record<string, number> = { steel: 7850, aluminium: 2700, glass: 2500, plastic: 1100, rubber: 1100, wood_hard: 750, fabric: 400 }
export const SHIELDED: ReadonlySet<PartRole> = new Set<PartRole>(['engine', 'gearbox', 'frame', 'radiator', 'fuel_tank', 'oil_pan', 'battery', 'alternator', 'brakes', 'steering', 'shocks'])
export const AMBIENT = 20
export const FLAME = 700
/** Share of its ignition dose under which a fireball does not warm a part. */
export const FIREBALL_NOTICE = 0.05

/** Millimetres of RHA-equivalent steel by part (a car skin is under a millimetre; the engine block stops most rounds). */
export const STEEL_MM: Record<string, number> = { panel: 0.8, door: 1.6, hood: 0.8, lid: 0.8, roof: 0.8, fender: 0.8, pillar: 2, frame: 4, rim: 3, engine: 40, gearbox: 25, fuel_tank: 1, radiator: 1, battery: 2, brakes: 10, steering: 8, shocks: 6, oil_pan: 2, alternator: 4, hitch: 8, other: 2 }
/** Armour plate of each level, millimetres of RHA in place of the 0.8 mm skin. */
export const ARMOUR_STEEL_MM: Record<'IIIA' | 'III', number> = { IIIA: 4, III: 7 }
/** Below this piercing a round is soft lead (hollow point, slug, buckshot) and opens a wider hole. */
export const SOFT_LEAD = 0.8
/** A flat tyre's health for driving (under the driver's flat limit). */
export const TYRE_FLAT_HEALTH = 0.1
/** A round this strong or this wide bursts a tyre; a smaller hole leaks this share of the air per second per mm² of hole (a 9 mm hole: flat in about a minute). */
export const TYRE_BURST_JOULES = 1500
export const TYRE_BURST_CALIBER = 12
export const TYRE_LEAK_PER_MM2 = 0.00026
/** A flat tyre driven on tears apart within this many metres at town speed, sooner the faster; a run-flat insert (armoured vehicles) carries it this far at up to 80 km/h, with this much grip. */
export const FLAT_TYRE_LIFE_M = 1500
export const FLAT_TYRE_TOWN_SPEED = 8
export const RUN_FLAT_LIFE_M = 80000
export const RUN_FLAT_SPEED = 22
export const TYRE_RUNFLAT_HEALTH = 0.6
/** The kit's impact depth for a force: this much at none, this much more per unit of force, within these forces. */
export const CRUMPLE_BASE_M = 0.04
export const CRUMPLE_PER_FORCE_M = 0.15
export const CRUMPLE_MIN_FORCE = 0.3
export const CRUMPLE_MAX_FORCE = 1.4
/** A bare rim on the road: the grip it has left, and the share of its strength it grinds away per metre. */
export const RIM_HEALTH = 0.05
export const RIM_GRIND_PER_M = 0.0004
/** How far an empty tyre sags, and the air under which it is flat. */
export const TYRE_FLAT_SAG = 0.24
export const TYRE_FLAT_AIR = 0.2
/** Brake fluid under this share of the system's leaves the brakes weaker; with none left only this much (the handbrake, engine braking) remains. */
export const BRAKE_FLUID_NEEDED = 0.6
export const BRAKE_NO_FLUID = 0.15
/** An engine runs at this temperature; without coolant it climbs this many °C per second at full work, steams at, and seizes at. Under this share of oil it wears this share of its life per second. */
/** Below this share of its hit points a hurt engine bleeds oil on the hot block and smokes light grey; the plume thickens down to the wreck. */
export const ENGINE_SMOKE_FROM = 0.85
export const ENGINE_OIL_SMOKE_RATE = 4
export const ENGINE_WORKING_C = 90
export const ENGINE_SETTLE_S = 30
export const ENGINE_HEATING = 0.5
export const ENGINE_STEAM_C = 120
export const ENGINE_SEIZE_C = 150
export const COOLANT_NEEDED = 0.4
export const OIL_NEEDED = 0.3
export const OIL_WEAR = 0.004
export const ENGINE_SEIZE_HP = 0.2
export const EXPANDED_HOLE = 1.6
/** A round going through anything spends at least this share of its energy. */
export const MIN_SPENT = 0.08
/** Parts welded to the body shell. */
export const WELDED = new Set<string>(['roof', 'pillar', 'frame', 'panel'])
/** Bolted or hinged sheet metal: a blow crumples it in place. */
export const CRUMPLES = new Set<string>(['door', 'hood', 'lid', 'fender', 'bumper'])
export const FRACTURE: Record<string, 'shatter' | 'snap' | 'tear' | 'none'> = { glass: 'shatter', plastic: 'snap', rubber: 'tear', steel: 'none', aluminium: 'none' }
