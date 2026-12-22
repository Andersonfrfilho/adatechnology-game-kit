import type { FlightWaypoint } from '@adatechnology/game-vehicles-driving'
import type { PlanPoint } from '@adatechnology/game-urban'

import type { CameraChoice, DistrictOptions } from '../game/options'
import type { Prop } from '../game/site'

/**
 * The battle scene (`?cena=batalha`, owner 2026-12-21): the player and a few armed survivors at a barricade across the main street of the popular quarter, the horde coming at them in
 * waves along the street from the east, five minutes of gunfire, grenades and rockets on the cars, poles and walls, a helicopter that comes, hovers over the fight and leaves, planes
 * crossing the sky, cars burning, the survivors falling back to a second line, and the camera cutting between third person, first person and wide shots so the fight is always in the frame.
 * It starts by itself when the page opens. `?cena=estresse` measures this same battle (`tools/gpu/stress-scene.mjs`).
 * A scene of the example, written here as data: coordinates are of the plan (x east, z south), times in seconds of simulation from the start.
 */

export type BattleSurvivor = { readonly id: string; readonly at: PlanPoint; readonly weapon: string; readonly auto: boolean; readonly sex: 'male' | 'female' }
export type BattleCamera = { readonly mode: CameraChoice } | { readonly mode: 'wide'; readonly eye: readonly [number, number, number]; readonly look: readonly [number, number, number] } | { readonly mode: 'follow'; readonly aircraft: string; readonly eye: readonly [number, number, number] }
export type BattleEvent =
  | { readonly kind: 'release'; readonly zone: string; readonly count: number }
  /** An M67 thrown from the player's hand. */
  | { readonly kind: 'grenade'; readonly target: PlanPoint }
  /** A PG-7V fired by a survivor at a point (a car, a pole, a wall) at `height` over the ground. */
  | { readonly kind: 'rpg'; readonly by: string; readonly target: PlanPoint; readonly height: number }
  /** Everyone runs to the second line: the player to `player`, each survivor to its spot. */
  | { readonly kind: 'fallback'; readonly player: PlanPoint; readonly survivors: Readonly<Record<string, PlanPoint>> }
  /** An aircraft of the fleet flies the waypoints (full detail: the rotors turn); a plane that flew before flies again. */
  | { readonly kind: 'aircraft'; readonly id: string; readonly ref: string; readonly flight: 'plane' | 'helicopter'; readonly waypoints: readonly FlightWaypoint[]; readonly speed?: number }
  | ({ readonly kind: 'camera' } & BattleCamera)

export type BattlePlan = {
  readonly seed: number
  readonly seconds: number
  readonly start: { readonly x: number; readonly z: number; readonly lookAt: PlanPoint }
  readonly playerWeapon: string
  /** Rounds each gun carries besides its magazine. */
  readonly reserve: number
  /** Rounds a survivor out of ammunition takes from the player's box (it runs to the player, takes them and runs back to its post). */
  readonly resupply: number
  /** The survivors' health (the bite of the horde takes `bite` a second per body at arm's length, `game-crowd`): veterans in cover, so the line holds as a group until the collapse. */
  readonly survivorHp: number
  /** How far a survivor picks a zombie to shoot, metres: short of the haze, so the horde runs up the street into the frame before it falls. */
  readonly range: number
  /** How far past `range` a survivor shoots the horde held still on its own dead (the jam behind the mound of the ones shot at the edge of the range), metres. */
  readonly stalledMargin: number
  readonly survivors: readonly BattleSurvivor[]
  /** The horde at the start and the zones it fills; the waves come from the reserve. */
  readonly zombies: number
  readonly hordeZones: readonly string[]
  readonly reserveAgents: number
  /** The horde's least running speed, m/s (a sprinter's 5 to 7; the district's walker runs at 3). */
  readonly hordeRunSpeed: number
  /** The barricade, the sandbags and the cars of the street (by the site's own path, `createProps`): a blast within `burnRadius` of a car sets it burning. */
  readonly props: readonly Prop[]
  readonly burnRadius: number
  readonly phases: ReadonlyArray<{ readonly id: string; readonly from: number; readonly to: number }>
  readonly events: ReadonlyArray<BattleEvent & { readonly at: number }>
}

