import { CAR_ORIGIN } from './car'
import { ENGINE_SMOKE } from './engine-smoke'
import { FUEL_LEAK, FUEL_LEAK_ONLY, TANK } from './fuel-leak'
import { NORMAL, rnd, variable } from '../dsl'
import { burst, call, debris, repeat } from '../steps'
import type { EffectDef } from '../types'

/**
 * The Garagem's recipes written around a car, to be played at a vehicle: the Workshop's `engine_smoke` and `fuel_leak` keep the car where the page stood
 * it (`CAR_ORIGIN`), so each alias names that spot as its `anchor` and the effect lands on the point it is played at. The values are the recipes' own;
 * only the id, the condition they start in and (for the exhaust) how long one play lasts change. Ids a vehicle module asks for: `vehicle_fire`, `vehicle_leak`, `vehicle_leak_ignited`, `vehicle_exhaust`.
 * The other vehicle requests use the point-based entry that already exists (the explosion catalogue's `car_fuel_tank`), `impact_bodywork` and the two glass
 * effects of a car (`vehicle_glass_chip` for laminated glass, `vehicle_glass_shatter` for tempered).
 */
const aliasOf = (base: EffectDef, id: string, changes: Partial<EffectDef>): EffectDef => ({ ...base, id, pageId: `vehicle:${id}`, anchor: CAR_ORIGIN, ...changes })

/**
 * A round into a vehicle's skin, played at the hit with the panel's `normal` (world) and the values `bore` (metres), `paint`, `metal` (0xRRGGBB) and `dx`, `dy`, `dz` (the round's path, world): sparks off the reflected path, a
 * flash, paint flakes and sheet slivers as debris pieces. It leaves no mark: the vehicle draws the hole on the panel (`impact_metal` would leave a world decal
 * that faces its own axes, not the panel, and stays in the air when the door swings).
 */
export const BODYWORK_IMPACT: EffectDef = {
  id: 'impact_bodywork',
  pageId: 'vehicle:impact_bodywork',
  team: 'vehicles',
  budget: { particles: 80, debris: 20, lights: 1 },
  loop: 2,
  timeline: [call('bodywork_impact', [0, 0, 0], NORMAL, [variable('dx'), variable('dy'), variable('dz')], variable('bore'), variable('paint'), variable('metal'))],
}

/** The colour of the glints and of the pale dust of broken glass (the shopfront's, `glass_burst`). */
const GLASS_PIECE = 0xa8c8d8
const GLASS_DUST = 0xbfd6e2
const HIT = [0, 0, 0] as const

/**
 * A round into a laminated pane (a windshield): the glass cracks and stays in its frame, held by the film between its sheets. What leaves the pane
 * is a puff of glass dust and a few grains off the face that was hit, thrown along the pane's `normal`. No shard: nothing bigger than a grain leaves
 * laminated glass, and the vehicle draws the cracks and the hole on the pane itself.
 */
export const VEHICLE_GLASS_CHIP: EffectDef = {
  id: 'vehicle_glass_chip',
  pageId: 'vehicle:vehicle_glass_chip',
  team: 'vehicles',
  budget: { particles: 16, debris: 6 },
  loop: 2,
  timeline: [
    burst('add', 6, { p: HIT, box: [0.04, 0.04, 0.04], size: [0.008, 0.02], life: [0.12, 0.3], c0: 0xffffff, a: 0.9, fi: 0.3 }),
    burst('normal', 6, { p: HIT, dir: NORMAL, sp: [0.3, 0.9], drag: 3, life: [0.4, 0.8], size: [0.04, 0.08], grow: 2, c0: GLASS_DUST, a: 0.18 }),
    repeat(6, debris({ p: HIT, box: [0.03, 0.03, 0.03], dir: NORMAL, cone: 0.6, sp: [0.4, 1.4], size: [rnd(0.002, 0.004), 0.002, rnd(0.002, 0.004)], c: GLASS_PIECE, spin: 20, life: 6, bounce: 0.2 })),
  ],
}

/**
 * A tempered pane letting go (a side or rear window): the whole pane turns into dice of a few millimetres, which the vehicle throws and leaves on the
 * ground itself. The effect is what the dice do not draw: the glints of the pane as it bursts and the fine dust, with no shard and no shake of the
 * screen (`glass_burst` is the pane of a shopfront: 75 shards of 5 to 18 cm, annealed glass, which no car window is made of).
 */
export const VEHICLE_GLASS_SHATTER: EffectDef = {
  id: 'vehicle_glass_shatter',
  pageId: 'vehicle:vehicle_glass_shatter',
  team: 'vehicles',
  budget: { particles: 40, debris: 0 },
  loop: 2,
  timeline: [
    burst('add', 24, { p: HIT, box: [0.5, 0.3, 0.5], size: [0.01, 0.03], life: [0.15, 0.5], c0: 0xffffff, a: 0.9, fi: 0.3 }),
    burst('normal', 10, { p: [0, -0.15, 0], box: [0.5, 0.2, 0.5], sp: [0.1, 0.4], drag: 2, life: [0.6, 1.1], size: [0.08, 0.14], grow: 2.5, c0: GLASS_DUST, a: 0.14 }),
  ],
}

export const VEHICLE_EFFECTS: readonly EffectDef[] = [
  BODYWORK_IMPACT,
  VEHICLE_GLASS_CHIP,
  VEHICLE_GLASS_SHATTER,
  /** The engine on fire: `engine_smoke` at its worst condition (black smoke, flames in the hood, a light). */
  aliasOf(ENGINE_SMOKE, 'vehicle_fire', { params: { id: 'condition', options: ['100', '60', '30', '10'], default: 3 }, loop: 12 }),
  /** The exhaust of a car under way: `engine_smoke` in the best condition, for half a second so a moving car asks again. */
  aliasOf(ENGINE_SMOKE, 'vehicle_exhaust', { params: { id: 'condition', options: ['100', '60', '30', '10'], default: 0 }, loop: 0.5 }),
  /**
   * A hole in a tank: the page's drips, falling from the point it is played at (the hole). No pool of its own: the pool is the liquid that came out, laid by the
   * host's fluid world as it leaks (it grows with the volume and spreads by the liquid's own kind), not a drawing of a size the page chose.
   */
  aliasOf(FUEL_LEAK_ONLY, 'vehicle_leak', { anchor: TANK, timeline: [] }),
  /** The leak caught fire (an incendiary or tracer round, a spark, a fire near): the page's whole sequence, the fire running along the pool to the tank and the blast. */
  aliasOf(FUEL_LEAK, 'vehicle_leak_ignited', {}),
]
