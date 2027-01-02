import { skeleton } from '@adatechnology/game-characters'

import crowdData from './data/crowd.json'

/**
 * The 13 undead types as a crowd pack for `@adatechnology/game-crowd` (`createCrowd({ pack })`): the team game's numbers (`jogo.js` CATS, IDADES,
 * ROUPAS, SEG, CIVIL_COR) and each special move as a trait. The shape is `game-crowd`'s `CrowdPack`; this package does not import it.
 */
type WithCombat<T extends { traits?: unknown }> = T extends unknown ? Omit<T, 'traits'> & { traits?: NonNullable<T['traits']> | { limbCombat: boolean; turnRate?: number; approach?: typeof APPROACH | typeof RUNNER_APPROACH; limpMax?: number; charge?: typeof CHARGE; arrives?: typeof ARRIVES; lunge?: typeof LUNGE }; hitReaction?: { flinch?: number; numb?: boolean; shock?: number; push?: number }; balance?: { rise?: typeof skeleton.UNDEAD_RISES; rolls?: { from: number; hurled: number; landing: number; shot: { from: number; hurled: number } } } } : never
export type UndeadCrowdPack = Omit<typeof crowdData, 'sources' | 'types'> & {
  types: WithCombat<typeof crowdData.types[number]>[]
}

export const UNDEAD_CROWD_SOURCES: Readonly<Record<string, string>> = crowdData.sources

/** Design value, no source: a slack body with no muscle bracing it is thrown this many times farther by a hit than a living one. */
const UNDEAD_JERK = 1.8
/** Design values: a dead body is easily unbalanced (a full 00 buck load fells it, a 9 mm only stops its blow) and each 9 mm sets it back by about 10 cm. */
const UNDEAD_SHOCK = 3
const UNDEAD_PUSH = 0.6
/** Design values (s): alone it is heard every few seconds; ten of them never leave it quiet. */
const MOANS = [5, 11] as const
/** Design values: from the knee up to just over the hips of a grown body. */
const FOLDS_OVER = { minHeight: 0.45, maxHeight: 1.15 }
/** Design values (m/s): it never runs, and past this its short uneven stride would hurry like a wound-up toy or slide. */
const UNDEAD_SPEED = { wander: 0.42, chase: 0.66 }
/**
 * Design values: a blow this many times the one that fells it rolls it on (a shove from 3.25 m/s; not a two-handed one), and from the front takes it off its feet (5.5 m/s); a landing from this speed
 * (m/s) rolls it too. A round that fells it at all (a whole load of 00 buck in the chest at once, a .50 BMG) is that hard already.
 */
const ROLLS = { from: 1.3, hurled: 2.2, landing: 2.5, shot: { from: 1, hurled: 1 } }
/** Design value (rad/s): it shuffles round in under a second, without a living body's quick pivot. */
const UNDEAD_TURN = 3.5

/**
 * Design values: of ten, four reel, three or four come round by a flank and the others come straight. The pace never goes far over its speed (`UNDEAD_SPEED`): what is uneven in it is slower, or a stop.
 */
const APPROACH = { reels: 0.4, rounds: 0.35, reelsBy: 0.7, roundsBy: 0.95, swaysBy: 0.16, closes: [5, 2], pace: [0.62, 1.12], stands: { chance: 0.2, share: 0.3 }, stretch: 3.4 } as const

/** Design values: from a stride and an arm off, about one in three of those who get there throws itself at them, and not again for a while; of a horde one at a time. */
const LUNGE = { from: 1.15, to: 1.95, chance: 0.3, every: [6, 11], apart: 2.5 } as const

/** Design values: it never stands nor reels on its way; of ten, four come round by a flank, so a pack opens as it closes in. */
const RUNNER_APPROACH = { reels: 0.15, rounds: 0.4, reelsBy: 0.5, roundsBy: 1.4, swaysBy: 0.12, closes: [7, 2.5], pace: [0.88, 1.08], stands: { chance: 0, share: 0 }, stretch: 3.4 } as const
/** Design values: heard more than the slow one, and quicker round (rad/s), though not as quick as a living body. */
const RUNNER_MOANS = [3, 7] as const
const RUNNER_TURN = 5.5
/** Design value (m/s): what the limp of a dead body keeps up with without its feet sliding. A leg that is hurt ends its run. */
const RUNNER_LIMP = 1

/** Design values: a pack that got there at a full run would go down in a heap at the feet of its prey. */
const ARRIVES = { from: 3.2, to: 1.2, speed: 1.9 } as const
/** Design values: fast and without a thought. Two in three run straight at what is in their way; from 2.2 m/s on it throws them over it or back. The first at a low wall fall over it; once they lie this high there (m), or so many of them are down at once, the next run over them on all fours. */
const HEEDLESS = { speed: 2.2, share: 0.66, heaps: { high: 0.3, bodies: 3 } } as const
/** Design values: what a grown body still gets its chest over is some 1.5 m up; a garden wall is 2 to 3 m. */
const SCALES = { maxHeight: 3.1, reach: 1.5, speed: 2.2, clings: 0.75 } as const
/** Design value: at its run, one in two goes down over a body on the floor (the chance is for 1.4 m/s a cell), and the next over it. */
const RUNNER_TRIPS = 0.1
/** Design value (s): down, it is up again at once. */
const RUNNER_LIES = 0.25
/** Design values: from 3 to 9 m it mostly puts a shoulder down if its turn comes; one a second and a half at the same prey, so a pack never runs anybody down together. */
const CHARGE = { from: 3, to: 9, chance: 0.6, every: [5, 9], apart: 1.5, warns: 0.4, speed: 6.2, lasts: 1.9, square: 0.3, graze: 0.52 } as const

/** A fresh copy of the pack, so a game can change a type's numbers or drop a type without touching the next call. */
export const undeadCrowdPack = (options: { readonly limbCombat?: boolean } = {}): UndeadCrowdPack => {
  const { sources: _sources, ...pack } = structuredClone(crowdData)
  // The original team preset keeps its exact event stream. The mannequin battle opts into limb-aware attacks.
  if (options.limbCombat) {
    const slack = { hitReaction: { flinch: UNDEAD_JERK, numb: true, shock: UNDEAD_SHOCK, push: UNDEAD_PUSH } }
    const falls = { rise: skeleton.UNDEAD_RISES, drops: true, rolls: ROLLS }
    const walker = pack.types.find((type) => type.id === 'walker')
    if (walker) Object.assign(walker, { speed: UNDEAD_SPEED, traits: { ...walker.traits, limbCombat: true, foldsOver: FOLDS_OVER, moans: MOANS, approach: APPROACH, lunge: LUNGE, turnRate: UNDEAD_TURN }, ...slack, balance: { ...walker.balance, ...falls } })
    const runner = pack.types.find((type) => type.id === 'runner')
    if (runner) Object.assign(runner, { traits: { ...runner.traits, vaultsLow: undefined, limbCombat: true, foldsOver: FOLDS_OVER, heedless: HEEDLESS, scales: SCALES, swarms: true, moans: RUNNER_MOANS, approach: RUNNER_APPROACH, turnRate: RUNNER_TURN, limpMax: RUNNER_LIMP, charge: CHARGE, arrives: ARRIVES }, ...slack, balance: { ...runner.balance, ...falls, rise: skeleton.UNDEAD_FAST_RISES, lies: RUNNER_LIES, trip: RUNNER_TRIPS } })
  }
  return pack
}
