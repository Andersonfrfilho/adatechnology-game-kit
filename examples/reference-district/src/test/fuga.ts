import type { CivilianBuilding, CivilianSpec } from '@adatechnology/game-crowd'

import type { CivilianScene } from '../game/options'

/** The stretch of the main street the escape runs along: the civilians start at the west end and walk to the east one, the agents wait between. */
const WEST_X = 24
const EAST_X = 76
const LANE_Z = 1.5
const PEOPLE = 16
const AGENTS = 36
/** Shirts of the game's block, taken in turn. */
const COLORS = [0x3e6a8a, 0xd0a030, 0x6a5a3a, 0x8a3a5a, 0x4a7a4a, 0x7a4a2a] as const
const BODIES = [
  { type: 'Lento', human: true, decay: 0, seed: 4242, skin: 0xb07a52, fem: false, life: 1, hs: 'short', hair: 0x2a1e16 },
  { type: 'Lento', human: true, decay: 0, seed: 813, skin: 0x8a5a3a, fem: false, life: 2 },
  { type: 'Lento', human: true, decay: 0, seed: 814, skin: 0xa8714a, fem: true, life: 1 },
] as const

/** Deterministic spread, no random: the nth value of a low-discrepancy sequence in 0..1. */
const spread = (index: number): number => (index * 0.6180339887) % 1

/**
 * `?teste=fuga`: sixteen civilians set out along the street at the hour the page holds (the routine of each is that hour), and thirty-six agents of the horde stand between them and the far end:
 * they run from the agents, the agents that are closer to a civilian than to the player hunt it, and a bitten one turns. Every point is a function of its index, so the same page is the same scene.
 */
export function fugaSceneOf({ hour }: { readonly hour: number }): CivilianScene {
  const buildings: Record<string, CivilianBuilding> = { east: { x: EAST_X, z: LANE_Z, w: 2, d: 2, front: 1 } }
  const people: CivilianSpec[] = Array.from({ length: PEOPLE }, (_, index) => {
    const home = `west_${index}`
    buildings[home] = { x: WEST_X + (index % 4) * 1.4, z: LANE_Z - 3 + Math.floor(index / 4) * 2, w: 1, d: 1, front: 1 }
    return { id: `civilian_${index}`, home, color: COLORS[index % COLORS.length], child: index % 5 === 4, routine: [[Math.floor(hour), 'east']] }
  })
  const agents = Array.from({ length: AGENTS }, (_, index) => [WEST_X + 14 + spread(index) * 26, LANE_Z - 4 + spread(index * 7 + 3) * 8] as const)
  return { people, buildings, waypoints: (building) => [[building.x + building.w / 2, building.z + building.d / 2]], bodies: BODIES, agents }
}
