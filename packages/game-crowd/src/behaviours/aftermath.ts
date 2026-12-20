import type { skeleton as pure } from '@adatechnology/game-characters'

import { createRng } from '../rng'

/**
 * What a walker does after a bump (owner, 2026-12-20): some STOP and COMPLAIN (they stand 1 to 3 s turned to the one who bumped them, a complaining gesture, then walk on), some COMPLAIN AND WALK ON
 * (they look back over the shoulder, a short gesture of the arm while walking, and step back into the flow), some just FOLLOW (they correct the route and go on without looking). Pure decision, seeded:
 * the choice is per person (`temperOf`: a stable temperament from the flow's seed and the body's id) and per bump (the energy: a hard bump stops more people), and the one who bumped sometimes raises
 * a hand to apologise. The pose of each gesture is `skeleton.afterGestureAt` of game-characters; what the body is told to do is read by whatever draws it (and by whatever speaks: `complaint`
 * is the event for the audio and the dialogue, no voice here).
 *
 * Nothing here is measured: every number of `AFTERMATH_RULES` is CHOSEN, one exported object a game patches (`PedestrianFlowOptions.aftermath`).
 */
export type AftermathKind = 'stop' | 'complain-walk' | 'apologise' | 'follow'

/** The numbers of the aftermath (all CHOSEN). */
export type AftermathRules = {
  /** The chances at a bump of no energy and a body of an even temper: it stops and complains (`stop`), it complains and walks on (`walk`); the rest follows. */
  readonly stop: number
  readonly walk: number
  /** What a bump at the shove's margin adds to `stop` and to `walk` (taken from `follow`), by the share of the margin. */
  readonly energyStop: number
  readonly energyWalk: number
  /** What a body of the most irritable temper (1) adds to `stop` and a calm one (0) takes off it; `walk` follows by half. */
  readonly temperStop: number
  /** Seconds standing (stop) and seconds of the gesture while walking (a range each). */
  readonly stopSeconds: readonly [number, number]
  readonly walkSeconds: readonly [number, number]
  /** The chance the one who bumped raises a hand to apologise and for how long (a range). */
  readonly apologyChance: number
  readonly apologySeconds: readonly [number, number]
}

export const AFTERMATH_RULES: AftermathRules = Object.freeze({
  stop: 0.15,
  walk: 0.3,
  energyStop: 0.35,
  energyWalk: 0.1,
  temperStop: 0.3,
  stopSeconds: Object.freeze([1, 3] as const),
  walkSeconds: Object.freeze([1.2, 2] as const),
  apologyChance: 0.4,
  apologySeconds: Object.freeze([1, 1.6] as const),
})

/** What one body does after a bump: the kind, the seconds it lasts (standing or gesturing; 0 for `follow`), and the gesture of game-characters it plays (null for `follow`). */
export type AftermathPlan = { readonly kind: AftermathKind; readonly seconds: number; readonly gesture: pure.AfterGesture | null }

/** The temperament of body `id` of a flow seeded `seed`, 0 (calm) to 1 (irritable): stable, its own draw (it does not touch the flow's stream). */
export const temperOf = (seed: number, id: number): number => createRng((Math.imul(seed, 2654435761) + Math.imul(id, 40503) + 12345) >>> 0)()

/** The chances of the three reactions (`stop`, `walk`, `follow`; they add to 1) for a bump of `share` (0 to 1, the push over the margin) and a body of `temper` (0 to 1). */
export const aftermathChancesOf = (share: number, temper: number, rules: AftermathRules = AFTERMATH_RULES): { readonly stop: number; readonly walk: number; readonly follow: number } => {
  const s = Math.max(0, Math.min(1, share))
  const stop = Math.max(0, Math.min(1, rules.stop + rules.energyStop * s + rules.temperStop * (temper - 0.5) * 2))
  const walk = Math.max(0, Math.min(1 - stop, rules.walk + rules.energyWalk * s + rules.temperStop * (temper - 0.5)))
  return { stop, walk, follow: 1 - stop - walk }
}

/** What a body of `temper` does after a bump of `share`: the roll of the dice (`random`) over `aftermathChancesOf`, and how long it lasts. */
export const aftermathOf = (share: number, temper: number, random: () => number, rules: AftermathRules = AFTERMATH_RULES): AftermathPlan => {
  const chances = aftermathChancesOf(share, temper, rules)
  const roll = random()
  const between = (range: readonly [number, number]): number => range[0] + random() * (range[1] - range[0])
  if (roll < chances.stop) return { kind: 'stop', seconds: between(rules.stopSeconds), gesture: 'complain' }
  if (roll < chances.stop + chances.walk) return { kind: 'complain-walk', seconds: between(rules.walkSeconds), gesture: 'glance' }
  return { kind: 'follow', seconds: 0, gesture: null }
}

/** The one who bumped: with `apologyChance` it raises a hand (a gesture while walking, `apologise`), else null (it follows or does what `aftermathOf` says). */
export const apologyOf = (random: () => number, rules: AftermathRules = AFTERMATH_RULES): AftermathPlan | null =>
  random() < rules.apologyChance ? { kind: 'apologise', seconds: rules.apologySeconds[0] + random() * (rules.apologySeconds[1] - rules.apologySeconds[0]), gesture: 'apologise' } : null
