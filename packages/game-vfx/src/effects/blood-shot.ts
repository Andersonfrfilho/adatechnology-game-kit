import { BLOOD } from '@adatechnology/game-contracts'

import { local, NORMAL, rnd, scaled, vadd, variable, vneg } from './dsl'
import { burst, repeat } from './steps'
import type { EffectDef } from './types'

const ORIGIN = [0, 0, 0] as const
/** The blood of the living and of a body just dead, and the brown one that is left in a body long dead. */
const BLOODS = [{ suffix: '', wet: BLOOD.fresh.thin, dark: BLOOD.fresh.thick }, { suffix: '_old', wet: BLOOD.old.thin, dark: BLOOD.old.thick }] as const
const BLOOD_GRAVITY = 9.8

/** A way within `spread` of `along`. */
const scattered = (along: unknown, spread: number): unknown => vadd(along, [rnd(-spread, spread), rnd(-spread, spread), rnd(-spread, spread)])

/**
 * The blood of a round, both ends of it (owner, 2026-12-23: "a explosão de sangue está ruim"; `impact_flesh` is the Workshop's: three clouds of round puffs up to 18 cm and 5 cm balls). `normal` faces
 * the shooter at both. `blood_shot_in`: a fine spatter thrown back out of the entry, small and gone at once. `blood_shot_out`: threads of small drops along the round's way, each a run of drops
 * on one line that strings out as they fly, with a thin mist round them; the ones that reach the floor leave their mark. Sizes are of drops of millimetres, drawn about twice as large to be seen
 * at the range's distances; chosen by eye, not measured.
 */
export const BLOOD_SHOT_EFFECTS: readonly EffectDef[] = BLOODS.flatMap(({ suffix, wet, dark }): EffectDef[] => [
  {
    id: `blood_shot_in${suffix}`,
    pageId: `event:blood_shot_in${suffix}`,
    team: 'weapons',
    budget: { particles: 60, decals: 3 },
    loop: 2,
    timeline: [
      burst('normal', scaled(4), { p: ORIGIN, dir: NORMAL, cone: 0.7, sp: [0.2, 0.7], drag: 5, life: [0.1, 0.18], size: [0.022, 0.036], grow: 3, c0: wet, c1: dark, a: 0.5, fi: 0 }),
      burst('normal', scaled(26), { p: ORIGIN, dir: NORMAL, cone: 0.75, sp: [0.6, 2.6], drag: 1.2, life: [0.18, 0.45], size: [0.006, 0.013], c0: wet, c1: dark, a: 0.95, g: BLOOD_GRAVITY, fi: 0, gnd: 1 }),
      repeat(scaled(4), burst('normal', 5, local('way', scattered(NORMAL, 0.6), { p: ORIGIN, dir: variable('way'), cone: 0.03, sp: [0.8, 2.2], life: [0.5, 0.75], size: [0.006, 0.013], c0: wet, c1: dark, a: 0.95, g: BLOOD_GRAVITY, fi: 0, gnd: 1 }))),
      burst('normal', scaled(3), { p: ORIGIN, dir: NORMAL, cone: 0.8, sp: [0.3, 1.2], life: [0.9, 1.3], size: [0.008, 0.014], c0: wet, c1: dark, a: 0.97, g: BLOOD_GRAVITY, fi: 0, gnd: 3, ds: [0.008, 0.02] }),
    ],
  },
  {
    id: `blood_shot_out${suffix}`,
    pageId: `event:blood_shot_out${suffix}`,
    team: 'weapons',
    budget: { particles: 190, decals: 12 },
    loop: 2.5,
    timeline: [
      burst('normal', scaled(12), { p: ORIGIN, dir: vneg(NORMAL), cone: 0.4, sp: [1, 4], drag: 5, life: [0.18, 0.38], size: [0.03, 0.055], grow: 3.5, c0: wet, c1: dark, a: 0.5, fi: 0 }),
      burst('normal', scaled(75), { p: ORIGIN, dir: vneg(NORMAL), cone: 0.42, sp: [1.5, 7], drag: 1.4, life: [0.3, 0.8], size: [0.006, 0.015], c0: wet, c1: dark, a: 0.95, g: BLOOD_GRAVITY, fi: 0, gnd: 1 }),
      repeat(scaled(9), burst('normal', 7, local('way', scattered(vneg(NORMAL), 0.3), { p: ORIGIN, dir: variable('way'), cone: 0.02, sp: [2.6, 5.4], life: [0.8, 1.3], size: [0.011, 0.024], c0: wet, c1: dark, a: 0.97, g: BLOOD_GRAVITY, fi: 0, gnd: 1 }))),
      burst('normal', scaled(9), { p: ORIGIN, dir: vneg(NORMAL), cone: 0.35, sp: [2.2, 5], life: [1.2, 1.6], size: [0.012, 0.022], c0: wet, c1: dark, a: 0.97, g: BLOOD_GRAVITY, fi: 0, gnd: 3, ds: [0.012, 0.045] }),
    ],
  },
])