/** The helicopter's pass: in from the east high, down over the street ahead of the barricade, a hover over the horde, a slide over the defenders, out to the north-west. */
const HELICOPTER_PASS: readonly FlightWaypoint[] = [
  { x: 330, y: 70, z: -90 },
  { x: 150, y: 35, z: -20 },
  { x: 98, y: 20, z: -2, hold: 22 },
  { x: 74, y: 22, z: 8, hold: 8 },
  { x: -120, y: 60, z: -120 },
  { x: -400, y: 90, z: -260 },
]
/** A plane crossing the sky over the street, east to west, a little to the south. */
const PLANE_PASS: readonly FlightWaypoint[] = [
  { x: 650, y: 140, z: 160 },
  { x: 70, y: 110, z: 40 },
  { x: -650, y: 130, z: -60 },
]
/** Another crossing, north to south, lower. */
const PLANE_PASS_LOW: readonly FlightWaypoint[] = [
  { x: 150, y: 90, z: -650 },
  { x: 80, y: 75, z: 0 },
  { x: 20, y: 95, z: 650 },
]

const WIDE_ESTABLISH = { mode: 'wide', eye: [57, 6.5, 10.5], look: [95, 1.2, -1] } as const
const WIDE_FALLBACK = { mode: 'wide', eye: [34, 5, 8.5], look: [62, 1.2, 0] } as const
/** Close by the fight: beside the barricade at head height looking up the street into the horde that runs at it, and in the street ahead of it, the horde running past the camera at the defenders. */
const CLOSE_BARRICADE = { mode: 'wide', eye: [73.2, 1.6, -3.1], look: [88, 1.0, 0.8] } as const
const CLOSE_STREET = { mode: 'wide', eye: [82, 1.8, -2.2], look: [66, 1.1, 1] } as const
const CLOSE_SECOND_LINE = { mode: 'wide', eye: [52.5, 1.6, -2.4], look: [68, 1.0, 0.8] } as const

