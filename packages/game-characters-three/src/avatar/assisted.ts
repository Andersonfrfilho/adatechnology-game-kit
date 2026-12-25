import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The assisted mode of the mannequin area: the two bodies wait in the rest pose, breathing, and a button plays one action on them (one body acts, the other answers) and
 * gives them back to the wait. The actions are the interactions game-characters already stages (the duel's strikes, the wave, the handshake, the embrace, the conversation):
 * this file only says which are offered and where in time a press is; the area plays them (`mannequin-module.ts`).
 */
type Locale = 'en' | 'pt-BR'

export type AssistedAction = {
  readonly id: string
  readonly group: 'combat' | 'social'
  readonly name: Readonly<Record<Locale, string>>
  /** The interaction the press stages: the duel of the strike against the defence picked, or the declared interaction. */
  readonly interactionOf: (skill: pure.SkillLevel, defence: pure.interaction.DuelDefenceChoice, leads?: pure.interaction.DuelLeads) => pure.interaction.BodyInteraction
  /** The same interaction named as plain data, for the staging in a worker (`characters.stage-interaction`). */
  readonly refOf: (skill: pure.SkillLevel, defence: pure.interaction.DuelDefenceChoice, leads?: pure.interaction.DuelLeads) => pure.InteractionRef
}

const STRIKE_NAMES: Readonly<Record<string, Readonly<Record<Locale, string>>>> = {
  jab: { en: 'Jab', 'pt-BR': 'Jab' },
  punch_right: { en: 'Punch', 'pt-BR': 'Soco' },
  hook: { en: 'Hook', 'pt-BR': 'Gancho' },
  uppercut: { en: 'Uppercut', 'pt-BR': 'Uppercut' },
  shove_two_hands: { en: 'Shove', 'pt-BR': 'Empurrão' },
}

const combat = (attack: string): AssistedAction => ({
  id: attack,
  group: 'combat',
  name: STRIKE_NAMES[attack] ?? { en: attack, 'pt-BR': attack },
  interactionOf: (skill, defence, leads) => pure.interaction.duelInteraction(attack, defence, skill, 'relaxed', leads),
  refOf: (skill, defence, leads) => ({ kind: 'duel', attack, defence, skill, stance: 'relaxed', ...(leads && (leads.attacker === 'R' || leads.defender === 'R') ? { leads } : {}) }),
})

const social = (interaction: pure.interaction.BodyInteraction): AssistedAction => ({
  id: interaction.id,
  group: 'social',
  name: interaction.name,
  interactionOf: () => interaction,
  refOf: () => ({ kind: 'catalogue', id: interaction.id }),
})

/** Every action of the panel, in order: the strikes of the duel, then the interactions between bodies. */
/** The embrace is not offered: it asks the bodies to stand 0.31 m apart and they keep the strikes' distance (about 0.75 m), where the arms do not reach. */
const KEPT_APART = new Set(['embrace'])
export const ASSISTED_ACTIONS: readonly AssistedAction[] = [...pure.interaction.DUEL_ATTACKS.map(combat), ...pure.interaction.BODY_INTERACTIONS.filter((entry) => !KEPT_APART.has(entry.id)).map(social)]

/** The bench's button for an action (`act_<id>`) and the one that changes which body acts. */
export const ASSISTED_PREFIX = 'act_'
export const ASSISTED_SWAP = 'act_swap'

/** How long the bodies take to go from the wait into the action's first pose, and from its last back to the wait (declared: a quick settling, not a walk: they never move across the floor). */
export const ASSISTED_BLEND_IN = 0.3
export const ASSISTED_BLEND_OUT = 0.5

export type AssistedPhase = {
  readonly phase: 'in' | 'play' | 'out' | 'idle'
  /** How much of the action's pose the bodies have, 0 (the wait) to 1 (the action), eased. */
  readonly weight: number
  /** Seconds into the action's own clock (0 while settling in, its duration after it). */
  readonly local: number
}

const smoothstep = (x: number): number => x * x * (3 - 2 * x)

/** Where `elapsed` seconds after a press is: settling into the action, playing it, settling back, or waiting. */
export const assistedPhaseOf = (elapsed: number, duration: number, blendIn: number = ASSISTED_BLEND_IN, blendOut: number = ASSISTED_BLEND_OUT): AssistedPhase => {
  if (elapsed < blendIn) return { phase: 'in', weight: smoothstep(Math.max(0, elapsed) / blendIn), local: 0 }
  if (elapsed < blendIn + duration) return { phase: 'play', weight: 1, local: elapsed - blendIn }
  if (elapsed < blendIn + duration + blendOut) return { phase: 'out', weight: 1 - smoothstep((elapsed - blendIn - duration) / blendOut), local: duration }
  return { phase: 'idle', weight: 0, local: duration }
}

/**
 * The distance the two bodies keep for every action: the mean of what the five strikes ask for these two bodies (a jab asks for 0.84 m of a man and a woman, a hook 0.68), so no
 * body walks in or away between presses. A strike that wants more or less reaches with its trunk and arm, or lands a little short or past.
 */
export const assistedDistanceOf = (skeletons: readonly pure.Skeleton[], skill: pure.SkillLevel): number => {
  const asked = assistedDistanceRefs(skill).map((ref) => pure.interaction.interactionDistance(pure.interactionOfRef(ref), skeletons))
  return asked.reduce((sum, distance) => sum + distance, 0) / asked.length
}

/** The strikes `assistedDistanceOf` reads the distance from, as plain data: the staging in a worker reads the same mean there (`StageInteractionJob` `distance.meanOf`). */
export const assistedDistanceRefs = (skill: pure.SkillLevel): pure.InteractionRef[] =>
  pure.interaction.DUEL_ATTACKS.map((attack) => ({ kind: 'duel', attack, defence: 'receive', skill, stance: 'relaxed' }))