export const BATTLE_PLAN: BattlePlan = {
  seed: 1977,
  seconds: 300,
  start: { x: 64, z: 0.4, lookAt: [100, 0] },
  playerWeapon: 'ak_12',
  reserve: 240,
  resupply: 90,
  survivorHp: 260,
  range: 20,
  stalledMargin: 6,
  survivors: [
    // each one where it can fire: over the sandbags (0.6 m) at the curbs, through the gap between the two barricades (1.8 m: nobody shoots over them) in the middle
    { id: 'sobrevivente-1', at: [70, -4.1], weapon: 'ak_12', auto: true, sex: 'male' },
    { id: 'sobrevivente-2', at: [70.3, -0.8], weapon: 'ak_12', auto: true, sex: 'female' },
    { id: 'sobrevivente-3', at: [70.3, 1.0], weapon: 'glock_17', auto: false, sex: 'male' },
    { id: 'sobrevivente-4', at: [70, 4.2], weapon: 'ak_12', auto: true, sex: 'female' },
  ],
  zombies: 260,
  hordeZones: ['road_east_wide', 'road_far_wide'],
  reserveAgents: 2600,
  // design value of the scene, no source: a trot (faster than the district's 3 m/s, under a sprint)
  hordeRunSpeed: 4.6,
  props: [
    { id: 'battle_barricade_north', kind: 'prop', ref: 'barricade', at: [71.5, -2.2], ry: 1.5708 },
    { id: 'battle_barricade_south', kind: 'prop', ref: 'barricade', at: [71.5, 2.4], ry: 1.5708 },
    { id: 'battle_sandbags_north', kind: 'prop', ref: 'sandbags', at: [71, -4.4], ry: 1.5708 },
    { id: 'battle_sandbags_south', kind: 'prop', ref: 'sandbags', at: [71, 4.5], ry: 1.5708 },
    { id: 'battle_sedan', kind: 'vehicle', ref: 'police_sedan', at: [82, -4.6], ry: 0.12 },
    { id: 'battle_hatch', kind: 'vehicle', ref: 'compact_hatch', at: [91, 2.9], ry: -0.25 },
    { id: 'battle_ambulance', kind: 'vehicle', ref: 'ambulance', at: [104, -2.6], ry: 0.15 },
    { id: 'battle_motorcycle', kind: 'vehicle', ref: 'commuter_motorcycle', at: [75, 3.8], ry: 0.6 },
  ],
  burnRadius: 3.5,
  phases: [
    { id: '1-chegada', from: 0, to: 30 },
    { id: '2-primeira-onda', from: 30, to: 90 },
    { id: '3-helicoptero', from: 90, to: 150 },
    { id: '4-segunda-onda', from: 150, to: 210 },
    { id: '5-recuo', from: 210, to: 260 },
    { id: '6-ultima-linha', from: 260, to: 300 },
  ],
  events: [
    // 1: the street, the barricade, the first of them running in
    { at: 0, kind: 'camera', ...WIDE_ESTABLISH },
    { at: 7, kind: 'camera', mode: 'shoulder' },
    { at: 16, kind: 'camera', ...CLOSE_BARRICADE },
    { at: 24, kind: 'aircraft', id: 'aviao', ref: 'light_attack_turboprop', flight: 'plane', waypoints: PLANE_PASS, speed: 85 },
    { at: 29, kind: 'camera', mode: 'follow', aircraft: 'aviao', eye: [64, 1.8, 6] },
    // 2: the first wave, overlapping releases from both ends of the street
    { at: 30, kind: 'release', zone: 'road_far_wide', count: 200 },
    { at: 34, kind: 'camera', ...CLOSE_STREET },
    { at: 42, kind: 'release', zone: 'road_east_wide', count: 150 },
    { at: 44, kind: 'grenade', target: [90, 0] },
    { at: 46, kind: 'camera', mode: 'first' },
    { at: 58, kind: 'camera', mode: 'shoulder' },
    { at: 62, kind: 'release', zone: 'road_far_wide', count: 150 },
    { at: 68, kind: 'camera', ...CLOSE_BARRICADE },
    { at: 74, kind: 'rpg', by: 'sobrevivente-2', target: [82, -4.6], height: 0.8 },
    { at: 78, kind: 'camera', mode: 'shoulder' },
    // 3: the helicopter comes, hovers over the horde and the defenders, and leaves
    { at: 82, kind: 'aircraft', id: 'helicoptero', ref: 'attack_helicopter', flight: 'helicopter', waypoints: HELICOPTER_PASS, speed: 30 },
    { at: 88, kind: 'release', zone: 'road_east_wide', count: 120 },
    { at: 92, kind: 'camera', mode: 'follow', aircraft: 'helicoptero', eye: [60, 2.2, 6.5] },
    { at: 104, kind: 'camera', ...CLOSE_STREET },
    { at: 112, kind: 'release', zone: 'road_far_wide', count: 120 },
    { at: 114, kind: 'camera', mode: 'first' },
    { at: 118, kind: 'grenade', target: [86, -1] },
    { at: 124, kind: 'camera', ...CLOSE_BARRICADE },
    { at: 130, kind: 'aircraft', id: 'aviao', ref: 'light_attack_turboprop', flight: 'plane', waypoints: PLANE_PASS_LOW, speed: 80 },
    { at: 131, kind: 'camera', mode: 'follow', aircraft: 'helicoptero', eye: [62, 1.8, -4] },
    { at: 138, kind: 'camera', mode: 'shoulder' },
    { at: 140, kind: 'rpg', by: 'sobrevivente-4', target: [91, 2.9], height: 0.8 },
    // 4: the second wave, both ends at once: the ammunition runs low, the horde reaches the barricade
    { at: 148, kind: 'release', zone: 'road_far_wide', count: 150 },
    { at: 150, kind: 'release', zone: 'road_east_wide', count: 120 },
    { at: 152, kind: 'camera', ...CLOSE_SECOND_LINE },
    { at: 158, kind: 'camera', ...CLOSE_STREET },
    { at: 162, kind: 'grenade', target: [82, 1] },
    { at: 166, kind: 'camera', mode: 'first' },
    { at: 176, kind: 'camera', ...CLOSE_BARRICADE },
    { at: 178, kind: 'rpg', by: 'sobrevivente-1', target: [85.5, -5.4], height: 1.6 },
    { at: 186, kind: 'camera', mode: 'shoulder' },
    { at: 190, kind: 'grenade', target: [78, 0.5] },
    { at: 196, kind: 'camera', mode: 'first' },
    { at: 200, kind: 'rpg', by: 'sobrevivente-2', target: [104, -2.6], height: 1 },
    // 5: the barricade gives: everyone back to the second line
    { at: 206, kind: 'fallback', player: [46, 0.5], survivors: { 'sobrevivente-1': [48.5, -3.6], 'sobrevivente-2': [49, -1.4], 'sobrevivente-3': [49, 1.6], 'sobrevivente-4': [48.5, 3.7] } },
    { at: 206, kind: 'camera', ...CLOSE_SECOND_LINE },
    { at: 214, kind: 'release', zone: 'road_east_wide', count: 150 },
    { at: 216, kind: 'camera', mode: 'shoulder' },
    { at: 226, kind: 'aircraft', id: 'aviao', ref: 'light_attack_turboprop', flight: 'plane', waypoints: PLANE_PASS, speed: 90 },
    { at: 230, kind: 'rpg', by: 'sobrevivente-4', target: [79, -8.2], height: 1.4 },
    { at: 232, kind: 'camera', mode: 'first' },
    { at: 236, kind: 'release', zone: 'road_far_wide', count: 250 },
    { at: 244, kind: 'camera', ...CLOSE_SECOND_LINE },
    { at: 246, kind: 'grenade', target: [62, 0] },
    // 6: the collapse: the last waves break the second line, the player runs with whoever is left
    { at: 248, kind: 'release', zone: 'road_east_wide', count: 300 },
    { at: 256, kind: 'camera', ...WIDE_FALLBACK },
    { at: 260, kind: 'release', zone: 'road_far_wide', count: 300 },
    { at: 262, kind: 'camera', mode: 'shoulder' },
    { at: 270, kind: 'fallback', player: [35, 0.5], survivors: { 'sobrevivente-1': [37.5, -2.6], 'sobrevivente-2': [38, -0.8], 'sobrevivente-3': [38, 1.8], 'sobrevivente-4': [37.5, 3.4] } },
    { at: 272, kind: 'grenade', target: [52, -1] },
    { at: 276, kind: 'camera', mode: 'first' },
    { at: 286, kind: 'camera', ...CLOSE_SECOND_LINE },
  ],
}

/** The weather and the hour the battle is fought in: a clear late afternoon, the street in full view to its end (an overcast sky hazes the horde out past 30 m). */
export const BATTLE_WEATHER = { weather: 'clear', hour: 16.5 } as const

/** What the battle changes in the district's options: the player at the barricade looking up the street, the horde and its reserve, the barricade and the cars, every pole standing in the world. */
export function battleOptionsOf(plan: BattlePlan): Pick<DistrictOptions, 'start' | 'hordeZones' | 'extraProps' | 'standPoles' | 'zombies' | 'hordeReserve' | 'hordeRunSpeed'> {
  const { x, z, lookAt } = plan.start
  // yaw 0 looks toward -z (`yawToward` of the scenario)
  return { start: { x, z, yaw: Math.atan2(-(lookAt[0] - x), -(lookAt[1] - z)) }, zombies: plan.zombies, hordeReserve: plan.reserveAgents, hordeZones: plan.hordeZones, extraProps: plan.props, standPoles: true, hordeRunSpeed: plan.hordeRunSpeed }
}
